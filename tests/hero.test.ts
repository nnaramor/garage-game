import { describe, it, expect } from 'vitest';
import { GameController } from '../src/game/controller';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { DEFAULT_RULES } from '../src/engine/session';
import { heroNumbers, heroSheet, replayHand, tableView } from '../src/hero/stats';
import type { HandRecord } from '../src/db/records';

function session(policy: 'chaser' | 'nit', hands = 400) {
  const c = new GameController(placeholderProfiles(), { roster: ['ph_jordan', 'ph_casey', 'ph_sam', 'ph_alex'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 21 });
  const recs: HandRecord[] = [];
  for (let n = 0; n < hands; n++) {
    const h = c.startHand();
    while (!h.done) {
      if (c.isHeroTurn()) {
        const L = h.legal();
        if (policy === 'nit') c.heroAct(L.canCheck ? { type: 'check' } : { type: 'fold' });
        else c.heroAct(L.canCheck ? { type: 'check' } : { type: 'call' });
      } else c.botStep();
    }
    recs.push(c.finishHand());
  }
  return { c, recs };
}

describe('hero stats', () => {
  it('replays a stored hand exactly', () => {
    const { recs } = session('chaser', 30);
    for (const r of recs) {
      const h = replayHand(r);
      for (const e of r.events) if (e.kind === 'action') h.act(e.action);
      expect(h.result!.net).toEqual(r.result.net);
    }
  });

  it('a calling machine measures loose and chasing; a nit measures tight', () => {
    const chaser = heroNumbers(session('chaser').recs);
    const nit = heroNumbers(session('nit').recs);
    expect(chaser.vpip).toBeGreaterThan(0.7);
    expect(nit.vpip).toBeLessThan(0.05);
    expect(chaser.drawChase).toBe(1);
    expect(heroSheet(chaser).loose.value).toBeGreaterThan(8);
    expect(tableView(chaser).join(' ')).toContain('draw-chaser');
  });

  it('the table pegs a chaser during the session', () => {
    const { c } = session('chaser', 400);
    expect(c.tendencies.drawSpots).toBeGreaterThan(5);
    expect(c.reads.get('ph_sam')!.drawChaser).toBe(true); // Sam adapts
    expect(c.reads.get('ph_jordan')!.drawChaser).toBe(false); // Jordan never does
  });
});
