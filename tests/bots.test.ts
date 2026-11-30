import { describe, it, expect } from 'vitest';
import { Hand } from '../src/engine/hand';
import { makeRng, type Rng } from '../src/engine/rng';
import { parseCards } from '../src/engine/cards';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { makeProfile, sliders } from '../src/profiles/build';
import type { Profile } from '../src/profiles/types';
import { newRuntime, afterHand, effectiveSliders, type BotRuntime } from '../src/bots/runtime';
import { dealBot, decide } from '../src/bots/bot';
import { positionLabels } from '../src/bots/positions';
import { classify } from '../src/bots/buckets';

function sim(profiles: Profile[], hands: number, seed: number, setup?: (h: number) => Record<string, string> | undefined) {
  const rng = makeRng(seed);
  const rts = new Map<string, BotRuntime>(profiles.map((p) => [p.id, newRuntime(p, rng)]));
  const stats = new Map<string, { dealt: number; vpip: number; aggr: number; passive: number; folds: number }>();
  for (const p of profiles) stats.set(p.id, { dealt: 0, vpip: 0, aggr: 0, passive: 0, folds: 0 });
  const decisions: { id: string; action: string; hole: string }[] = [];
  for (let n = 0; n < hands; n++) {
    const seats = profiles.map((p) => ({ playerId: p.id, stack: 200 }));
    const preset = setup?.(n);
    const hole: Record<string, number[]> = {};
    if (preset) for (const [id, cs] of Object.entries(preset)) hole[id] = parseCards(cs);
    const h = new Hand({ sb: 1, bb: 2, seats, button: n % profiles.length, deckSeed: rng.int(1e9), preset: { hole } });
    const labels = positionLabels(h.players.length);
    const hs = new Map(h.players.map((pl) => [pl.playerId, dealBot(rts.get(pl.playerId)!, byId(profiles, pl.playerId), pl.hole, rng)]));
    const vol = new Set<string>();
    while (!h.done) {
      const i = h.toAct;
      const pl = h.players[i];
      const p = byId(profiles, pl.playerId);
      const { action } = decide(h, i, labels, p, rts.get(p.id)!, hs.get(p.id)!, rng);
      const st = stats.get(p.id)!;
      if (action.type === 'raise') st.aggr++;
      if (action.type === 'call' || action.type === 'check') st.passive++;
      if (action.type === 'fold') st.folds++;
      if (h.street === 'preflop' && (action.type === 'call' || action.type === 'raise')) vol.add(p.id);
      decisions.push({ id: p.id, action: action.type, hole: pl.hole.join(',') });
      h.act(action);
    }
    for (const pl of h.players) {
      const st = stats.get(pl.playerId)!;
      st.dealt++;
      if (vol.has(pl.playerId)) st.vpip++;
      afterHand(rts.get(pl.playerId)!, byId(profiles, pl.playerId), { netBB: h.result!.net[h.players.indexOf(pl)] / 2, voluntary: vol.has(pl.playerId), badBeat: false }, rng);
    }
  }
  return { stats, decisions, rts };
}
const byId = (ps: Profile[], id: string) => ps.find((p) => p.id === id)!;
const vpip = (s: { dealt: number; vpip: number }) => s.vpip / s.dealt;

describe('positions', () => {
  it('names seats for 9, 6 and 2 players', () => {
    expect(positionLabels(9)).toEqual(['SB', 'BB', 'UTG', 'UTG+1', 'MP', 'LJ', 'HJ', 'CO', 'BTN']);
    expect(positionLabels(6)).toEqual(['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN']);
    expect(positionLabels(3)).toEqual(['SB', 'BB', 'BTN']);
    expect(positionLabels(2)).toEqual(['BB', 'BTN']);
  });
});

describe('hand buckets', () => {
  const b = (hole: string, board: string) => classify(parseCards(hole), parseCards(board)).bucket;
  it('nut flush', () => expect(b('AhQh', '2h7h9hKcJd')).toBe('nuts'));
  it('set', () => expect(b('7c7d', '7hKs2c')).toBe('strong'));
  it('top pair good kicker', () => expect(b('AsKd', 'Kh7c2s')).toBe('strong'));
  it('top pair weak kicker', () => expect(b('Ks4d', 'Kh7c2s')).toBe('medium'));
  it('bottom pair', () => expect(b('2s3d', 'Kh7c2c')).toBe('weakMade'));
  it('flush draw', () => expect(b('Ah5h', 'Kh7h2c')).toBe('strongDraw'));
  it('open-ended straight draw', () => expect(b('8c9d', 'Th7s2c')).toBe('strongDraw'));
  it('gutshot', () => expect(b('8c9d', 'Jh7s2c')).toBe('weakDraw'));
  it('no draw when two cards are missing', () => expect(b('8c9d', 'Qh7s2c')).toBe('air'));
  it('air on the river', () => expect(b('Ah5h', 'Kh7h2c9s3d')).toBe('air'));
  it('top pair plus flush draw counts as strong', () => expect(b('Ks4s', 'Kh7s2s')).toBe('strong'));
  it('the mockup hand: nut flush draw on the turn', () => expect(b('Ah7h', 'Kh9h4c2s')).toBe('strongDraw'));
});

describe('bots', () => {
  const ph = placeholderProfiles();
  const P = (id: string) => ph.find((p) => p.id === id)!;

  it('never make an illegal move across thousands of hands', () => {
    expect(() => sim(ph, 3000, 1)).not.toThrow();
  });

  it('are deterministic for a seed', () => {
    const a = sim(ph, 200, 42).decisions;
    const b = sim(ph, 200, 42).decisions;
    expect(a).toEqual(b);
  });

  it('loose players play more hands than tight ones', () => {
    const { stats } = sim(ph, 3000, 7);
    const station = vpip(stats.get('ph_jordan')!);
    const rock = vpip(stats.get('ph_alex')!);
    const maniac = vpip(stats.get('ph_casey')!);
    expect(station).toBeGreaterThan(rock * 2);
    expect(maniac).toBeGreaterThan(rock * 2);
    expect(rock).toBeLessThan(0.2);
  });

  it('aggressive players bet and raise more than passive ones', () => {
    const { stats } = sim(ph, 3000, 9);
    const af = (id: string) => { const s = stats.get(id)!; return s.aggr / Math.max(1, s.passive); };
    expect(af('ph_casey')).toBeGreaterThan(af('ph_jordan') * 3);
  });

  it('a "never folds AA/KK" quirk holds', () => {
    const jamie = P('ph_jamie');
    const { decisions } = sim([jamie, P('ph_casey'), P('ph_sam')], 400, 3, () => ({ ph_jamie: 'AhAd' }));
    const jd = decisions.filter((d) => d.id === 'ph_jamie');
    expect(jd.length).toBeGreaterThan(400);
    expect(jd.some((d) => d.action === 'fold')).toBe(false);
  });

  it('the sleeper wakes up for a few hands and goes back to sleep', () => {
    const riley = P('ph_riley');
    const rng = makeRng(5);
    const rt = newRuntime(riley, rng);
    const seen: string[] = [];
    for (let i = 0; i < 300; i++) {
      afterHand(rt, riley, { netBB: 0, voluntary: false, badBeat: false }, rng);
      seen.push(rt.stateId!);
    }
    const awake = seen.filter((s) => s === 'awake').length;
    expect(awake).toBeGreaterThan(10);
    expect(awake).toBeLessThan(150);
    // Every awake stretch lasts 2–3 hands.
    const runs = seen.join(' ').split(/asleep/).map((r) => r.trim().split(/\s+/).filter(Boolean).length).filter((n) => n > 0);
    expect(Math.min(...runs)).toBeGreaterThanOrEqual(2);
    expect(Math.max(...runs)).toBeLessThanOrEqual(3);
    expect(effectiveSliders(rt, riley).aggro).not.toBe(rt.base.aggro);
  });

  it('a bad beat can tilt the tilter, and it wears off', () => {
    const morgan = P('ph_morgan');
    const rng = makeRng(8);
    const rt = newRuntime(morgan, rng);
    let tilted = false;
    for (let i = 0; i < 20 && !tilted; i++) {
      afterHand(rt, morgan, { netBB: -40, voluntary: true, badBeat: true }, rng);
      tilted = rt.stateId === 'tilted';
    }
    expect(tilted).toBe(true);
    for (let i = 0; i < 15; i++) afterHand(rt, morgan, { netBB: 0, voluntary: false, badBeat: false }, rng);
    expect(rt.stateId).toBe('calm');
  });

  it('drift stays within the confidence band', () => {
    const p = makeProfile({ id: 'x', name: 'X', sliders: sliders([5, 5, 5, 5, 5, 5, 5, 5], ['low', 'med', 'high', 'low', 'low', 'low', 'low', 'low']) });
    const rng: Rng = makeRng(1);
    for (let i = 0; i < 200; i++) {
      const rt = newRuntime(p, rng);
      expect(Math.abs(rt.base.loose - 5)).toBeLessThanOrEqual(1);
      expect(Math.abs(rt.base.aggro - 5)).toBeLessThanOrEqual(0.5);
      expect(rt.base.skill).toBe(5);
    }
  });
});
