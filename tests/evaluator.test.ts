import { describe as d, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { parseCards, cardToString, fullDeck } from '../src/engine/cards';
import { evaluate, categoryOf, describe, Cat } from '../src/engine/evaluator';
import { makeRng, shuffle } from '../src/engine/rng';

const require = createRequire(import.meta.url);
const { Hand } = require('pokersolver');

const ev = (s: string) => evaluate(parseCards(s));

d('evaluator: categories', () => {
  const cases: [string, Cat][] = [
    ['AsKsQsJsTs2c3d', Cat.StraightFlush],
    ['As2s3s4s5s9c9d', Cat.StraightFlush],
    ['9c9d9h9sKd2c3c', Cat.Quads],
    ['KcKdKh9s9d2c3c', Cat.FullHouse],
    ['KcKdKh9s9d9c3c', Cat.FullHouse],
    ['Ah9h7h4h2hKcKd', Cat.Flush],
    ['As2d3h4c5s9dJc', Cat.Straight],
    ['6s7d8h9cTsTdTh', Cat.Straight],
    ['7c7d7hAsKd2c3h', Cat.Trips],
    ['KcKd9h9s4d4c2h', Cat.TwoPair],
    ['AcAd9h7s4d3c2h', Cat.Pair],
    ['AcJd9h7s4d3c2h', Cat.HighCard],
  ];
  for (const [hand, cat] of cases) it(`${hand} → ${cat}`, () => expect(categoryOf(ev(hand))).toBe(cat));
});

d('evaluator: ordering edge cases', () => {
  it('wheel loses to six-high straight', () => expect(ev('As2d3h4c5s')).toBeLessThan(ev('2d3h4c5s6s')));
  it('wheel straight flush loses to six-high straight flush', () =>
    expect(ev('As2s3s4s5s')).toBeLessThan(ev('2s3s4s5s6s')));
  it('two pair uses best kicker, ignoring the third pair', () =>
    expect(ev('KcKd9h9s4d4cAh')).toBeGreaterThan(ev('KcKd9h9s4d4c2h')));
  it('third pair can be the kicker', () => expect(ev('KcKd9h9s4d4c2h')).toBe(ev('KcKd9h9s4d3c2h')));
  it('flush compares all five cards', () => expect(ev('Ah9h7h4h3h')).toBeGreaterThan(ev('Ah9h7h4h2h')));
  it('board plays: identical values', () => expect(ev('2c3dAsKsQsJsTs')).toBe(ev('4c5dAsKsQsJsTs')));
  it('describes hands in plain language', () => {
    expect(describe(ev('KcKd9h9s4d3c2h'))).toBe('Two pair, kings and nines');
    expect(describe(ev('AsKsQsJsTs'))).toBe('Royal flush');
    expect(describe(ev('6c6d6h9s9d'))).toBe('Full house, sixes full of nines');
  });
});

d('evaluator: matches pokersolver on random deals', () => {
  it('agrees on 20,000 random heads-up showdowns', () => {
    const rng = makeRng(12345);
    for (let i = 0; i < 20000; i++) {
      const deck = shuffle(fullDeck(), rng);
      const board = deck.slice(0, 5);
      const a = [deck[5], deck[6], ...board];
      const b = [deck[7], deck[8], ...board];
      const mine = Math.sign(evaluate(a) - evaluate(b));
      const ha = Hand.solve(a.map(cardToString));
      const hb = Hand.solve(b.map(cardToString));
      const winners = Hand.winners([ha, hb]);
      const theirs = winners.length === 2 ? 0 : winners[0] === ha ? 1 : -1;
      if (mine !== theirs) throw new Error(`Mismatch: ${a.map(cardToString)} vs ${b.map(cardToString)}`);
    }
  });
});
