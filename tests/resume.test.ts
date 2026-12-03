import { describe, it, expect } from 'vitest';
import { GameController, type GameSnapshot } from '../src/game/controller';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { DEFAULT_RULES } from '../src/engine/session';
import { tourneyRules } from '../src/season/season';

/** You check or call everything; returns each hand's result. */
function play(g: GameController, hands: number): number[][] {
  const out: number[][] = [];
  for (let k = 0; k < hands && !g.tournamentOver; k++) {
    const h = g.startHand();
    while (!h.done) { if (g.isHeroTurn()) g.heroAct(h.legal().canCheck ? { type: 'check' } : { type: 'call' }); else g.botStep(); }
    out.push([...h.result!.net, ...h.board]);
    g.finishHand();
  }
  return out;
}

describe('resuming a game', () => {
  for (const [name, rules, neighbors] of [['a fun night', DEFAULT_RULES, 2], ['a tourney night', tourneyRules(), 2]] as const) {
    it(`${name}: after a restore, the same moves give exactly the same hands`, () => {
      const ps = placeholderProfiles().slice(0, 5);
      const g = new GameController(ps, { roster: ps.map((p) => p.id), neighbors, mode: 'blind', rules, seed: 321, ...(rules.tournament ? { season: { seasonId: 's', night: 2 } } : {}) });
      play(g, 25);
      const snap: GameSnapshot = JSON.parse(JSON.stringify(g.snapshot())); // as stored
      const later = play(g, 30);
      const r = GameController.restore(snap);
      expect(r.session.handNo).toBe(25);
      expect(r.record.season).toEqual(g.record.season ? { ...snap.record.season } : undefined);
      expect(play(r, 30)).toEqual(later);
      expect(r.record.net).toEqual(g.record.net);
      for (const id of g.runtimes.keys()) expect(r.runtimes.get(id)!.stateId).toBe(g.runtimes.get(id)!.stateId);
    });
  }
});

import { CASINO_EVENTS, CasinoRun, type CasinoSnapshot } from '../src/casino/casino';

describe('resuming the casino', () => {
  it('a restored event plays on exactly as the original would', () => {
    const run = new CasinoRun(CASINO_EVENTS.daily, 55, 'blind');
    const hand = (r: CasinoRun) => {
      const g = r.heroGame;
      const h = g.startHand();
      while (!h.done) { if (g.isHeroTurn()) g.heroAct(h.legal().canCheck ? { type: 'check' } : { type: 'fold' }); else g.botStep(); }
      g.finishHand();
      return r.afterHand().map((n) => n.text);
    };
    for (let k = 0; k < 40 && run.heroAlive; k++) hand(run);
    const snap: CasinoSnapshot = JSON.parse(JSON.stringify(run.snapshot()));
    const a: unknown[] = [];
    for (let k = 0; k < 30 && run.heroAlive; k++) a.push(hand(run), run.alive, [...run.places.entries()].length);
    const r = CasinoRun.restore(snap);
    const b: unknown[] = [];
    for (let k = 0; k < 30 && r.heroAlive; k++) b.push(hand(r), r.alive, [...r.places.entries()].length);
    expect(b).toEqual(a);
    run.playOut(); r.playOut();
    expect([...r.places.entries()].sort()).toEqual([...run.places.entries()].sort());
  });
});
