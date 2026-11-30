import { type Card } from '../engine/cards';
import { evaluate } from '../engine/evaluator';

/**
 * Outs: the next cards that put hero ahead of every known opponent hand.
 * Only meaningful while hero is behind, on the flop or turn.
 */
export function countOuts(hero: Card[], villains: Card[][], board: Card[]): { outs: Card[]; behind: boolean } {
  if (board.length < 3 || board.length > 4) throw new Error('Outs are counted on the flop or turn');
  const used = new Set([...hero, ...villains.flat(), ...board]);
  const best = (cards: Card[]) => evaluate(cards);
  const heroNow = best([...hero, ...board]);
  const behind = villains.some((v) => best([...v, ...board]) > heroNow);
  const outs: Card[] = [];
  for (let c = 0; c < 52; c++) {
    if (used.has(c)) continue;
    const b = [...board, c];
    const h = best([...hero, ...b]);
    if (villains.every((v) => h > best([...v, ...b]))) outs.push(c);
  }
  return { outs, behind };
}

/** The rule of 2 and 4: outs × 4 on the flop (two cards to come), × 2 on the turn. */
export const ruleOf2and4 = (outs: number, cardsToCome: 1 | 2): number => Math.min(100, outs * (cardsToCome === 2 ? 4 : 2));

/** Exact chance of hitting at least one of `outs` cards with `cardsToCome` cards from `unseen` cards. */
export function hitChance(outs: number, unseen: number, cardsToCome: 1 | 2): number {
  if (cardsToCome === 1) return outs / unseen;
  return 1 - ((unseen - outs) / unseen) * ((unseen - 1 - outs) / (unseen - 1));
}

/** Equity needed to call: call / (pot after the call). */
export const potOddsNeeded = (pot: number, toCall: number): number => toCall / (pot + toCall);
