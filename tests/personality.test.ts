import { describe, it, expect } from 'vitest';
import { makeRng } from '../src/engine/rng';
import { DEFAULT_RULES } from '../src/engine/session';
import { GameController } from '../src/game/controller';
import { BanterEngine } from '../src/banter/banter';
import { rollNeighbor } from '../src/profiles/neighbor';
import { makeProfile, sliders } from '../src/profiles/build';
import { pro } from '../src/profiles/pronouns';
import { mergeIntoExisting } from '../src/db/backup';
import { luckVerdict } from '../src/hero/luck';

describe('pronouns', () => {
  it('reads he by default and she when set', () => {
    expect(pro(undefined).his).toBe('his');
    expect(pro({ gender: 'f' }).He).toBe('She');
    expect(pro('f').hed).toBe("she'd");
  });

  it('coaching-style text follows the player', () => {
    const line = { playerId: 'x', draws: 40, hits: 14, expected: 10, sd: 2.8, hands: 100, rivers: 40 };
    expect(luckVerdict(line, 'Destiny', 0.1, 'f')).toContain("She gets there a lot because she's chasing");
  });
});

describe('random neighbors', () => {
  it('are women about 5% of the time, with a matching name pool', () => {
    const rng = makeRng(12);
    const ns = [...Array(4000)].map(() => rollNeighbor(rng));
    const women = ns.filter((n) => n.gender === 'f');
    expect(women.length / ns.length).toBeGreaterThan(0.03);
    expect(women.length / ns.length).toBeLessThan(0.07);
    expect(women.every((n) => ['Rhonda', 'Trish', 'Marcy', 'Doreen', 'Sheila', 'Tammy', 'Bev', 'Wanda', 'Gail', 'Rosie', 'Lorna', 'Patsy'].includes(n.name))).toBe(true);
  });
});

describe('table pack merge', () => {
  it('keeps your edits and adds only new lines', () => {
    const mine = makeProfile({ id: 'a', name: 'A', sliders: sliders([9, 9, 9, 9, 9, 9, 9, 9]), banter: { wonPot: [{ text: 'Mine.' }] } });
    const theirs = { id: 'a', name: 'A', chattiness: 0.9, sliders: sliders([1, 1, 1, 1, 1, 1, 1, 1]), banter: { wonPot: [{ text: 'Mine.' }, { text: 'New one.' }], idle: [{ text: 'Rad.' }] } };
    const { merged, lines } = mergeIntoExisting(mine, theirs);
    expect(lines).toBe(2);
    expect(merged.sliders.loose.value).toBe(9);
    expect(merged.banter.wonPot!.map((l) => l.text)).toEqual(['Mine.', 'New one.']);
    expect(merged.chattiness).toBe(0.9);
  });
});

describe('talkativeness', () => {
  it('a talker says much more than a quiet player over a session', () => {
    const talker = makeProfile({ id: 'talker', name: 'Talker', chattiness: 0.95, banter: { idle: [{ text: 'Rad.' }] } });
    const quiet = makeProfile({ id: 'quiet', name: 'Quiet', chattiness: 0.1, banter: { idle: [{ text: 'Hm.' }] } });
    const g = new GameController([talker, quiet], { roster: ['talker', 'quiet'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 4 });
    const b = new BanterEngine(makeRng(9).next);
    const said = { talker: 0, quiet: 0 } as Record<string, number>;
    for (let n = 0; n < 600; n++) {
      const h = g.startHand();
      for (const s of b.onNewHand(g)) said[s.playerId] = (said[s.playerId] ?? 0) + 1;
      while (!h.done) {
        if (g.isHeroTurn()) g.heroAct(h.legal().canCheck ? { type: 'check' } : { type: 'call' });
        else { g.botStep(); for (const s of b.onBotAction(g)) said[s.playerId] = (said[s.playerId] ?? 0) + 1; }
      }
      for (const s of b.onHandEnd(g, h)) said[s.playerId] = (said[s.playerId] ?? 0) + 1;
      g.finishHand();
    }
    expect(said.talker).toBeGreaterThan(said.quiet * 3);
  });
});
