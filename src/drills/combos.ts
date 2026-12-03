import { type Card, RANKS, SUIT_SYMBOLS, fullDeck, makeCard, rankOf, suitOf } from '../engine/cards';
import { makeRng, shuffle } from '../engine/rng';
import { COMBOS } from '../equity/combos';

/**
 * Combo counting with card removal. A holding is a set of two-card combos (a pair like 99, an unpaired
 * hand like AK / KQs / JTo, a pair range like 77–99, or a flush draw like A♥ plus another heart). The truth is
 * always an enumeration over all 1,326 combos, skipping any that use a card you can see.
 */
export type HoldingSpec =
  | { kind: 'pair'; r: number }
  | { kind: 'unpaired'; hi: number; lo: number; suited?: 's' | 'o' }
  | { kind: 'pairRange'; lo: number; hi: number }
  | { kind: 'flushDraw'; suit: number };

export interface Holding { label: string; spec: HoldingSpec; count: number; why: string; category: string }

const R = (r: number) => RANKS[r];
const NUM = ['no', 'one', 'two', 'three', 'four'];
const ONE = ['deuce', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
const MANY = ['deuces', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings', 'aces'];
const rankName = (r: number, n: number) => (n === 1 ? ONE[r] : MANY[r]);

export function matches(spec: HoldingSpec, a: Card, b: Card): boolean {
  const ra = rankOf(a), rb = rankOf(b);
  switch (spec.kind) {
    case 'pair': return ra === spec.r && rb === spec.r;
    case 'pairRange': return ra === rb && ra >= spec.lo && ra <= spec.hi;
    case 'unpaired': {
      if (!((ra === spec.hi && rb === spec.lo) || (ra === spec.lo && rb === spec.hi))) return false;
      if (spec.suited === 's') return suitOf(a) === suitOf(b);
      if (spec.suited === 'o') return suitOf(a) !== suitOf(b);
      return true;
    }
    case 'flushDraw': {
      const ace = makeCard(12, spec.suit);
      return (a === ace && suitOf(b) === spec.suit) || (b === ace && suitOf(a) === spec.suit);
    }
  }
}

/** Exact number of combos of this holding that don't use a dead card. */
export function countCombos(spec: HoldingSpec, dead: Card[]): number {
  const d = new Set(dead);
  let n = 0;
  for (const [a, b] of COMBOS) if (!d.has(a) && !d.has(b) && matches(spec, a, b)) n++;
  return n;
}

export function labelOf(spec: HoldingSpec): string {
  switch (spec.kind) {
    case 'pair': return R(spec.r) + R(spec.r);
    case 'pairRange': return `${R(spec.lo)}${R(spec.lo)}–${R(spec.hi)}${R(spec.hi)}`;
    case 'unpaired': return R(spec.hi) + R(spec.lo) + (spec.suited ?? '');
    case 'flushDraw': return `A${SUIT_SYMBOLS[spec.suit]} + another ${SUIT_SYMBOLS[spec.suit]}`;
  }
}

const choose2 = (n: number) => (n * (n - 1)) / 2;

/** Where the missing cards of a rank are: "one 9 on the board", "one on the board and one in your hand". */
function goneText(r: number, board: Card[], hero: Card[]): string {
  const b = board.filter((c) => rankOf(c) === r).length;
  const h = hero.filter((c) => rankOf(c) === r).length;
  const n = (k: number) => `${NUM[k]} ${rankName(r, k)}`;
  if (b && h) return `${n(b)} on the board and ${NUM[h]} in your hand`;
  if (b) return `${n(b)} on the board`;
  if (h) return `${n(h)} in your hand`;
  return `no ${MANY[r]} gone`;
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The one-line reason: what's gone, and the arithmetic. */
export function explain(spec: HoldingSpec, board: Card[], hero: Card[] = []): string {
  const dead = [...board, ...hero];
  const live = (r: number) => 4 - dead.filter((c) => rankOf(c) === r).length;
  const label = labelOf(spec);
  const combos = (n: number) => `${n} combo${n === 1 ? '' : 's'}`;
  switch (spec.kind) {
    case 'pair':
      return `${cap(goneText(spec.r, board, hero))} → ${live(spec.r)} left → ${combos(choose2(live(spec.r)))} of ${label}.`;
    case 'pairRange': {
      const parts: string[] = [];
      let t = 0;
      for (let r = spec.lo; r <= spec.hi; r++) { const n = choose2(live(r)); parts.push(`${R(r)}${R(r)} ${n}`); t += n; }
      return `${parts.join(' + ')} = ${t} (each pair is 6 when none are gone).`;
    }
    case 'unpaired': {
      const a = live(spec.hi), b = live(spec.lo);
      const total = a * b;
      let suited = 0;
      for (let s = 0; s < 4; s++) if (!dead.includes(makeCard(spec.hi, s)) && !dead.includes(makeCard(spec.lo, s))) suited++;
      if (spec.suited === 's') return `${cap(NUM[suited])} suit${suited === 1 ? '' : 's'} with both the ${ONE[spec.hi]} and the ${ONE[spec.lo]} still live → ${combos(suited)} of ${label}.`;
      const base = `${a} ${rankName(spec.hi, a)} × ${b} ${rankName(spec.lo, b)}`;
      if (spec.suited === 'o') return `${base} = ${total}, minus ${suited} suited → ${combos(total - suited)} of ${label}.`;
      return `${base} = ${combos(total)} of ${label}.`;
    }
    case 'flushDraw': {
      const sym = SUIT_SYMBOLS[spec.suit];
      const ace = makeCard(12, spec.suit);
      if (dead.includes(ace)) return `The A${sym} is gone → 0 combos.`;
      const others = 12 - dead.filter((c) => suitOf(c) === spec.suit && c !== ace).length;
      return `13 ${sym} minus the ace and the ${12 - others} you can see → ${combos(others)}.`;
    }
  }
}

export function holding(spec: HoldingSpec, board: Card[], hero: Card[], category: string): Holding {
  return { label: labelOf(spec), spec, count: countCombos(spec, [...board, ...hero]), why: explain(spec, board, hero), category };
}

export type CombosPrompt = 'rank' | 'count';

export interface CombosItem {
  kind: 'combos';
  seed: number;
  /** 0: flop only. 1: your hole cards come out too. 2: hand classes and ranges. */
  level: number;
  board: Card[];
  /** Your cards (level 1 and up); they're dead too. */
  hero: Card[];
  prompt: CombosPrompt;
  /** Rank: three holdings, all different counts. Count: one. */
  hands: Holding[];
}

/** Level is carried in the seed (seed % 3) so a review rebuilds exactly the same question. */
export const combosLevelOf = (seed: number) => ((seed % 3) + 3) % 3;
export const combosSeed = (base: number, level: number) => base * 3 + Math.max(0, Math.min(2, level));

function candidates(board: Card[], hero: Card[], level: number, pick: (n: number) => number): Holding[] {
  const ranks = [...new Set(board.map(rankOf))].sort((a, b) => b - a);
  const top = ranks[0];
  const out: Holding[] = [];
  const add = (spec: HoldingSpec, cat: string) => {
    const h = holding(spec, board, hero, cat);
    if (!out.some((x) => x.label === h.label)) out.push(h);
  };
  // A set: a pocket pair matching a board card.
  add({ kind: 'pair', r: ranks[pick(ranks.length)] }, 'set');
  // Top pair with a kicker that isn't on the board.
  const kickers = [12, 11, 10, 9].filter((k) => k !== top && !ranks.includes(k));
  if (kickers.length) {
    const k = kickers[pick(kickers.length)];
    add({ kind: 'unpaired', hi: Math.max(top, k), lo: Math.min(top, k) }, 'top pair');
  }
  // Two pair with the top two board ranks.
  if (ranks.length >= 2) add({ kind: 'unpaired', hi: ranks[0], lo: ranks[1] }, 'two pair');
  // An overpair.
  if (top < 12) add({ kind: 'pair', r: top + 1 + pick(12 - top) }, 'overpair');
  // A nut flush draw, when two of a suit are out (or three on a turn).
  const bySuit = [0, 1, 2, 3].map((s) => board.filter((c) => suitOf(c) === s).length);
  const fs = bySuit.findIndex((n) => n === 2);
  if (fs >= 0 && !board.includes(makeCard(12, fs))) add({ kind: 'flushDraw', suit: fs }, 'flush draw');
  if (level >= 2) {
    // Hand classes: all of AK, just KQs, just JTo, a run of pairs.
    const hi = 12 - pick(3), lo = hi - 1 - pick(3);
    add({ kind: 'unpaired', hi, lo, suited: 's' }, 'suited class');
    add({ kind: 'unpaired', hi: 12, lo: 11 }, 'class');
    const h2 = 11 - pick(4), l2 = h2 - 1 - pick(3);
    add({ kind: 'unpaired', hi: h2, lo: l2, suited: 'o' }, 'offsuit class');
    const b = 3 + pick(5);
    add({ kind: 'pairRange', lo: b, hi: b + 2 }, 'pair range');
  }
  return out;
}

/** Deterministic from the seed (which also carries the level). */
export function combosItem(seed: number): CombosItem {
  const level = combosLevelOf(seed);
  const rng = makeRng(seed);
  const pick = (n: number) => rng.int(n);
  for (let t = 0; t < 200; t++) {
    const d = shuffle(fullDeck(), rng);
    const street = level === 0 || rng.next() < 0.7 ? 3 : 4;
    const board = d.slice(0, street);
    const hero = level >= 1 ? d.slice(5, 7) : [];
    const cands = candidates(board, hero, level, pick).filter((h) => h.count > 0);
    const r = rng.next();
    const prompt: CombosPrompt = level === 0 ? 'rank' : level === 1 ? (r < 0.5 ? 'rank' : 'count') : r < 0.25 ? 'rank' : 'count';
    if (prompt === 'count') {
      // At level 2, prefer the classes; otherwise anything.
      const pool = level >= 2 ? cands.filter((h) => /class|range/.test(h.category)) : cands;
      if (!pool.length) continue;
      return { kind: 'combos', seed, level, board, hero, prompt, hands: [pool[pick(pool.length)]] };
    }
    // Three holdings from different categories with different counts.
    const order = shuffle(cands.map((_, i) => i), rng);
    const chosen: Holding[] = [];
    for (const i of order) {
      const h = cands[i];
      if (chosen.some((x) => x.count === h.count || x.category === h.category)) continue;
      chosen.push(h);
      if (chosen.length === 3) break;
    }
    if (chosen.length === 3) return { kind: 'combos', seed, level, board, hero, prompt, hands: chosen };
  }
  throw new Error(`No combos question for seed ${seed}`);
}

/** Correct order for a rank question: indexes into hands, most combos first. */
export const rankOrder = (hands: Holding[]) => hands.map((_, i) => i).sort((a, b) => hands[b].count - hands[a].count);
