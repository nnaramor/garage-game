import { Hand } from '../engine/hand';
import { evaluate, categoryOf, Cat } from '../engine/evaluator';
import { drawOuts } from '../equity/outs';
import type { HandRecord } from '../db/records';

/** Rebuild a stored hand so it can be stepped through. Cards come from the record, not the seed. */
export function replayHand(rec: HandRecord, sb = rec.sb ?? 1, bb = rec.bb ?? 2): Hand {
  const seats: ({ playerId: string; stack: number } | null)[] = new Array(9).fill(null);
  for (const p of rec.players) seats[p.seat] = { playerId: p.playerId, stack: p.startStack };
  return new Hand({
    sb, bb, seats, button: rec.button, deckSeed: rec.deckSeed, straddles: rec.straddles ?? 0,
    preset: { hole: Object.fromEntries(rec.players.map((p) => [p.playerId, p.hole])), board: rec.board },
  });
}

export interface HeroNumbers {
  hands: number;
  vpip: number;
  pfr: number;
  /** Share of postflop actions that were bets or raises. */
  aggression: number;
  postflopActions: number;
  drawSpots: number;
  drawChase: number;
  /** When your straight/flush came in and you were checked to: how often you bet. */
  madeDrawSpots: number;
  madeDrawBet: number;
  /** On the river after a missed draw, checked to: how often you bet anyway. */
  missedDrawSpots: number;
  missedDrawBet: number;
  sawFlop: number;
  wentToShowdown: number;
  net: number;
}

const ratio = (a: number, b: number) => (b ? a / b : 0);

export function heroNumbers(records: HandRecord[]): HeroNumbers {
  const n = { hands: 0, vpip: 0, pfr: 0, aggressive: 0, postflop: 0, drawSpots: 0, drawChases: 0, madeSpots: 0, madeBets: 0, missSpots: 0, missBets: 0, sawFlop: 0, showdown: 0, net: 0 };
  for (const rec of records) {
    if (rec.heroIdx < 0) continue;
    let h: Hand;
    try { h = replayHand(rec); } catch { continue; }
    n.hands++;
    if (!rec.chips) n.net += rec.result.net[rec.heroIdx];
    let vol = false, raisedPre = false, saw = false, hadDrawOnTurn = false;
    for (const e of rec.events) {
      if (e.kind !== 'action') continue;
      if (h.done || h.toAct !== e.player) break;
      if (e.player === rec.heroIdx) {
        const L = h.legal();
        const hole = h.players[rec.heroIdx].hole;
        const a = e.action.type;
        if (h.street === 'preflop') {
          if (a === 'call' || a === 'raise') vol = true;
          if (a === 'raise') raisedPre = true;
        } else {
          saw = true;
          n.postflop++;
          if (a === 'raise') n.aggressive++;
          const cat = categoryOf(evaluate([...hole, ...h.board]));
          const outs = h.street !== 'river' ? drawOuts(hole, h.board).length : 0;
          if (h.street === 'turn' && outs >= 4) hadDrawOnTurn = true;
          if (!L.canCheck && h.street !== 'river' && cat < Cat.Straight && outs >= 4) {
            n.drawSpots++;
            if (a !== 'fold') n.drawChases++;
          }
          if (L.canCheck && h.street !== 'flop') {
            const prevCat = categoryOf(evaluate([...hole, ...h.board.slice(0, -1)]));
            const boardCat = categoryOf(evaluate(h.board));
            if (cat >= Cat.Straight && prevCat < Cat.Straight && cat > boardCat) {
              n.madeSpots++;
              if (a === 'raise') n.madeBets++;
            } else if (h.street === 'river' && hadDrawOnTurn && cat <= Cat.Pair) {
              n.missSpots++;
              if (a === 'raise') n.missBets++;
            }
          }
        }
      }
      h.act(e.action);
    }
    if (vol) n.vpip++;
    if (raisedPre) n.pfr++;
    if (saw || (rec.board.length >= 3 && !h.players[rec.heroIdx].folded)) n.sawFlop++;
    if (rec.result.showdown && rec.result.showOrder.includes(rec.heroIdx)) n.showdown++;
  }
  return {
    hands: n.hands,
    vpip: ratio(n.vpip, n.hands),
    pfr: ratio(n.pfr, n.hands),
    aggression: ratio(n.aggressive, n.postflop),
    postflopActions: n.postflop,
    drawSpots: n.drawSpots,
    drawChase: ratio(n.drawChases, n.drawSpots),
    madeDrawSpots: n.madeSpots,
    madeDrawBet: ratio(n.madeBets, n.madeSpots),
    missedDrawSpots: n.missSpots,
    missedDrawBet: ratio(n.missBets, n.missSpots),
    sawFlop: n.sawFlop,
    wentToShowdown: ratio(n.showdown, n.sawFlop),
    net: n.net,
  };
}

export const HERO_TRAITS = [
  { key: 'loose', name: 'Looseness', help: 'How many starting hands you play' },
  { key: 'aggro', name: 'Aggression', help: 'Betting and raising vs. checking and calling after the flop' },
  { key: 'chase', name: 'Draw chasing', help: 'How often you call a bet to chase a straight or flush' },
  { key: 'madeBet', name: 'Betting made draws', help: 'How often you bet when your draw comes in' },
  { key: 'missBluff', name: 'Bluffing missed draws', help: 'How often you bet the river when your draw missed' },
] as const;
export type HeroTraitKey = (typeof HERO_TRAITS)[number]['key'];

const scale = (x: number, lo: number, hi: number) => Math.round(Math.max(1, Math.min(10, 1 + (9 * (x - lo)) / (hi - lo))) * 10) / 10;

/** Your measured play on the same 1–10 scale as a character sheet; null where there isn't enough data. */
export function heroSheet(n: HeroNumbers): Record<HeroTraitKey, { value: number | null; sample: number }> {
  return {
    loose: { value: n.hands >= 20 ? scale(n.vpip, 0.08, 0.6) : null, sample: n.hands },
    aggro: { value: n.postflopActions >= 20 ? scale(n.aggression, 0.1, 0.7) : null, sample: n.postflopActions },
    chase: { value: n.drawSpots >= 5 ? scale(n.drawChase, 0, 1) : null, sample: n.drawSpots },
    madeBet: { value: n.madeDrawSpots >= 3 ? scale(n.madeDrawBet, 0, 1) : null, sample: n.madeDrawSpots },
    missBluff: { value: n.missedDrawSpots >= 3 ? scale(n.missedDrawBet, 0, 0.6) : null, sample: n.missedDrawSpots },
  };
}

/** What a sharp opponent would conclude from your numbers. */
export function tableView(n: HeroNumbers, adapters: string[] = []): string[] {
  const out: string[] = [];
  const who = adapters.length === 0 ? 'Players who adapt' : adapters.length === 1 ? adapters[0] : `${adapters.slice(0, -1).join(', ')} and ${adapters[adapters.length - 1]}`;
  if (n.drawSpots >= 5 && n.drawChase >= 0.6) {
    out.push(`You call with draws ${Math.round(n.drawChase * 100)}% of the time (${n.drawSpots} spots). ${who} would peg you as a draw-chaser within about 4 to 6 of those spots. Then they bet bigger on boards with draws and pay you off less when your card comes.`);
  } else if (n.drawSpots >= 5) {
    out.push(`You call with draws ${Math.round(n.drawChase * 100)}% of the time (${n.drawSpots} spots): not enough to get you labeled a chaser.`);
  }
  if (n.madeDrawSpots >= 3 && n.missedDrawSpots >= 3) {
    const gap = n.madeDrawBet - n.missedDrawBet;
    if (gap > 0.4) out.push(`You bet ${Math.round(n.madeDrawBet * 100)}% of the time when your draw comes in and ${Math.round(n.missedDrawBet * 100)}% when it misses. A sharp player reads that: when you bet the river on a draw-heavy board, you have it, so they fold.`);
    else out.push(`You bet made draws (${Math.round(n.madeDrawBet * 100)}%) and missed draws (${Math.round(n.missedDrawBet * 100)}%) at similar rates, which is hard to read.`);
  }
  if (n.hands >= 30 && n.vpip >= 0.45) out.push(`You play ${Math.round(n.vpip * 100)}% of hands. Everyone will put you on a wide range.`);
  if (!out.length) out.push('Not enough hands yet for the table to have a read on you. Keep playing.');
  return out;
}
