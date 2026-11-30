/**
 * Cards are integers 0..51: rank = c >> 2 (0 = deuce … 12 = ace), suit = c & 3.
 * Suits: 0 = clubs, 1 = diamonds, 2 = hearts, 3 = spades.
 */
export type Card = number;

export const RANKS = '23456789TJQKA';
export const SUITS = 'cdhs';
export const SUIT_SYMBOLS = ['♣', '♦', '♥', '♠'];

export const rankOf = (c: Card): number => c >> 2;
export const suitOf = (c: Card): number => c & 3;
export const makeCard = (rank: number, suit: number): Card => (rank << 2) | suit;

export function parseCard(s: string): Card {
  const r = RANKS.indexOf(s[0].toUpperCase());
  const su = SUITS.indexOf(s[1].toLowerCase());
  if (r < 0 || su < 0 || s.length !== 2) throw new Error(`Bad card: ${s}`);
  return makeCard(r, su);
}

/** Parse "AhKd" or "Ah Kd" or "Ah,Kd" into cards. */
export function parseCards(s: string): Card[] {
  const t = s.replace(/[\s,]/g, '');
  if (t.length % 2) throw new Error(`Bad card list: ${s}`);
  const out: Card[] = [];
  for (let i = 0; i < t.length; i += 2) out.push(parseCard(t.slice(i, i + 2)));
  if (new Set(out).size !== out.length) throw new Error(`Duplicate card in: ${s}`);
  return out;
}

export const cardToString = (c: Card): string => RANKS[rankOf(c)] + SUITS[suitOf(c)];
export const cardsToString = (cs: Card[]): string => cs.map(cardToString).join(' ');

export const fullDeck = (): Card[] => Array.from({ length: 52 }, (_, i) => i);

/** True if the two hole cards are a 7 and a 2, any suits. */
export const isSevenDeuce = (hole: readonly Card[]): boolean =>
  hole.length === 2 &&
  ((rankOf(hole[0]) === 5 && rankOf(hole[1]) === 0) || (rankOf(hole[0]) === 0 && rankOf(hole[1]) === 5));
