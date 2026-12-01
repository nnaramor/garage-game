/** Chip colors for a $1/$2 home game. White $1, red $5, green $25, black $100, plum $500. */
export const DENOMS = [500, 100, 25, 5, 1] as const;
export type Denom = (typeof DENOMS)[number];

export interface ChipStack {
  denom: Denom;
  /** Real number of chips of this color. */
  count: number;
  /** How many to draw: capped so a big pot doesn't become a skyscraper. */
  shown: number;
}

/**
 * Breaks an amount into the fewest chips (largest first), one stack per color.
 * At most `maxStacks` stacks are drawn (the smallest colors are dropped from the picture, not from the total).
 */
export function chipStacks(amount: number, maxStacks = 4, maxHeight = 8): ChipStack[] {
  let left = Math.max(0, Math.floor(amount));
  const out: ChipStack[] = [];
  for (const d of DENOMS) {
    const n = Math.floor(left / d);
    if (n > 0) {
      out.push({ denom: d, count: n, shown: Math.min(n, maxHeight) });
      left -= n * d;
    }
  }
  return out.slice(0, maxStacks);
}

/** Sum of what the stacks are worth (before any were dropped from the picture). */
export const stacksValue = (s: ChipStack[]) => s.reduce((t, x) => t + x.denom * x.count, 0);
