import { RANKS, type Card } from './cards';

/**
 * Hand evaluator for 5–7 cards. Returns an integer where higher is better:
 * category in bits 20–23, then up to five 4-bit rank nibbles (most significant first).
 */
export const enum Cat {
  HighCard = 0,
  Pair = 1,
  TwoPair = 2,
  Trips = 3,
  Straight = 4,
  Flush = 5,
  FullHouse = 6,
  Quads = 7,
  StraightFlush = 8,
}

export const CATEGORY_NAMES = [
  'High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight',
  'Flush', 'Full house', 'Four of a kind', 'Straight flush',
];

/** STRAIGHT_HIGH[rankMask] = rank of the straight's top card, or -1. */
const STRAIGHT_HIGH = new Int8Array(8192).fill(-1);
for (let m = 0; m < 8192; m++) {
  for (let hi = 12; hi >= 4; hi--) {
    const need = 0x1f << (hi - 4);
    if ((m & need) === need) { STRAIGHT_HIGH[m] = hi; break; }
  }
  if (STRAIGHT_HIGH[m] < 0 && (m & 0x100f) === 0x100f) STRAIGHT_HIGH[m] = 3; // wheel A-2-3-4-5
}

const POPCOUNT = new Uint8Array(8192);
for (let m = 1; m < 8192; m++) POPCOUNT[m] = POPCOUNT[m >> 1] + (m & 1);

/** The top n ranks in mask, packed as nibbles, highest first. */
function kick(mask: number, n: number): number {
  let v = 0;
  for (let r = 12; r >= 0 && n > 0; r--) {
    if (mask & (1 << r)) { v = (v << 4) | r; n--; }
  }
  return v;
}

const counts = new Uint8Array(13);

export function evaluate(cards: ArrayLike<Card>, len: number = cards.length): number {
  counts.fill(0);
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, rankMask = 0;
  for (let i = 0; i < len; i++) {
    const c = cards[i];
    const r = c >> 2;
    const bit = 1 << r;
    counts[r]++;
    rankMask |= bit;
    switch (c & 3) {
      case 0: s0 |= bit; break;
      case 1: s1 |= bit; break;
      case 2: s2 |= bit; break;
      default: s3 |= bit;
    }
  }

  const fm = POPCOUNT[s0] >= 5 ? s0 : POPCOUNT[s1] >= 5 ? s1 : POPCOUNT[s2] >= 5 ? s2 : POPCOUNT[s3] >= 5 ? s3 : 0;
  if (fm) {
    const sh = STRAIGHT_HIGH[fm];
    if (sh >= 0) return (Cat.StraightFlush << 20) | (sh << 16);
  }

  let quad = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
  for (let r = 12; r >= 0; r--) {
    const n = counts[r];
    if (n === 4) quad = r;
    else if (n === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
    else if (n === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
  }

  if (quad >= 0) return (Cat.Quads << 20) | (quad << 16) | (kick(rankMask & ~(1 << quad), 1) << 12);
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return (Cat.FullHouse << 20) | (t1 << 16) | (Math.max(t2, p1) << 12);
  if (fm) return (Cat.Flush << 20) | kick(fm, 5);
  const sh = STRAIGHT_HIGH[rankMask];
  if (sh >= 0) return (Cat.Straight << 20) | (sh << 16);
  if (t1 >= 0) return (Cat.Trips << 20) | (t1 << 16) | (kick(rankMask & ~(1 << t1), 2) << 8);
  if (p2 >= 0) return (Cat.TwoPair << 20) | (p1 << 16) | (p2 << 12) | (kick(rankMask & ~(1 << p1) & ~(1 << p2), 1) << 8);
  if (p1 >= 0) return (Cat.Pair << 20) | (p1 << 16) | (kick(rankMask & ~(1 << p1), 3) << 4);
  return kick(rankMask, 5);
}

export const categoryOf = (value: number): Cat => (value >> 20) as Cat;

const RANK_NAMES = ['deuce', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
const plural = (r: number) => (r === 4 ? 'sixes' : RANK_NAMES[r] + 's');

/** Plain-language name of a hand value, e.g. "Two pair, kings and nines". */
export function describe(value: number): string {
  const cat = categoryOf(value);
  const n = (i: number) => (value >> (16 - 4 * i)) & 15;
  switch (cat) {
    case Cat.StraightFlush: return n(0) === 12 ? 'Royal flush' : `Straight flush, ${RANK_NAMES[n(0)]} high`;
    case Cat.Quads: return `Four ${plural(n(0))}`;
    case Cat.FullHouse: return `Full house, ${plural(n(0))} full of ${plural(n(1))}`;
    case Cat.Flush: return `Flush, ${RANK_NAMES[n(0)]} high`;
    case Cat.Straight: return `Straight, ${RANK_NAMES[n(0)]} high`;
    case Cat.Trips: return `Three ${plural(n(0))}`;
    case Cat.TwoPair: return `Two pair, ${plural(n(0))} and ${plural(n(1))}`;
    case Cat.Pair: return `Pair of ${plural(n(0))}`;
    default: return `${RANKS[n(0)] === 'A' ? 'Ace' : RANK_NAMES[n(0)][0].toUpperCase() + RANK_NAMES[n(0)].slice(1)} high`;
  }
}
