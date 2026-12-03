import { describe, it, expect } from 'vitest';
import { CASINO_EVENTS, CasinoRun, eventFor, payoutFor, payoutTable, prizePool } from '../src/casino/casino';
import { HERO } from '../src/game/controller';

describe('casino events', () => {
  it('your ticket picks the event, and payouts add up to the prize pool', () => {
    expect(eventFor(540).id).toBe('daily');
    expect(eventFor(1080).id).toBe('weekend');
    for (const e of Object.values(CASINO_EVENTS)) {
      const pays = payoutTable(e);
      expect(pays.reduce((a, b) => a + b, 0)).toBe(prizePool(e));
      for (let i = 1; i < pays.length; i++) expect(pays[i]).toBeLessThan(pays[i - 1]);
      expect(pays.length / e.field).toBeGreaterThan(0.12);
      expect(pays.length / e.field).toBeLessThan(0.2);
      expect(payoutFor(e, pays.length + 1)).toBe(0);
    }
  });

  it('plays out to one winner: every player gets one finishing place, tables break down to one', () => {
    const run = new CasinoRun(CASINO_EVENTS.daily, 99, 'blind');
    expect(run.tables).toHaveLength(4);
    expect(run.alive).toBe(36);
    expect(run.heroGame.session.seats.some((s) => s?.playerId === HERO)).toBe(true);
    run.playOut();
    expect(run.finished).toBe(true);
    const places = [...run.places.values()].sort((a, b) => a - b);
    expect(places).toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
    expect(run.tables.filter((t) => t.game.session.occupied().length > 0)).toHaveLength(1);
    expect(run.heroPlace).toBeGreaterThanOrEqual(1);
  });

  it('after each of your hands the other tables play one, and chips are conserved', () => {
    const run = new CasinoRun(CASINO_EVENTS.daily, 7, 'blind');
    const total = () => run.tables.reduce((t, x) => t + x.game.session.seats.reduce((s, y) => s + (y?.stack ?? 0), 0), 0);
    const start = total();
    for (let k = 0; k < 30 && run.heroAlive; k++) {
      const g = run.heroGame;
      const h = g.startHand();
      while (!h.done) { if (g.isHeroTurn()) g.heroAct(h.legal().canCheck ? { type: 'check' } : { type: 'fold' }); else g.botStep(); }
      g.finishHand();
      run.afterHand();
    }
    expect(total()).toBe(start);
    for (const t of run.tables) if (t.game.session.occupied().length) expect(t.game.session.handNo).toBeGreaterThan(20);
  });
});
