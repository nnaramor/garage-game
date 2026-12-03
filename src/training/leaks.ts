import type { RangeGroup } from '../bots/inverse';
import type { SessionRecord } from '../db/records';
import { pro, type Gender } from '../profiles/pronouns';
import { SKILL_NAMES, skillStats, type AnswerRecord, type Skill } from './skills';

export interface Leak {
  /** 0–1: how much it's costing you, roughly. Used to sort. */
  severity: number;
  text: string;
  /** What to do about it. */
  fix?: string;
}

type Who = { name: string; gender?: Gender };
const pct = (x: number) => `${Math.round(x * 100)}%`;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const TEXTURES: Record<string, string> = { 'two-tone': 'two-tone boards', 'flush-board': 'boards with three of a suit', paired: 'paired boards', 'big-draw': 'spots where you have a big draw' };

function normalize(a: Record<RangeGroup, number>): Record<RangeGroup, number> {
  const t = a.strong + a.pair + a.draw + a.air;
  return t ? { strong: a.strong / t, pair: a.pair / t, draw: a.draw / t, air: a.air / t } : a;
}

/**
 * Patterns in your mistakes: which skills, which boards, which players, and which way you lean.
 * Looks at roughly your last 300 answers so old habits you've fixed drop off.
 */
export function leakReport(answers: AnswerRecord[], sessions: SessionRecord[], who: (id: string) => Who): Leak[] {
  const recent = answers.slice(-300);
  const leaks: Leak[] = [];

  // Weakest skills.
  const stats = skillStats(answers);
  for (const s of Object.values(stats)) {
    if (s.recent !== null && s.answered >= 8 && s.recent < 0.6) {
      leaks.push({ severity: 0.6 - s.recent + 0.2, text: `${SKILL_NAMES[s.skill]} is your weakest area: ${pct(s.recent)} right lately.`, fix: drillFor(s.skill) });
    }
    if (s.speedCounts && s.medianS && s.medianS > s.targetS * 1.3) {
      leaks.push({ severity: 0.15, text: `${SKILL_NAMES[s.skill]}: accurate, but slow (${s.medianS.toFixed(1)}s, target ${s.targetS}s).`, fix: drillFor(s.skill) });
    }
  }

  // Board textures.
  for (const skill of ['outs', 'equity', 'range'] as Skill[]) {
    const all = recent.filter((r) => r.skill === skill);
    if (all.length < 8) continue;
    const base = all.filter((r) => !r.correct).length / all.length;
    for (const [tag, label] of Object.entries(TEXTURES)) {
      const xs = all.filter((r) => r.tags?.includes(tag));
      if (xs.length < 5) continue;
      const miss = xs.filter((r) => !r.correct).length / xs.length;
      if (miss >= 0.5 && miss > base + 0.15) leaks.push({ severity: miss - base, text: `You miss ${SKILL_NAMES[skill].toLowerCase()} on ${label} (${pct(miss)} wrong, vs ${pct(base)} overall).`, fix: drillFor(skill) });
    }
  }

  // Which way you lean on numbers.
  const bias = (skill: Skill) => recent.filter((r) => r.skill === skill && typeof r.error === 'number').map((r) => r.error as number);
  const outsErr = bias('outs');
  if (outsErr.length >= 8 && Math.abs(mean(outsErr)) >= 0.8) {
    leaks.push({ severity: 0.3, text: mean(outsErr) > 0 ? `You overcount outs by about ${mean(outsErr).toFixed(1)} on average. Check for cards that also help the other hand, or that you've counted twice.` : `You undercount outs by about ${(-mean(outsErr)).toFixed(1)} on average. Look for the second draw (a straight draw on top of a flush draw).`, fix: 'Drill: outs flash' });
  }
  const potErr = bias('potodds');
  if (potErr.length >= 8 && Math.abs(mean(potErr)) >= 4) {
    leaks.push({ severity: 0.3, text: mean(potErr) > 0 ? `You think calls need more equity than they do (about ${Math.round(mean(potErr))} points too high). Divide the call by the whole pot after you call: his bet and yours included.` : `You think calls need less equity than they do (about ${Math.round(-mean(potErr))} points too low). The pot you divide by includes your own call.`, fix: 'Drill: pot odds flash' });
  }
  const eqErr = bias('equity');
  if (eqErr.length >= 8 && Math.abs(mean(eqErr)) >= 5) {
    leaks.push({ severity: 0.35, text: mean(eqErr) > 0 ? `You overestimate your equity by about ${Math.round(mean(eqErr))} points: you think you're doing better than you are.` : `You underestimate your equity by about ${Math.round(-mean(eqErr))} points: you're often in better shape than you think.` });
  }

  // Per player: equity, range shape, mood reads.
  const byVillain = new Map<string, AnswerRecord[]>();
  for (const r of recent) if (r.villainId) byVillain.set(r.villainId, [...(byVillain.get(r.villainId) ?? []), r]);
  for (const [id, rs] of byVillain) {
    const w = who(id);
    const P = pro(w.gender);
    const eq = rs.filter((r) => r.skill === 'equity' && typeof r.error === 'number').map((r) => r.error as number);
    if (eq.length >= 5 && Math.abs(mean(eq)) >= 8) {
      leaks.push({ severity: 0.3, text: mean(eq) > 0 ? `Against ${w.name} you think you're ${Math.round(mean(eq))} points better off than you are. ${P.His} range is stronger than you give ${P.him} credit for.` : `Against ${w.name} you're ${Math.round(-mean(eq))} points better off than you think. ${P.He} bets with weaker hands than you assume.` });
    }
    const ranges = rs.filter((r) => r.skill === 'range' && r.truth && typeof r.truth === 'object');
    if (ranges.length >= 4) {
      const d = (g: RangeGroup) => mean(ranges.map((r) => normalize(r.answer as Record<RangeGroup, number>)[g] - (r.truth as Record<RangeGroup, number>)[g]));
      const mine = (g: RangeGroup) => mean(ranges.map((r) => normalize(r.answer as Record<RangeGroup, number>)[g]));
      const real = (g: RangeGroup) => mean(ranges.map((r) => (r.truth as Record<RangeGroup, number>)[g]));
      if (d('air') >= 0.12) leaks.push({ severity: d('air'), text: `You overestimate ${w.name}'s bluffs: you put ${P.him} on nothing ${pct(mine('air'))} of the time; ${P.his} profile has ${pct(real('air'))}.` });
      if (d('air') <= -0.12) leaks.push({ severity: -d('air'), text: `${w.name} bluffs more than you think: ${pct(real('air'))} air in ${P.his} range, you allow ${pct(mine('air'))}.` });
      if (d('strong') <= -0.12) leaks.push({ severity: -d('strong'), text: `You underestimate how often ${w.name} has a strong hand when ${P.he} bets (${pct(real('strong'))}, you say ${pct(mine('strong'))}).` });
      if (d('draw') >= 0.12) leaks.push({ severity: d('draw') * 0.8, text: `You put ${w.name} on draws too often (${pct(mine('draw'))} vs ${pct(real('draw'))}).` });
    }
    const moods = rs.filter((r) => r.skill === 'player');
    if (moods.length >= 4) {
      const wrong = moods.filter((r) => !r.correct).length;
      if (wrong / moods.length >= 0.5) leaks.push({ severity: wrong / moods.length - 0.3, text: `You misread ${w.name}'s mood ${wrong} of ${moods.length} times. Watch ${P.his} talk and how many hands ${P.he}'s playing.` });
    }
  }

  // Calls and folds across your last few sessions.
  const dec = sessions.filter((s) => s.decisions && (s.decisions.badCalls !== undefined)).slice(-5);
  const calls = dec.reduce((n, s) => n + (s.decisions!.badCalls ?? 0), 0);
  const folds = dec.reduce((n, s) => n + (s.decisions!.badFolds ?? 0), 0);
  if (calls + folds >= 5) {
    if (calls >= folds * 2) leaks.push({ severity: 0.4, text: `Over your last ${dec.length} sessions, ${calls} of your ${calls + folds} decision mistakes were calls you should have folded.`, fix: 'Before calling, compare your equity to the price.' });
    else if (folds >= calls * 2) leaks.push({ severity: 0.4, text: `Over your last ${dec.length} sessions, ${folds} of your ${calls + folds} decision mistakes were folds where calling was better.`, fix: "You're folding too much when the price is right." });
  }

  return leaks.sort((a, b) => b.severity - a.severity);
}

function drillFor(s: Skill): string | undefined {
  return ({ outs: 'Drill: outs flash', potodds: 'Drill: pot odds flash', range: 'Drill: range vs. board', nuts: "Drill: what's the nuts", opening: 'Drill: open or fold', combos: 'Drill: combo count', rangefilter: 'Drill: range filter', player: 'Drill: range filter' } as Partial<Record<Skill, string>>)[s];
}
