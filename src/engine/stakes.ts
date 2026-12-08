import type { SessionRules, TournamentRules } from './session';

/** Blinds you can pick for a cash game, [small, big]. Whole dollars only: the engine deals in whole chips. */
export const BLIND_CHOICES: [number, number][] = [[1, 2], [1, 3], [2, 5], [5, 10], [10, 20]];

/** Buy-in and rebuy choices, in big blinds (a $100 buy-in at $1/$2 is 50). */
export const DEPTH_CHOICES = [25, 50, 100, 150, 200];

/** How many rebuys each player gets. undefined = no limit. */
export const REBUY_LIMITS: (number | undefined)[] = [undefined, 0, 1, 2, 3, 5];

/** Hands between blind increases. 0 = the blinds never go up. */
export const RISE_CHOICES = [0, 10, 15, 20, 30];

/** Each level's blinds as a multiple of the starting ones. Twelve levels; the last one stays. */
const STEPS = [1, 2, 3, 5, 8, 10, 15, 20, 30, 40, 50, 75];

/** A cash game's rising blinds, starting from [sb, bb]. */
export function risingSchedule(sb: number, bb: number, handsPerLevel: number): TournamentRules {
  return { levels: STEPS.map((m) => [sb * m, bb * m]), handsPerLevel };
}

/**
 * Change the blinds and keep the stacks just as deep: buy-in, rebuy and top-up line scale with the big blind,
 * and a rising schedule restarts from the new blinds.
 */
export function withBlinds(r: SessionRules, [sb, bb]: [number, number]): SessionRules {
  const k = bb / r.bb;
  const next: SessionRules = {
    ...r, sb, bb,
    buyIn: Math.max(bb, Math.round(r.buyIn * k)),
    rebuyAmount: Math.max(bb, Math.round(r.rebuyAmount * k)),
    rebuyBelow: Math.round(r.rebuyBelow * k),
  };
  if (r.rising) next.rising = risingSchedule(sb, bb, r.rising.handsPerLevel);
  return next;
}

/** Turn rising blinds on (every n hands) or off (0). */
export function withRise(r: SessionRules, n: number): SessionRules {
  const next = { ...r };
  delete next.rising;
  return n > 0 ? { ...next, rising: risingSchedule(r.sb, r.bb, n) } : next;
}

/** One-line description of a cash game's setup, e.g. "$1/$2 · $100 buy-in · $50 rebuys, up to 2". */
export function describeGame(r: SessionRules): string {
  const rebuys = r.maxRebuys === 0 ? 'no rebuys' : `$${r.rebuyAmount} rebuys${r.maxRebuys === undefined ? '' : `, up to ${r.maxRebuys}`}`;
  const rise = r.rising ? ` · blinds up every ${r.rising.handsPerLevel} hands` : '';
  return `$${r.sb}/$${r.bb} · $${r.buyIn} buy-in · ${rebuys}${rise}`;
}
