import { peekReadAt, noLookAt } from '../bots/peek';
import type { Card } from '../engine/cards';
import { computeEquity } from '../equity/equity';
import { drawOuts } from '../equity/outs';
import { inferRange } from '../bots/inverse';
import { positionLabels } from '../bots/positions';
import type { TableStyle } from '../bots/style';
import type { HandRecord } from '../db/records';
import { replayHand } from '../hero/stats';
import type { Profile } from '../profiles/types';
import { readSliders, judgeDecision, type CheckpointTruth } from './checkpoint';
import { SKILLS, SKILL_NAMES, type AnswerRecord, type Skill } from './skills';

export interface DecisionReview {
  handId: string;
  handNo: number;
  street: string;
  /** Who made the bet you faced. */
  bettor: string;
  pot: number;
  toCall: number;
  /** Percent. */
  needed: number;
  equity: number;
  action: 'call' | 'fold' | 'raise';
  correct: boolean | null;
  /** Average dollars given up compared with the better choice (0 when right). */
  cost: number;
  text: string;
}

/**
 * Re-check every bet you faced after the flop against the villains' profile ranges
 * (your read of each profile, plus the mood he was in that hand). Yields between hands so the screen stays responsive.
 */
export async function reviewDecisions(
  records: HandRecord[],
  profiles: Map<string, Profile>,
  style: TableStyle | undefined,
  nameOf: (id: string) => string,
  onProgress?: (done: number, total: number) => void,
): Promise<DecisionReview[]> {
  const out: DecisionReview[] = [];
  let k = 0;
  for (const rec of records) {
    k++;
    if (k % 3 === 0) {
      onProgress?.(k, records.length);
      await new Promise((r) => setTimeout(r, 0));
    }
    if (rec.heroIdx < 0) continue;
    let h;
    try { h = replayHand(rec); } catch { continue; }
    const labels = positionLabels(h.players.length);
    for (const e of rec.events) {
      if (e.kind !== 'action') continue;
      if (h.done || h.toAct !== e.player) break;
      if (e.player === rec.heroIdx && h.street !== 'preflop') {
        const L = h.legal();
        if (!L.canCheck) {
          const hero = h.players[rec.heroIdx].hole as Card[];
          const board = [...h.board];
          const ranges = [];
          for (const i of h.live) {
            if (i === rec.heroIdx) continue;
            const pid = h.players[i].playerId;
            const prof = profiles.get(pid);
            if (!prof) continue;
            const st = prof.states.find((s) => s.id === rec.botStates[pid]);
            ranges.push(inferRange(h, i, { profile: prof, sliders: readSliders(prof, st?.mods ?? {}), style, labels, dead: [...hero, ...board],
              spotExtras: { tournament: !!rec.tournament, heroIdx: rec.heroIdx, reads: { drawChaser: !!rec.drawReads?.includes(pid) }, blind: rec.blindBots?.includes(pid) || undefined },
              extrasAt: (k) => ({ peek: peekReadAt(rec.peeks, pid, k), noLook: noLookAt(rec.noLook, pid, k) }) }).weights);
          }
          if (ranges.length) {
            const eq = computeEquity({ players: [{ kind: 'hand', cards: hero }, ...ranges.map((w) => ({ kind: 'range' as const, weights: w }))], board, iterations: 2500, seed: 5 });
            const equity = eq.equity[0] * 100;
            const pot = h.pot;
            const toCall = L.callAmount;
            const needed = (100 * toCall) / (pot + toCall);
            const cardsToCome = (h.street === 'flop' ? 2 : h.street === 'turn' ? 1 : 0) as 0 | 1 | 2;
            const truth = { needed, equityRange: equity, cardsToCome, drawOuts: cardsToCome ? drawOuts(hero, board) : [] } as unknown as CheckpointTruth;
            const v = judgeDecision(truth, e.action);
            const evCall = (equity / 100) * (pot + toCall) - toCall;
            const action = e.action.type === 'fold' ? 'fold' : e.action.type === 'raise' ? 'raise' : 'call';
            const cost = v.correct === false ? Math.abs(evCall) : 0;
            const bettor = h.lastAggressor >= 0 ? nameOf(h.players[h.lastAggressor].playerId) : 'Someone';
            out.push({ handId: rec.id, handNo: rec.handNo, street: h.street, bettor, pot, toCall, needed, equity, action, correct: v.correct, cost, text: v.text });
          }
        }
      }
      h.act(e.action);
    }
  }
  onProgress?.(records.length, records.length);
  return out;
}

export interface SkillLine {
  skill: Skill;
  right: number;
  n: number;
}

export interface SessionAssessment {
  decisions: { graded: number; right: number; badCalls: number; badFolds: number; cost: number; worst: DecisionReview[] };
  reads: SkillLine[];
  /** Tonight against your earlier sessions; null where there isn't enough to compare. */
  trend: { label: string; before: number | null; now: number | null }[];
  verdict: string[];
}

export interface PastSession {
  decisions?: { graded: number; right: number };
}

const share = (r: number, n: number) => (n ? r / n : null);

export function assess(reviews: DecisionReview[], answers: AnswerRecord[], sessionId: string, past: PastSession[]): SessionAssessment {
  const graded = reviews.filter((r) => r.correct !== null);
  const right = graded.filter((r) => r.correct).length;
  const bad = graded.filter((r) => !r.correct);
  const decisions = {
    graded: graded.length,
    right,
    badCalls: bad.filter((r) => r.action === 'call').length,
    badFolds: bad.filter((r) => r.action === 'fold').length,
    cost: Math.round(bad.reduce((s, r) => s + r.cost, 0)),
    worst: [...bad].sort((a, b) => b.cost - a.cost).slice(0, 3),
  };

  const tonight = answers.filter((a) => a.sessionId === sessionId);
  const before = answers.filter((a) => a.sessionId !== sessionId);
  const reads: SkillLine[] = SKILLS.filter((s) => s !== 'decision' && s !== 'nuts' && s !== 'opening' && s !== 'combos' && s !== 'rangefilter').map((skill) => {
    const xs = tonight.filter((a) => a.skill === skill);
    return { skill, right: xs.filter((a) => a.correct).length, n: xs.length };
  }).filter((l) => l.n > 0);

  // Earlier sessions: the last few with enough data.
  const pastDec = past.filter((p) => p.decisions && p.decisions.graded >= 3).slice(-3);
  const pd = pastDec.reduce((acc, p) => ({ r: acc.r + p.decisions!.right, n: acc.n + p.decisions!.graded }), { r: 0, n: 0 });
  const recentBefore = before.slice(-150);
  const trend = [
    { label: 'Calls and folds', before: share(pd.r, pd.n), now: graded.length >= 3 ? share(right, graded.length) : null },
    ...SKILLS.filter((s) => s !== 'decision' && s !== 'nuts' && s !== 'opening' && s !== 'combos' && s !== 'rangefilter').map((skill) => {
      const b = recentBefore.filter((a) => a.skill === skill);
      const t = tonight.filter((a) => a.skill === skill);
      return { label: SKILL_NAMES[skill], before: b.length >= 5 ? share(b.filter((a) => a.correct).length, b.length) : null, now: t.length >= 2 ? share(t.filter((a) => a.correct).length, t.length) : null };
    }),
  ];

  // Plain-language verdict.
  const verdict: string[] = [];
  if (graded.length >= 3) {
    const pct = Math.round((100 * right) / graded.length);
    const lean = decisions.badCalls > decisions.badFolds * 2 ? ' Most of your mistakes were calls you should have folded.' : decisions.badFolds > decisions.badCalls * 2 ? ' Most of your mistakes were folds where calling was better.' : '';
    verdict.push(`You got ${right} of ${graded.length} calls and folds right (${pct}%).${lean}${decisions.cost ? ` The mistakes cost about $${decisions.cost} on average.` : ''}`);
  } else {
    verdict.push('Not enough bets faced after the flop to judge your calls and folds yet.');
  }
  const readSkills = reads.filter((l) => l.skill === 'range' || l.skill === 'player' || l.skill === 'equity');
  const rr = readSkills.reduce((s, l) => s + l.right, 0), rn = readSkills.reduce((s, l) => s + l.n, 0);
  if (rn >= 3) {
    const p = rr / rn;
    verdict.push(
      p >= 0.7 ? `Your reads were good: ${rr} of ${rn} range, player and equity answers right. You had a solid idea of what was going on.`
        : p >= 0.45 ? `Your reads were mixed: ${rr} of ${rn} right. You had a rough idea of what was going on, not a clear one.`
          : `Your reads were off: ${rr} of ${rn} right. Slow down at the checkpoints and think about what each player's bet means.`,
    );
  }
  const moved = trend.filter((t) => t.before !== null && t.now !== null);
  if (moved.length) {
    const up = moved.filter((t) => t.now! - t.before! >= 0.1).map((t) => t.label.toLowerCase());
    const down = moved.filter((t) => t.before! - t.now! >= 0.1).map((t) => t.label.toLowerCase());
    if (up.length) verdict.push(`Better than your recent sessions at ${up.join(', ')}.`);
    if (down.length) verdict.push(`Worse than usual at ${down.join(', ')}. One night is noisy, so watch whether it repeats.`);
    if (!up.length && !down.length) verdict.push('About the same as your recent sessions.');
  } else {
    verdict.push('Play a few more sessions and this will show whether you are improving.');
  }
  return { decisions, reads, trend, verdict };
}
