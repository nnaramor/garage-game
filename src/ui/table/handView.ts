import type { Hand, HandEvent } from '../../engine/hand';
import type { GameController } from '../../game/controller';
import { summarize, type HandSummary } from '../../coach/handSummary';

export function lastActionLabel(h: Hand, idx: number): string | null {
  let label: string | null = null;
  let betMade = h.street === 'preflop';
  for (const e of h.events as HandEvent[]) {
    if (e.kind === 'street') { betMade = false; label = null; continue; }
    if (e.kind !== 'action') continue;
    if (e.street !== h.street) continue;
    if (e.player === idx) {
      const a = e.action;
      label = a.type === 'raise' ? `${e.allIn ? 'All-in' : betMade ? 'Raise' : 'Bet'} $${a.to}` : a.type === 'call' ? (e.allIn ? 'All-in' : 'Call') : a.type === 'check' ? 'Check' : 'Fold';
    }
    if (e.action.type === 'raise') betMade = true;
  }
  if (h.players[idx].folded) return 'Fold';
  return label;
}

export function wonAmount(h: Hand, idx: number): number {
  let t = 0;
  for (const e of h.events) if (e.kind === 'award' && e.player === idx) t += e.amount;
  return t;
}

const summaries = new WeakMap<Hand, HandSummary>();
export function summaryFor(game: GameController, h: Hand): HandSummary {
  let s = summaries.get(h);
  if (!s) {
    s = summarize(h, (i) => game.nameOf(h.players[i].playerId), game.heroIdx);
    summaries.set(h, s);
  }
  return s;
}

export function shownCards(h: Hand): Map<number, number[]> {
  const m = new Map<number, number[]>();
  for (const e of h.events) if (e.kind === 'show') m.set(e.player, e.cards);
  return m;
}
