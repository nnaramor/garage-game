import { rankOf, suitOf, RANKS, SUIT_SYMBOLS, type Card } from '../engine/cards';
import type { Hand } from '../engine/hand';
import { hadIt, scareOf, type BotPeek } from '../bots/peek';
import { pro, type Gender } from '../profiles/pronouns';

const SUIT_NAMES = ['club', 'diamond', 'heart', 'spade'];
const RANK_ONE = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
const RANK_WORDS = ['twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings', 'aces'];
const show = (cs: Card[]) => cs.map((c) => RANKS[rankOf(c)] + SUIT_SYMBOLS[suitOf(c)]).join(' ');

/**
 * After a showdown: what each player who looked at their cards again was actually holding when they looked.
 * This is how you learn whether a player's second look means anything.
 */
export function peekTells(h: Hand, peeks: BotPeek[], who: (playerId: string) => { name: string; gender?: Gender }): string[] {
  const shown = new Map<number, Card[]>();
  for (const e of h.events) if (e.kind === 'show') shown.set(e.player, e.cards);
  const out: string[] = [];
  for (const pk of peeks) {
    const i = h.players.findIndex((p) => p.playerId === pk.playerId);
    const cards = shown.get(i);
    if (!cards) continue;
    const { name, gender } = who(pk.playerId);
    const P = pro(gender);
    const board = h.board.slice(0, pk.boardLen);
    const scare = scareOf(board);
    const held = `${P.He} held ${show(cards)}`;
    if (!scare) {
      out.push(`${name} looked at ${P.his} cards again on the ${pk.street}, with nothing scary on the board. ${held}.`);
      continue;
    }
    if (scare === 'flush') {
      const counts = [0, 0, 0, 0];
      for (const c of board) counts[suitOf(c)]++;
      const s = counts.indexOf(Math.max(...counts));
      const n = cards.filter((c) => suitOf(c) === s).length;
      const what = hadIt(cards, board, 'flush') ? 'the flush' : n === 1 ? `one ${SUIT_NAMES[s]}` : `no ${SUIT_NAMES[s]}`;
      out.push(`${name} looked again when the ${board.length === 3 ? 'flop came with three' : `${pk.street} brought a third`} ${SUIT_NAMES[s]}${board.length === 3 ? 's' : ''}. ${held}: ${what}.`);
    } else if (scare === 'pair') {
      const br = board.map(rankOf);
      const r = br.find((x, k) => br.indexOf(x) !== k)!;
      const hr = cards.map(rankOf);
      const what = hadIt(cards, board, 'pair') ? 'three of a kind or better' : hr.includes(r) ? `one of the ${RANK_WORDS[r]}` : hr[0] === hr[1] ? 'a pocket pair' : `no ${RANK_ONE[r]}`;
      out.push(`${name} looked again when the board paired ${RANK_WORDS[r]}. ${held}: ${what}.`);
    } else {
      const what = hadIt(cards, board, 'straight') ? 'the straight' : 'no straight yet';
      out.push(`${name} looked again when the ${pk.street} made a straight possible. ${held}: ${what}.`);
    }
  }
  return out;
}
