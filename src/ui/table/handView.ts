import type { Hand, HandEvent } from '../../engine/hand';
import type { GameController } from '../../game/controller';
import { summarize, type HandSummary } from '../../coach/handSummary';
import { amt } from './money';

export function lastActionLabel(h: Hand, idx: number): string | null {
  let label: string | null = null;
  let betMade = h.street === 'preflop';
  for (const e of h.events as HandEvent[]) {
    if (e.kind === 'street') { betMade = false; label = null; continue; }
    if (e.kind !== 'action') continue;
    if (e.street !== h.street) continue;
    if (e.player === idx) {
      const a = e.action;
      label = a.type === 'raise' ? `${e.allIn ? 'All-in' : betMade ? 'Raise' : 'Bet'} ${amt(a.to)}` : a.type === 'call' ? (e.allIn ? 'All-in' : 'Call') : a.type === 'check' ? 'Check' : 'Fold';
    }
    if (e.action.type === 'raise') betMade = true;
  }
  if (h.players[idx].folded) return 'Fold';
  if (!label && h.street === 'preflop' && h.events.some((e) => e.kind === 'post' && e.blind === 'straddle' && e.player === idx)) return 'Straddle';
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

/** The last few things that happened, newest last, in plain words ("Sam raises to $12"). */
export function recentActions(h: Hand, nameOf: (i: number) => string, n = 3, extra: { at: number; text: string }[] = []): string[] {
  const out: string[] = [];
  let betMade = false;
  for (const [k, e] of (h.events as HandEvent[]).entries()) {
    for (const x of extra) if (x.at === k) out.push(x.text);
    if (e.kind === 'street') {
      betMade = false;
      out.push(`The ${e.street} comes`);
      continue;
    }
    if (e.kind === 'post' && e.blind === 'straddle') {
      const who = nameOf(e.player);
      out.push(`${who} ${e.amount > 2 * h.cfg.bb ? 'double ' : ''}straddle${who === 'You' ? '' : 's'} ${amt(e.amount)}`);
      continue;
    }
    if (e.kind !== 'action') continue;
    const who = nameOf(e.player);
    const you = who === 'You';
    const s = you ? '' : 's';
    const a = e.action;
    if (a.type === 'raise') {
      out.push(e.allIn ? `${who} ${you ? 'are' : 'is'} all-in for ${amt(a.to)}` : betMade || e.street === 'preflop' ? `${who} raise${s} to ${amt(a.to)}` : `${who} bet${s} ${amt(a.to)}`);
      betMade = true;
    } else if (a.type === 'call') out.push(`${who} call${s}${e.allIn ? ' all-in' : ''}`);
    else if (a.type === 'check') out.push(`${who} check${s}`);
    else out.push(`${who} fold${s}`);
  }
  for (const x of extra) if (x.at >= h.events.length) out.push(x.text);
  return out.slice(-n);
}
