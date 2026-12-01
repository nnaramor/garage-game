import { describe, it, expect } from 'vitest';
import { DEFAULT_RULES } from '../src/engine/session';
import { GameController, HERO } from '../src/game/controller';
import { BanterEngine, fillCount } from '../src/banter/banter';
import { MEMORY } from '../src/banter/stock';
import { makeProfile, sliders } from '../src/profiles/build';
import type { Hand } from '../src/engine/hand';

const talker = makeProfile({ id: 'tk', name: 'Talker', chattiness: 0.9, sliders: sliders([5, 5, 5, 5, 5, 3, 7, 3]) });
const other = makeProfile({ id: 'ot', name: 'Other', chattiness: 0.1, sliders: sliders([5, 5, 5, 5, 5, 3, 7, 3]) });

/** A finished hand where each player's net is given (by player id), dressed up just enough for the banter engine. */
function finished(g: GameController, net: Record<string, number>): Hand {
  const h = g.hand ?? g.startHand();
  (h as unknown as { result: unknown }).result = { net: h.players.map((p) => net[p.playerId] ?? 0), bounties: [], pots: [], showdown: false };
  return h;
}

describe('the table remembers tonight', () => {
  it('fills counts in words', () => {
    expect(fillCount("That's {times} tonight. {N}!", 2)).toBe("That's twice tonight. Two!");
    expect(fillCount('{Times} now, {n} total.', 3)).toBe('Three times now, three total.');
  });

  it('says nothing the first time, then calls out the second time you take chips off the same player', () => {
    const g = new GameController([talker, other], { roster: ['tk', 'ot'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 8 });
    const b = new BanterEngine(() => 0);
    expect(b.remember(g, finished(g, { [HERO]: 30, tk: -30 }))).toEqual([]);
    const said = b.remember(g, finished(g, { [HERO]: 30, tk: -30 }));
    expect(said).toHaveLength(1);
    expect(said[0].playerId).toBe('tk');
    const youAgain = MEMORY.youAgain.map((l) => fillCount(l.text, 2));
    expect(youAgain).toContain(said[0].text);
    expect(b.memory.get('tk')!.lostToYou).toBe(2);
  });

  it('counts each player separately', () => {
    const g = new GameController([talker, other], { roster: ['tk', 'ot'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 9 });
    const b = new BanterEngine(() => 0);
    b.remember(g, finished(g, { tk: 20, ot: -20 }));
    b.remember(g, finished(g, { ot: 20, tk: -20 }));
    expect(b.memory.get('tk')).toMatchObject({ won: 1 });
    expect(b.memory.get('ot')).toMatchObject({ won: 1 });
  });
});
