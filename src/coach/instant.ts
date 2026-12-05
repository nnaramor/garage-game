import type { Action, Hand } from '../engine/hand';
import type { Card } from '../engine/cards';
import { classOf, classLabel } from '../equity/combos';
import { percentiles } from '../bots/preflopOrder';
import { POSITION_NAMES, SOLID_OPEN } from '../bots/positions';
import type { GameController } from '../game/controller';
import { buildCheckpoint, judgeDecision, type CheckpointTruth } from '../training/checkpoint';

/**
 * Instant feedback: a one-line verdict on each of your actions, shown the moment you act, so the action and
 * the judgement land together. Uses the same standards as the rest of the app: the opening-range drill before
 * the flop, and the checkpoint decision rule (your equity against the profiles' ranges vs. the price) after it.
 */
export type FeedbackTone = 'good' | 'ok' | 'bad';
export interface Feedback {
  street: string;
  /** Two or three words: "Good fold", "Bet too small". */
  label: string;
  /** One sentence with the numbers. */
  detail: string;
  tone: FeedbackTone;
}

/** Everything the postflop verdict needs, worked out before you act so acting stays instant. */
export interface Spot {
  key: string;
  truth: CheckpointTruth | null;
}

export const spotKey = (game: GameController) => `${game.record.id}:${game.session.handNo}:${game.hand?.events.length ?? 0}`;

/** The expensive part (ranges and equity) for the spot you're in. Postflop only; preflop needs none. */
export function prepareSpot(game: GameController): Spot {
  const h = game.hand;
  const key = spotKey(game);
  if (!h || h.street === 'preflop' || !game.isHeroTurn()) return { key, truth: null };
  return { key, truth: buildCheckpoint(game, key)?.truth ?? null };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Judge the action you're about to take. Call before the action is applied. */
export function judgeAction(game: GameController, a: Action, spot?: Spot): Feedback | null {
  const h = game.hand;
  if (!h || !game.isHeroTurn()) return null;
  if (h.street === 'preflop') return judgePreflop(game, h, a);
  const s = spot && spot.key === spotKey(game) ? spot : prepareSpot(game);
  return s.truth ? judgePostflop(game, h, a, s.truth) : null;
}

function judgePreflop(game: GameController, h: Hand, a: Action): Feedback | null {
  const hi = game.heroIdx;
  const pos = game.labels[hi];
  const posName = (POSITION_NAMES[pos] ?? pos).toLowerCase();
  const cls = classOf(h.players[hi].hole[0], h.players[hi].hole[1]);
  const top = percentiles(10)[cls];
  const hand = classLabel(cls);
  const where = `${hand} is about the top ${pct(Math.max(0.01, top))} of hands`;
  const bb = h.bigPost; // a straddle plays as the big blind
  const raised = h.currentBet > bb;
  const L = h.legal();
  const F = (label: string, detail: string, tone: FeedbackTone): Feedback => ({ street: 'preflop', label, detail, tone });

  if (!raised) {
    const open = SOLID_OPEN(pos);
    if (L.canCheck && a.type === 'check') {
      return top < open * 0.5
        ? F('Missed a raise', `${where}. From the big blind, raise it: limpers pay you with worse.`, 'ok')
        : F('Free look', 'Checking your option in the big blind costs nothing.', 'good');
    }
    if (a.type === 'fold') {
      if (top < open) return F('Folded a playable hand', `${where}; from ${posName} a solid player plays the top ${pct(open)}.`, 'bad');
      if (top < open * 1.2) return F('Borderline fold', `${where}, right at the edge of the top ${pct(open)} from ${posName}.`, 'ok');
      return F('Good fold', `${where}; from ${posName} you want the top ${pct(open)}.`, 'good');
    }
    if (a.type === 'raise') {
      if (top < open) return F('Good open', `${where}; well inside the top ${pct(open)} from ${posName}.`, 'good');
      if (top < open * 1.35) return F('Loose open', `${where}, a bit wider than the top ${pct(open)} from ${posName}. Fine if the table folds a lot.`, 'ok');
      return F('Too loose', `${where}; from ${posName} a solid player opens the top ${pct(open)}.`, 'bad');
    }
    // A limp: common in a home game, fine with hands that play well in a crowd.
    const limpers = h.events.filter((e) => e.kind === 'action' && e.street === 'preflop' && e.action.type === 'call').length;
    if (top < open * 0.6) return F('Raise this one', `${where}. Raising wins more than limping: make the limpers pay.`, 'ok');
    if (top < open * 1.6 && (limpers > 0 || pos === 'SB')) return F('Fine limp', `${where}. Cheap to see a flop with ${limpers ? `${limpers} already in` : 'half the bet already in'}.`, 'good');
    if (top < open) return F('Limp is okay', `${where}. A raise is usually better from ${posName}.`, 'ok');
    return F('Too loose', `${where}; even limping, that loses chips from ${posName}.`, 'bad');
  }

  // Facing a raise: continue with a tighter slice, wider when the raiser opens wide.
  const raiser = [...h.events].reverse().find((e) => e.kind === 'action' && e.action.type === 'raise');
  const rProf = raiser && raiser.kind === 'action' ? game.profiles.get(h.players[raiser.player].playerId) : undefined;
  const width = rProf ? Math.max(0.6, Math.min(1.8, rProf.sliders.loose.value / 5)) : 1;
  const cont = Math.min(0.4, SOLID_OPEN(pos) * 0.55 * width);
  const who = rProf ? rProf.name : 'the raiser';
  const price = L.callAmount;
  if (a.type === 'fold') {
    if (top < cont * 0.5) return F('Too tight', `${where}. Against ${who}'s raise that's a hand to play.`, 'bad');
    if (top < cont) return F('Okay fold', `${where}; playable against ${who}, but folding is not a big mistake.`, 'ok');
    return F('Good fold', `${where}; not enough to call $${price} against ${who}.`, 'good');
  }
  if (a.type === 'raise') {
    if (top < 0.05) return F('Good re-raise', `${where}. Build the pot with it.`, 'good');
    if (top < cont) return F('Aggressive', `${where}. A re-raise works if ${who} folds often; calling is fine too.`, 'ok');
    return F('Re-raise too light', `${where}; ${who} will continue with better.`, 'bad');
  }
  if (top < cont) return F('Good call', `${where}; strong enough against ${who}'s raise.`, 'good');
  if (top < cont * 1.5) return F('Loose call', `${where}. It's thin against ${who}, better in position.`, 'ok');
  return F('Calling too light', `${where}; against ${who}'s raise it loses chips over time.`, 'bad');
}

function judgePostflop(game: GameController, h: Hand, a: Action, t: CheckpointTruth): Feedback {
  const street = h.street;
  const eq = Math.round(t.equityRange);
  const F = (label: string, detail: string, tone: FeedbackTone): Feedback => ({ street, label, detail, tone });
  const live = h.live.filter((i) => i !== game.heroIdx).map((i) => game.profiles.get(h.players[i].playerId)).filter((p) => !!p);
  const station = live.find((p) => p!.sliders.sticky.value >= 7);

  // Facing a bet: the checkpoint rule.
  if (t.needed !== null) {
    const v = judgeDecision(t, a);
    const close = /^Close/.test(v.text);
    const word = a.type === 'fold' ? 'fold' : a.type === 'call' ? 'call' : 'raise';
    const label = close ? `Close ${word}` : v.correct === true ? (a.type === 'call' ? 'Right call' : `Good ${word}`) : v.correct === false ? `Bad ${word}` : 'Bluff raise';
    if (a.type === 'raise' && v.correct === null && station) {
      return F('Bluffing a station', `${station.name} rarely folds. With ${eq}%, calling or folding beats raising.`, 'bad');
    }
    return F(label, v.text, close ? 'ok' : v.correct === true ? 'good' : v.correct === false ? 'bad' : 'ok');
  }

  // Nobody bet yet.
  if (a.type === 'check') {
    if (eq >= 70 && station) return F('Missed value', `You have about ${eq}% and ${station.name} calls a lot. Bet: worse hands pay you.`, 'bad');
    if (eq >= 70) return F('Slow play', `You have about ${eq}%. A bet gets paid by worse hands; checking risks a free card.`, 'ok');
    if (eq < 40) return F('Good check', `About ${eq}% against their hands: nothing to bet for value.`, 'good');
    return F('Fine check', `About ${eq}%: checking keeps the pot small.`, 'good');
  }
  if (a.type !== 'raise') return F('Fine', `About ${eq}% against their hands.`, 'ok');

  const size = (a.to - h.players[game.heroIdx].committed) / Math.max(1, h.pot);
  const sizeText = size >= 0.95 ? 'a pot-sized bet' : size >= 0.6 ? 'about two-thirds of the pot' : size >= 0.4 ? 'about half the pot' : `${Math.round(size * 100)}% of the pot`;
  const draws = t.tags.includes('flush-board') || t.tags.includes('two-tone');
  if (eq >= 60) {
    if (size < 0.33) {
      return F('Bet too small', `${eq}% is a value hand, but ${sizeText} lets them in cheap${draws ? ' on a board full of draws' : ''}. Try half to two-thirds.`, 'bad');
    }
    if (station && size < 0.5) return F('Bet bigger', `${station.name} calls almost anything: with ${eq}%, a bigger bet gets paid more.`, 'ok');
    return F('Good value bet', `${eq}% against their hands, ${sizeText}. Worse hands pay you.`, 'good');
  }
  const outs = t.drawOuts.length;
  if (eq < 35) {
    if (station) return F('Bluffing a station', `${station.name} rarely folds. Bluffs need opponents who fold; ${eq}% won't win a showdown.`, 'bad');
    if (outs >= 8) return F('Good semi-bluff', `${outs} outs if you're called, and they might fold now.`, 'good');
    if (size < 0.4) return F('Cheap bluff', `${sizeText} risks little, but it gets fewer folds.`, 'ok');
    return F('Bluff', `${eq}%: this only works if they fold. Fine against folders, ${sizeText}.`, 'ok');
  }
  return F('Thin bet', `About ${eq}%: a coin-flip hand. Fine, but better hands call and worse ones fold.`, 'ok');
}

/** Each hand's verdicts, in order, for the end-of-hand summary. */
export const feedbackLog = new WeakMap<Hand, StoredFeedback[]>();
export function logFeedback(h: Hand, f: StoredFeedback) {
  feedbackLog.set(h, [...(feedbackLog.get(h) ?? []), f]);
}

/** One choice in a replayed spot, already judged. */
export interface SpotOption { label: string; action: Action; tone: FeedbackTone; verdict: string; detail: string }

/** A verdict saved with the hand, plus what each other choice would have earned, for the bad-spots drill. */
export interface StoredFeedback extends Feedback {
  hero: Card[];
  board: Card[];
  position: string;
  pot: number;
  toCall: number;
  /** "On the turn. Sam bet $12; the pot is $36." */
  situation: string;
  /** What you did ("Call $12"). */
  chosen: string;
  options: SpotOption[];
}

const actLabel = (a: Action, isBet: boolean, toCall: number) =>
  a.type === 'fold' ? 'Fold' : a.type === 'check' ? 'Check' : a.type === 'call' ? `Call $${toCall}` : `${isBet ? 'Bet' : 'Raise to'} $${a.to}`;

/** The choices you had, at standard sizes: bets of two-thirds of the pot, raises to three times the bet. */
export function candidateActions(h: Hand): Action[] {
  const L = h.legal();
  const out: Action[] = L.canCheck ? [{ type: 'check' }] : [{ type: 'fold' }, { type: 'call' }];
  if (L.canRaise) {
    const bb = h.bigPost;
    const to = h.currentBet === 0 ? Math.round((h.pot * 2) / 3) : h.street === 'preflop' && h.currentBet === bb ? 4 * bb : 3 * h.currentBet;
    out.push({ type: 'raise', to: Math.max(L.minRaiseTo, Math.min(L.maxRaiseTo, to)) });
  }
  return out;
}

/** Where you were: the street, the price and who made it. */
export function describeSituation(game: GameController, h: Hand): string {
  const pos = game.labels[game.heroIdx];
  const where = h.street === 'preflop' ? `Before the flop, ${(POSITION_NAMES[pos] ?? pos).toLowerCase()}` : `On the ${h.street}`;
  const raises = h.events.filter((e) => e.kind === 'action' && e.street === h.street && e.action.type === 'raise');
  const last = raises[raises.length - 1];
  if (last && last.kind === 'action' && last.action.type === 'raise') {
    const who = game.nameOf(h.players[last.player].playerId);
    const verb = h.street === 'preflop' || raises.length > 1 ? 'raised to' : 'bet';
    return `${where}. ${who} ${verb} $${last.action.to}; the pot is $${h.pot}.`;
  }
  return h.street === 'preflop' ? `${where}. Nobody has raised; the pot is $${h.pot}.` : `${where}. Checked to you; the pot is $${h.pot}.`;
}

/** Judges what you did and every standard alternative, for saving with the hand. Call before acting. */
export function storedFeedback(game: GameController, chosen: Action, f: Feedback, spot?: Spot): StoredFeedback {
  const h = game.hand!;
  const L = h.legal();
  const isBet = h.currentBet === 0;
  const s = h.street === 'preflop' ? undefined : spot && spot.key === spotKey(game) ? spot : prepareSpot(game);
  const options: SpotOption[] = [];
  for (const a of candidateActions(h)) {
    const v = judgeAction(game, a, s);
    if (v) options.push({ label: actLabel(a, isBet, L.callAmount), action: a, tone: v.tone, verdict: v.label, detail: v.detail });
  }
  return {
    ...f,
    hero: [...h.players[game.heroIdx].hole],
    board: [...h.board],
    position: game.labels[game.heroIdx],
    pot: h.pot,
    toCall: L.canCheck ? 0 : L.callAmount,
    situation: describeSituation(game, h),
    chosen: actLabel(chosen, isBet, L.callAmount),
    options,
  };
}

/** Spots worth replaying: ones you got wrong where a good choice existed. */
export const isBadSpot = (f: StoredFeedback) => f.tone === 'bad' && f.options.some((o) => o.tone === 'good');

