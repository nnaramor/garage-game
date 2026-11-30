import { describe, it, expect } from 'vitest';
import { parseCards, cardsToString } from '../src/engine/cards';
import { evaluate } from '../src/engine/evaluator';
import { bestFive, explainWin, summarize } from '../src/coach/handSummary';
import { mkHand, idx, checkDown } from './helpers';

const v = (s: string) => evaluate(parseCards(s));

describe('explaining who won', () => {
  it('different categories', () => {
    expect(explainWin(v('KcKd9h9s2c'), v('AcAd7h5s2c'), 'Sam', 'You')).toBe('Two pair beats a pair.');
  });
  it('same category, higher hand', () => {
    expect(explainWin(v('KcKd9h9s2c'), v('KhKs7h7s2c'), 'Sam', 'You')).toBe('Two pair, kings and nines beats two pair, kings and sevens.');
  });
  it('kicker', () => {
    expect(explainWin(v('KcKdAh7s2c'), v('KhKsQh7s2c'), 'You', 'Sam')).toBe("Both had pair of kings; your ace kicker beats Sam's queen.");
  });
  it('flush by a lower card', () => {
    expect(explainWin(v('AhJh9h7h3h'), v('AhTh9h7h3h'), 'Casey', 'Jordan')).toBe("Both made flushes; Casey's jack beats Jordan's ten.");
  });
  it('tie', () => expect(explainWin(5, 5, 'a', 'b')).toBe('Same five-card hand, so the pot is split.'));
});

describe('best five cards', () => {
  it('picks the flush out of seven', () => {
    expect(cardsToString(bestFive(parseCards('Ah2h7h9hKhKcKd')).sort((a, b) => a - b))).toBe(cardsToString(parseCards('2h7h9hKhAh')));
  });
});

describe('hand summary', () => {
  it('a fold on the flop says the turn and river were never dealt', () => {
    const h = mkHand([['btn', 100], ['sb', 100], ['bb', 100]], { seed: 3 });
    h.act({ type: 'call' });
    h.act({ type: 'call' });
    h.act({ type: 'check' });
    h.act({ type: 'raise', to: 4 }); // sb bets the flop
    h.act({ type: 'fold' });
    h.act({ type: 'fold' });
    const s = summarize(h, (i) => (h.players[i].playerId === 'sb' ? 'You' : h.players[i].playerId), idx(h, 'sb'));
    expect(s.headline).toBe('You win the $6 pot'); // the $4 bet was uncalled and came back
    expect(s.ended).toBe('Everyone folded to your bet on the flop. No showdown, so the turn and river were never dealt.');
    expect(s.hero.won).toBe(6);
    expect(s.recap.map((r) => r.street)).toEqual(['preflop', 'flop']);
    expect(s.recap[1].text).toBe('You bet $4, bb and btn fold');
  });

  it('a showdown names the winning hand and why', () => {
    const h = mkHand([['btn', 100], ['bb', 100]], { hole: { btn: 'KcKd', bb: 'AsQd' }, board: 'Kh7c2s9dAc' });
    h.act({ type: 'call' });
    checkDown(h);
    const s = summarize(h, (i) => h.players[i].playerId, idx(h, 'btn'));
    expect(s.headline).toBe('btn wins the pot ($4) with three kings');
    expect(s.why).toBe('Three of a kind beats a pair.');
    expect(s.ended).toBe('Showdown after the river.');
    expect(s.winningCards.length).toBe(5);
  });
});
