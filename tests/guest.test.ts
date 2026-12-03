import { describe, it, expect } from 'vitest';
import { DEFAULT_RULES } from '../src/engine/session';
import { GameController } from '../src/game/controller';
import { BanterEngine } from '../src/banter/banter';
import { GUEST_REACTIONS, guestIsCurrent, guestProfile } from '../src/bankroll/guest';
import { placeholderProfiles } from '../src/profiles/placeholders';

describe('the special guest', () => {
  it('talks a lot, about everything', () => {
    const g = guestProfile();
    expect(g.chattiness).toBe(1);
    const lines = Object.values(g.banter).reduce((n, ls) => n + (ls?.length ?? 0), 0);
    expect(lines).toBeGreaterThan(80);
    for (const ev of ['entrance', 'idle', 'wonPot', 'heroWon', 'allInReact', 'chatReply'] as const) expect(g.banter[ev]?.length).toBeGreaterThan(2);
  });

  it('an older saved copy of her is flagged for new lines; the current one is not', () => {
    const old = { ...guestProfile(), guestVersion: undefined };
    expect(guestIsCurrent(old)).toBe(false);
    expect(guestIsCurrent(guestProfile())).toBe(true);
  });

  it('always makes an entrance on the first hand, and the table reacts', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const ps = [guestProfile(), ...placeholderProfiles().slice(0, 3)];
      const game = new GameController(ps, { roster: ps.map((p) => p.id), neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed });
      game.startHand();
      const said = new BanterEngine(() => 0.99).onNewHand(game);
      const hers = said.find((s) => s.playerId === 'guest_special');
      expect(guestProfile().banter.entrance!.map((l) => l.text)).toContain(hers?.text);
      expect(said.some((s) => s.playerId !== 'guest_special' && GUEST_REACTIONS.includes(s.text))).toBe(true);
    }
  });
});
