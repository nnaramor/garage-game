import type { HandRecord } from '../db/records';
import { hadIt, scareOf } from '../bots/peek';
import type { Leak } from './leaks';

export interface PeekHabits {
  /** Scary cards you saw while still in the hand (and not all-in), in peek-mode hands. */
  spots: number;
  /** Of those, the ones where you held the hand the card was about, and how often you looked again. */
  had: number;
  hadPeeks: number;
  /** …and the ones where you didn't. */
  lacked: number;
  lackedPeeks: number;
}

/**
 * Does your peeking give you away? Over peek-mode hands, how often you looked again after a scary card
 * when you had the hand it makes, against when you didn't. A big gap is a tell.
 */
export function peekHabits(hands: HandRecord[]): PeekHabits {
  const out: PeekHabits = { spots: 0, had: 0, hadPeeks: 0, lacked: 0, lackedPeeks: 0 };
  for (const rec of hands) {
    if (!rec.peekMode || rec.heroIdx < 0) continue;
    const hole = rec.players[rec.heroIdx].hole;
    let inHand = true, allIn = false, boardLen = 0;
    for (const e of rec.events) {
      if (e.kind === 'action' && e.player === rec.heroIdx) {
        if (e.action.type === 'fold') inHand = false;
        if (e.allIn) allIn = true;
      }
      if (e.kind !== 'street') continue;
      boardLen += e.cards.length;
      if (!inHand || allIn) continue;
      const board = rec.board.slice(0, boardLen);
      const scare = scareOf(board);
      if (!scare) continue;
      const looked = (rec.peeks ?? []).some((p) => p.boardLen === boardLen);
      out.spots++;
      if (hadIt(hole, board, scare)) { out.had++; if (looked) out.hadPeeks++; }
      else { out.lacked++; if (looked) out.lackedPeeks++; }
    }
  }
  return out;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** A leak-report entry when your peeks say something about your hand. */
export function peekLeaks(hands: HandRecord[]): Leak[] {
  const h = peekHabits(hands);
  if (h.had < 4 || h.lacked < 6) return [];
  const rHad = h.hadPeeks / h.had, rLack = h.lackedPeeks / h.lacked;
  const gap = rLack - rHad;
  if (Math.abs(gap) < 0.25) return [];
  const fix = 'Peek mode: look at the same moments every time (say, once each street), whatever you hold.';
  return [{
    severity: Math.abs(gap) * 0.6,
    text: gap > 0
      ? `Your peeks are a tell. After a scary card you look again ${pct(rLack)} of the time when you don't have the hand it makes, and ${pct(rHad)} when you do. Sharp players read a second look as a miss, and with you they're right.`
      : `Your peeks are a tell. After a scary card you look again ${pct(rHad)} of the time when you've made the hand, and ${pct(rLack)} when you haven't. Newer players read a second look as "made it", and with you they're right.`,
    fix,
  }];
}
