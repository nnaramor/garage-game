import { type Card, rankOf, suitOf, RANKS, SUIT_SYMBOLS } from '../engine/cards';
import type { Action } from '../engine/hand';
import { computeEquity } from '../equity/equity';
import { hitChance, ruleOf2and4, drawOuts } from '../equity/outs';
export { drawOuts };
import { boardTexture } from '../bots/buckets';
import { inferRange, RANGE_GROUPS, type InferredRange, type RangeGroup } from '../bots/inverse';
import { currentState } from '../bots/runtime';
import { sliderValues } from '../profiles/build';
import { SLIDER_KEYS, ARCHETYPE_LABELS, type Archetype, type Profile, type SliderValues } from '../profiles/types';
import type { GameController } from '../game/controller';
import { TOLERANCE, type Skill } from './skills';

export interface CheckpointTruth {
  handId: string;
  street: 'flop' | 'turn' | 'river';
  villainIdx: number;
  villainId: string;
  villainName: string;
  villainGender?: import('../profiles/pronouns').Gender;
  pot: number;
  toCall: number;
  /** Equity needed to call, in percent; null when there's nothing to call. */
  needed: number | null;
  /** Cards that complete a straight or better for you (what you can count without seeing his hand). */
  drawOuts: Card[];
  cardsToCome: 0 | 1 | 2;
  /** Your equity in percent against everyone's likely hands (profile ranges), split pots counted. */
  equityRange: number;
  range: InferredRange;
  /** What the player question asks about. */
  /** He bet or raised on this street (so his bet size carries information). */
  villainBet: boolean;
  playerAsk: 'state' | 'archetype' | null;
  playerOptions: { id: string; name: string }[];
  playerTruth: string | null;
  playerTruthName: string | null;
  tags: string[];
  heroCards: Card[];
  board: Card[];
}

const clamp = (v: number) => Math.max(1, Math.min(10, v));

/** The sliders you'd read him with: your profile values plus the state he's really in. */
export function readSliders(p: Profile, stateMods: Partial<SliderValues>): SliderValues {
  const v = sliderValues(p.sliders);
  for (const k of SLIDER_KEYS) v[k] = clamp(v[k] + (stateMods[k] ?? 0));
  return v;
}

/** Group outs for coaching: "the 9 hearts", "4 nines". */
export function describeOuts(outs: Card[]): string {
  if (!outs.length) return 'no clean outs';
  const bySuit = [0, 0, 0, 0];
  for (const c of outs) bySuit[suitOf(c)]++;
  const flushSuit = bySuit.findIndex((n) => n >= 7);
  const parts: string[] = [];
  let rest = outs;
  if (flushSuit >= 0) {
    const n = bySuit[flushSuit];
    parts.push(`${n} ${['clubs', 'diamonds', 'hearts', 'spades'][flushSuit]} for the flush`);
    rest = outs.filter((c) => suitOf(c) !== flushSuit);
  }
  const byRank = new Map<number, number>();
  for (const c of rest) byRank.set(rankOf(c), (byRank.get(rankOf(c)) ?? 0) + 1);
  for (const [r, n] of byRank) parts.push(`${n === 1 ? 'one' : n} ${RANKS[r] === 'T' ? '10' : RANKS[r]}${n === 1 ? '' : 's'}${flushSuit >= 0 ? ' (not counting the flush card)' : ''}`);
  return parts.join(' and ');
}

/** Choose the opponent the checkpoint is about. */
function pickVillain(game: GameController): number {
  const h = game.hand!;
  const hero = game.heroIdx;
  const isBot = (i: number) => i !== hero && !h.players[i].folded;
  // Last aggressor this hand who's still in.
  for (let k = h.events.length - 1; k >= 0; k--) {
    const e = h.events[k];
    if (e.kind === 'action' && e.action.type === 'raise' && isBot(e.player)) return e.player;
  }
  // Otherwise the next live opponent after you.
  for (let k = 1; k < h.players.length; k++) {
    const i = (hero + k) % h.players.length;
    if (isBot(i)) return i;
  }
  return -1;
}

export function buildCheckpoint(game: GameController, handId: string): { truth: CheckpointTruth; eligible: Skill[] } | null {
  const h = game.hand;
  if (!h || h.done || !game.isHeroTurn() || h.street === 'preflop') return null;
  const v = pickVillain(game);
  if (v < 0) return null;
  const heroIdx = game.heroIdx;
  const heroCards = h.players[heroIdx].hole;
  const board = [...h.board];
  const legal = h.legal();
  const pot = h.pot;
  const toCall = legal.canCheck ? 0 : legal.callAmount;
  const villainId = h.players[v].playerId;

  // Everyone's ranges as you could read them.
  const ranges = new Map<number, InferredRange>();
  for (const i of h.live) {
    if (i === heroIdx) continue;
    const pid = h.players[i].playerId;
    const prof = game.profiles.get(pid)!;
    const rt = game.runtimes.get(pid)!;
    const st = currentState(rt, prof);
    ranges.set(i, inferRange(h, i, {
      profile: prof, sliders: readSliders(prof, st?.mods ?? {}), style: game.style, labels: game.labels,
      dead: [...heroCards, ...board], spotExtras: game.spotExtras(i),
      // A peek this player caught changes how it played from then on.
      extrasAt: (k) => { const x = game.spotExtrasAt(i, k); return { peek: x.peek, noLook: x.noLook }; },
    }));
  }
  const eq = computeEquity({
    players: [{ kind: 'hand', cards: heroCards }, ...[...ranges.values()].map((r) => ({ kind: 'range' as const, weights: r.weights }))],
    board, iterations: 6000, seed: 99,
  });

  const prof = game.profiles.get(villainId)!;
  const rt = game.runtimes.get(villainId)!;
  let playerAsk: CheckpointTruth['playerAsk'] = null;
  let playerOptions: { id: string; name: string }[] = [];
  let playerTruth: string | null = null;
  let playerTruthName: string | null = null;
  if (prof.states.length > 1) {
    playerAsk = 'state';
    playerOptions = prof.states.map((s) => ({ id: s.id, name: s.name }));
    playerTruth = rt.stateId;
    playerTruthName = currentState(rt, prof)?.name ?? null;
  } else if (prof.neighbor || prof.archetype !== 'unknown') {
    playerAsk = 'archetype';
    playerOptions = (['rock', 'TAG', 'station', 'maniac'] as Archetype[]).map((a) => ({ id: a, name: ARCHETYPE_LABELS[a] }));
    playerTruth = prof.neighbor ? prof.hiddenArchetype ?? null : prof.archetype;
    playerTruthName = playerTruth ? ARCHETYPE_LABELS[playerTruth as Archetype] : null;
  }

  const cardsToCome = (h.street === 'flop' ? 2 : h.street === 'turn' ? 1 : 0) as 0 | 1 | 2;
  const outs = cardsToCome ? drawOuts(heroCards, board) : [];
  const tex = boardTexture(board);
  const tags = [
    tex.maxSuit === 2 ? 'two-tone' : tex.maxSuit >= 3 ? 'flush-board' : 'rainbow',
    tex.paired ? 'paired' : '',
    outs.length >= 8 ? 'big-draw' : outs.length ? 'draw' : '',
  ].filter(Boolean);

  const truth: CheckpointTruth = {
    handId, street: h.street as CheckpointTruth['street'], villainIdx: v, villainId, villainName: game.nameOf(villainId), villainGender: game.profiles.get(villainId)?.gender,
    villainBet: h.lastAggressor === v,
    pot, toCall, needed: toCall ? Math.round((toCall / (pot + toCall)) * 1000) / 10 : null,
    drawOuts: outs, cardsToCome, equityRange: Math.round(eq.equity[0] * 1000) / 10, range: ranges.get(v)!,
    playerAsk, playerOptions, playerTruth, playerTruthName, tags, heroCards, board,
  };

  const eligible: Skill[] = ['equity', 'range'];
  if (outs.length >= 2) eligible.push('outs');
  if (toCall > 0) eligible.push('potodds');
  if (playerAsk && playerTruth) eligible.push('player');
  return { truth, eligible };
}

export type RangeAnswer = Record<RangeGroup, number>;

export interface Grade {
  skill: Skill;
  correct: boolean;
  error: number | null;
  /** The correct value, for display. */
  truthText: string;
  answerText: string;
}

const totalVariation = (a: Record<RangeGroup, number>, b: Record<RangeGroup, number>) =>
  0.5 * RANGE_GROUPS.reduce((s, g) => s + Math.abs(a[g] - b[g]), 0);

export function normalizeRange(ans: RangeAnswer): Record<RangeGroup, number> {
  const total = RANGE_GROUPS.reduce((s, g) => s + ans[g], 0);
  const out = { strong: 0, pair: 0, draw: 0, air: 0 };
  if (!total) return out;
  for (const g of RANGE_GROUPS) out[g] = ans[g] / total;
  return out;
}

export function grade(skill: Skill, answer: unknown, t: CheckpointTruth, level: number): Grade {
  const tol = TOLERANCE[skill]?.[level] ?? 0;
  switch (skill) {
    case 'outs': {
      const a = answer as number;
      const truth = t.drawOuts.length;
      return { skill, correct: Math.abs(a - truth) <= tol, error: a - truth, truthText: `${truth}`, answerText: `${a}` };
    }
    case 'potodds': {
      const a = answer as number;
      const truth = t.needed ?? 0;
      return { skill, correct: Math.abs(a - truth) <= tol, error: a - truth, truthText: `${Math.round(truth)}%`, answerText: `${a}%` };
    }
    case 'equity': {
      const a = answer as number;
      return { skill, correct: Math.abs(a - t.equityRange) <= tol, error: a - t.equityRange, truthText: `${Math.round(t.equityRange)}%`, answerText: `${a}%` };
    }
    case 'range': {
      const mine = normalizeRange(answer as RangeAnswer);
      const empty = RANGE_GROUPS.every((g) => mine[g] === 0);
      const tv = empty ? 1 : totalVariation(mine, t.range.groups);
      return { skill, correct: tv <= tol, error: Math.round(tv * 100) / 100, truthText: 'see bars', answerText: 'see bars' };
    }
    case 'player': {
      const a = answer as string;
      const name = t.playerOptions.find((o) => o.id === a)?.name ?? a;
      return { skill, correct: a === t.playerTruth, error: null, truthText: t.playerTruthName ?? '?', answerText: name };
    }
    default:
      return { skill, correct: false, error: null, truthText: '', answerText: '' };
  }
}

export interface Verdict {
  /** null when the spot isn't graded (checking, or raising as a bluff). */
  correct: boolean | null;
  text: string;
}

/** Was your action right against his range? Only spots facing a bet are graded. */
export function judgeDecision(t: CheckpointTruth, action: Action): Verdict {
  if (t.needed === null) {
    if (action.type === 'raise') return { correct: null, text: t.equityRange >= 55 ? `Betting with ${Math.round(t.equityRange)}% equity: good for value.` : `Betting with ${Math.round(t.equityRange)}%: a bluff or a semi-bluff. It depends on getting a fold.` };
    return { correct: null, text: 'Checking is free here.' };
  }
  const eq = t.equityRange;
  const implied = t.cardsToCome > 0 && t.drawOuts.length >= 4 ? 4 : 0;
  const need = t.needed;
  const callOk = eq + implied >= need;
  const close = Math.abs(eq + implied - need) <= 3;
  const rounded = (x: number) => Math.round(x);
  if (action.type === 'raise') {
    return eq >= 50
      ? { correct: true, text: `Raising with ${rounded(eq)}% against that range is a value raise. Good.` }
      : { correct: null, text: `Raising with ${rounded(eq)}% is a bluff. It works only if you get enough folds.` };
  }
  if (action.type === 'fold') {
    if (close) return { correct: true, text: `Close: ${rounded(eq)}% against the ${rounded(need)}% you need. Folding is fine.` };
    return callOk
      ? { correct: false, text: `Folding gave up a profitable call: ${rounded(eq)}% against the ${rounded(need)}% you need${implied ? ', plus a bit for what you win when you hit' : ''}.` }
      : { correct: true, text: `Folding was right: ${rounded(eq)}% is less than the ${rounded(need)}% you need.` };
  }
  if (close) return { correct: true, text: `Close: ${rounded(eq)}% against the ${rounded(need)}% you need. Calling is fine.` };
  return callOk
    ? { correct: true, text: `Calling was right: ${rounded(eq)}% beats the ${rounded(need)}% you need${implied && eq < need ? ', once you count what you win when you hit' : ''}.` }
    : { correct: false, text: `Calling loses money here: ${rounded(eq)}% is less than the ${rounded(need)}% you need. Folding was better.` };
}

/** Exact hit chance and the rule-of-2-and-4 estimate, in percent. */
export function outsMath(t: CheckpointTruth) {
  const n = t.drawOuts.length;
  const unseen = 52 - 2 - t.board.length;
  const toCome = (t.cardsToCome || 1) as 1 | 2;
  return { n, exact: Math.round(hitChance(n, unseen, toCome) * 1000) / 10, rule: ruleOf2and4(n, toCome), toCome };
}

export const cardList = (cs: Card[]) => cs.map((c) => RANKS[rankOf(c)] + SUIT_SYMBOLS[suitOf(c)]).join(' ');
