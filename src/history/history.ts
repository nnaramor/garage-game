import type { Card } from '../engine/cards';
import type { HandRecord } from '../db/records';
import { replayHand } from '../hero/stats';
import { HERO } from '../game/controller';

/** Players who did more than post a blind and fold: called, raised, or saw a flop. */
export function involved(rec: HandRecord): string[] {
  const ids = new Set<string>();
  for (const e of rec.events) {
    if (e.kind === 'action' && (e.action.type === 'call' || e.action.type === 'raise' || e.street !== 'preflop')) ids.add(rec.players[e.player].playerId);
  }
  return [...ids].filter((id) => id !== HERO);
}

export interface HistoryFilter {
  playerId?: string;
  position?: string;
  result?: 'won' | 'lost';
  sevenDeuce?: boolean;
  missedCheckpoint?: boolean;
}

export function filterHands(recs: HandRecord[], f: HistoryFilter, missedHandIds: Set<string>): HandRecord[] {
  return recs.filter((r) => {
    const hero = r.heroIdx;
    if (hero < 0) return false;
    if (f.playerId && !involved(r).includes(f.playerId)) return false;
    if (f.position && r.players[hero].position !== f.position) return false;
    if (f.result === 'won' && r.result.net[hero] <= 0) return false;
    if (f.result === 'lost' && r.result.net[hero] >= 0) return false;
    if (f.sevenDeuce && !r.result.bounties.length) return false;
    if (f.missedCheckpoint && !missedHandIds.has(r.id)) return false;
    return true;
  });
}

export interface Frame {
  board: Card[];
  pot: number;
  stacks: number[];
  committed: number[];
  folded: boolean[];
  /** Index of the player who just acted, or -1. */
  actor: number;
  caption: string;
  street: string;
}

/** Every step of a hand, for replay: after the blinds, then after each action. */
export function frames(rec: HandRecord, nameOf: (playerIdx: number) => string): Frame[] {
  const h = replayHand(rec);
  const snap = (actor: number, caption: string): Frame => ({
    board: [...h.board], pot: h.pot, stacks: h.players.map((p) => p.stack), committed: h.players.map((p) => p.committed),
    folded: h.players.map((p) => p.folded), actor, caption, street: h.street,
  });
  const blind = (b: 'sb' | 'bb') => {
    for (const e of rec.events) if (e.kind === 'post' && e.blind === b) return e.amount;
    return b === 'sb' ? 1 : 2;
  };
  const straddled = rec.events.flatMap((e) => (e.kind === 'post' && e.blind === 'straddle' ? [` ${nameOf(e.player)} straddles $${e.amount}.`] : []));
  const out: Frame[] = [snap(-1, `Blinds are in. ${nameOf(h.sbIdx)} posts $${blind('sb')}, ${nameOf(h.bbIdx)} posts $${blind('bb')}.${straddled.join('')}`)];
  let betMade = true;
  for (const e of rec.events) {
    if (e.kind === 'street') { betMade = false; continue; }
    if (e.kind !== 'action') continue;
    if (h.done || h.toAct !== e.player) break;
    const streetBefore = h.street;
    const n = nameOf(e.player);
    const you = n === 'You';
    const a = e.action;
    const text = a.type === 'fold' ? `${n} ${you ? 'fold' : 'folds'}.`
      : a.type === 'check' ? `${n} ${you ? 'check' : 'checks'}.`
        : a.type === 'call' ? `${n} ${you ? 'call' : 'calls'} $${e.amount}${e.allIn ? ', all-in' : ''}.`
          : `${n} ${betMade ? (you ? 'raise to' : 'raises to') : you ? 'bet' : 'bets'} $${a.to}${e.allIn ? ', all-in' : ''}.`;
    if (a.type === 'raise') betMade = true;
    h.act(a);
    out.push(snap(e.player, text));
    if (h.street !== streetBefore && !h.done) {
      out.push(snap(-1, `${h.street[0].toUpperCase() + h.street.slice(1)}.`));
    }
  }
  return out;
}
