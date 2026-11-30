import { describe, it, expect } from 'vitest';
import { parseCards } from '../src/engine/cards';
import { computeEquity, type Holding } from '../src/equity/equity';
import { parseRange, comboCount, classLabel, classOf, rangeToGrid, NUM_COMBOS } from '../src/equity/combos';

const hand = (s: string): Holding => ({ kind: 'hand', cards: parseCards(s) });
const range = (s: string): Holding => ({ kind: 'range', weights: parseRange(s) });

describe('range notation', () => {
  it('counts combos', () => {
    expect(comboCount(parseRange('AA'))).toBe(6);
    expect(comboCount(parseRange('AKs'))).toBe(4);
    expect(comboCount(parseRange('AKo'))).toBe(12);
    expect(comboCount(parseRange('AK'))).toBe(16);
    expect(comboCount(parseRange('TT+'))).toBe(30);
    expect(comboCount(parseRange('22-66'))).toBe(30);
    expect(comboCount(parseRange('ATs+'))).toBe(16); // ATs AJs AQs AKs
    expect(comboCount(parseRange('A2s-A5s'))).toBe(16);
    expect(comboCount(parseRange('KQo+'))).toBe(12);
    expect(comboCount(parseRange('AhKh'))).toBe(1);
    expect(comboCount(parseRange('random'))).toBe(NUM_COMBOS);
    expect(comboCount(parseRange('AA:0.5'))).toBe(3);
  });
  it('removes combos blocked by dead cards', () => {
    expect(comboCount(parseRange('AA'), parseCards('Ah'))).toBe(3);
  });
  it('grid labels', () => {
    const [a, k] = parseCards('AhKh');
    expect(classLabel(classOf(a, k))).toBe('AKs');
    const [a2, k2] = parseCards('AhKd');
    expect(classLabel(classOf(a2, k2))).toBe('AKo');
    const [s, s2] = parseCards('7c7d');
    expect(classLabel(classOf(s, s2))).toBe('77');
    expect(rangeToGrid(parseRange('AKs'))[classOf(a, k)]).toBe(1);
  });
  it('rejects nonsense', () => {
    expect(() => parseRange('AXs')).toThrow();
    expect(() => parseRange('AAs')).toThrow();
  });
});

describe('equity: exact values', () => {
  it('the reveal-screen hand: nut flush draw + ace overcard vs top pair on the turn is 12/44', () => {
    // 9 hearts plus 3 aces: the king is on the board, so a river ace gives hero the bigger pair.
    const r = computeEquity({ players: [hand('Ah7h'), hand('KcTd')], board: parseCards('Kh9h4c2s') });
    expect(r.exact).toBe(true);
    expect(r.samples).toBe(44);
    expect(r.equity[0]).toBeCloseTo(12 / 44, 10);
  });

  it('identical hands in different suits split exactly 50/50', () => {
    const r = computeEquity({ players: [hand('AhKh'), hand('AdKd')], board: [], exactLimit: 2_000_000 });
    expect(r.exact).toBe(true);
    expect(r.equity[0]).toBeCloseTo(0.5, 10);
  });

  it('AA vs KK preflop is about 82%', () => {
    const r = computeEquity({ players: [hand('AsAh'), hand('KcKd')], board: [], exactLimit: 2_000_000 });
    expect(r.exact).toBe(true);
    expect(r.equity[0]).toBeGreaterThan(0.81);
    expect(r.equity[0]).toBeLessThan(0.83);
  });

  it('a set vs an overpair on the flop: two-card runouts enumerated', () => {
    // 9c9d vs AhAs on 9h5c2d. AA needs runner-runner or an ace (2 aces left): about 9%.
    const r = computeEquity({ players: [hand('9c9d'), hand('AhAs')], board: parseCards('9h5c2d') });
    expect(r.exact).toBe(true);
    expect(r.samples).toBe(990);
    expect(r.equity[1]).toBeGreaterThan(0.07);
    expect(r.equity[1]).toBeLessThan(0.12);
  });

  it('equities always sum to 1', () => {
    const r = computeEquity({ players: [hand('AhKh'), hand('QsQd'), hand('7c2d')], board: parseCards('Qh7h2c') });
    expect(r.equity.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
  });
});

describe('equity: Monte Carlo', () => {
  it('matches exact enumeration within sampling error', () => {
    const players = [hand('AsAh'), hand('KcKd')];
    const exact = computeEquity({ players, board: [], exactLimit: 2_000_000 });
    const mc = computeEquity({ players, board: [], exactLimit: 0, iterations: 40000, seed: 7 });
    expect(mc.exact).toBe(false);
    expect(Math.abs(mc.equity[0] - exact.equity[0])).toBeLessThan(0.012);
  });

  it('AA vs a random hand is about 85%', () => {
    const r = computeEquity({ players: [hand('AsAh'), range('random')], board: [], iterations: 40000, seed: 3 });
    expect(r.equity[0]).toBeGreaterThan(0.84);
    expect(r.equity[0]).toBeLessThan(0.865);
  });

  it('a one-combo range equals the hand itself', () => {
    const a = computeEquity({ players: [hand('Ah7h'), range('KcTd')], board: parseCards('Kh9h4c2s'), iterations: 40000, seed: 2 });
    expect(Math.abs(a.equity[0] - 12 / 44)).toBeLessThan(0.01);
  });

  it('is deterministic for a seed', () => {
    const req = { players: [hand('AsKs'), range('TT+,AQs+'), range('random')], board: [], iterations: 5000, seed: 11 };
    expect(computeEquity(req).equity).toEqual(computeEquity(req).equity);
  });

  it('3-way vs ranges on the flop runs fast', () => {
    const t0 = performance.now();
    const r = computeEquity({
      players: [hand('AhQh'), range('22+,ATs+,KQs,AJo+'), range('random')],
      board: parseCards('Qd7h2h'), iterations: 20000, seed: 4,
    });
    const ms = performance.now() - t0;
    expect(r.samples).toBeGreaterThan(19000);
    console.log(`3-way range equity, 20k trials: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(300);
  });
});
