import { describe, it, expect } from 'vitest';
import { parseCards } from '../src/engine/cards';
import { Hand } from '../src/engine/hand';
import { inferRange, RANGE_GROUPS } from '../src/bots/inverse';
import { positionLabels } from '../src/bots/positions';
import { DEFAULT_STYLE } from '../src/bots/style';
import { makeProfile, sliders } from '../src/profiles/build';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { combosItem, combosLevelOf, combosSeed, countCombos, explain, rankOrder } from '../src/drills/combos';
import { groupsOn, misreadWeights, rangeFilterItem, rfVillains, scoreRangeFilter, startSliders } from '../src/drills/rangefilter';
import { freshSeed, makeDrill, nextDrill, recordDrill } from '../src/drills/drills';

const C = parseCards;

describe('combo counts', () => {
  it('counts pairs and unpaired hands with nothing removed', () => {
    expect(countCombos({ kind: 'pair', r: 7 }, [])).toBe(6);
    expect(countCombos({ kind: 'unpaired', hi: 12, lo: 11 }, [])).toBe(16);
    expect(countCombos({ kind: 'unpaired', hi: 12, lo: 11, suited: 's' }, [])).toBe(4);
    expect(countCombos({ kind: 'unpaired', hi: 12, lo: 11, suited: 'o' }, [])).toBe(12);
    expect(countCombos({ kind: 'pairRange', lo: 5, hi: 7 }, [])).toBe(18);
  });

  it('removes board cards', () => {
    const board = C('9h7c2d');
    expect(countCombos({ kind: 'pair', r: 7 }, board)).toBe(3); // one 9 on the board
    expect(explain({ kind: 'pair', r: 7 }, board)).toBe('One nine on the board → 3 left → 3 combos of 99.');
    expect(countCombos({ kind: 'unpaired', hi: 12, lo: 7 }, board)).toBe(12); // 4 aces × 3 nines
    expect(countCombos({ kind: 'pairRange', lo: 5, hi: 7 }, board)).toBe(12); // 77: 3, 88: 6, 99: 3
    expect(countCombos({ kind: 'flushDraw', suit: 2 }, C('Kh7h2d'))).toBe(10); // 13 hearts − ace − 2 seen
  });

  it('removes your hole cards too', () => {
    const board = C('9h7c2d');
    const hero = C('9s9c');
    expect(countCombos({ kind: 'pair', r: 7 }, [...board, ...hero])).toBe(0);
    expect(countCombos({ kind: 'pair', r: 7 }, [...board, C('9s')[0]])).toBe(1);
    expect(explain({ kind: 'pair', r: 7 }, board, C('9sKd'))).toMatch(/^One nine on the board and one in your hand → 2 left → 1 combo of 99/);
    // Suited combos die when either card of that suit is gone.
    expect(countCombos({ kind: 'unpaired', hi: 12, lo: 11, suited: 's' }, C('As2d3c'))).toBe(3);
    expect(countCombos({ kind: 'unpaired', hi: 12, lo: 11, suited: 'o' }, C('As2d3cKh'))).toBe(9 - 2);
  });

  it('builds the same question from the same seed, with the level carried in the seed', () => {
    for (const lvl of [0, 1, 2]) {
      const seed = combosSeed(12345, lvl);
      expect(combosLevelOf(seed)).toBe(lvl);
      const a = combosItem(seed), b = combosItem(seed);
      expect(a).toEqual(b);
      expect(a.level).toBe(lvl);
      if (lvl === 0) expect(a.hero).toEqual([]);
      else expect(a.hero).toHaveLength(2);
      for (const h of a.hands) expect(h.count).toBe(countCombos(h.spec, [...a.board, ...a.hero]));
    }
  });

  it('rank questions always have a clear order', () => {
    for (let s = 0; s < 60; s++) {
      const it = combosItem(combosSeed(s, s % 3));
      if (it.prompt !== 'rank') continue;
      expect(new Set(it.hands.map((h) => h.count)).size).toBe(3);
      const o = rankOrder(it.hands);
      expect(it.hands[o[0]].count).toBeGreaterThan(it.hands[o[2]].count);
    }
  });
});

describe('range filter', () => {
  const ps = placeholderProfiles();

  it('every step is a renormalized distribution, from the same seed every time', () => {
    for (let s = 0; s < 6; s++) {
      const a = rangeFilterItem(500 + s, ps)!;
      expect(a).not.toBeNull();
      expect(a.profileId).toBe(rfVillains(ps)[(500 + s) % ps.length].id);
      expect(rangeFilterItem(500 + s, ps)!.steps.map((x) => x.after)).toEqual(a.steps.map((x) => x.after));
      for (const st of [a.start, ...a.steps.flatMap((x) => [x.before, x.after])]) {
        expect(RANGE_GROUPS.reduce((t, g) => t + st[g], 0)).toBeCloseTo(1, 6);
      }
    }
  });

  it('a villain who never bluffs the river has no air after a river bet', () => {
    const honest = makeProfile({
      id: 'honest', name: 'Honest', sliders: sliders([5, 6, 10, 5, 1, 2, 10, 1]),
      quirks: [{ id: 'q', label: 'Only bets the river with a made hand', when: [{ kind: 'street', street: 'river' }], then: { kind: 'onlyRaiseWith', buckets: ['nuts', 'strong', 'medium', 'weakMade'] } }],
    });
    const seats = [{ playerId: 'honest', stack: 200 }, { playerId: 'hero', stack: 200 }];
    const board = C('Kd8s4c2hJs');
    const h = new Hand({ sb: 1, bb: 2, seats, button: 0, deckSeed: 7, preset: { hole: { hero: C('9c9d') }, board } });
    // Heads-up: the villain is the button. Limp, check; check down to the river; the villain bets the river.
    h.act({ type: 'call' }); h.act({ type: 'check' });
    for (let k = 0; k < 2; k++) { h.act({ type: 'check' }); h.act({ type: 'check' }); } // flop, turn
    h.act({ type: 'check' }); // you check the river
    h.act({ type: 'raise', to: 3 });
    const vi = h.players.findIndex((p) => p.playerId === 'honest');
    const r = inferRange(h, vi, { profile: honest, sliders: startSliders(honest), style: DEFAULT_STYLE, labels: positionLabels(2), dead: [...C('9c9d'), ...board] });
    const g = groupsOn(r.weights, board, C('9c9d')).groups;
    expect(g.air).toBe(0);
    expect(RANGE_GROUPS.reduce((t, k) => t + g[k], 0)).toBeCloseTo(1, 6);

    // The same line from a low-bluff player without the rule: still a little air, since the bot can bluff.
    const shy = makeProfile({ id: 'honest', name: 'Shy', sliders: sliders([5, 6, 10, 5, 1, 2, 10, 1]) });
    const r2 = inferRange(h, vi, { profile: shy, sliders: startSliders(shy), style: DEFAULT_STYLE, labels: positionLabels(2), dead: [...C('9c9d'), ...board] });
    expect(groupsOn(r2.weights, board, C('9c9d')).groups.air).toBeGreaterThan(0);
  });

  it('scores the average per-group error and the worst step', () => {
    const it = rangeFilterItem(77, ps)!;
    const perfect = scoreRangeFilter(it, it.steps.map((s) => s.after));
    expect(perfect.avg).toBe(0);
    const off = scoreRangeFilter(it, it.steps.map((s, i) => (i === 1 ? { strong: 1, pair: 0, draw: 0, air: 0 } : s.after)));
    expect(off.worst).toBe(1);
    expect(off.avg).toBeGreaterThan(0);
  });

  it('leans toward the players you misread', () => {
    const vs = rfVillains(ps);
    const target = vs[3].id;
    const answers = Array.from({ length: 10 }, () => ({ skill: 'player', villainId: target, correct: false }));
    const w = misreadWeights(vs, answers);
    expect(w[3]).toBe(21);
    let hits = 0;
    let x = 1;
    const rand = () => ((x = (x * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 400; i++) if (freshSeed('rangefilter', rand, { profiles: ps, answers }) % vs.length === 3) hits++;
    expect(hits / 400).toBeGreaterThan(0.5); // 21 of 28 weight
  });

  it('plugs into the review queue like the other drills', () => {
    let q = { counter: 0, entries: [] as { kind: 'combos' | 'rangefilter'; seed: number; box: number; due: number }[] };
    q = recordDrill(q, 'rangefilter', 501, false) as typeof q;
    q = { ...q, counter: q.counter + 3 };
    const n = nextDrill(q, ['combos', 'rangefilter'], Math.random, { profiles: ps });
    expect(n).toEqual({ kind: 'rangefilter', seed: 501, review: true });
    const d = makeDrill('rangefilter', 501, ps);
    expect(d.kind).toBe('rangefilter');
  });
});
