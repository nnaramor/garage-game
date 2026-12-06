import { describe, it, expect } from 'vitest';
import { DEFAULT_RULES } from '../src/engine/session';
import { GameController } from '../src/game/controller';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { policy, straddleChance } from '../src/bots/policy';
import { positionLabels } from '../src/bots/positions';
import { makeProfile, sliders } from '../src/profiles/build';
import { parseCards } from '../src/engine/cards';
import { replayHand } from '../src/hero/stats';
import { recentActions } from '../src/ui/table/handView';
import { mkHand, idx, who, checkDown } from './helpers';

// Button at seat 0, so the order is: small blind, big blind, straddle seat, double-straddle seat, ..., button.
const six = (): [string, number][] => [['btn', 200], ['sb', 200], ['bb', 200], ['s1', 200], ['s2', 200], ['x', 200]];
const asks = (yes: Record<string, number>) => (id: string, level: 1 | 2) => (yes[id] ?? 0) >= level;

describe('straddles', () => {
  it('a straddle is twice the big blind, from the seat after it, and that seat acts last before the flop', () => {
    const h = mkHand(six(), { cfg: { straddle: asks({ s1: 1 }) } });
    expect(h.straddles).toBe(1);
    expect(h.bigPost).toBe(4);
    expect(h.players[idx(h, 's1')].committed).toBe(4);
    expect(h.currentBet).toBe(4);
    expect(who(h)).toBe('s2');
    expect(h.legal().callAmount).toBe(4);
    expect(h.legal().minRaiseTo).toBe(8);
    // Everyone calls; the big blind can't check, it owes 2 more; the straddler gets the option.
    for (const id of ['s2', 'x', 'btn', 'sb', 'bb']) { expect(who(h)).toBe(id); h.act({ type: 'call' }); }
    expect(who(h)).toBe('s1');
    expect(h.legal().canCheck).toBe(true);
    h.act({ type: 'check' });
    expect(h.street).toBe('flop');
    expect(h.pot).toBe(24);
  });

  it('a double straddle only after a straddle, at four times the big blind', () => {
    const h = mkHand(six(), { cfg: { straddle: asks({ s1: 1, s2: 2 }) } });
    expect(h.straddles).toBe(2);
    expect(h.players[idx(h, 's2')].committed).toBe(8);
    expect(who(h)).toBe('x');
    expect(h.legal().minRaiseTo).toBe(16);
    // No straddle, no double: s2 wanted to, but s1 didn't go first.
    const n = mkHand(six(), { cfg: { straddle: asks({ s2: 2 }) } });
    expect(n.straddles).toBe(0);
    expect(n.players[idx(n, 's2')].committed).toBe(0);
    expect(who(n)).toBe('s1');
  });

  it('never from a blind, and never heads-up', () => {
    // Three-handed the seat after the big blind is the button; the next one would be the small blind.
    const three = mkHand([['btn', 200], ['sb', 200], ['bb', 200]], { cfg: { straddle: () => true } });
    expect(three.straddles).toBe(1);
    expect(three.players[idx(three, 'btn')].committed).toBe(4);
    expect(three.players[idx(three, 'sb')].committed).toBe(1);
    const two = mkHand([['btn', 200], ['bb', 200]], { cfg: { straddle: () => true } });
    expect(two.straddles).toBe(0);
  });

  it('the feed says who straddled, and a replay posts the same straddles', () => {
    const h = mkHand(six(), { cfg: { straddle: asks({ s1: 1, s2: 2 }) } });
    const lines = recentActions(h, (i) => h.players[i].playerId, 5);
    expect(lines).toEqual(['s1 straddles $4', 's2 double straddles $8']);
    checkDown(h);
    const rec = { sb: 1, bb: 2, button: 0, deckSeed: 1, straddles: h.straddles, players: h.players.map((p) => ({ playerId: p.playerId, seat: p.seat, startStack: p.startStack, hole: p.hole, position: '' })), events: h.events } as unknown as Parameters<typeof replayHand>[0];
    const r = replayHand(rec);
    expect(r.straddles).toBe(2);
    expect(r.bigPost).toBe(8);
  });

  it('the straddler defends a raise like a big blind, not like the first seat', () => {
    const bot = makeProfile({ id: 'p', name: 'P', sliders: sliders([5, 5, 6, 5, 5, 3, 8, 3], 'high') });
    const v = { loose: 5, aggro: 5, skill: 6, sticky: 5, bluff: 5, tilt: 3, attention: 8, swagger: 1 };
    // The button raises to 4 big posts and everyone folds round: once to a straddler, once (no straddle) to the big blind.
    const facing = (straddle: boolean, defender: string) => {
      const h = mkHand(six(), { cfg: { straddle: asks(straddle ? { s1: 1 } : {}) }, seed: 2 });
      while (who(h) !== 'btn') h.act({ type: 'fold' });
      h.act({ type: 'raise', to: 4 * h.bigPost });
      while (who(h) !== defender) h.act({ type: 'fold' });
      return { hand: h, idx: idx(h, defender), legal: h.legal(), labels: positionLabels(6), bb: h.bigPost };
    };
    const asStraddler = facing(true, 's1'), asBB = facing(false, 'bb');
    for (const hole of ['Jd7s', '9d7s', 'Tc6d', 'Kc4h', 'Qs9s'].map(parseCards)) {
      expect(policy(bot, v, asStraddler, hole, false).fold).toBeCloseTo(policy(bot, v, asBB, hole, false).fold, 1);
    }
  });

  it('gamblers straddle, careful players almost never do, and doubling is rarer', () => {
    const calm = { loose: 3, aggro: 3, swagger: 2 };
    const wild = { loose: 9, aggro: 9, swagger: 9 };
    expect(straddleChance(calm, 1)).toBe(0);
    expect(straddleChance(wild, 1)).toBeGreaterThan(0.2);
    expect(straddleChance(wild, 2)).toBeLessThan(straddleChance(wild, 1));
    // A profile's own setting wins over its sliders.
    expect(straddleChance(calm, 1, 10)).toBeCloseTo(0.9);
    expect(straddleChance(wild, 1, 0)).toBe(0);
  });

  it('at the table: your straddle is for one hand, bots straddle sometimes, and records keep it', () => {
    const ps = placeholderProfiles().map((p) => ({ ...p, sliders: { ...p.sliders, aggro: { value: 9, confidence: 'high' as const }, swagger: { value: 9, confidence: 'high' as const } } }));
    const c = new GameController(ps, { roster: ['ph_alex', 'ph_sam', 'ph_jordan', 'ph_casey', 'ph_riley'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 4 });
    let botStraddles = 0, heroStraddled = 0, offered = 0;
    for (let n = 0; n < 60; n++) {
      const h = c.startHand();
      expect(c.heroStraddleNext).toBe(false);
      while (!h.done) {
        if (c.isHeroTurn()) { const L = h.legal(); c.heroAct(L.canCheck ? { type: 'check' } : { type: 'fold' }); } else c.botStep();
      }
      const seat = c.straddleSeatNext();
      if (seat === 'straddle') { offered++; c.heroStraddleNext = true; }
      const rec = c.finishHand();
      expect(rec.straddles ?? 0).toBe(h.straddles);
      const posts = h.events.filter((e) => e.kind === 'post' && e.blind === 'straddle');
      if (posts.some((e) => e.kind === 'post' && h.players[e.player].playerId === 'hero')) heroStraddled++;
      else botStraddles += posts.length;
      if (seat === 'straddle') {
        // The seat we were told about is the one we get next hand.
        const next = c.startHand();
        expect(next.players[2].playerId).toBe('hero');
        expect(next.events.some((e) => e.kind === 'post' && e.blind === 'straddle' && next.players[e.player].playerId === 'hero')).toBe(true);
        while (!next.done) {
          if (c.isHeroTurn()) { const L = next.legal(); c.heroAct(L.canCheck ? { type: 'check' } : { type: 'fold' }); } else c.botStep();
        }
        heroStraddled++;
        c.finishHand();
      }
    }
    expect(offered).toBeGreaterThan(3);
    expect(heroStraddled).toBeGreaterThanOrEqual(offered);
    expect(botStraddles).toBeGreaterThan(3);
  });

  it('no straddles in a tournament', () => {
    const rules = { ...DEFAULT_RULES, tournament: { levels: [[1, 2] as [number, number]], handsPerLevel: 99 } } as unknown as typeof DEFAULT_RULES;
    const c = new GameController(placeholderProfiles(), { roster: ['ph_alex', 'ph_sam', 'ph_jordan', 'ph_casey', 'ph_riley'], neighbors: 0, mode: 'blind', rules, seed: 4 });
    for (let n = 0; n < 6; n++) {
      c.heroStraddleNext = true;
      expect(c.straddleSeatNext()).toBeNull();
      const h = c.startHand();
      expect(h.straddles).toBe(0);
      checkDown(h);
      c.finishHand();
    }
  });
});
