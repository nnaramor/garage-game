import { type Card, isSevenDeuce } from '../engine/cards';
import type { Hand, Legal } from '../engine/hand';
import { classOf, classLabel, parseRange, comboIndex, type Range } from '../equity/combos';
import type { Bucket, Profile, Quirk, SliderValues } from '../profiles/types';
import { classify, perceivedBucket, boardTexture, type Classified } from './buckets';
import { OPEN_FACTOR } from './positions';
import { percentiles } from './preflopOrder';
import { DEFAULT_STYLE, pickOpenSize, type TableStyle } from './style';

/** A bot's decision as probabilities, so it can be both sampled and inverted into a range. */
export interface Dist {
  fold: number;
  /** Check or call. */
  passive: number;
  /** Bet or raise to `raiseTo`. */
  aggressive: number;
  raiseTo: number;
  /** Short explanation, for debugging and Open mode. */
  note: string;
  bucket?: Bucket;
}

export interface Spot {
  hand: Hand;
  idx: number;
  legal: Legal;
  labels: string[];
  bb: number;
  style?: TableStyle;
  /** What this bot has figured out about you this session. */
  reads?: { drawChaser?: boolean };
  /** Your index in the hand, so reads apply only when you're in it. */
  heroIdx?: number;
  /** A freezeout: short stacks play all-in or fold. */
  tournament?: boolean;
  /** This bot saw you peek at your cards after a scary card, and what it took that to mean. */
  peek?: import('./peek').PeekRead;
  /** You said you haven't looked at your cards: how much this bot believes it, 0–1 (believers play you as any two cards). */
  noLook?: number;
  /** This bot is playing the hand blind: it hasn't looked at its own cards, so its cards don't enter its decisions. */
  blind?: boolean;
}

/** How much this bot believes you haven't looked, if you're still in the hand. */
function noLookCredence(spot: Spot): number {
  const hi = spot.heroIdx;
  if (!spot.noLook || hi === undefined || !spot.hand.players[hi] || spot.hand.players[hi].folded) return 0;
  return spot.noLook;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const unit = (v: number) => (v - 1) / 9; // 1..10 → 0..1
const centered = (v: number) => (v - 5.5) / 4.5; // 1..10 → -1..1
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Deterministic noise in [0,1) from the hole cards, so low-skill sizing is erratic but reproducible. */
const noise = (hole: Card[], salt: number) => (((hole[0] * 53 + hole[1]) * 2654435761 + salt * 97) >>> 0) / 4294967296;

function normalize(d: Dist, legal: Legal): Dist {
  let { fold, passive, aggressive } = d;
  if (!legal.canRaise) { passive += aggressive; aggressive = 0; }
  if (legal.canCheck) { passive += fold; fold = 0; } // never fold when checking is free
  const s = fold + passive + aggressive || 1;
  return { ...d, fold: fold / s, passive: passive / s, aggressive: aggressive / s };
}

function softmax(logits: number[]): number[] {
  const m = Math.max(...logits);
  const e = logits.map((l) => Math.exp(l - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / s);
}

function clampRaise(to: number, legal: Legal): number {
  let t = Math.round(to);
  t = Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, t));
  // If the raise uses most of the stack, just go all-in.
  if (t >= legal.maxRaiseTo * 0.7) t = legal.maxRaiseTo;
  return t;
}

// ───────────────────────── Preflop ─────────────────────────

interface PreflopHistory {
  raises: number;
  limpers: number;
}

function preflopHistory(h: Hand): PreflopHistory {
  let raises = 0, limpers = 0;
  for (const e of h.events) {
    if (e.kind !== 'action' || e.street !== 'preflop') continue;
    if (e.action.type === 'raise') raises++;
    else if (e.action.type === 'call' && raises === 0) limpers++;
  }
  return { raises, limpers };
}

/** Below this many big blinds (the smaller of your stack and the biggest one that can call), it's all-in or fold. */
export const SHORT_STACK_BB = 12;

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/**
 * How short-handed the table is: 0 with six or more players dealt in, 1 heads-up. Fewer opponents means
 * every hand is relatively stronger, so everyone should play more hands and fold made hands less.
 * Skilled players adjust fully; others about two-thirds as much.
 */
function shortHanded(spot: Spot, v: SliderValues): number {
  const n = spot.hand.players.length;
  return clamp01((6 - n) / 4) * (0.65 + 0.35 * unit(v.skill));
}

/**
 * Short-stack tournament play, before the flop: shove or fold first in; call a shove (or re-shove) or fold
 * when facing one. How wide depends on stack depth, seat and price, then on the sliders: looser and more
 * aggressive players shove wider, sticky players call wider, skilled players weigh the price.
 * Probabilities are smooth (no hard cutoffs) so reading a range backwards never rules a hand out completely.
 */
function shortStack(v: SliderValues, spot: Spot, hole: Card[], swagger: boolean): Dist | null {
  const { hand, idx, legal, bb } = spot;
  const me = hand.players[idx];
  const mine = me.stack + me.committed;
  const biggestOther = Math.max(0, ...hand.players.map((p, i) => (i !== idx && !p.folded ? p.stack + p.committed : 0)));
  const effBB = Math.min(mine, biggestOther) / bb;
  if (effBB > SHORT_STACK_BB) return null;
  const skillW = unit(v.skill);
  const q = swagger ? 0 : percentiles(v.skill)[classOf(hole[0], hole[1])];
  const temp = 0.02 + 0.05 * (1 - skillW); // low skill: fuzzier edges
  const hist = preflopHistory(hand);
  const allIn = legal.maxRaiseTo;

  if (hist.raises === 0) {
    // First in (limpers or not): shove range widens as the stack shrinks, and in late seats.
    const label = seatLabel(spot);
    const seat = label === 'SB' ? 1.6 : OPEN_FACTOR[label] ?? 1;
    const depth = clamp01(0.06 + (SHORT_STACK_BB - effBB) * 0.03);
    const width = Math.min(0.75, depth * (1 + (seat - 1) * (0.4 + 0.6 * skillW)) * (0.64 + 0.04 * v.loose) * (0.8 + 0.04 * v.aggro) * (hist.limpers ? 0.85 : 1));
    const pShove = sigmoid((width - q) / temp);
    // Passive players sometimes limp a hand just outside their shoving range instead of folding it.
    const pLimp = (1 - pShove) * (1 - unit(v.aggro)) * 0.4 * sigmoid((width * 1.6 - q) / temp);
    return { fold: 1 - pShove - pLimp, passive: pLimp, aggressive: pShove, raiseTo: allIn, note: `short (${effBB.toFixed(0)} bb): shoves top ${(width * 100).toFixed(0)}%` };
  }

  // Facing a raise or a shove: call (or re-shove) when the price and the hand are right; no small raises.
  const need = legal.callAmount / (hand.pot + legal.callAmount);
  const sticky = 0.7 + 0.06 * v.sticky;
  const byPrice = 0.04 + 0.35 * clamp01((0.5 - need) / 0.3);
  const width = Math.min(0.7, (skillW * byPrice + (1 - skillW) * 0.14) * sticky);
  const pIn = sigmoid((width - q) / temp);
  const pReshove = legal.canRaise && allIn > hand.currentBet ? pIn * sigmoid((width * 0.35 - q) / temp) : 0;
  return { fold: 1 - pIn, passive: pIn - pReshove, aggressive: pReshove, raiseTo: allIn, note: `short (${effBB.toFixed(0)} bb): calls top ${(width * 100).toFixed(0)}% for ${(need * 100).toFixed(0)}%` };
}

/**
 * A seat's position label for preflop play. The last straddler plays as the big blind: money already in, and
 * the last to act before the flop.
 */
function seatLabel(spot: Spot): string {
  const h = spot.hand;
  if (h.straddles && h.events.some((e) => e.kind === 'post' && e.blind === 'straddle' && e.player === spot.idx && e.amount === h.bigPost)) return 'BB';
  return spot.labels[spot.idx];
}

function preflop(v: SliderValues, spot: Spot, hole: Card[], swagger: boolean): Dist {
  if (spot.tournament) {
    const s = shortStack(v, spot, hole, swagger);
    if (s) return s;
  }
  const { hand, idx, legal, bb } = spot;
  const me = hand.players[idx];
  const label = seatLabel(spot);
  const skillW = unit(v.skill);
  const pct = percentiles(v.skill)[classOf(hole[0], hole[1])];
  const q = swagger ? 0 : pct; // swaggering with 7-2: play it like a real hand
  const style = spot.style ?? DEFAULT_STYLE;
  const vpip = Math.min(0.85, lerp(0.08, 0.6, unit(v.loose)) * style.participation);
  const posF = 1 + (OPEN_FACTOR[label] - 1) * (0.3 + 0.7 * skillW);
  const hist = preflopHistory(hand);
  const aggroW = unit(v.aggro);
  const effStack = me.stack + me.committed;
  const widen = 1 + 1.6 * shortHanded(spot, v); // heads-up: two to two and a half times as many hands

  if (hist.raises === 0) {
    const play = Math.min(0.92, vpip * posF * widen);
    if (q > play) return { fold: 1, passive: 0, aggressive: 0, raiseTo: 0, note: `outside ${(play * 100).toFixed(0)}% range` };
    // Passive players limp; aggressive players raise. The best hands raise even at a limpy table.
    const strengthBoost = 1 - q / Math.max(play, 0.01);
    const pRaise = clamp01(style.raiseFirstIn * lerp(0.1, 0.95, aggroW) + 0.5 * strengthBoost ** 4 - (hist.limpers > 0 ? 0.05 : 0));
    // Skilled players stick to the usual size; others pick more erratically from what the table does.
    const u = skillW >= 0.5 ? 0.3 + 0.2 * noise(hole, 1) : noise(hole, 1);
    const openBB = pickOpenSize(style, u) + style.perLimper * hist.limpers + (v.aggro >= 8 ? 1 : 0);
    const raiseTo = clampRaise(openBB * bb, legal);
    return { fold: 0, passive: 1 - pRaise, aggressive: pRaise, raiseTo, note: swagger ? '7-2 swagger' : `in ${(play * 100).toFixed(0)}% range` };
  }

  const raiseBB = hand.currentBet / bb;
  if (hist.raises === 1) {
    let cont = vpip * posF * (0.45 + 0.05 * v.sticky);
    if (raiseBB > 4) cont *= Math.pow(4 / raiseBB, 0.3 + skillW); // skilled players respect big raises
    else if (raiseBB <= 3) cont *= style.cheapCallBoost; // a small raise gets called a lot
    if (label === 'BB') cont *= 1.4;
    // You raised and say you haven't looked: a believer treats it as any two cards.
    const blindRaise = hand.lastAggressor === spot.heroIdx ? noLookCredence(spot) : 0;
    cont = Math.min(0.85, cont * widen * (1 + 0.8 * blindRaise));
    const threeBet = cont * (0.1 + 0.04 * v.aggro) * style.threeBet * (1 + blindRaise);
    const raiseTo = clampRaise(hand.currentBet * (skillW > 0.5 ? style.threeBetSize : style.threeBetSize - 0.3 + noise(hole, 2) * 0.8), legal);
    const label2 = `${(cont * 100).toFixed(0)}% calling range`;
    if (q <= threeBet) return { fold: 0, passive: 0.15, aggressive: 0.85, raiseTo, note: '3-bet for value' };
    // Bluff 3-bets: skilled, aggressive players with suited wheel aces.
    const cls = classOf(hole[0], hole[1]);
    const wheelAce = ['A5s', 'A4s', 'A3s', 'A2s'].includes(classLabel(cls));
    if (wheelAce && v.skill >= 6) {
      const b = (v.bluff / 10) * 0.5 * style.threeBet;
      return { fold: q <= cont ? 0 : 1 - b, passive: q <= cont ? 1 - b : 0, aggressive: b, raiseTo, note: 'bluff 3-bet candidate' };
    }
    if (q <= cont) return { fold: 0, passive: 1, aggressive: 0, raiseTo, note: label2 };
    return { fold: 1, passive: 0, aggressive: 0, raiseTo, note: `outside ${label2}` };
  }

  // Facing a 3-bet or more.
  const cont = 0.03 + 0.006 * v.sticky + 0.003 * v.loose;
  const fourBet = 0.012 + 0.002 * v.aggro;
  const big = legal.callAmount > 0.4 * effStack;
  const raiseTo = clampRaise(hand.currentBet * 2.3, legal);
  if (q <= fourBet) return { fold: 0, passive: 0.2, aggressive: 0.8, raiseTo, note: 'premium: re-raise' };
  if (q <= (big ? 0.02 + 0.003 * v.sticky : cont)) return { fold: 0, passive: 1, aggressive: 0, raiseTo, note: 'calls the re-raise' };
  return { fold: 1, passive: 0, aggressive: 0, raiseTo, note: 'folds to the re-raise' };
}

// ───────────────────────── Postflop ─────────────────────────

/** Rough equity a bot assigns to each bucket, by cards to come. */
function bucketEquity(b: Bucket, street: string): number {
  const draw = street === 'flop' ? 1 : 0.55;
  switch (b) {
    case 'nuts': return 0.95;
    case 'strong': return 0.75;
    case 'medium': return 0.5;
    case 'weakMade': return 0.3;
    case 'strongDraw': return 0.35 * draw;
    case 'weakDraw': return 0.16 * draw;
    default: return 0.06;
  }
}

const BASE_BET: Record<Bucket, number> = { nuts: 0.7, strong: 0.65, medium: 0.4, weakMade: 0.2, strongDraw: 0.45, weakDraw: 0.2, air: 0.15 };
const BASE_FACING: Record<Bucket, [number, number, number]> = {
  nuts: [0.0, 0.4, 0.6],
  strong: [0.05, 0.65, 0.3],
  medium: [0.3, 0.65, 0.05],
  weakMade: [0.6, 0.38, 0.02],
  strongDraw: [0.25, 0.6, 0.15],
  weakDraw: [0.65, 0.32, 0.03],
  air: [0.85, 0.08, 0.07],
};
const logit = (p: number) => Math.log(Math.max(p, 1e-4));

function sizing(v: SliderValues, bucket: Bucket, c: Classified, street: string, hole: Card[]): number {
  const w = unit(v.skill);
  // Low skill: big bet = big hand. High skill: size by board texture, same size for value and bluffs.
  const byStrength: Record<Bucket, number> = { nuts: 1.0, strong: 0.75, medium: 0.4, weakMade: 0.33, strongDraw: 0.5, weakDraw: 0.4, air: 0.35 };
  const byTexture = street === 'river' ? 0.75 : [0.33, 0.5, 0.66, 0.8][c.texture.wetness];
  const erratic = (1 - w) * (noise(hole, street.length) - 0.5) * 0.4;
  return Math.max(0.25, w * byTexture + (1 - w) * byStrength[bucket] + erratic + (v.aggro >= 8 ? 0.15 : 0));
}

function postflop(v: SliderValues, spot: Spot, hole: Card[], swagger: boolean): Dist {
  const { hand, legal } = spot;
  const c = classify(hole, hand.board);
  const bucket = perceivedBucket(c, v.skill);
  const street = hand.street;
  const pot = hand.pot;
  const facing = !legal.canCheck;
  const opponents = hand.live.length - 1;
  const a = centered(v.aggro), s = centered(v.sticky), b = centered(v.bluff);
  const isBluffy = bucket === 'air' || bucket === 'weakDraw';
  const sh = shortHanded(spot, v);
  const swag = swagger && isBluffy ? (v.swagger / 10) * 2 : 0;
  let frac = sizing(v, bucket, c, street, hole);
  let note = c.why;

  // Adjusting to a known draw-chaser: charge them on draw-heavy boards, pay them off less when the draw gets there.
  const exploit = !!spot.reads?.drawChaser && spot.heroIdx !== undefined && !hand.players[spot.heroIdx].folded;
  const drawyBoard = street !== 'river' && c.texture.maxSuit < 3 && (c.texture.maxSuit === 2 || c.texture.straighty);
  const drawCame = street !== 'flop' && c.texture.maxSuit >= 3 && boardTexture(hand.board.slice(0, -1)).maxSuit < 3;
  const valueHand = bucket === 'nuts' || bucket === 'strong' || bucket === 'medium';
  const thinValue = bucket === 'strong' || bucket === 'medium' || bucket === 'weakMade';
  // It saw you peek after a scary card: "has it" plays scared of you, "doesn't have it" pushes at you.
  const peek = spot.peek && spot.heroIdx !== undefined && hand.players[spot.heroIdx] && !hand.players[spot.heroIdx].folded ? spot.peek : undefined;
  const middling = bucket === 'medium' || bucket === 'weakMade';
  const blindHero = noLookCredence(spot);

  if (!facing) {
    let lb = logit(BASE_BET[bucket]) - logit(1 - BASE_BET[bucket]);
    lb += 1.2 * a;
    if (isBluffy) lb += 1.5 * b + swag - 0.7 * (opponents - 1);
    // Short-handed, a middling hand is often best: bet it for value more.
    if (bucket === 'medium' || bucket === 'weakMade' || bucket === 'strong') lb += 0.8 * sh;
    if (exploit && drawyBoard && valueHand) { lb += 0.8; frac = Math.max(frac * 1.4, 0.75); note += ' · charging your draw'; }
    if (exploit && drawCame && (bucket === 'medium' || bucket === 'weakMade')) { lb -= 0.8; note += ' · careful: your draw may have come in'; }
    if (peek === 'has' && (middling || isBluffy)) { lb -= 0.7; note += ' · saw you peek: thinks you have it'; }
    if (peek === 'lacks' && (middling || isBluffy)) { lb += 0.7; note += ' · saw you peek: thinks you missed'; }
    if (blindHero && middling) { lb += 0.6 * blindHero; note += ' · thinks you haven\'t looked'; }
    const pBet = 1 / (1 + Math.exp(-lb));
    const raiseTo = clampRaise(frac * pot, legal);
    return { fold: 0, passive: 1 - pBet, aggressive: pBet, raiseTo, note, bucket };
  }

  const [f0, c0, r0] = BASE_FACING[bucket];
  let lf = logit(f0), lc = logit(c0), lr = logit(r0);
  lr += 1.2 * a; lc -= 0.3 * a;
  lf -= 1.5 * s; lc += 0.5 * s;
  if (isBluffy) lr += 1.2 * b + swag;
  const needed = legal.callAmount / (pot + legal.callAmount);
  // Fewer opponents: a made hand or a draw is worth more than the full-ring estimate says.
  const eq0 = bucketEquity(bucket, street);
  const eq = bucket === 'air' ? eq0 : eq0 + (1 - eq0) * 0.3 * sh;
  if (bucket !== 'air') { lf -= 2.0 * sh; lc += 0.3 * sh; }
  // Skilled players weigh the price; everyone folds a bit more to big bets.
  lf += 6 * (needed - eq) * Math.max(0, (v.skill - 5) / 5);
  lf += 2 * (needed - 0.25);
  if (opponents > 1 && isBluffy) lr -= 0.7 * (opponents - 1);
  if (exploit && drawCame && thinValue && hand.lastAggressor === spot.heroIdx) { lf += 1.0; lr -= 0.5; note += ' · believes your flush'; }
  if (peek && hand.lastAggressor === spot.heroIdx) {
    if (peek === 'has') { if (thinValue) { lf += 0.9; lr -= 0.4; } note += ' · saw you peek: believes you'; }
    else { if (bucket !== 'air') lf -= 0.9; if (isBluffy) lr += 0.5; note += ' · saw you peek: doesn\'t believe you'; }
  }
  if (blindHero && hand.lastAggressor === spot.heroIdx) {
    if (bucket !== 'air') lf -= 1.2 * blindHero;
    if (valueHand) lr += 0.5 * blindHero;
    note += ' · thinks you haven\'t looked';
  }
  const [pf, pc, pr] = softmax([lf, lc, lr]);
  const raiseTo = clampRaise(hand.currentBet + Math.max(hand.lastRaiseSize, frac * (pot + legal.callAmount)), legal);
  return { fold: pf, passive: pc, aggressive: pr, raiseTo, note, bucket };
}

// ───────────────────────── Quirks ─────────────────────────

const quirkRanges = new Map<string, Range>();
function inRange(range: string, hole: Card[]): boolean {
  let r = quirkRanges.get(range);
  if (!r) { r = parseRange(range); quirkRanges.set(range, r); }
  return r[comboIndex(hole[0], hole[1])] > 0;
}

function quirkApplies(q: Quirk, spot: Spot, hole: Card[], bucket: Bucket | undefined): boolean {
  return q.when.every((cond) => {
    switch (cond.kind) {
      case 'hand': return inRange(cond.range, hole);
      case 'street': return spot.hand.street === cond.street;
      case 'bucket': return bucket !== undefined && cond.buckets.includes(bucket);
      case 'facing': return (cond.facing === 'bet') === !spot.legal.canCheck;
    }
  });
}

function applyQuirks(d: Dist, quirks: Quirk[], spot: Spot, hole: Card[]): Dist {
  let out = { ...d };
  for (const q of quirks) {
    if (!quirkApplies(q, spot, hole, d.bucket)) continue;
    const t = q.then;
    const pot = spot.hand.pot;
    switch (t.kind) {
      case 'neverFold':
        out = { ...out, passive: out.passive + out.fold, fold: 0, note: `${out.note} · ${q.label}` };
        break;
      case 'betEveryStreet':
      case 'alwaysRaise': {
        const to = spot.legal.canCheck ? t.potFraction * pot : spot.hand.currentBet + t.potFraction * (pot + spot.legal.callAmount);
        out = { ...out, fold: 0, passive: 0, aggressive: 1, raiseTo: clampRaise(to, spot.legal), note: `${out.note} · ${q.label}` };
        break;
      }
      case 'onlyRaiseWith':
        if (!d.bucket || !t.buckets.includes(d.bucket)) out = { ...out, passive: out.passive + out.aggressive, aggressive: 0 };
        break;
    }
  }
  return out;
}

// ───────────────────────── Entry point ─────────────────────────

/** Chance a bot on autopilot this decision: attention 10 → never, attention 1 → about 40%. */
export const autopilotChance = (attention: number) => Math.max(0, (10 - attention) / 22);

function autopilot(spot: Spot): Dist {
  const { legal, hand } = spot;
  if (legal.canCheck) return { fold: 0, passive: 1, aggressive: 0, raiseTo: 0, note: 'autopilot' };
  const needed = legal.callAmount / (hand.pot + legal.callAmount);
  const pCall = hand.street === 'preflop' ? 0.25 : needed < 0.25 ? 0.7 : 0.2;
  return { fold: 1 - pCall, passive: pCall, aggressive: 0, raiseTo: 0, note: 'autopilot' };
}

/**
 * Playing blind: the bot hasn't looked, so nothing here depends on its cards. It keeps the betting going
 * before the flop, then plays the pot by price and nerve: aggressive players fire, everyone folds to big bets.
 */
function blindPlay(v: SliderValues, spot: Spot): Dist {
  const { hand, legal, bb } = spot;
  const aggroW = unit(v.aggro);
  const pot = hand.pot;
  if (hand.street === 'preflop') {
    const raiseBB = hand.currentBet / bb;
    if (raiseBB <= 1) return { fold: 0, passive: 0.6 - 0.3 * aggroW, aggressive: 0.4 + 0.3 * aggroW, raiseTo: clampRaise(hand.currentBet + 2 * bb + 2 * bb * aggroW, legal), note: 'playing blind' };
    const pIn = raiseBB <= 6 ? 0.9 : raiseBB <= 15 ? 0.55 : 0.2;
    return { fold: 1 - pIn, passive: pIn * (0.85 - 0.2 * aggroW), aggressive: pIn * (0.15 + 0.2 * aggroW), raiseTo: clampRaise(hand.currentBet * 2.5, legal), note: 'playing blind' };
  }
  if (legal.canCheck) {
    const pBet = 0.2 + 0.35 * aggroW;
    return { fold: 0, passive: 1 - pBet, aggressive: pBet, raiseTo: clampRaise(0.6 * pot, legal), note: 'playing blind' };
  }
  const needed = legal.callAmount / (pot + legal.callAmount);
  const pf = clamp01(needed * 1.6 - 0.05 - 0.1 * unit(v.sticky));
  const pr = (1 - pf) * 0.08 * aggroW;
  return { fold: pf, passive: 1 - pf - pr, aggressive: pr, raiseTo: clampRaise(hand.currentBet + pot, legal), note: 'playing blind' };
}

/** The bot's full decision distribution in this spot, for these hole cards. */
export function policy(p: Profile, v: SliderValues, spot: Spot, hole: Card[], swagger: boolean): Dist {
  if (spot.blind) return normalize(blindPlay(v, spot), spot.legal);
  const main = normalize(spot.hand.street === 'preflop' ? preflop(v, spot, hole, swagger) : postflop(v, spot, hole, swagger), spot.legal);
  const ap = autopilotChance(v.attention);
  let mixed = main;
  if (ap > 0) {
    const auto = normalize(autopilot(spot), spot.legal);
    const mix = (k: 'fold' | 'passive' | 'aggressive') => (1 - ap) * main[k] + ap * auto[k];
    mixed = { ...main, fold: mix('fold'), passive: mix('passive'), aggressive: mix('aggressive') };
  }
  // Quirks are hard rules: they override everything, autopilot included.
  return normalize(applyQuirks(mixed, p.quirks, spot, hole), spot.legal);
}

/** Chance a bot plays a hand blind, without looking: only show-offs (swagger 6+); swagger 10 → 1 hand in 17. */
/**
 * Chance a bot straddles (level 1: twice the big blind, from the seat after it) or double straddles (level 2,
 * only after a straddle). Gamblers and show-offs do it; a solid, quiet player almost never does.
 */
export function straddleChance(v: { loose: number; aggro: number; swagger: number }, level: 1 | 2, keen?: number): number {
  const p = keen !== undefined ? 0.09 * Math.max(0, Math.min(10, keen)) : 0.05 + 0.03 * (v.aggro - 5) + 0.03 * (v.swagger - 5) + 0.02 * (v.loose - 5);
  return Math.max(0, Math.min(keen !== undefined ? 0.9 : 0.45, p)) * (level === 2 ? 0.6 : 1);
}

/** A profile's straddle keenness on the 0–10 scale: its own setting, or what its sliders work out to. */
export const straddleKeen = (keen: number | undefined, v: { loose: number; aggro: number; swagger: number }) =>
  keen ?? Math.round(straddleChance(v, 1) / 0.09);

export const blindChance = (swagger: number) => Math.max(0, swagger - 5) * 0.012;

/** Chance this bot plays 7-2 "for the bounty" when dealt it: swagger 10 → 40%. */
export const swaggerChance = (swagger: number, hole: Card[]) => (isSevenDeuce(hole) ? swagger * 0.04 : 0);
