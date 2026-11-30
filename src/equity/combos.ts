import { type Card, RANKS, makeCard, rankOf, suitOf, parseCards } from '../engine/cards';

/** All 1326 two-card combos, as [low card, high card] by card number. */
export const COMBOS: [Card, Card][] = [];
const INDEX = new Int16Array(52 * 52).fill(-1);
for (let a = 0; a < 52; a++) {
  for (let b = a + 1; b < 52; b++) {
    INDEX[a * 52 + b] = INDEX[b * 52 + a] = COMBOS.length;
    COMBOS.push([a, b]);
  }
}
export const NUM_COMBOS = 1326;
export const comboIndex = (a: Card, b: Card): number => INDEX[a * 52 + b];

/** A range is a weight 0..1 for each of the 1326 combos. */
export type Range = Float32Array;
export const emptyRange = (): Range => new Float32Array(NUM_COMBOS);
export const fullRange = (): Range => new Float32Array(NUM_COMBOS).fill(1);

/**
 * The 13×13 starting-hand grid. Row and column 0 = ace … 12 = deuce.
 * Diagonal = pairs, above the diagonal (row < col) = suited, below = offsuit.
 */
export const GRID = 13;
export function classOf(a: Card, b: Card): number {
  const ra = rankOf(a), rb = rankOf(b);
  const hi = Math.max(ra, rb), lo = Math.min(ra, rb);
  const row = 12 - hi, col = 12 - lo;
  if (hi === lo) return row * 13 + row;
  return suitOf(a) === suitOf(b) ? row * 13 + col : col * 13 + row;
}
export function classLabel(cls: number): string {
  const row = Math.floor(cls / 13), col = cls % 13;
  const r1 = RANKS[12 - Math.min(row, col)], r2 = RANKS[12 - Math.max(row, col)];
  if (row === col) return r1 + r2;
  return r1 + r2 + (row < col ? 's' : 'o');
}
/** Combos in each class (6 for pairs, 4 suited, 12 offsuit). */
export const CLASS_COMBOS: number[][] = Array.from({ length: 169 }, () => []);
COMBOS.forEach(([a, b], i) => CLASS_COMBOS[classOf(a, b)].push(i));

/** Average weight of each grid class, for display. */
export function rangeToGrid(r: Range): Float32Array {
  const g = new Float32Array(169);
  for (let c = 0; c < 169; c++) {
    let s = 0;
    for (const i of CLASS_COMBOS[c]) s += r[i];
    g[c] = s / CLASS_COMBOS[c].length;
  }
  return g;
}

export function setClass(r: Range, cls: number, w: number) {
  for (const i of CLASS_COMBOS[cls]) r[i] = w;
}

const rankIdx = (ch: string) => {
  const r = RANKS.indexOf(ch.toUpperCase());
  if (r < 0) throw new Error(`Bad rank: ${ch}`);
  return r;
};

/** Grid class for ranks (0 = deuce … 12 = ace) and suitedness. */
function cls(hi: number, lo: number, suited: boolean): number {
  const row = 12 - hi, col = 12 - lo;
  if (hi === lo) return row * 14;
  return suited ? row * 13 + col : col * 13 + row;
}

/**
 * Parse standard range notation into a range. Comma-separated tokens, each optionally ":weight".
 *   AA  TT+  22-66   AKs  AKo  AK  ATs+  A2s-A5s  KQo+  AhKh  random
 */
export function parseRange(text: string): Range {
  const r = emptyRange();
  for (const raw of text.split(',').map((t) => t.trim()).filter(Boolean)) {
    const [tok, wStr] = raw.split(':');
    const w = wStr === undefined ? 1 : Number(wStr);
    if (!(w >= 0 && w <= 1)) throw new Error(`Bad weight in ${raw}`);
    const t = tok.trim();
    if (t.toLowerCase() === 'random' || t.toLowerCase() === 'any') { r.fill(w); continue; }
    if (/^([2-9TJQKA][cdhs]){2}$/i.test(t)) {
      const [a, b] = parseCards(t);
      r[comboIndex(a, b)] = w;
      continue;
    }
    for (const c of expandToken(t)) setClass(r, c, w);
  }
  return r;
}

function expandToken(t: string): number[] {
  const range = t.match(/^([2-9TJQKA])([2-9TJQKA])([so]?)-([2-9TJQKA])([2-9TJQKA])([so]?)$/i);
  if (range) {
    const [, a1, b1, s1, a2, b2, s2] = range;
    if (s1.toLowerCase() !== s2.toLowerCase()) throw new Error(`Mismatched range: ${t}`);
    const h1 = rankIdx(a1), l1 = rankIdx(b1), h2 = rankIdx(a2), l2 = rankIdx(b2);
    const out: number[] = [];
    if (h1 === l1 && h2 === l2) {
      for (let p = Math.min(h1, h2); p <= Math.max(h1, h2); p++) out.push(cls(p, p, false));
      return out;
    }
    if (h1 !== h2) throw new Error(`Range must keep the top card fixed: ${t}`);
    for (let k = Math.min(l1, l2); k <= Math.max(l1, l2); k++) out.push(...suits(h1, k, s1));
    return out;
  }
  const m = t.match(/^([2-9TJQKA])([2-9TJQKA])([so]?)(\+?)$/i);
  if (!m) throw new Error(`Can't read range token: ${t}`);
  const [, a, b, s, plus] = m;
  let hi = rankIdx(a), lo = rankIdx(b);
  if (lo > hi) [hi, lo] = [lo, hi];
  if (hi === lo) {
    if (s) throw new Error(`Pairs can't be suited: ${t}`);
    const out: number[] = [];
    for (let p = hi; p <= (plus ? 12 : hi); p++) out.push(cls(p, p, false));
    return out;
  }
  const out: number[] = [];
  for (let k = lo; k <= (plus ? hi - 1 : lo); k++) out.push(...suits(hi, k, s));
  return out;
}

function suits(hi: number, lo: number, s: string): number[] {
  const sl = s.toLowerCase();
  if (sl === 's') return [cls(hi, lo, true)];
  if (sl === 'o') return [cls(hi, lo, false)];
  return [cls(hi, lo, true), cls(hi, lo, false)];
}

/** Number of combos with non-zero weight (weighted), optionally excluding dead cards. */
export function comboCount(r: Range, dead: Card[] = []): number {
  const d = new Set(dead);
  let n = 0;
  COMBOS.forEach(([a, b], i) => {
    if (r[i] > 0 && !d.has(a) && !d.has(b)) n += r[i];
  });
  return n;
}

export { makeCard };
