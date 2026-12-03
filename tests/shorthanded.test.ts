import { describe, it, expect } from 'vitest';
import { Hand } from '../src/engine/hand';
import { parseCards } from '../src/engine/cards';
import { policy } from '../src/bots/policy';
import { positionLabels } from '../src/bots/positions';
import { makeProfile, sliders, sliderValues } from '../src/profiles/build';

const p = makeProfile({ id: 'v', name: 'V', sliders: sliders([5, 5, 7, 5, 4, 3, 10, 2]) });
const v = sliderValues(p.sliders);

/** n players; the villain is on the button. Everyone before the button folds. */
function preflopOnButton(n: number, hole: string) {
  const seats = Array.from({ length: n }, (_, i) => ({ playerId: i === n - 1 ? 'v' : `x${i}`, stack: 200 }));
  const h = new Hand({ sb: 1, bb: 2, seats, button: n - 1, deckSeed: 1, preset: { hole: { v: parseCards(hole) } } });
  const vi = h.players.findIndex((x) => x.playerId === 'v');
  while (h.toAct !== vi) h.act({ type: 'fold' });
  return policy(p, v, { hand: h, idx: vi, legal: h.legal(), labels: positionLabels(n), bb: 2 }, h.players[vi].hole, false);
}

describe('short-handed play', () => {
  it('opens far more hands heads-up than at a full table', () => {
    // J4 offsuit on the button: a fold at a full table, an open heads-up. 7-2 stays a fold.
    expect(preflopOnButton(9, 'Jc4d').fold).toBeGreaterThan(0.9);
    expect(preflopOnButton(2, 'Jc4d').fold).toBeLessThan(0.1);
    expect(preflopOnButton(2, '7c2d').fold).toBeGreaterThan(0.9);
  });

  it('folds a middle pair to a half-pot bet less often heads-up', () => {
    const facing = (n: number) => {
      const seats = Array.from({ length: n }, (_, i) => ({ playerId: i === 0 ? 'v' : `x${i}`, stack: 200 }));
      const h = new Hand({ sb: 1, bb: 2, seats, button: n - 1, deckSeed: 1, preset: { hole: { v: parseCards('9c9d') }, board: parseCards('Kh7s2c') } });
      // Everyone limps and checks to the flop; then the player after the villain bets half the pot.
      while (h.street === 'preflop') h.act(h.legal().canCheck ? { type: 'check' } : { type: 'call' });
      const vi = h.players.findIndex((x) => x.playerId === 'v');
      while (h.toAct !== (vi + 1) % n) h.act({ type: 'check' });
      h.act({ type: 'raise', to: Math.round(h.pot / 2) });
      while (h.toAct !== vi) h.act({ type: 'fold' });
      return policy(p, v, { hand: h, idx: vi, legal: h.legal(), labels: positionLabels(n), bb: 2 }, h.players[vi].hole, false).fold;
    };
    expect(facing(2)).toBeLessThan(facing(9) * 0.6);
  });
});
