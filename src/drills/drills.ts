import { type Card, fullDeck } from '../engine/cards';
import { evaluate, describe } from '../engine/evaluator';
import { Hand } from '../engine/hand';
import { makeRng, shuffle, type Rng } from '../engine/rng';
import { drawOuts } from '../equity/outs';
import { CLASS_COMBOS, classLabel, COMBOS } from '../equity/combos';
import { inferRange, RANGE_GROUPS, type RangeGroup } from '../bots/inverse';
import { positionLabels, POSITION_NAMES, SOLID_OPEN } from '../bots/positions';
import { percentiles } from '../bots/preflopOrder';
import { DEFAULT_STYLE } from '../bots/style';
import { readSliders, describeOuts } from '../training/checkpoint';
import type { Profile } from '../profiles/types';
import { combosItem, combosSeed, type CombosItem } from './combos';
import { misreadWeights, rangeFilterItem, rfSeed, rfVillains, type RangeFilterItem } from './rangefilter';

export type DrillKind = 'outs' | 'nuts' | 'beats' | 'potodds' | 'range' | 'opening' | 'combos' | 'rangefilter';

export const DRILLS: { kind: DrillKind; name: string; desc: string }[] = [
  { kind: 'outs', name: 'Outs flash', desc: 'Count your outs, fast' },
  { kind: 'potodds', name: 'Pot odds flash', desc: 'Pot and bet: what equity do you need?' },
  { kind: 'nuts', name: "What's the nuts?", desc: 'The best possible hand on this board' },
  { kind: 'beats', name: 'What beats me?', desc: 'Which of these hands beat yours' },
  { kind: 'range', name: 'Range vs. board', desc: 'What your players hold on this flop' },
  { kind: 'opening', name: 'Open or fold?', desc: 'Starting hands by position' },
  { kind: 'combos', name: 'Combo count', desc: 'How many ways can they have it? Card removal' },
  { kind: 'rangefilter', name: 'Range filter', desc: 'Watch one player’s range narrow, action by action' },
];

export type DrillItem =
  | { kind: 'outs'; seed: number; hero: Card[]; board: Card[]; outs: Card[]; explain: string }
  | { kind: 'nuts'; seed: number; board: Card[]; options: string[]; answer: number; example: Card[] }
  | { kind: 'beats'; seed: number; hero: Card[]; board: Card[]; heroDesc: string; hands: { cards: Card[]; desc: string; beats: boolean }[] }
  | { kind: 'potodds'; seed: number; pot: number; bet: number; needed: number }
  | { kind: 'range'; seed: number; profileId: string; name: string; story: string; board: Card[]; groups: Record<RangeGroup, number> }
  | { kind: 'opening'; seed: number; position: string; hand: string; open: boolean; openPct: number; handPct: number }
  | CombosItem
  | RangeFilterItem;

const deal = (rng: Rng) => shuffle(fullDeck(), rng);

function outsItem(seed: number): DrillItem {
  const rng = makeRng(seed);
  for (let t = 0; t < 500; t++) {
    const d = deal(rng);
    const hero = d.slice(0, 2);
    const board = d.slice(2, 2 + (rng.next() < 0.5 ? 3 : 4));
    if (evaluate([...hero, ...board]) >= 4 << 20) continue; // already a straight or better
    const outs = drawOuts(hero, board);
    if (outs.length >= 4) return { kind: 'outs', seed, hero, board, outs, explain: describeOuts(outs) };
  }
  return outsItem(seed + 1);
}

function nutsItem(seed: number): DrillItem {
  const rng = makeRng(seed);
  const d = deal(rng);
  const board = d.slice(0, 5);
  const used = new Set(board);
  const best = new Map<string, { v: number; cards: Card[] }>();
  for (const [a, b] of COMBOS) {
    if (used.has(a) || used.has(b)) continue;
    const v = evaluate([a, b, ...board]);
    const name = describe(v);
    const have = best.get(name);
    if (!have || v > have.v) best.set(name, { v, cards: [a, b] });
  }
  const ranked = [...best.entries()].sort((x, y) => y[1].v - x[1].v);
  const nuts = ranked[0];
  const options = ranked.slice(0, 4).map(([n]) => n);
  const order = shuffle([0, 1, 2, 3].slice(0, options.length), rng);
  return { kind: 'nuts', seed, board, options: order.map((i) => options[i]), answer: order.indexOf(0), example: nuts[1].cards };
}

function beatsItem(seed: number): DrillItem {
  const rng = makeRng(seed);
  let hero: Card[] = [], board: Card[] = [], hv = 0;
  let beat: { cards: Card[]; v: number }[] = [];
  let lose: { cards: Card[]; v: number }[] = [];
  // Redeal until something beats you (if you hold the nuts there's nothing to find).
  for (let t = 0; t < 50 && !beat.length; t++) {
    const d = deal(rng);
    hero = d.slice(0, 2);
    board = d.slice(2, 7);
    hv = evaluate([...hero, ...board]);
    const rest = shuffle(d.slice(7), rng);
    beat = [];
    lose = [];
    for (let i = 0; i + 1 < rest.length; i += 2) {
      const cards = [rest[i], rest[i + 1]];
      const v = evaluate([...cards, ...board]);
      if (v > hv) beat.push({ cards, v }); else if (lose.length < 6) lose.push({ cards, v });
    }
  }
  const nBeat = Math.min(beat.length, 1 + rng.int(3));
  const picks = [...beat.slice(0, nBeat), ...lose.slice(0, 4 - nBeat)];
  const hands = shuffle(picks, rng).map((p) => ({ cards: p.cards, desc: describe(p.v), beats: p.v > hv }));
  return { kind: 'beats', seed, hero, board, heroDesc: describe(hv), hands };
}

function potOddsItem(seed: number): DrillItem {
  const rng = makeRng(seed);
  const pot = 6 + rng.int(40) * 2;
  const frac = [1 / 3, 1 / 2, 2 / 3, 3 / 4, 1, 1.5][rng.int(6)];
  const bet = Math.max(2, Math.round(pot * frac));
  // He bets into the pot; you call the bet. Needed = call / (pot + bet + call).
  return { kind: 'potodds', seed, pot, bet, needed: Math.round((1000 * bet) / (pot + 2 * bet)) / 10 };
}

/** A short hand against one of your players, and the shape of his range on the flop. */
function rangeItem(seed: number, profiles: Profile[]): DrillItem | null {
  if (!profiles.length) return null;
  const rng = makeRng(seed);
  const p = profiles[rng.int(profiles.length)];
  for (let t = 0; t < 30; t++) {
    const d = deal(rng);
    const seats: ({ playerId: string; stack: number } | null)[] = new Array(9).fill(null);
    seats[0] = { playerId: p.id, stack: 200 };
    seats[1] = { playerId: 'hero', stack: 200 };
    const h = new Hand({ sb: 1, bb: 2, seats, button: 0, deckSeed: rng.int(1e9), preset: { board: d.slice(0, 3) } });
    // Heads-up: he's on the button (small blind) and acts first before the flop.
    const raised = rng.next() < 0.6;
    h.act(raised ? { type: 'raise', to: 6 } : { type: 'call' });
    h.act(raised ? { type: 'call' } : { type: 'check' });
    h.act({ type: 'check' }); // you check the flop
    const bet = Math.round(h.pot * (rng.next() < 0.5 ? 0.5 : 0.75));
    h.act({ type: 'raise', to: bet });
    const st = p.initialState ? p.states.find((s) => s.id === p.initialState) : undefined;
    const r = inferRange(h, h.players.findIndex((x) => x.playerId === p.id), {
      profile: p, sliders: readSliders(p, st?.mods ?? {}), style: DEFAULT_STYLE, labels: positionLabels(2), dead: [...h.players.find((x) => x.playerId === 'hero')!.hole, ...h.board],
    });
    if (r.combos < 3) continue;
    const story = `${raised ? 'Raised to $6' : 'Limped'} on the button, you called from the big blind. You check the flop; ${p.name} bets $${bet} into $${h.pot - bet}.`;
    return { kind: 'range', seed, profileId: p.id, name: p.name, story, board: h.board, groups: r.groups };
  }
  return null;
}

export { SOLID_OPEN };
const OPEN_SEATS = ['UTG', 'UTG+1', 'MP', 'LJ', 'HJ', 'CO', 'BTN', 'SB'];

function openingItem(seed: number): DrillItem {
  const rng = makeRng(seed);
  const position = OPEN_SEATS[rng.int(OPEN_SEATS.length)];
  const openPct = SOLID_OPEN(position);
  const pcts = percentiles(10);
  // Mostly borderline hands: that's where the decision is.
  let cls: number;
  do cls = rng.int(169); while (rng.next() < 0.7 && Math.abs(pcts[cls] - openPct) > 0.15);
  return { kind: 'opening', seed, position, hand: classLabel(cls), open: pcts[cls] < openPct, openPct, handPct: pcts[cls] + CLASS_COMBOS[cls].length / 1326 };
}

export function makeDrill(kind: DrillKind, seed: number, profiles: Profile[] = []): DrillItem {
  switch (kind) {
    case 'outs': return outsItem(seed);
    case 'nuts': return nutsItem(seed);
    case 'beats': return beatsItem(seed);
    case 'potodds': return potOddsItem(seed);
    case 'range': return rangeItem(seed, profiles) ?? potOddsItem(seed);
    case 'opening': return openingItem(seed);
    case 'combos': return combosItem(seed);
    case 'rangefilter': return rangeFilterItem(seed, profiles) ?? potOddsItem(seed);
  }
}

export const positionName = (p: string) => POSITION_NAMES[p] ?? p;
export { RANGE_GROUPS };

// ───────────────────────── Spaced repetition ─────────────────────────

export interface QueueEntry {
  kind: DrillKind;
  seed: number;
  /** 0 = just missed; climbs each time you get it right. Leaves the queue after box 3. */
  box: number;
  /** Comes back when the drill counter reaches this. */
  due: number;
}

export interface DrillQueue {
  counter: number;
  entries: QueueEntry[];
}

const GAPS = [3, 8, 20];

/**
 * What a fresh seed should carry. Some drills pack context into the seed so a review rebuilds the identical
 * item: combos keeps its level in seed % 3; rangefilter keeps its villain in seed % (number of villains).
 */
export interface SeedContext {
  comboLevel?: number;
  profiles?: Profile[];
  /** Your answer history, to steer the range filter toward players you misread. */
  answers?: { skill: string; villainId: string; correct: boolean }[];
}

export function freshSeed(kind: DrillKind, rand: () => number, ctx: SeedContext = {}): number {
  if (kind === 'combos') return combosSeed(Math.floor(rand() * 2 ** 28), ctx.comboLevel ?? 0);
  if (kind === 'rangefilter' && ctx.profiles?.length) {
    const vs = rfVillains(ctx.profiles);
    const w = misreadWeights(vs, ctx.answers ?? []);
    let x = rand() * w.reduce((a, b) => a + b, 0);
    let idx = 0;
    while (idx < w.length - 1 && x >= w[idx]) { x -= w[idx]; idx++; }
    return rfSeed(Math.floor(rand() * 2 ** 22), idx, vs.length);
  }
  return Math.floor(rand() * 2 ** 31);
}

/** The next item: something due for review, else a fresh one. */
export function nextDrill(q: DrillQueue, kinds: DrillKind[], rand: () => number, ctx: SeedContext = {}): { kind: DrillKind; seed: number; review: boolean } {
  const due = q.entries.find((e) => kinds.includes(e.kind) && e.due <= q.counter);
  if (due) return { kind: due.kind, seed: due.seed, review: true };
  const kind = kinds[Math.floor(rand() * kinds.length)];
  return { kind, seed: freshSeed(kind, rand, ctx), review: false };
}

/** Record an answer: misses come back soon; reviews you get right come back later, then retire. */
export function recordDrill(q: DrillQueue, kind: DrillKind, seed: number, correct: boolean): DrillQueue {
  const counter = q.counter + 1;
  const existing = q.entries.find((e) => e.kind === kind && e.seed === seed);
  let entries = q.entries.filter((e) => e !== existing);
  if (!correct) entries = [...entries, { kind, seed, box: 0, due: counter + GAPS[0] }];
  else if (existing && existing.box + 1 < GAPS.length) entries = [...entries, { kind, seed, box: existing.box + 1, due: counter + GAPS[existing.box + 1] }];
  return { counter, entries: entries.slice(-60) };
}
