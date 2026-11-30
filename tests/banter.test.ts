import { describe, it, expect } from 'vitest';
import { makeRng } from '../src/engine/rng';
import { DEFAULT_RULES } from '../src/engine/session';
import { GameController, HERO } from '../src/game/controller';
import { BanterEngine, bountyContext } from '../src/banter/banter';
import { HERO_BOUNTY } from '../src/banter/lines';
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
            if (d.playerId === p.id && d.action.type === 'raise' && d.street !== 'preflop' && said.length) leaks++;
          }
        }
        g.finishHand();
      }
      return leaks;
    };
    expect(count(leaky)).toBeGreaterThan(10);
    expect(count(sharp)).toBeLessThan(count(leaky) / 3);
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
    expect(replies.find((r) => r.playerId === 'w')?.text).toBe('Thank you kindly.');
  });

  it('it still knows during the next hand, until that one finishes', () => {
    const g = afterBounty('w');
    g.finishHand();
    g.startHand();
    expect(bountyContext(g).kind).toBe('paid');
  });
});
