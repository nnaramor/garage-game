import { describe, it, expect } from 'vitest';
import { parseCards } from '../src/engine/cards';
import { countOuts, hitChance, potOddsNeeded, ruleOf2and4 } from '../src/equity/outs';

describe('outs', () => {
  it('counts overcard outs, not just the flush (the mockup hand)', () => {
    const r = countOuts(parseCards('Ah7h'), [parseCards('KcTd')], parseCards('Kh9h4c2s'));
    expect(r.behind).toBe(true);
    expect(r.outs.length).toBe(12);
  });
  it('open-ended straight draw has 8 outs', () => {
    const r = countOuts(parseCards('8c9d'), [parseCards('AhAs')], parseCards('Th7s2c'));
    expect(r.outs.length).toBe(8);
  });
  it('a flush out that pairs the board is not an out against a set', () => {
    // Villain has a set of nines. A heart that pairs the board (2h, Kh) gives him a full house.
    const r = countOuts(parseCards('AhQh'), [parseCards('9c9d')], parseCards('9h5h2c Kd'));
    // Hearts left: 13 − (Ah Qh 9h 5h) = 9, minus 2h and Kh = 7.
    expect(r.outs.length).toBe(7);
  });
  it('hit chances and pot odds', () => {
    expect(hitChance(9, 47, 2)).toBeCloseTo(0.3497, 3);
    expect(hitChance(9, 46, 1)).toBeCloseTo(0.1957, 3);
    expect(ruleOf2and4(9, 2)).toBe(36);
    expect(potOddsNeeded(56, 22)).toBeCloseTo(22 / 78, 10);
  });
});
