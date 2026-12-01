import { useEffect, useMemo, useRef, useState } from 'react';
import type { Action, Hand } from '../engine/hand';
import type { Card } from '../engine/cards';
import { computeEquity } from '../equity/equity';
import { countOuts } from '../equity/outs';
import type { GameController } from '../game/controller';
import { useApp } from '../store/app';
import { currentState } from '../bots/runtime';
import { coach } from '../coach/coach';
import { buildCheckpoint, grade, judgeDecision, cardList, type CheckpointTruth, type Grade, type Verdict } from '../training/checkpoint';
import { pickQuestions, skillStats, type AnswerRecord, type Skill } from '../training/skills';
import type { Asked } from './Checkpoint';
import { pro } from '../profiles/pronouns';

type Stage =
  | { kind: 'ask'; truth: CheckpointTruth; skills: Skill[] }
  | { kind: 'act'; truth: CheckpointTruth; asked: Asked[]; grades: Grade[] }
  | { kind: 'reveal'; truth: CheckpointTruth; asked: Asked[]; grades: Grade[]; verdict: Verdict; coaching: string[] };

/** Checkpoints taken in each hand, for the look-back once the hand is over. */
export const checkpointLog = new WeakMap<Hand, CheckpointTruth[]>();

/** After the hand: what the villain really had at each checkpoint, and what that meant. */
export function checkpointRetro(h: Hand): string[] {
  const log = checkpointLog.get(h) ?? [];
  return log.map((t) => {
    const vHole = h.players[t.villainIdx].hole as Card[];
    const P = pro(t.villainGender);
    const eq = computeEquity({ players: [{ kind: 'hand', cards: t.heroCards }, { kind: 'hand', cards: vHole }], board: t.board });
    const actual = Math.round(eq.equity[0] * 100);
    let line = `At the ${t.street} checkpoint ${t.villainName} had ${cardList(vHole)}. Against that hand you had ${actual}% (${Math.round(t.equityRange)}% against ${P.his} range).`;
    if (t.cardsToCome > 0) {
      const o = countOuts(t.heroCards, [vHole], t.board);
      if (o.behind) line += ` ${o.outs.length} cards would have put you ahead${o.outs.length !== t.drawOuts.length ? ` (you could count ${t.drawOuts.length} without seeing ${P.his} hand)` : ''}.`;
      else line += ' You were already ahead.';
    }
    return line;
  });
}

let lastSet: Skill[] = [];

export function useCheckpoint(game: GameController | null, hand: Hand | null, heroTurn: boolean, tick: number) {
  const { settings, answers, saveAnswers } = useApp();
  const [stage, setStage] = useState<Stage | null>(null);
  const handled = useRef<string>('');
  const stats = useMemo(() => skillStats(answers), [answers]);

  useEffect(() => {
    if (!game || !hand || game.mode !== 'readcheck' || !heroTurn || stage || hand.street === 'preflop') return;
    const key = `${game.session.handNo}:${hand.events.length}`;
    if (handled.current === key) return;
    handled.current = key;
    const freq = settings.checkpointFreq;
    const L = hand.legal();
    const bb = hand.cfg.bb;
    const go =
      freq === 'every' ||
      (freq === 'big' && (hand.pot >= 15 * bb || L.callAmount >= 8 * bb)) ||
      (freq === 'random' && Math.random() < 0.25);
    if (!go) return;
    const cp = buildCheckpoint(game, `${game.record.id}_h${game.session.handNo}`);
    if (!cp) return;
    const skills = pickQuestions(cp.eligible, stats, lastSet, Math.random);
    lastSet = skills;
    checkpointLog.set(hand, [...(checkpointLog.get(hand) ?? []), cp.truth]);
    setStage({ kind: 'ask', truth: cp.truth, skills });
  }, [game, hand, heroTurn, tick, stage, settings.checkpointFreq, stats]);

  // A new hand clears anything left over.
  useEffect(() => setStage(null), [hand]);

  const answered = (asked: Asked[]) => {
    if (stage?.kind !== 'ask') return;
    const grades = asked.map((a) => grade(a.skill, a.answer, stage.truth, stats[a.skill].level));
    setStage({ kind: 'act', truth: stage.truth, asked, grades });
  };

  /** Call with the action you're about to take; opens the reveal after a checkpoint. */
  const onHeroAct = (a: Action) => {
    if (stage?.kind !== 'act' || !game) return;
    const t = stage.truth;
    const verdict = judgeDecision(t, a);
    const prof = game.profiles.get(t.villainId)!;
    const rt = game.runtimes.get(t.villainId)!;
    const st = currentState(rt, prof);
    const coaching = coach({
      t, asked: stage.asked.map((x) => x.skill), grades: stage.grades, verdict, profile: prof,
      stateName: st?.name ?? null, stateMods: st?.mods ?? {},
      depth: Object.fromEntries(Object.values(stats).map((s) => [s.skill, s.coaching])),
      seen: game.seen.get(t.villainId), pegged: !!game.reads.get(t.villainId)?.drawChaser,
    });
    const now = new Date().toISOString();
    const base = { date: now, sessionId: game.record.id, handId: t.handId, street: t.street, villainId: t.villainId, tags: t.tags };
    const records: AnswerRecord[] = stage.grades.map((g, k) => ({
      ...base, skill: g.skill, answer: stage.asked[k].answer, truth: g.skill === 'range' ? t.range.groups : g.truthText, correct: g.correct, error: g.error, ms: stage.asked[k].ms, level: stats[g.skill].level,
    }));
    if (verdict.correct !== null) records.push({ ...base, skill: 'decision', answer: a.type, truth: verdict.text, correct: verdict.correct, error: null, ms: 0, level: 0 });
    void saveAnswers(records);
    setStage({ kind: 'reveal', truth: t, asked: stage.asked, grades: stage.grades, verdict, coaching });
  };

  const close = () => setStage(null);
  /** Bots wait while you're answering or reading the reveal. */
  const paused = stage?.kind === 'ask' || stage?.kind === 'reveal';
  return { stage, stats, answered, onHeroAct, close, paused };
}
