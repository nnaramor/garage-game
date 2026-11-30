import { describe, it, expect } from 'vitest';
import { Hand } from '../src/engine/hand';
import { makeRng } from '../src/engine/rng';
import { mkHand, idx, who, stackOf, netOf, checkDown } from './helpers';

const ROYAL = 'AsKsQsJsTs';

describe('blinds and action order', () => {
  it('3-handed: SB and BB post, button acts first preflop, SB first postflop', () => {
    const h = mkHand([['btn', 100], ['sb', 100], ['bb', 100]]);
    expect(stackOf(h, 'sb')).toBe(99);
    expect(stackOf(h, 'bb')).toBe(98);
    expect(who(h)).toBe('btn');
    h.act({ type: 'call' });
    expect(who(h)).toBe('sb');
    h.act({ type: 'call' });
    expect(who(h)).toBe('bb'); // the big blind gets the option
    expect(h.legal().canCheck).toBe(true);
    expect(h.legal().canRaise).toBe(true);
    h.act({ type: 'check' });
    expect(h.street).toBe('flop');
    expect(who(h)).toBe('sb');
  });

  it('heads-up: the button posts the small blind and acts first preflop, last postflop', () => {
    const h = mkHand([['btn', 100], ['bb', 100]]);
    expect(stackOf(h, 'btn')).toBe(99);
    expect(stackOf(h, 'bb')).toBe(98);
    expect(who(h)).toBe('btn');
    h.act({ type: 'call' });
    h.act({ type: 'check' });
    expect(h.street).toBe('flop');
    expect(who(h)).toBe('bb');
  });

  it('skips empty seats', () => {
    const seats = new Array(9).fill(null);
    seats[2] = { playerId: 'a', stack: 100 };
    seats[5] = { playerId: 'b', stack: 100 };
    seats[7] = { playerId: 'c', stack: 100 };
    const h = new Hand({ sb: 1, bb: 2, seats, button: 5, deckSeed: 3 });
    expect(h.players.map((p) => p.playerId)).toEqual(['c', 'a', 'b']);
    expect(h.players[h.sbIdx].playerId).toBe('c');
    expect(h.players[h.bbIdx].playerId).toBe('a');
  });

  it('deals the same cards for the same seed', () => {
    const a = mkHand([['x', 100], ['y', 100], ['z', 100]], { seed: 42 });
    const b = mkHand([['x', 100], ['y', 100], ['z', 100]], { seed: 42 });
    expect(a.players.map((p) => p.hole)).toEqual(b.players.map((p) => p.hole));
  });
});

describe('min-raise rules', () => {
  it('preflop minimum raise is to 2 big blinds; then the last raise size', () => {
    const h = mkHand([['btn', 200], ['sb', 200], ['bb', 200], ['utg', 200]]);
    expect(who(h)).toBe('utg');
    expect(h.legal().minRaiseTo).toBe(4);
    expect(() => h.act({ type: 'raise', to: 3 })).toThrow();
    h.act({ type: 'raise', to: 10 }); // raise of 8
    expect(h.legal().minRaiseTo).toBe(18);
    h.act({ type: 'raise', to: 30 }); // raise of 20
    expect(h.legal().minRaiseTo).toBe(50);
  });

  it('postflop minimum bet is one big blind', () => {
    const h = mkHand([['btn', 100], ['bb', 100]]);
    h.act({ type: 'call' });
    h.act({ type: 'check' });
    expect(h.legal().minRaiseTo).toBe(2);
    h.act({ type: 'raise', to: 5 });
    expect(h.legal().minRaiseTo).toBe(10);
  });

  it('an all-in for less than a full raise does not reopen betting', () => {
    // utg opens 10, btn calls, sb jams 14 (a raise of only 4). utg and btn may only call or fold.
    const h = mkHand([['btn', 200], ['sb', 14], ['bb', 200], ['utg', 200]]);
    h.act({ type: 'raise', to: 10 }); // utg
    h.act({ type: 'call' }); // btn
    expect(who(h)).toBe('sb');
    h.act({ type: 'raise', to: 14 }); // sb all-in, incomplete
    expect(who(h)).toBe('bb');
    expect(h.legal().canRaise).toBe(true); // bb has not acted yet
    h.act({ type: 'call' });
    expect(who(h)).toBe('utg');
    expect(h.legal().canRaise).toBe(false);
    expect(h.legal().callAmount).toBe(4);
    h.act({ type: 'call' });
    expect(h.legal().canRaise).toBe(false); // btn
  });

  it('a full raise after a player acted reopens betting for them', () => {
    const h = mkHand([['btn', 200], ['sb', 200], ['bb', 200], ['utg', 200]]);
    h.act({ type: 'raise', to: 10 }); // utg
    h.act({ type: 'call' }); // btn
    h.act({ type: 'raise', to: 18 }); // sb: full raise of 8
    h.act({ type: 'fold' }); // bb
    expect(who(h)).toBe('utg');
    expect(h.legal().canRaise).toBe(true);
  });

  it('two incomplete all-ins that add up to a full raise reopen betting', () => {
    const h = mkHand([['btn', 200], ['sb', 14], ['bb', 19], ['utg', 200]]);
    h.act({ type: 'raise', to: 10 }); // utg, raise size 8
    h.act({ type: 'call' }); // btn
    h.act({ type: 'raise', to: 14 }); // sb all-in (+4)
    h.act({ type: 'raise', to: 19 }); // bb all-in (+5)
    expect(who(h)).toBe('utg');
    expect(h.legal().canRaise).toBe(true); // faces 9 more, at least the 8 raise
  });

  it('cannot raise when every opponent is all-in', () => {
    const h = mkHand([['btn', 200], ['bb', 50]]);
    h.act({ type: 'call' });
    h.act({ type: 'raise', to: 50 }); // bb all-in
    expect(who(h)).toBe('btn');
    expect(h.legal().canRaise).toBe(false);
  });
});

describe('side pots', () => {
  it('three different stacks all-in: main pot and side pot go to the right players', () => {
    // Button A $100, SB B $50, BB C $20. C has the best hand, B second, A worst.
    const h = mkHand([['A', 100], ['B', 50], ['C', 20]], {
      hole: { A: '2c3d', B: 'KhKd', C: 'AhAd' },
      board: '7s8s9cJdQh',
    });
    h.act({ type: 'raise', to: 100 }); // A
    h.act({ type: 'call' }); // B all-in for 50
    h.act({ type: 'call' }); // C all-in for 20
    expect(h.done).toBe(true);
    const r = h.result!;
    expect(r.pots.map((p) => p.amount)).toEqual([60, 60]);
    expect(r.pots[0].eligible.length).toBe(3);
    expect(r.pots[1].eligible.map((i) => h.players[i].playerId).sort()).toEqual(['A', 'B']);
    expect(h.events.find((e) => e.kind === 'uncalled')).toMatchObject({ amount: 50 });
    expect(netOf(h, 'A')).toBe(-50);
    expect(netOf(h, 'B')).toBe(10);
    expect(netOf(h, 'C')).toBe(40);
  });

  it('a short all-in wins only the main pot; the side pot goes to the best other hand', () => {
    const h = mkHand([['A', 100], ['B', 100], ['C', 30]], {
      hole: { A: 'QhQd', B: '2c3d', C: 'AhAd' },
      board: '7s8s9cJdKh',
    });
    h.act({ type: 'raise', to: 100 }); // A
    h.act({ type: 'call' }); // B
    h.act({ type: 'call' }); // C all-in for 30
    const r = h.result!;
    expect(r.pots.map((p) => p.amount)).toEqual([90, 140]);
    expect(netOf(h, 'C')).toBe(60);
    expect(netOf(h, 'A')).toBe(40);
    expect(netOf(h, 'B')).toBe(-100);
  });

  it('folded players’ chips stay in the pot they went into', () => {
    const pots = Hand.buildPots([40, 100, 100, 25], [true, false, false, false]);
    // Live levels 25 and 100: main = 25*4 = 100; side = 15 (folded) + 75 + 75 = 165.
    expect(pots).toEqual([
      { amount: 100, eligible: [1, 2, 3] },
      { amount: 165, eligible: [1, 2] },
    ]);
  });

  it('the pot is conserved: chips in equal chips out', () => {
    const h = mkHand([['A', 100], ['B', 50], ['C', 20]], { seed: 9 });
    h.act({ type: 'raise', to: 100 });
    h.act({ type: 'call' });
    h.act({ type: 'call' });
    expect(h.result!.net.reduce((a, b) => a + b, 0)).toBe(0);
  });
});

describe('split pots', () => {
  it('splits evenly when the board plays', () => {
    const h = mkHand([['btn', 100], ['bb', 100]], { board: ROYAL, hole: { btn: '2c3d', bb: '4c5d' } });
    h.act({ type: 'raise', to: 6 });
    h.act({ type: 'call' });
    checkDown(h);
    expect(h.result!.pots[0].winners.length).toBe(2);
    expect(netOf(h, 'btn')).toBe(0);
    expect(netOf(h, 'bb')).toBe(0);
  });

  it('the odd chip goes to the first winner left of the button', () => {
    const h = mkHand([['btn', 100], ['sb', 100], ['bb', 100]], {
      board: ROYAL, hole: { btn: '2c3d', sb: '4c5d', bb: '6c7d' },
    });
    h.act({ type: 'raise', to: 5 }); // btn
    h.act({ type: 'fold' }); // sb leaves $1 in
    h.act({ type: 'call' }); // bb
    checkDown(h);
    const pot = h.result!.pots[0];
    expect(pot.amount).toBe(11);
    expect(netOf(h, 'bb')).toBe(1); // gets 6 of 11
    expect(netOf(h, 'btn')).toBe(0); // gets 5
    expect(netOf(h, 'sb')).toBe(-1);
  });

  it('three-way split with side pot', () => {
    const h = mkHand([['A', 100], ['B', 100], ['C', 40]], {
      board: ROYAL, hole: { A: '2c3d', B: '4c5d', C: '6c7d' },
    });
    h.act({ type: 'raise', to: 100 });
    h.act({ type: 'call' });
    h.act({ type: 'call' });
    expect(h.result!.net).toEqual([0, 0, 0]);
  });
});

describe('uncalled bets and walks', () => {
  it('returns the uncalled part of a bet', () => {
    const h = mkHand([['btn', 100], ['sb', 100], ['bb', 100]]);
    h.act({ type: 'raise', to: 8 });
    h.act({ type: 'fold' });
    h.act({ type: 'fold' });
    expect(netOf(h, 'btn')).toBe(3);
    expect(h.result!.showdown).toBe(false);
  });

  it('big blind walk', () => {
    const h = mkHand([['btn', 100], ['sb', 100], ['bb', 100]]);
    h.act({ type: 'fold' });
    h.act({ type: 'fold' });
    expect(netOf(h, 'bb')).toBe(1);
    expect(netOf(h, 'sb')).toBe(-1);
  });
});

describe('showdown order', () => {
  it('the last river aggressor shows first; a losing caller mucks', () => {
    const h = mkHand([['btn', 100], ['sb', 100], ['bb', 100]], {
      board: '2c7d9hJsKc', hole: { btn: 'AhKh', sb: '3c4c', bb: 'QdQs' },
    });
    h.act({ type: 'call' });
    h.act({ type: 'call' });
    h.act({ type: 'check' });
    checkUntil(h, 'river');
    h.act({ type: 'check' }); // sb
    h.act({ type: 'raise', to: 10 }); // bb bets
    h.act({ type: 'call' }); // btn
    h.act({ type: 'call' }); // sb
    const order = h.result!.showOrder.map((i) => h.players[i].playerId);
    expect(order).toEqual(['bb', 'btn', 'sb']);
    const shows = h.events.filter((e) => e.kind === 'show').map((e) => h.players[(e as { player: number }).player].playerId);
    const mucks = h.events.filter((e) => e.kind === 'muck').map((e) => h.players[(e as { player: number }).player].playerId);
    expect(shows).toEqual(['bb', 'btn']); // btn wins with a pair of kings
    expect(mucks).toEqual(['sb']);
  });

  it('with no river bet, the first live player left of the button shows first', () => {
    const h = mkHand([['btn', 100], ['sb', 100], ['bb', 100]], { seed: 5 });
    h.act({ type: 'call' });
    h.act({ type: 'fold' });
    checkDown(h);
    expect(h.players[h.result!.showOrder[0]].playerId).toBe('bb');
  });

  it('all hands are tabled when someone is all-in', () => {
    const h = mkHand([['A', 100], ['B', 100], ['C', 30]], {
      hole: { A: 'QhQd', B: '2c3d', C: 'AhAd' }, board: '7s8s9cJdKh',
    });
    h.act({ type: 'raise', to: 100 });
    h.act({ type: 'call' });
    h.act({ type: 'call' });
    expect(h.events.filter((e) => e.kind === 'show').length).toBe(3);
  });
});

function checkUntil(h: Hand, street: string) {
  while (h.street !== street) {
    const L = h.legal();
    h.act(L.canCheck ? { type: 'check' } : { type: 'call' });
  }
}

describe('7-2 bounty', () => {
  const four: [string, number][] = [['btn', 100], ['sb', 100], ['bb', 100], ['utg', 100]];

  it('a non-showdown 7-2 win collects $1 from every other player dealt in, folded or not', () => {
    const h = mkHand(four, { hole: { utg: '7c2d' } });
    h.act({ type: 'raise', to: 6 }); // utg with 7-2
    h.act({ type: 'fold' });
    h.act({ type: 'fold' });
    h.act({ type: 'fold' });
    const r = h.result!;
    expect(r.showdown).toBe(false);
    expect(r.bounties).toHaveLength(1);
    expect(r.bounties[0].collected).toBe(3);
    expect(netOf(h, 'utg')).toBe(3 + 3); // blinds + bounty
    expect(netOf(h, 'btn')).toBe(-1); // folded preflop, still pays
    expect(netOf(h, 'sb')).toBe(-2);
    expect(netOf(h, 'bb')).toBe(-3);
    expect(h.events.some((e) => e.kind === 'show' && h.players[e.player].playerId === 'utg')).toBe(true);
  });

  it('no bounty if the winner declines to show on a non-showdown win', () => {
    const h = mkHand(four, { hole: { utg: '7c2d' }, cfg: { claimSevenDeuce: () => false } });
    h.act({ type: 'raise', to: 6 });
    h.act({ type: 'fold' });
    h.act({ type: 'fold' });
    h.act({ type: 'fold' });
    expect(h.result!.bounties).toHaveLength(0);
  });

  it('suited 7-2 counts', () => {
    const h = mkHand(four, { hole: { utg: '7h2h' } });
    h.act({ type: 'raise', to: 6 });
    h.act({ type: 'fold' });
    h.act({ type: 'fold' });
    h.act({ type: 'fold' });
    expect(h.result!.bounties).toHaveLength(1);
  });

  it('a 7-2 win at showdown collects the bounty', () => {
    const h = mkHand(four, { hole: { bb: '7c2d', btn: 'AhKh' }, board: '7s7h2c9dJc' });
    h.act({ type: 'fold' }); // utg
    h.act({ type: 'call' }); // btn
    h.act({ type: 'fold' }); // sb
    h.act({ type: 'check' }); // bb
    checkDown(h);
    expect(h.result!.bounties).toHaveLength(1);
    expect(netOf(h, 'bb')).toBe(2 + 1 + 3);
  });

  it('a losing 7-2 gets nothing', () => {
    const h = mkHand(four, { hole: { bb: '7c2d', btn: 'AhAd' }, board: '3s5h9cJdKc' });
    h.act({ type: 'fold' });
    h.act({ type: 'call' });
    h.act({ type: 'fold' });
    h.act({ type: 'check' });
    checkDown(h);
    expect(h.result!.bounties).toHaveLength(0);
  });

  it('a chopped pot still wins the bounty (house rule)', () => {
    const h = mkHand(four, { hole: { bb: '7c2d', btn: '8c3d' }, board: ROYAL });
    h.act({ type: 'fold' });
    h.act({ type: 'call' });
    h.act({ type: 'fold' });
    h.act({ type: 'check' });
    checkDown(h);
    expect(h.result!.bounties).toHaveLength(1);
    expect(h.result!.bounties[0].winner).toBe(idx(h, 'bb'));
  });

  it('two 7-2s chopping each collect from everyone, and cancel out between them', () => {
    const h = mkHand(four, { hole: { bb: '7c2d', btn: '7h2s' }, board: ROYAL });
    h.act({ type: 'fold' });
    h.act({ type: 'call' });
    h.act({ type: 'fold' });
    h.act({ type: 'check' });
    checkDown(h);
    expect(h.result!.bounties).toHaveLength(2);
    // Pot of 5 splits 3 (bb, odd chip) / 2 (btn). Each 7-2 collects 3 and pays the other 1.
    expect(netOf(h, 'bb')).toBe(1 + 2);
    expect(netOf(h, 'btn')).toBe(0 + 2);
    expect(netOf(h, 'sb')).toBe(-1 - 2);
    expect(netOf(h, 'utg')).toBe(-2);
  });

  it('winning a side pot with 7-2 earns the bounty', () => {
    const h = mkHand([['A', 100], ['B', 100], ['C', 20]], {
      hole: { A: 'QhQd', B: '7c2d', C: 'AhAd' }, board: '7s7d2h9cKs',
    });
    // B has a full house (sevens full of deuces) and wins everything here.
    h.act({ type: 'raise', to: 100 });
    h.act({ type: 'call' });
    h.act({ type: 'call' });
    expect(h.result!.bounties.map((b) => h.players[b.winner].playerId)).toEqual(['B']);
  });

  it('a felted player who owes the bounty is recorded as a debt', () => {
    const h = mkHand([['A', 100], ['B', 50]], { hole: { A: '7c2d', B: 'KhKd' }, board: '7s7d2h9cJs' });
    h.act({ type: 'raise', to: 100 }); // A (button, SB)
    h.act({ type: 'call' }); // B all-in for 50
    const b = h.result!.bounties[0];
    expect(b.collected).toBe(0);
    expect(b.debts).toEqual([{ payer: idx(h, 'B'), amount: 1 }]);
    expect(stackOf(h, 'B')).toBe(0);
  });
});

describe('fuzz: random legal play', () => {
  it('10,000 random hands keep chips conserved and never go negative', () => {
    const rng = makeRng(777);
    for (let n = 0; n < 10000; n++) {
      const count = 2 + rng.int(8);
      const seats = new Array(9).fill(null);
      const order = [...Array(9).keys()].sort(() => rng.next() - 0.5).slice(0, count);
      for (const s of order) seats[s] = { playerId: `p${s}`, stack: 1 + rng.int(300) };
      const h = new Hand({ sb: 1, bb: 2, seats, button: order[0], deckSeed: rng.int(1e9) });
      let guard = 0;
      while (!h.done) {
        if (++guard > 500) throw new Error('Hand did not terminate');
        const L = h.legal();
        const roll = rng.next();
        if (roll < 0.15 && !L.canCheck) h.act({ type: 'fold' });
        else if (roll < 0.35 && L.canRaise) {
          const to = L.minRaiseTo + rng.int(L.maxRaiseTo - L.minRaiseTo + 1);
          h.act({ type: 'raise', to });
        } else h.act(L.canCheck ? { type: 'check' } : { type: 'call' });
      }
      const r = h.result!;
      // Bounty debts are IOUs settled by the session at rebuy, so chips on the table still sum to zero.
      const net = r.net.reduce((a, b) => a + b, 0);
      if (net !== 0) throw new Error(`Chips not conserved in hand ${n}: ${net}`);
      for (const p of h.players) if (p.stack < 0) throw new Error('Negative stack');
      const potTotal = r.pots.reduce((s, p) => s + p.amount, 0);
      if (potTotal !== h.players.reduce((s, p) => s + p.total, 0)) throw new Error('Pot mismatch');
    }
  });
});
