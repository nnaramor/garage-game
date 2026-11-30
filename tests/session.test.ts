import { describe, it, expect } from 'vitest';
import { Session, DEFAULT_RULES } from '../src/engine/session';
import { parseCards } from '../src/engine/cards';
import { makeRng } from '../src/engine/rng';

const roster = (ids: string[], seats?: number[]) => ids.map((playerId, i) => ({ playerId, seat: seats ? seats[i] : i }));

describe('session', () => {
  it('everyone buys in for $100', () => {
    const s = new Session(DEFAULT_RULES, roster(['a', 'b', 'c']), 1);
    expect(s.seatOf('a')!.stack).toBe(100);
    expect(s.net('a')).toBe(0);
  });

  it('the button moves clockwise, skipping empty seats', () => {
    const s = new Session(DEFAULT_RULES, roster(['a', 'b', 'c'], [0, 4, 7]), 1);
    const buttons: number[] = [];
    for (let k = 0; k < 4; k++) {
      const h = s.newHand();
      buttons.push(s.button);
      while (!h.done) h.act({ type: 'fold' });
      s.finishHand();
    }
    const start = [0, 4, 7].indexOf(buttons[0]);
    expect(buttons).toEqual([0, 1, 2, 3].map((k) => [0, 4, 7][(start + k) % 3]));
  });

  it('a felted player rebuys for $50 and net reflects it', () => {
    const s = new Session(DEFAULT_RULES, roster(['a', 'b']), 3);
    s.button = 0;
    const h = s.newHand({ preset: { hole: { a: parseCards('AhAd'), b: parseCards('KhKd') }, board: parseCards('2c3d8h9sJc') } });
    h.act({ type: 'raise', to: 100 }); // a, button/SB
    h.act({ type: 'call' });
    const rep = s.finishHand();
    expect(rep.rebuys).toEqual(['b']);
    expect(s.seatOf('b')!.stack).toBe(50);
    expect(s.net('b')).toBe(-100);
    expect(s.net('a')).toBe(100);
  });

  it('rebuys below a threshold', () => {
    const s = new Session({ ...DEFAULT_RULES, rebuyBelow: 20 }, roster(['a', 'b']), 3);
    s.button = 0;
    const h = s.newHand({ preset: { hole: { a: parseCards('AhAd'), b: parseCards('KhKd') }, board: parseCards('2c3d8h9sJc') } });
    h.act({ type: 'raise', to: 85 });
    h.act({ type: 'call' });
    while (!h.done) h.act({ type: 'check' });
    s.finishHand();
    expect(s.seatOf('b')!.stack).toBe(15 + 50);
  });

  it('a felted player pays the 7-2 bounty out of the rebuy', () => {
    const s = new Session(DEFAULT_RULES, roster(['a', 'b']), 3);
    s.button = 0;
    const h = s.newHand({ preset: { hole: { a: parseCards('7c2d'), b: parseCards('KhKd') }, board: parseCards('7s7d2h9cJs') } });
    h.act({ type: 'raise', to: 100 });
    h.act({ type: 'call' });
    const rep = s.finishHand();
    expect(rep.debtsPaid).toEqual([{ payer: 'b', to: 'a', amount: 1 }]);
    expect(s.seatOf('b')!.stack).toBe(49);
    expect(s.seatOf('a')!.stack).toBe(201);
  });

  it('a long random session: total net is always zero', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const s = new Session(DEFAULT_RULES, roster(ids, [0, 1, 3, 4, 6, 8]), 99);
    const rng = makeRng(5);
    for (let n = 0; n < 2000; n++) {
      const h = s.newHand();
      while (!h.done) {
        const L = h.legal();
        const r = rng.next();
        if (r < 0.2 && !L.canCheck) h.act({ type: 'fold' });
        else if (r < 0.4 && L.canRaise) h.act({ type: 'raise', to: L.minRaiseTo + rng.int(L.maxRaiseTo - L.minRaiseTo + 1) });
        else h.act(L.canCheck ? { type: 'check' } : { type: 'call' });
      }
      s.finishHand();
      const total = ids.reduce((t, id) => t + s.net(id), 0);
      if (total !== 0) throw new Error(`Net drifted to ${total} at hand ${n}`);
    }
  });

  it('separate seeds for deck and bots', () => {
    const s = new Session(DEFAULT_RULES, roster(['a', 'b']), 3);
    expect(s.botSeed()).not.toBe(0);
    const h1 = s.newHand();
    const holes = h1.players.map((p) => p.hole);
    const s2 = new Session(DEFAULT_RULES, roster(['a', 'b']), 3);
    expect(s2.newHand().players.map((p) => p.hole)).toEqual(holes);
  });
});
