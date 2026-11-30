import { describe, it, expect } from 'vitest';
import { parseCards } from '../src/engine/cards';
import { comboIndex } from '../src/equity/combos';
import { inferRange } from '../src/bots/inverse';
import { positionLabels } from '../src/bots/positions';
import { makeProfile, sliders, sliderValues } from '../src/profiles/build';
import { mkHand, idx } from './helpers';

const rock = makeProfile({ id: 'rock', name: 'Rock', sliders: sliders([2, 4, 6, 3, 1, 3, 10, 1]) });
const station = makeProfile({ id: 'st', name: 'Station', sliders: sliders([9, 2, 2, 9, 2, 3, 10, 2]) });
const lowSkillBettor = makeProfile({ id: 'lsb', name: 'Leaky', sliders: sliders([6, 6, 1, 5, 3, 3, 10, 2]) });

function ctxFor(p: typeof rock, h: ReturnType<typeof mkHand>, heroId: string) {
  return { profile: p, sliders: sliderValues(p.sliders), labels: positionLabels(h.players.length), dead: [...h.players[idx(h, heroId)].hole, ...h.board] };
}

describe('range inversion', () => {
  it('a tight player who raised first in holds a narrow, strong range', () => {
    const h = mkHand([['btn', 200], ['sb', 200], ['bb', 200], ['v', 200]], { hole: { btn: '7c2d' }, seed: 4 });
    h.act({ type: 'raise', to: 6 }); // v (UTG) raises
    const r = inferRange(h, idx(h, 'v'), ctxFor(rock, h, 'btn'));
    expect(r.combos).toBeLessThan(150);
    expect(r.weights[comboIndex(...(parseCards('AhAs') as [number, number]))]).toBeGreaterThan(0.3);
    expect(r.weights[comboIndex(...(parseCards('9h4c') as [number, number]))]).toBeLessThan(0.05);
  });

  it('a loose player who limped has a much wider range', () => {
    const h = mkHand([['btn', 200], ['sb', 200], ['bb', 200], ['v', 200]], { hole: { btn: '7c2d' }, seed: 4 });
    h.act({ type: 'call' }); // v limps
    const tight = inferRange(h, idx(h, 'v'), ctxFor(rock, h, 'btn'));
    const loose = inferRange(h, idx(h, 'v'), ctxFor(station, h, 'btn'));
    expect(loose.combos).toBeGreaterThan(tight.combos * 2);
  });

  it("removes combos that use the reader's own cards or the board", () => {
    const h = mkHand([['btn', 200], ['bb', 200]], { hole: { btn: 'AhAs' }, seed: 2 });
    h.act({ type: 'call' });
    const r = inferRange(h, idx(h, 'bb'), ctxFor(station, h, 'btn'));
    expect(r.weights[comboIndex(...(parseCards('AhKd') as [number, number]))]).toBe(0);
  });

  it("a low-skill player's big bet means a strong hand", () => {
    const h = mkHand([['btn', 200], ['bb', 200]], { hole: { btn: '7c2d' }, board: 'Kh8s3dQc2h', seed: 6 });
    h.act({ type: 'call' });
    h.act({ type: 'check' }); // flop: bb to act first
    h.act({ type: 'raise', to: 4 }); // bb pots it
    const r = inferRange(h, idx(h, 'bb'), ctxFor(lowSkillBettor, h, 'btn'));
    expect(r.groups.strong + r.groups.pair).toBeGreaterThan(r.groups.air);
    const sum = r.groups.strong + r.groups.pair + r.groups.draw + r.groups.air;
    expect(sum).toBeCloseTo(1, 5);
  });

  it('runs fast enough for the UI', () => {
    const h = mkHand([['btn', 200], ['bb', 200], ['x', 200]], { hole: { btn: '7c2d' }, board: 'Kh8s3dQc2h', seed: 6 });
    while (h.street !== 'turn' && !h.done) { const L = h.legal(); h.act(L.canCheck ? { type: 'raise', to: Math.max(L.minRaiseTo, 6) } : { type: 'call' }); }
    const t0 = performance.now();
    inferRange(h, idx(h, 'bb'), ctxFor(lowSkillBettor, h, 'btn'));
    expect(performance.now() - t0).toBeLessThan(400);
  });
});
