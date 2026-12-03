import type { Card } from '../engine/cards';
import { Hand, type Action } from '../engine/hand';
import { makeRng, type Rng } from '../engine/rng';
import { COMBOS, NUM_COMBOS, type Range } from '../equity/combos';
import { classify } from '../bots/buckets';
import { groupOf, inferRange, RANGE_GROUPS, type RangeGroup } from '../bots/inverse';
import { policy, swaggerChance } from '../bots/policy';
import { POSITION_NAMES, positionLabels } from '../bots/positions';
import { DEFAULT_STYLE } from '../bots/style';
import { makeProfile, sliders } from '../profiles/build';
import { readSliders } from '../training/checkpoint';
import type { Profile, SliderValues } from '../profiles/types';

/**
 * Range filter: one villain, one hand, one action at a time. The truth at every step is the real bot policy
 * run backwards (`inferRange`): every combo still live, weighted by the chance this villain's bot takes each
 * action it took holding that combo (7-2 swagger and bet-size noise marginalized), renormalized.
 */
export type Groups = Record<RangeGroup, number>;

export interface RfStep {
  /** "You check. Sam bets $8 into $12." */
  text: string;
  street: 'flop' | 'turn' | 'river';
  board: Card[];
  /** The range just before this action, on this step's board (what you adjust from). */
  before: Groups;
  /** The range right after it: the truth. */
  after: Groups;
  /** Effective combos left after the action. */
  combos: number;
}

export interface RfCompare { name: string; who: 'villain' | 'tight' | 'station'; final: Groups | null; moved: number | null }

export interface RangeFilterItem {
  kind: 'rangefilter';
  seed: number;
  profileId: string;
  name: string;
  position: string;
  hero: Card[];
  /** The whole board that gets dealt by the last step. */
  board: Card[];
  /** The preflop story and the villain's range after it (for the 13×13 grid). */
  preflop: string;
  preflopWeights: Range;
  /** That preflop range on the flop. */
  start: Groups;
  steps: RfStep[];
  /** Same line, three players: how far each one's range moved from the flop start to the end. */
  compare: RfCompare[];
}

/** Players compared against on the identical line. Made-up, not anyone at your table. */
export const TIGHT_PASSIVE = makeProfile({ id: 'cmp_tight', name: 'A tight-passive player', sliders: sliders([2, 2, 6, 3, 1, 3, 8, 1]) });
export const STATION = makeProfile({ id: 'cmp_station', name: 'A calling station', sliders: sliders([8, 2, 3, 9, 2, 4, 6, 3]) });

const SEATS = 6; // SB, BB, UTG, HJ, CO, BTN
const VILLAIN_SEATS = ['UTG', 'HJ', 'CO', 'BTN', 'SB'];
const HERO = 'hero';

/** Villains in a stable order, so seed % n always means the same player. */
export const rfVillains = (profiles: Profile[]) => [...profiles].sort((a, b) => a.id.localeCompare(b.id));
export const rfSeed = (base: number, idx: number, n: number) => base * Math.max(1, n) + idx;

export function startSliders(p: Profile): SliderValues {
  const st = p.initialState ? p.states.find((s) => s.id === p.initialState) : undefined;
  return readSliders(p, st?.mods ?? {});
}

/** Share of each group among live combos on a board. Combos that use a board or dead card drop out. */
export function groupsOn(w: Range, board: Card[], dead: Card[] = []): { groups: Groups; combos: number } {
  const out: Groups = { strong: 0, pair: 0, draw: 0, air: 0 };
  const gone = new Set([...board, ...dead]);
  let total = 0;
  for (let i = 0; i < NUM_COMBOS; i++) {
    if (w[i] < 1e-9) continue;
    const [a, b] = COMBOS[i];
    if (gone.has(a) || gone.has(b)) continue;
    out[groupOf(classify([a, b], board).bucket)] += w[i];
    total += w[i];
  }
  if (total > 0) for (const g of RANGE_GROUPS) out[g] /= total;
  return { groups: out, combos: total };
}

export const meanAbsError = (a: Groups, b: Groups) => RANGE_GROUPS.reduce((s, g) => s + Math.abs(a[g] - b[g]), 0) / RANGE_GROUPS.length;
const tv = (a: Groups, b: Groups) => 0.5 * RANGE_GROUPS.reduce((s, g) => s + Math.abs(a[g] - b[g]), 0);

function sample(p: Profile, v: SliderValues, h: Hand, idx: number, swag: boolean, labels: string[], rng: Rng): Action {
  const legal = h.legal();
  const d = policy(p, v, { hand: h, idx, legal, labels, bb: h.cfg.bb, style: DEFAULT_STYLE }, h.players[idx].hole, swag);
  const r = rng.next();
  if (r < d.fold) return { type: 'fold' };
  if (r < d.fold + d.aggressive && legal.canRaise) return { type: 'raise', to: d.raiseTo };
  return legal.canCheck ? { type: 'check' } : { type: 'call' };
}

/** Plays one hand: the villain's bot decides for real; you're in the big blind and check or call; everyone else folds. */
function playLine(p: Profile, rng: Rng, needBet: boolean): { hand: Hand; v: number; labels: string[] } | null {
  const labels = positionLabels(SEATS);
  const pos = VILLAIN_SEATS[rng.int(VILLAIN_SEATS.length)];
  const v = labels.indexOf(pos);
  const heroIdx = labels.indexOf('BB');
  // Seat i sits i places left of the button (seat SEATS-1), so hand index i is seat i.
  const seats = Array.from({ length: SEATS }, (_, i) => ({ playerId: i === v ? p.id : i === heroIdx ? HERO : `x${i}`, stack: 200 }));
  const h = new Hand({ sb: 1, bb: 2, seats, button: SEATS - 1, deckSeed: rng.int(2 ** 30) });
  const sl = startSliders(p);
  const swag = rng.next() < swaggerChance(sl.swagger, h.players[v].hole);
  let villainPostflop = 0;
  let villainBets = 0;
  for (let n = 0; n < 60 && !h.done; n++) {
    const i = h.toAct;
    let a: Action;
    if (i === v) {
      a = sample(p, sl, h, v, swag, labels, rng);
      if (a.type === 'fold') return null;
      if (h.street !== 'preflop') { villainPostflop++; if (a.type === 'raise') villainBets++; }
    } else if (i === heroIdx) a = h.legal().canCheck ? { type: 'check' } : { type: 'call' };
    else a = { type: 'fold' };
    h.act(a);
  }
  // Lines where the villain bets at least once teach more than check-check-check; take one when we can.
  return villainPostflop >= 2 && (!needBet || villainBets > 0) ? { hand: h, v, labels } : null;
}

const money = (n: number) => `$${n}`;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The range after each villain action, for any profile, on the identical line. */
function walk(hand: Hand, v: number, labels: string[], prof: Profile, hero: Card[]) {
  const replay = new Hand({ ...hand.cfg });
  const ctxBase = { profile: prof, sliders: startSliders(prof), style: DEFAULT_STYLE, labels };
  const states: { k: number; weights: Range; boardAt: Card[] }[] = [];
  hand.events.forEach((e, k) => {
    if (e.kind !== 'action' || replay.done) return;
    const boardAt = [...replay.board];
    replay.act(e.action);
    if (e.player !== v) return;
    // The hand up to and including this action, read by someone who sees your cards and the board then.
    const prefix = new Hand({ ...hand.cfg });
    for (const f of hand.events.slice(0, k + 1)) if (f.kind === 'action' && !prefix.done) prefix.act(f.action);
    const r = inferRange(prefix, v, { ...ctxBase, dead: [...hero, ...boardAt] });
    states.push({ k, weights: r.weights, boardAt });
  });
  return states;
}

function describeAction(hand: Hand, upto: number, v: number, name: string): string {
  // Everything since the villain last acted, in words.
  const parts: string[] = [];
  let start = 0;
  for (let k = upto - 1; k >= 0; k--) {
    const e = hand.events[k];
    if (e.kind === 'action' && e.player === v) { start = k + 1; break; }
  }
  let potBefore = 0;
  const replay = new Hand({ ...hand.cfg });
  hand.events.forEach((e, k) => { if (k < upto && e.kind === 'action' && !replay.done) replay.act(e.action); });
  potBefore = replay.pot;
  for (let k = start; k <= upto; k++) {
    const e = hand.events[k];
    if (e.kind === 'street') parts.push(`The ${e.street} comes.`);
    if (e.kind !== 'action' || e.street === 'preflop') continue;
    const who = e.player === v ? name : hand.players[e.player].playerId === HERO ? 'You' : null;
    if (!who) continue;
    const s = who === 'You' ? '' : 's';
    const a = e.action;
    if (a.type === 'raise') parts.push(e.player === v && k === upto ? `${who} bet${s} ${money(a.to)} into ${money(potBefore)}.` : `${who} bet${s} ${money(a.to)}.`);
    else if (a.type === 'call') parts.push(`${who} call${s}.`);
    else if (a.type === 'check') parts.push(`${who} check${s}.`);
  }
  return parts.join(' ');
}

/** Deterministic from the seed and the villain list (seed % n picks the villain). */
export function rangeFilterItem(seed: number, profiles: Profile[]): RangeFilterItem | null {
  const vs = rfVillains(profiles);
  if (!vs.length) return null;
  const p = vs[((seed % vs.length) + vs.length) % vs.length];
  const rng = makeRng(seed);
  for (let t = 0; t < 80; t++) {
    const line = playLine(p, rng, t < 60);
    if (!line) continue;
    const { hand, v, labels } = line;
    const heroIdx = labels.indexOf('BB');
    const hero = [...hand.players[heroIdx].hole];
    const flop = hand.board.slice(0, 3);
    const mine = walk(hand, v, labels, p, hero);
    const pre = mine.filter((s) => s.boardAt.length === 0);
    const post = mine.filter((s) => s.boardAt.length >= 3);
    if (!pre.length || post.length < 2) continue;
    const preW = pre[pre.length - 1].weights;
    const start = groupsOn(preW, flop, hero);
    if (start.combos < 5) continue;

    const steps: RfStep[] = [];
    let prevW = preW;
    for (const s of post) {
      const board = s.boardAt;
      const before = groupsOn(prevW, board, hero).groups;
      const after = groupsOn(s.weights, board, hero);
      const street = (board.length === 3 ? 'flop' : board.length === 4 ? 'turn' : 'river') as RfStep['street'];
      steps.push({ text: describeAction(hand, s.k, v, p.name), street, board, before, after: after.groups, combos: Math.round(after.combos * 10) / 10 });
      prevW = s.weights;
    }
    if (steps[steps.length - 1].combos < 1) continue;

    // Same line, different player.
    const lastBoard = steps[steps.length - 1].board;
    const compare: RfCompare[] = ([['villain', p], ['tight', TIGHT_PASSIVE], ['station', STATION]] as const).map(([who, prof]) => {
      const st = who === 'villain' ? mine : walk(hand, v, labels, prof, hero);
      const preS = st.filter((s) => s.boardAt.length === 0).pop();
      const last = st[st.length - 1];
      const a = preS ? groupsOn(preS.weights, lastBoard, hero) : null;
      const b = groupsOn(last.weights, lastBoard, hero);
      // A line this player would almost never take tells you little; say so instead of showing noise.
      if (!a || b.combos < 0.5) return { name: who === 'villain' ? p.name : prof.name, who, final: null, moved: null };
      return { name: who === 'villain' ? p.name : prof.name, who, final: b.groups, moved: tv(a.groups, b.groups) };
    });

    const pos = labels[v];
    const preEvent = hand.events.find((e) => e.kind === 'action' && e.player === v);
    const preAct = preEvent && preEvent.kind === 'action' ? preEvent.action : null;
    const preflop = `${p.name} is ${pos === 'SB' ? 'in the small blind' : `${pos === 'BTN' ? 'on the button' : `in ${POSITION_NAMES[pos]?.toLowerCase() ?? pos}`}`} and ${preAct?.type === 'raise' ? `raises to ${money(preAct.to)}` : pos === 'SB' ? 'completes' : 'limps in'}. Everyone else folds, and you ${preAct?.type === 'raise' ? 'call from the big blind' : 'check your option in the big blind'}.`;
    return { kind: 'rangefilter', seed, profileId: p.id, name: p.name, position: pos, hero, board: lastBoard, preflop: cap(preflop), preflopWeights: preW, start: start.groups, steps, compare };
  }
  return null;
}

/** Your guesses vs. the truth: per-step mean absolute error (per bucket), its average, and the worst step. */
export function scoreRangeFilter(item: RangeFilterItem, guesses: Groups[]): { perStep: number[]; avg: number; worst: number } {
  const perStep = item.steps.map((s, i) => meanAbsError(guesses[i] ?? s.before, s.after));
  const avg = perStep.reduce((a, b) => a + b, 0) / Math.max(1, perStep.length);
  const worst = perStep.reduce((w, e, i) => (e > perStep[w] ? i : w), 0);
  return { perStep, avg, worst };
}

/** Weights for picking a villain: more for the players whose moods and types you've misread lately. */
export function misreadWeights(villains: Profile[], answers: { skill: string; villainId: string; correct: boolean }[]): number[] {
  const recent = answers.filter((a) => a.skill === 'player').slice(-200);
  return villains.map((p) => 1 + 2 * recent.filter((a) => a.villainId === p.id && !a.correct).length);
}
