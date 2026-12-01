import { describe, it, expect } from 'vitest';
import { evaluate, categoryOf, Cat } from '../src/engine/evaluator';
import { COMBOS } from '../src/equity/combos';
import { drawOuts } from '../src/equity/outs';
import { makeDrill, nextDrill, recordDrill, type DrillQueue } from '../src/drills/drills';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { makeRng } from '../src/engine/rng';

describe('drills', () => {
  it('outs: every item has a real draw and the count matches', () => {
    for (let s = 1; s < 60; s++) {
      const d = makeDrill('outs', s);
      if (d.kind !== 'outs') throw new Error();
      expect(categoryOf(evaluate([...d.hero, ...d.board]))).toBeLessThan(Cat.Straight);
      expect(d.outs.length).toBeGreaterThanOrEqual(4);
      expect(d.outs).toEqual(drawOuts(d.hero, d.board));
    }
  });

  it('is the same item for the same seed', () => {
    expect(makeDrill('nuts', 42)).toEqual(makeDrill('nuts', 42));
    expect(makeDrill('beats', 7)).toEqual(makeDrill('beats', 7));
  });

  it('nuts: the answer is the best possible hand on the board', () => {
    for (let s = 1; s < 30; s++) {
      const d = makeDrill('nuts', s);
      if (d.kind !== 'nuts') throw new Error();
      const used = new Set(d.board);
      let best = 0;
      for (const [a, b] of COMBOS) if (!used.has(a) && !used.has(b)) best = Math.max(best, evaluate([a, b, ...d.board]));
      expect(evaluate([...d.example, ...d.board])).toBe(best);
      expect(new Set(d.options).size).toBe(d.options.length);
    }
  });

  it('what beats me: marks exactly the hands that beat yours', () => {
    for (let s = 1; s < 30; s++) {
      const d = makeDrill('beats', s);
      if (d.kind !== 'beats') throw new Error();
      const mine = evaluate([...d.hero, ...d.board]);
      for (const x of d.hands) expect(x.beats).toBe(evaluate([...x.cards, ...d.board]) > mine);
      expect(d.hands.some((x) => x.beats)).toBe(true);
    }
  });

  it('pot odds: call / (pot + bet + call)', () => {
    const d = makeDrill('potodds', 3);
    if (d.kind !== 'potodds') throw new Error();
    expect(d.needed).toBeCloseTo((100 * d.bet) / (d.pot + 2 * d.bet), 0);
  });

  it('range vs board uses a real profile and gives a full distribution', () => {
    const d = makeDrill('range', 5, placeholderProfiles());
    if (d.kind !== 'range') throw new Error();
    const sum = Object.values(d.groups).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 5);
    expect(d.story).toContain(d.name);
  });

  it('opening: aces always open, 7-2 never does', () => {
    for (let s = 1; s < 300; s++) {
      const d = makeDrill('opening', s);
      if (d.kind !== 'opening') throw new Error();
      if (d.hand === 'AA') expect(d.open).toBe(true);
      if (d.hand === '72o') expect(d.open).toBe(false);
    }
  });
});

describe('spaced repetition', () => {
  it('a miss comes back after a few items; getting it right pushes it further out, then retires it', () => {
    let q: DrillQueue = { counter: 0, entries: [] };
    q = recordDrill(q, 'outs', 123, false);
    expect(q.entries).toEqual([{ kind: 'outs', seed: 123, box: 0, due: 4 }]);
    const rng = makeRng(1);
    for (let i = 0; i < 2; i++) { const n = nextDrill(q, ['outs'], rng.next); expect(n.review).toBe(false); q = recordDrill(q, 'outs', n.seed, true); }
    q = { ...q, counter: 4 };
    const back = nextDrill(q, ['outs'], rng.next);
    expect(back).toMatchObject({ seed: 123, review: true });
    q = recordDrill(q, 'outs', 123, true);
    expect(q.entries[0]).toMatchObject({ box: 1, due: 5 + 8 });
    q = recordDrill({ ...q, counter: 20 }, 'outs', 123, true);
    q = recordDrill({ ...q, counter: 50 }, 'outs', 123, true);
    expect(q.entries.find((e) => e.seed === 123)).toBeUndefined();
  });
});
