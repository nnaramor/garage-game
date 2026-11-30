import { parseCards } from '../src/engine/cards';
import { Hand, type HandConfig } from '../src/engine/hand';

/**
 * Seat players in order starting with the button at seat 0.
 * `hole` maps player id → "AhKd".
 */
export function mkHand(
  players: [string, number][],
  opts: { hole?: Record<string, string>; board?: string; seed?: number; cfg?: Partial<HandConfig> } = {},
): Hand {
  const seats: HandConfig['seats'] = new Array(9).fill(null);
  players.forEach(([id, stack], i) => (seats[i] = { playerId: id, stack }));
  const hole: Record<string, number[]> = {};
  for (const [id, cs] of Object.entries(opts.hole ?? {})) hole[id] = parseCards(cs);
  return new Hand({
    sb: 1, bb: 2, seats, button: 0, deckSeed: opts.seed ?? 1,
    preset: { hole, board: opts.board ? parseCards(opts.board) : undefined },
    ...opts.cfg,
  });
}

export const idx = (h: Hand, id: string) => h.players.findIndex((p) => p.playerId === id);
export const who = (h: Hand) => h.players[h.toAct]?.playerId;
export const stackOf = (h: Hand, id: string) => h.players[idx(h, id)].stack;
export const netOf = (h: Hand, id: string) => h.result!.net[idx(h, id)];

/** Check down to the end of the hand. */
export function checkDown(h: Hand) {
  while (!h.done) {
    const L = h.legal();
    h.act(L.canCheck ? { type: 'check' } : { type: 'call' });
  }
}
