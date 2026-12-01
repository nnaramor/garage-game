import { describe, it, expect } from 'vitest';
import { makeRng } from '../src/engine/rng';
import { DEFAULT_RULES } from '../src/engine/session';
import { GameController, HERO } from '../src/game/controller';
import { BanterEngine, bountyContext } from '../src/banter/banter';
import { GENERIC, HERO_BOUNTY, LEAK } from '../src/banter/lines';
import { boardTexture } from '../src/banter/banter';
import { STOCK } from '../src/banter/stock';

const LEAKS = new Set(Object.values(LEAK).flat());
import { parseCards } from '../src/engine/cards';
import { makeProfile, sliders } from '../src/profiles/build';
import { placeholderProfiles } from '../src/profiles/placeholders';
import type { Profile } from '../src/profiles/types';

const stickler = makeProfile({
  id: 'stickler', name: 'Stickler', sliders: sliders([3, 2, 5, 2, 2, 3, 7, 1]),
  banter: {
    correctTerm: [
      { text: "That wasn't a check-raise. He bet." },
      { text: "That's the turn, not the flop." },
      { text: 'Not a string bet.' },
    ],
  },
});
const sleeper = placeholderProfiles().find((p) => p.id === 'ph_riley')!;
const leaky = makeProfile({ id: 'leaky', name: 'Leaky', sliders: sliders([7, 8, 2, 5, 5, 3, 10, 2]) });
const sharp = makeProfile({ id: 'sharp', name: 'Sharp', sliders: sliders([6, 8, 9, 4, 6, 2, 10, 2]) });

function game(ps: Profile[], seed = 3) {
  return new GameController(ps, { roster: ps.map((p) => p.id), neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed });
}

describe('banter', () => {
  it('picks state-specific lines when the player is in that state', () => {
    const b = new BanterEngine(makeRng(1).next);
    for (let i = 0; i < 20; i++) expect(b.line(sleeper, 'stateEnter', 'asleep')).toBe('*yawns*');
    expect(b.line(sleeper, 'stateEnter', 'awake')).toBe('Wait, is it on me? Raise.');
  });

  it('falls back to stock lines for blank sheets', () => {
    const blank = makeProfile({ id: 'b', name: 'Blank' });
    const b = new BanterEngine(makeRng(2).next);
    expect(b.line(blank, 'wonPot', null)).toBeTruthy();
  });

  it('the rules guy corrects you every time, with the matching correction, and the count goes up', () => {
    const g = game([stickler, sharp]);
    const b = new BanterEngine(makeRng(4).next);
    g.startHand();
    for (let i = 1; i <= 6; i++) {
      const { hero, replies } = b.onHeroChat(g, 'rules');
      expect(hero[0].playerId).toBe(HERO);
      const c = replies.find((r) => r.playerId === 'stickler')!;
      expect(c.correction).toBe(i);
      if (/check-raise/i.test(hero[0].text)) expect(c.text).toMatch(/check-raise/i);
      if (/string/i.test(hero[0].text)) expect(c.text).toMatch(/string/i);
    }
    expect(g.corrections).toBe(6);
  });

  it('never uses the same rules misuse twice in a row', () => {
    const g = game([stickler, sharp]);
    const b = new BanterEngine(makeRng(5).next);
    g.startHand();
    let last = '';
    for (let i = 0; i < 30; i++) {
      const m = b.pickMisuse(g);
      expect(m.id).not.toBe(last);
      last = m.id;
    }
  });

  it('low-skill players leak hand strength when they bet; skilled players never do', () => {
    const count = (p: Profile) => {
      const g = game([p, makeProfile({ id: 'x', name: 'X', sliders: sliders([9, 1, 2, 9, 1, 1, 10, 1]) })], 9);
      const b = new BanterEngine(makeRng(7).next);
      let leaks = 0;
      for (let n = 0; n < 300; n++) {
        const h = g.startHand();
        while (!h.done) {
          if (g.isHeroTurn()) g.heroAct(h.legal().canCheck ? { type: 'check' } : { type: 'call' });
          else {
            g.botStep();
            const d = g.lastDecision!;
            const said = b.onBotAction(g);
            if (d.playerId === p.id && d.action.type === 'raise' && d.street !== 'preflop' && said.some((s) => s.playerId === p.id && LEAKS.has(s.text))) leaks++;
          }
        }
        g.finishHand();
      }
      return leaks;
    };
    expect(count(leaky)).toBeGreaterThan(10);
    expect(count(sharp)).toBe(0);
  });
});


describe('7-2 chat knows what just happened', () => {
  const winner = makeProfile({ id: 'w', name: 'Winner', banter: { collectBounty: [{ text: 'Thank you kindly.' }] } });
  const other = makeProfile({ id: 'o', name: 'Other', banter: { otherSevenDeuce: [{ text: 'Here. Ugh.' }] } });

  function afterBounty(holder: string) {
    const g = new GameController([winner, other], { roster: ['w', 'o'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 2 });
    // Deal a hand where `holder` has 7-2 and everyone else folds to it.
    const h = g.session.newHand({ preset: { hole: { [holder]: parseCards('7c2d') } } });
    g.hand = h;
    g.labels = ['SB', 'BB', 'BTN'];
    while (!h.done) {
      const p = h.players[h.toAct];
      if (p.playerId === holder) h.act(h.legal().canRaise ? { type: 'raise', to: h.legal().minRaiseTo } : { type: 'check' });
      else h.act(h.legal().canCheck ? { type: 'check' } : { type: 'fold' });
    }
    return g;
  }

  it('after you win one, the brag collects and the table grumbles', () => {
    const g = afterBounty(HERO);
    expect(bountyContext(g).kind).toBe('won');
    const { hero, replies } = new BanterEngine(makeRng(3).next).onHeroChat(g, 'brag');
    expect(HERO_BOUNTY.won).toContain(hero[0].text);
    expect(replies.length).toBeGreaterThan(0);
  });

  it('after you pay one, you groan and the winner rubs it in', () => {
    const g = afterBounty('w');
    expect(bountyContext(g).kind).toBe('paid');
    const { hero, replies } = new BanterEngine(makeRng(3).next).onHeroChat(g, 'brag');
    expect(HERO_BOUNTY.paid).toContain(hero[0].text);
    // Their own line, or a stock one in their voice.
    expect(['Thank you kindly.', ...GENERIC.collectBounty!]).toContain(replies.find((r) => r.playerId === 'w')?.text);
  });

  it('it still knows during the next hand, until that one finishes', () => {
    const g = afterBounty('w');
    g.finishHand();
    g.startHand();
    expect(bountyContext(g).kind).toBe('paid');
  });
});


describe('banter stays fresh', () => {
  const talker = makeProfile({ id: 't', name: 'Talker', chattiness: 0.9, banter: { idle: [{ text: 'One.' }, { text: 'Two.' }, { text: 'Three.' }] } });
  const quiet = makeProfile({ id: 'q', name: 'Quiet', chattiness: 0.15 });

  it('does not repeat a line while there are unused ones', () => {
    const b = new BanterEngine(makeRng(11).next);
    const said = Array.from({ length: 40 }, () => b.line(talker, 'idle', null)!);
    for (let i = 1; i < said.length; i++) expect(said[i]).not.toBe(said[i - 1]);
    // Own lines plus stock lines in a loud voice: lots of variety.
    expect(new Set(said).size).toBeGreaterThan(30);
    expect(said.filter((t) => ['One.', 'Two.', 'Three.'].includes(t)).length).toBeGreaterThan(2);
  });

  it('quiet players only get short or quiet stock lines, never the loud ones', () => {
    const b = new BanterEngine(makeRng(12).next);
    const loud = new Set(STOCK.idle!.filter((l) => l.tone === 'loud').map((l) => l.text));
    for (let i = 0; i < 200; i++) {
      const t = b.line(quiet, 'idle', null)!;
      expect(loud.has(t)).toBe(false);
      expect(t.length).toBeLessThanOrEqual(30);
    }
  });

  it('has at least ten times the original stock lines', () => {
    const n = Object.values(STOCK).reduce((t, ls) => t + (ls?.length ?? 0), 0);
    expect(n).toBeGreaterThan(520);
  });

  it('reads board textures', () => {
    expect(boardTexture(parseCards('Ah7h2h'))).toBe('monotone');
    expect(boardTexture(parseCards('9c9d2h'))).toBe('paired');
    expect(boardTexture(parseCards('Kc7d2hAs'))).toBe('ace');
    expect(boardTexture(parseCards('2c5d7h'))).toBe('low');
    expect(boardTexture(parseCards('KcQdTh'))).toBe('broadway');
    expect(boardTexture(parseCards('Kc8d3h'))).toBe('any');
  });
});
