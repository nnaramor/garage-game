import { describe, it, expect } from 'vitest';
import { Session } from '../src/engine/session';
import { GameController, HERO } from '../src/game/controller';
import { Hand } from '../src/engine/hand';
import { parseCards } from '../src/engine/cards';
import { policy } from '../src/bots/policy';
import { positionLabels } from '../src/bots/positions';
import { makeProfile, sliders } from '../src/profiles/build';
import { sliderValues } from '../src/profiles/build';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { replayHand } from '../src/hero/stats';
import { NIGHTS, TOURNEY_BUY_IN, TOURNEY_RAKE, finalRules, finishOrder, newSeason, nextNight, qualifiers, rakePool, recordFinal, recordNight, rotation, seasonStage, splitPrize, standings, tourneyRules } from '../src/season/season';

describe('freezeout sessions', () => {
  const roster = [{ playerId: 'a', seat: 0 }, { playerId: 'b', seat: 3 }, { playerId: 'c', seat: 6 }];

  it('blinds go up every 12 hands, no rebuys, and the rake counts against everyone', () => {
    const s = new Session(tourneyRules(0), roster, 3);
    expect(s.seatOf('a')).toMatchObject({ stack: TOURNEY_BUY_IN, invested: TOURNEY_BUY_IN + TOURNEY_RAKE });
    expect(s.blinds).toEqual([1, 2]);
    for (let n = 0; n < 12; n++) {
      const h = s.newHand();
      while (!h.done) h.act(h.legal().canCheck ? { type: 'check' } : { type: 'fold' });
      s.finishHand();
    }
    expect(s.level).toBe(1);
    expect(s.blinds).toEqual([1, 3]);
    expect(s.handsToNextLevel).toBe(12);
    const total = ['a', 'b', 'c'].reduce((t, id) => t + s.net(id), 0);
    expect(total).toBe(-3 * TOURNEY_RAKE);
  });

  it('a felted player is out for good, and it ends when one player has every chip', () => {
    const s = new Session(tourneyRules(0), roster, 5);
    let guard = 0;
    while (!s.tournamentOver && guard++ < 400) {
      const h = s.newHand();
      // Everyone shoves or calls all-in: someone busts fast.
      while (!h.done) { const L = h.legal(); h.act(L.canRaise ? { type: 'raise', to: L.maxRaiseTo } : L.canCheck ? { type: 'check' } : { type: 'call' }); }
      s.finishHand();
    }
    expect(s.tournamentOver).toBe(true);
    expect(s.occupied()).toHaveLength(1);
    expect(s.bustOrder).toHaveLength(2);
    for (const id of s.bustOrder) expect(s.seatOf(id)!.rebuys).toBe(0);
    expect(() => s.newHand()).toThrow();
  });

  it('saved hands keep their blinds, so replays at level 5 are right', () => {
    const g = new GameController(placeholderProfiles().slice(0, 2), { roster: ['ph_alex', 'ph_sam'], neighbors: 0, mode: 'blind', rules: tourneyRules(0), seed: 4, season: { seasonId: 's', night: 0 } });
    (g.session as unknown as { handNo: number }).handNo = 48; // level 5: 3/6
    const h = g.startHand();
    while (!h.done) { if (g.isHeroTurn()) g.heroAct({ type: 'fold' }); else g.botStep(); }
    const rec = g.finishHand();
    expect([rec.sb, rec.bb, rec.tournament]).toEqual([3, 6, true]);
    const r = replayHand(rec);
    expect(r.cfg.bb).toBe(6);
  });
});

describe('short stacks shove or fold in tournaments', () => {
  const p = makeProfile({ id: 'v', name: 'V', sliders: sliders([5, 5, 7, 5, 4, 3, 10, 2]) });
  const v = sliderValues(p.sliders);
  /** Heads-up, 8 big blinds each, the villain on the button (first to act). */
  function spot(hole: string, tournament: boolean) {
    const h = new Hand({ sb: 10, bb: 20, seats: [{ playerId: 'v', stack: 160 }, { playerId: 'x', stack: 160 }], button: 0, deckSeed: 1, preset: { hole: { v: parseCards(hole) } } });
    const idx = h.players.findIndex((x) => x.playerId === 'v');
    return { h, d: policy(p, v, { hand: h, idx, legal: h.legal(), labels: positionLabels(2), bb: 20, tournament }, h.players[idx].hole, false) };
  }

  it('shoves aces and folds junk first in at 8 big blinds', () => {
    const aa = spot('AsAh', true).d;
    expect(aa.aggressive).toBeGreaterThan(0.95);
    expect(aa.raiseTo).toBe(160);
    expect(spot('7c2d', true).d.aggressive).toBeLessThan(0.1);
  });

  it('calls a shove with a big hand and folds a weak one', () => {
    const mk = (hole: string) => {
      const h = new Hand({ sb: 10, bb: 20, seats: [{ playerId: 'x', stack: 160 }, { playerId: 'v', stack: 160 }], button: 0, deckSeed: 1, preset: { hole: { v: parseCards(hole) } } });
      h.act({ type: 'raise', to: 160 }); // the button shoves
      const idx = h.players.findIndex((x) => x.playerId === 'v');
      return policy(p, v, { hand: h, idx, legal: h.legal(), labels: positionLabels(2), bb: 20, tournament: true }, h.players[idx].hole, false);
    };
    expect(mk('KsKh').fold).toBeLessThan(0.05);
    expect(mk('8c3d').fold).toBeGreaterThan(0.8);
  });

  it('cash games are unchanged: no shove-or-fold at the same depth', () => {
    expect(spot('AsAh', false).d.raiseTo).toBeLessThan(160);
  });
});

describe('the season', () => {
  const regs = Array.from({ length: 15 }, (_, i) => `r${i}`);

  it('rotates six regulars a night so everyone plays about the same number of nights', () => {
    const r = rotation(regs, 11);
    expect(r).toHaveLength(NIGHTS);
    for (const night of r) { expect(night).toHaveLength(6); expect(new Set(night).size).toBe(6); }
    const counts = regs.map((id) => r.filter((n) => n.includes(id)).length);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    expect(rotation(regs, 11)).toEqual(r); // same seed, same schedule
  });

  it('records a night: net for regulars and you, rake from everyone, standings in order', () => {
    let s = newSeason(regs, 7, '2027-01-05T00:00:00Z');
    expect(s.nights[0].month).toBe('January');
    const lineup = s.nights[0].lineup;
    const seats: (string | null)[] = [...lineup, HERO, 'nb_x', 'nb_y'];
    const net: Record<string, number> = Object.fromEntries(seats.map((id) => [id!, -210]));
    net[lineup[0]] = 9 * 200 - 210;
    const rec = { id: 'sess1', startedAt: '', seed: 1, mode: 'blind', rules: tourneyRules(), seats, realSliders: {}, neighbors: {}, hands: 150, net, rebuys: {}, sevenDeuceWins: {}, season: { seasonId: s.id, night: 0, endedLevel: 13, bustOrder: [lineup[1], 'nb_x', HERO], winner: lineup[0] } } as never;
    s = recordNight(s, 0, rec);
    expect(nextNight(s)).toBe(1);
    expect(rakePool(s)).toBe(90);
    expect(s.nights[0].net).not.toHaveProperty('nb_x');
    expect(s.nights[0].bustOrder).toEqual([lineup[1], HERO]);
    const st = standings(s);
    expect(st[0]).toMatchObject({ id: lineup[0], net: 1590, nights: 1, wins: 1 });
    expect(st.find((x) => x.id === HERO)).toMatchObject({ net: -210, nights: 1 });
    expect(st.find((x) => !lineup.includes(x.id) && x.id !== HERO)).toMatchObject({ net: 0, nights: 0 });
  });
});

describe('the final table', () => {
  const regs = Array.from({ length: 15 }, (_, i) => `r${i}`);

  it('splits the pot: half each, or all of it to one player who wins both', () => {
    expect(splitPrize(1080, 'a', 'b').shares).toEqual({ a: 540, b: 540 });
    expect(splitPrize(1080, 'a', 'a').shares).toEqual({ a: 1080 });
    expect(splitPrize(1075, 'a', 'b').shares).toEqual({ a: 538, b: 537 });
  });

  it('the top 8 qualify', () => {
    let s = newSeason(regs, 3);
    s = { ...s, nights: s.nights.map((n, i) => ({ ...n, sessionId: `x${i}`, rake: 90, net: Object.fromEntries([...n.lineup, HERO].map((id, k) => [id, (k - 3) * 10 + i])) })) };
    expect(qualifiers(s)).toEqual(standings(s).slice(0, 8).map((r) => r.id));
    expect(seasonStage(s)).toBe('final');
  });

  it('plays out without you, crowns a winner, and pays the prize', () => {
    const ps = placeholderProfiles();
    const ids = ps.map((p) => p.id);
    let s = newSeason(ids, 5);
    s = { ...s, nights: s.nights.map((n, i) => ({ ...n, sessionId: `x${i}`, rake: 90, net: Object.fromEntries(n.lineup.map((id, k) => [id, k * 10 - 20])) })) };
    const q = qualifiers(s).filter((id) => id !== HERO);
    const g = new GameController(ps, { roster: q, neighbors: 0, mode: 'blind', rules: finalRules(), seed: 12, season: { seasonId: s.id, night: 12, final: true }, noHero: true });
    expect(g.session.seats.some((x) => x?.playerId === HERO)).toBe(false);
    while (!g.tournamentOver) { const h = g.startHand(); while (!h.done) g.botStep(); g.finishHand(); }
    const rec = g.endSession();
    expect(rec.season!.winner).toBeTruthy();
    const done = recordFinal(s, rec);
    expect(done.finalTable!.simulated).toBe(true);
    expect(done.finalTable!.order).toHaveLength(q.length);
    expect(done.finalTable!.order[0]).toBe(rec.season!.winner);
    expect(Object.values(done.prize!.shares).reduce((a, b) => a + b, 0)).toBe(rakePool(s));
    expect(seasonStage(done)).toBe('done');
  });

  it('ended early, the chip leader wins and the rest follow by stack', () => {
    const ps = placeholderProfiles().slice(0, 4);
    const g = new GameController(ps, { roster: ps.map((p) => p.id), neighbors: 0, mode: 'blind', rules: finalRules(), seed: 2, season: { seasonId: 's', night: 12, final: true } });
    for (let n = 0; n < 6; n++) { const h = g.startHand(); while (!h.done) { if (g.isHeroTurn()) g.heroAct({ type: 'fold' }); else g.botStep(); } g.finishHand(); }
    const rec = g.endSession();
    const order = finishOrder(rec);
    const stack = (id: string) => g.session.seatOf(id)!.stack;
    expect(rec.season!.winner).toBe(order[0]);
    const standing = order.filter((id) => stack(id) > 0);
    for (let k = 1; k < standing.length; k++) expect(stack(standing[k - 1])).toBeGreaterThanOrEqual(stack(standing[k]));
    expect(finalRules().rake).toBe(0);
    expect(finalRules().sevenDeuceBounty).toBe(0);
  });
});

describe('final table ties', () => {
  it('ended with equal stacks, the higher season standing wins', () => {
    const ps = placeholderProfiles().slice(0, 4);
    const ids = ps.map((p) => p.id);
    let s = newSeason(ids, 9);
    s = { ...s, nights: s.nights.map((n, i) => ({ ...n, sessionId: `x${i}`, rake: 90, net: { ...Object.fromEntries(n.lineup.map((id) => [id, id === 'ph_casey' ? 50 : -50])), [HERO]: -10 } })) };
    const g = new GameController(ps, { roster: ids, neighbors: 0, mode: 'blind', rules: finalRules(), seed: 4, season: { seasonId: s.id, night: 12, final: true } });
    const rec = g.endSession(); // ended before a single hand: everyone still has 200
    const done = recordFinal(s, rec);
    expect(done.finalTable!.winner).toBe('ph_casey');
    expect(done.finalTable!.order[1]).toBe(HERO);
  });
});
