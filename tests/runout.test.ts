import { describe, it, expect } from 'vitest';
import { Hand } from '../src/engine/hand';
import { parseCards } from '../src/engine/cards';
import { runoutEquity, runoutOf } from '../src/ui/table/runout';

const seats = [{ playerId: 'a', stack: 100 }, { playerId: 'b', stack: 100 }];
const mk = () => new Hand({ sb: 1, bb: 2, seats, button: 0, deckSeed: 3, preset: { hole: { a: parseCards('AsAh'), b: parseCards('KdKc') }, board: parseCards('2c7d9hTs3c') } });

describe('all-in run-outs', () => {
  it('all-in before the flop: deal the flop, turn and river one at a time', () => {
    const h = mk();
    h.act({ type: 'raise', to: 100 });
    h.act({ type: 'call' });
    expect(h.done).toBe(true);
    expect(runoutOf(h)).toEqual({ base: 0, stages: [3, 4, 5] });
    const eq = runoutEquity(h, 0);
    const aa = eq.get(h.players.findIndex((p) => p.playerId === 'a'))!;
    expect(aa).toBeGreaterThan(0.75);
    expect(aa).toBeLessThan(0.86);
  });

  it('all-in on the flop: the flop was already seen, so just the turn and river', () => {
    const h = mk();
    h.act({ type: 'call' }); h.act({ type: 'check' });
    h.act({ type: 'raise', to: 98 }); h.act({ type: 'call' });
    expect(h.done).toBe(true);
    expect(runoutOf(h)).toEqual({ base: 3, stages: [4, 5] });
  });

  it('a normal showdown after river betting has nothing to run out', () => {
    const h = mk();
    h.act({ type: 'call' }); h.act({ type: 'check' });
    for (let k = 0; k < 3; k++) { h.act({ type: 'check' }); h.act({ type: 'check' }); }
    expect(h.done).toBe(true);
    expect(runoutOf(h)).toBeNull();
  });
});
