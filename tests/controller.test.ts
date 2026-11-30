import { describe, it, expect } from 'vitest';
import { GameController, HERO } from '../src/game/controller';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { DEFAULT_RULES } from '../src/engine/session';

const ps = placeholderProfiles();

function play(c: GameController, hands: number, heroPolicy: 'fold' | 'call' = 'call') {
  for (let n = 0; n < hands; n++) {
    const h = c.startHand();
    while (!h.done) {
      if (c.isHeroTurn()) {
        const L = h.legal();
        c.heroAct(heroPolicy === 'fold' && !L.canCheck ? { type: 'fold' } : L.canCheck ? { type: 'check' } : { type: 'call' });
      } else c.botStep();
    }
    c.finishHand();
  }
}

describe('game controller', () => {
  it('seats the roster plus neighbors, with you at the table', () => {
    const c = new GameController(ps, { roster: ['ph_alex', 'ph_sam', 'ph_jordan'], neighbors: 2, mode: 'blind', rules: DEFAULT_RULES, seed: 5 });
    const seated = c.session.seats.filter(Boolean).map((s) => s!.playerId);
    expect(seated).toHaveLength(6);
    expect(seated).toContain(HERO);
    expect(Object.keys(c.record.neighbors)).toHaveLength(2);
    expect(c.heroSeat).toBeGreaterThanOrEqual(0);
  });

  it('plays a full session; net always sums to zero', () => {
    const c = new GameController(ps, { roster: ps.map((p) => p.id).slice(0, 6), neighbors: 1, mode: 'open', rules: DEFAULT_RULES, seed: 9 });
    play(c, 300);
    const total = Object.values(c.record.net).reduce((a, b) => a + b, 0);
    expect(total).toBe(0);
    expect(c.record.hands).toBe(300);
  });

  it('is reproducible: same seed and same hero choices give the same session', () => {
    const mk = () => new GameController(ps, { roster: ['ph_casey', 'ph_jordan', 'ph_riley'], neighbors: 1, mode: 'blind', rules: DEFAULT_RULES, seed: 77 });
    const a = mk(), b = mk();
    play(a, 100);
    play(b, 100);
    expect(a.record.net).toEqual(b.record.net);
  });

  it('reports live equity for everyone still in the hand', () => {
    const c = new GameController(ps, { roster: ['ph_jordan', 'ph_casey'], neighbors: 0, mode: 'open', rules: DEFAULT_RULES, seed: 3 });
    c.startHand();
    const eq = c.liveEquity()!;
    expect(eq.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 1);
  });

  it('records hands with positions and the bot states at the deal', () => {
    const c = new GameController(ps, { roster: ['ph_riley', 'ph_taylor', 'ph_alex'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 4 });
    const h = c.startHand();
    while (!h.done) (c.isHeroTurn() ? c.heroAct({ type: 'fold' }) : c.botStep());
    const rec = c.finishHand();
    expect(rec.players.map((p) => p.position)).toContain('BTN');
    expect(rec.botStates.ph_riley).toBe('asleep');
    expect(rec.events.length).toBeGreaterThan(2);
  });
});
