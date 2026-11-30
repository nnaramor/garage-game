import { type Card } from '../engine/cards';
import { evaluate } from '../engine/evaluator';
import { makeRng } from '../engine/rng';
import { COMBOS, NUM_COMBOS, type Range } from './combos';

export type Holding = { kind: 'hand'; cards: Card[] } | { kind: 'range'; weights: Range };

export interface EquityRequest {
  players: Holding[];
  board: Card[];
  dead?: Card[];
  /** Monte Carlo trials. Ignored when the answer is computed exactly. */
  iterations?: number;
  seed?: number;
  /** Enumerate every runout when all holdings are known and at most this many runouts exist (default 100,000: flop and turn are exact, preflop is sampled). */
  exactLimit?: number;
}

export interface EquityResult {
  /** Share of the pot each player wins on average (ties split). Sums to 1. */
  equity: number[];
  win: number[];
  tie: number[];
  samples: number;
  exact: boolean;
}

const hand7 = new Uint8Array(7);

function scoreRunout(holes: Card[][], board: Card[], acc: { eq: Float64Array; win: Float64Array; tie: Float64Array }, vals: Int32Array) {
  const n = holes.length;
  for (let k = 0; k < 5; k++) hand7[k + 2] = board[k];
  let best = -1, count = 0;
  for (let p = 0; p < n; p++) {
    hand7[0] = holes[p][0];
    hand7[1] = holes[p][1];
    const v = evaluate(hand7, 7);
    vals[p] = v;
    if (v > best) { best = v; count = 1; } else if (v === best) count++;
  }
  for (let p = 0; p < n; p++) {
    if (vals[p] !== best) continue;
    acc.eq[p] += 1 / count;
    if (count === 1) acc.win[p]++; else acc.tie[p]++;
  }
}

function choose(n: number, k: number): number {
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
}

export function computeEquity(req: EquityRequest): EquityResult {
  const n = req.players.length;
  const board = req.board;
  const need = 5 - board.length;
  const acc = { eq: new Float64Array(n), win: new Float64Array(n), tie: new Float64Array(n) };
  const vals = new Int32Array(n);

  const fixed = new Set<Card>([...board, ...(req.dead ?? [])]);
  for (const h of req.players) if (h.kind === 'hand') for (const c of h.cards) {
    if (fixed.has(c)) throw new Error('Duplicate card');
    fixed.add(c);
  }

  const allKnown = req.players.every((h) => h.kind === 'hand');
  const pool: Card[] = [];
  for (let c = 0; c < 52; c++) if (!fixed.has(c)) pool.push(c);

  if (allKnown && choose(pool.length, need) <= (req.exactLimit ?? 100_000)) {
    const holes = req.players.map((h) => (h as { cards: Card[] }).cards);
    const b = [...board, 0, 0, 0, 0, 0].slice(0, 5);
    let samples = 0;
    const rec = (start: number, depth: number) => {
      if (depth === need) { scoreRunout(holes, b, acc, vals); samples++; return; }
      for (let i = start; i < pool.length; i++) {
        b[board.length + depth] = pool[i];
        rec(i + 1, depth + 1);
      }
    };
    rec(0, 0);
    return finish(acc, samples, true);
  }

  // Monte Carlo. Prepare a cumulative weight table for each range, excluding fixed cards.
  const rng = makeRng(req.seed ?? 1);
  const tables = req.players.map((h) => {
    if (h.kind === 'hand') return null;
    const idx: number[] = [];
    const cum: number[] = [];
    let total = 0;
    for (let i = 0; i < NUM_COMBOS; i++) {
      const w = h.weights[i];
      if (w <= 0) continue;
      const [a, b] = COMBOS[i];
      if (fixed.has(a) || fixed.has(b)) continue;
      total += w;
      idx.push(i);
      cum.push(total);
    }
    if (total === 0) throw new Error('A range has no possible hands');
    return { idx, cum: Float64Array.from(cum), total };
  });

  const iterations = req.iterations ?? 20000;
  const used = new Uint8Array(52);
  const holes: Card[][] = req.players.map((h) => (h.kind === 'hand' ? h.cards : [0, 0]));
  const b = [...board, 0, 0, 0, 0, 0].slice(0, 5);
  let samples = 0;
  for (let it = 0; it < iterations; it++) {
    used.fill(0);
    for (const c of fixed) used[c] = 1;
    let ok = true;
    for (let p = 0; p < n && ok; p++) {
      const t = tables[p];
      if (!t) continue;
      let tries = 0;
      while (true) {
        const x = rng.next() * t.total;
        let lo = 0, hi = t.cum.length - 1;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (t.cum[mid] > x) hi = mid; else lo = mid + 1; }
        const [c1, c2] = COMBOS[t.idx[lo]];
        if (!used[c1] && !used[c2]) {
          used[c1] = used[c2] = 1;
          holes[p] = [c1, c2];
          break;
        }
        if (++tries > 100) { ok = false; break; }
      }
    }
    if (!ok) continue;
    for (let k = board.length; k < 5; k++) {
      let c: number;
      do c = pool[rng.int(pool.length)]; while (used[c]);
      used[c] = 1;
      b[k] = c;
    }
    scoreRunout(holes, b, acc, vals);
    samples++;
  }
  return finish(acc, samples, false);
}

function finish(acc: { eq: Float64Array; win: Float64Array; tie: Float64Array }, samples: number, exact: boolean): EquityResult {
  const d = Math.max(samples, 1);
  return {
    equity: Array.from(acc.eq, (v) => v / d),
    win: Array.from(acc.win, (v) => v / d),
    tie: Array.from(acc.tie, (v) => v / d),
    samples,
    exact,
  };
}
