import { describe, it, expect } from 'vitest';
import { parseCards } from '../src/engine/cards';
import { DEFAULT_RULES } from '../src/engine/session';
import { GameController } from '../src/game/controller';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { makeProfile, sliders } from '../src/profiles/build';
import { blindChance, policy } from '../src/bots/policy';
import { positionLabels } from '../src/bots/positions';
import { inferRange } from '../src/bots/inverse';
import { noLookAt, noLookCredence } from '../src/bots/peek';
import { BanterEngine } from '../src/banter/banter';
import { mkHand, idx } from './helpers';

const ps = placeholderProfiles();
const bot = makeProfile({ id: 'bot', name: 'Bot', sliders: sliders([5, 5, 6, 5, 5, 3, 8, 3], 'high') });
const v = { loose: 5, aggro: 5, skill: 6, sticky: 5, bluff: 5, tilt: 3, attention: 8, swagger: 1 };

function table(seed = 8) {
  const c = new GameController(ps, { roster: ['ph_alex', 'ph_sam', 'ph_jordan', 'ph_casey', 'ph_riley'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed });
  c.peekMode = true;
  return c;
}

describe('"haven\'t even looked"', () => {
  it('beginners believe it more than sharp players', () => {
    expect(noLookCredence(1)).toBeGreaterThan(noLookCredence(5));
    expect(noLookCredence(5)).toBeGreaterThan(noLookCredence(10));
    expect(noLookCredence(10)).toBeGreaterThan(0);
  });

  it('true: nobody can catch you, and everyone believes you as much as they can', () => {
    const c = table();
    c.startHand();
    while (!c.isHeroTurn()) c.botStep();
    expect(c.heroNeverLooked).toBe(true);
    const claim = c.heroClaimNoLook()!;
    expect(claim.honest).toBe(true);
    expect(claim.verdicts.every((x) => !x.caught && x.credence > 0)).toBe(true);
    expect(c.canClaimNoLook()).toBe(false); // once a hand
  });

  it('a lie: whoever saw you look knows better, and gets an eye on their seat', () => {
    const c = table();
    const h = c.startHand();
    while (!c.isHeroTurn()) c.botStep();
    for (let k = 0; k < 5; k++) c.heroPeek();
    const before = h.players.filter((p) => p.playerId !== 'hero' && c.sawPeek(p.playerId));
    expect(before).toHaveLength(0); // deal looks are invisible until you claim
    const claim = c.heroClaimNoLook()!;
    expect(claim.honest).toBe(false);
    const caught = claim.verdicts.filter((x) => x.caught);
    expect(caught.length).toBeGreaterThan(0);
    for (const x of claim.verdicts) {
      const i = idx(h, x.id);
      expect(c.sawPeek(x.id)).toBe(x.caught);
      expect(c.spotExtras(i).noLook).toBe(x.caught ? undefined : x.credence);
    }
  });

  it('only in peek mode: with your cards face up there is nothing to claim', () => {
    const c = table();
    c.peekMode = false;
    c.startHand();
    c.peekMode = false;
    expect(c.canClaimNoLook()).toBe(false);
    expect(c.heroNeverLooked).toBe(false);
  });

  it('a believer calls your bet lighter, after the flop and before it', () => {
    // After the flop: you bet the turn into its middle pair.
    const h = mkHand([['bot', 200], ['hero', 200]], { hole: { bot: '8s7d', hero: 'Ah5c' }, board: 'Kh8c3d2s7s', seed: 3 });
    h.act({ type: 'call' }); h.act({ type: 'check' });
    h.act({ type: 'check' }); h.act({ type: 'check' });
    h.act({ type: 'raise', to: 10 });
    const spot = { hand: h, idx: idx(h, 'bot'), legal: h.legal(), labels: positionLabels(2), bb: 2, heroIdx: idx(h, 'hero') };
    const plain = policy(bot, v, spot, parseCards('8s7d'), false);
    const believes = policy(bot, v, { ...spot, noLook: 0.9 }, parseCards('8s7d'), false);
    expect(believes.fold).toBeLessThan(plain.fold);

    // Before the flop, six-handed: you raise, it folds to the button, which calls wider against a blind raise.
    const q = mkHand([['bot', 200], ['a', 200], ['b', 200], ['hero', 200], ['c', 200], ['d', 200]], { seed: 5 });
    q.act({ type: 'raise', to: 8 }); q.act({ type: 'fold' }); q.act({ type: 'fold' });
    const pre = { hand: q, idx: idx(q, 'bot'), legal: q.legal(), labels: positionLabels(6), bb: 2, heroIdx: idx(q, 'hero') };
    let wider = 0;
    for (const hole of ['Jd7s', '9d7s', 'Tc7d'].map(parseCards)) {
      if (policy(bot, v, { ...pre, noLook: 0.9 }, hole, false).fold < 0.5 * policy(bot, v, pre, hole, false).fold) wider++;
    }
    expect(wider).toBe(3);
  });

  it('reading a range back applies the claim only from when you made it', () => {
    const h = mkHand([['bot', 200], ['hero', 200]], { hole: { bot: '8s7d', hero: 'Ah5c' }, board: 'Kh8c3d2s7s', seed: 3 });
    h.act({ type: 'call' }); h.act({ type: 'check' });
    h.act({ type: 'check' }); h.act({ type: 'check' });
    h.act({ type: 'raise', to: 10 });
    h.act({ type: 'call' });
    const ctx = { profile: bot, sliders: v, labels: positionLabels(2), dead: [...parseCards('Ah5c'), ...h.board], spotExtras: { heroIdx: idx(h, 'hero') } };
    const at = h.events.findIndex((e) => e.kind === 'action' && e.street === 'turn');
    const claim = { at, honest: true, verdicts: [{ id: 'bot', caught: false, credence: 0.9 }] };
    const plain = inferRange(h, idx(h, 'bot'), ctx);
    const claimed = inferRange(h, idx(h, 'bot'), { ...ctx, extrasAt: (k) => ({ noLook: noLookAt(claim, 'bot', k) }) });
    const late = inferRange(h, idx(h, 'bot'), { ...ctx, extrasAt: (k) => ({ noLook: noLookAt({ ...claim, at: h.events.length }, 'bot', k) }) });
    expect(claimed.combos).not.toBeCloseTo(plain.combos, 3);
    expect(late.combos).toBeCloseTo(plain.combos, 6);
  });

  it('someone who saw you look calls you on it', () => {
    const c = table();
    const h = c.startHand();
    while (!c.isHeroTurn()) c.botStep();
    for (let k = 0; k < 8; k++) c.heroPeek();
    c.heroClaimNoLook();
    const caught = c.noLookClaim!.verdicts.filter((x) => x.caught).map((x) => x.id);
    expect(caught.length).toBeGreaterThan(0);
    let r = 0;
    const said = new BanterEngine(() => ((r = (r * 9301 + 49297) % 233280) / 233280)).onHeroChat(c, 'noLook');
    expect(said.hero[0].text.length).toBeGreaterThan(0);
    const callouts = said.replies.filter((x) => caught.includes(x.playerId));
    expect(callouts.length).toBeGreaterThan(0);
    expect(h.done).toBe(false);
  });
});

describe('bots that play blind', () => {
  it('only show-offs do it', () => {
    expect(blindChance(5)).toBe(0);
    expect(blindChance(10)).toBeGreaterThan(blindChance(7));
  });

  it("a blind bot's cards don't enter its decisions, so its range is any two cards", () => {
    const h = mkHand([['bot', 200], ['hero', 200]], { hole: { bot: '8s7d', hero: 'Ah5c' }, board: 'Kh8c3d2s7s', seed: 3 });
    h.act({ type: 'raise', to: 6 }); h.act({ type: 'call' });
    h.act({ type: 'check' });
    const spot = { hand: h, idx: idx(h, 'bot'), legal: h.legal(), labels: positionLabels(2), bb: 2, heroIdx: idx(h, 'hero'), blind: true };
    const a = policy(bot, v, spot, parseCards('AsAd'), false), b = policy(bot, v, spot, parseCards('7c2d'), false);
    expect(a).toEqual(b);
    h.act({ type: 'raise', to: 8 });
    h.act({ type: 'call' });
    const r = inferRange(h, idx(h, 'bot'), { profile: bot, sliders: v, labels: positionLabels(2), dead: [...parseCards('Ah5c'), ...h.board.slice(0, 3)], spotExtras: { blind: true } });
    const live = [...r.weights].filter((w) => w > 0);
    expect(Math.max(...live) / Math.min(...live)).toBeCloseTo(1, 6);
  });

  it('at the table: show-offs sometimes play blind, never peek while blind, and it goes in the record', () => {
    const showoffs = ps.map((p) => ({ ...p, sliders: { ...p.sliders, swagger: { value: 10, confidence: 'high' as const } }, memory: 1 }));
    const c = new GameController(showoffs, { roster: ['ph_alex', 'ph_sam', 'ph_jordan', 'ph_casey'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 21 });
    let blindHands = 0;
    for (let n = 0; n < 200; n++) {
      const h = c.startHand();
      const blind = c.blindBots();
      while (!h.done) {
        if (c.isHeroTurn()) { const L = h.legal(); c.heroAct(L.canCheck ? { type: 'check' } : { type: 'call' }); } else c.botStep();
      }
      for (const b of c.botPeeks) expect(blind).not.toContain(b.playerId);
      const rec = c.finishHand();
      if (blind.length) { blindHands++; expect(rec.blindBots).toEqual(blind); }
    }
    expect(blindHands).toBeGreaterThan(10);
  });
});
