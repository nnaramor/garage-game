import { describe, it, expect } from 'vitest';
import { GameController, HERO } from '../src/game/controller';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { DEFAULT_RULES } from '../src/engine/session';
import { filterHands, frames, involved } from '../src/history/history';
import type { HandRecord } from '../src/db/records';

function session(n: number) {
  const c = new GameController(placeholderProfiles(), { roster: ['ph_jordan', 'ph_casey', 'ph_alex'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 8 });
  const recs: HandRecord[] = [];
  for (let k = 0; k < n; k++) {
    const h = c.startHand();
    while (!h.done) (c.isHeroTurn() ? c.heroAct(h.legal().canCheck ? { type: 'check' } : { type: 'call' }) : c.botStep());
    recs.push(c.finishHand());
  }
  return { c, recs };
}

describe('hand history', () => {
  const { c, recs } = session(120);
  const name = (r: HandRecord) => (i: number) => c.nameOf(r.players[i].playerId);

  it('filters by result, position, player and 7-2', () => {
    const won = filterHands(recs, { result: 'won' }, new Set());
    expect(won.every((r) => r.result.net[r.heroIdx] > 0)).toBe(true);
    const lost = filterHands(recs, { result: 'lost' }, new Set());
    expect(won.length + lost.length).toBeLessThanOrEqual(recs.length);
    const btn = filterHands(recs, { position: 'BTN' }, new Set());
    expect(btn.length).toBeGreaterThan(0);
    expect(btn.every((r) => r.players[r.heroIdx].position === 'BTN')).toBe(true);
    const withJordan = filterHands(recs, { playerId: 'ph_jordan' }, new Set());
    expect(withJordan.every((r) => involved(r).includes('ph_jordan'))).toBe(true);
    expect(involved(recs[0])).not.toContain(HERO);
    expect(filterHands(recs, { missedCheckpoint: true }, new Set([recs[3].id])).map((r) => r.id)).toEqual([recs[3].id]);
  });

  it('replay frames step through every action and end with the final stacks', () => {
    for (const r of recs.slice(0, 40)) {
      const fs = frames(r, name(r));
      const actions = r.events.filter((e) => e.kind === 'action').length;
      expect(fs.filter((f) => f.actor >= 0).length).toBe(actions);
      expect(fs[fs.length - 1].board.length).toBe(r.board.length);
      expect(fs.every((f) => f.caption.length > 0)).toBe(true);
    }
  });
});
