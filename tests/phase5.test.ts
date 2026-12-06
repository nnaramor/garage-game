import { describe, it, expect } from 'vitest';
import { GameController } from '../src/game/controller';
import { DEFAULT_RULES } from '../src/engine/session';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { makeProfile, sliders } from '../src/profiles/build';
import { diffProfile, duplicateProfile, blankProfile } from '../src/profiles/edit';
import { suggestNudges, applyNudges } from '../src/profiles/realHands';
import { luckLedger, luckVerdict } from '../src/hero/luck';
import { heroNumbers } from '../src/hero/stats';
import { mirrorProfile, MIRROR_ID } from '../src/hero/mirror';
import type { HandRecord } from '../src/db/records';

function session(hands: number, heroCalls = true) {
  const c = new GameController(placeholderProfiles(), { roster: ['ph_jordan', 'ph_alex', 'ph_casey', 'ph_sam'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 77 });
  const recs: HandRecord[] = [];
  for (let n = 0; n < hands; n++) {
    const h = c.startHand();
    while (!h.done) {
      if (c.isHeroTurn()) {
        const L = h.legal();
        c.heroAct(L.canCheck ? { type: 'check' } : heroCalls ? { type: 'call' } : { type: 'fold' });
      } else c.botStep();
    }
    recs.push(c.finishHand());
  }
  return recs;
}

describe('profile editing', () => {
  const p = makeProfile({ id: 'a', name: 'A', sliders: sliders([5, 5, 5, 5, 5, 5, 5, 5], 'low') });

  it('records slider and archetype changes', () => {
    const q = { ...p, archetype: 'rock' as const, sliders: { ...p.sliders, loose: { value: 3, confidence: 'med' as const } } };
    expect(diffProfile(p, q)).toEqual({
      'sliders.loose.value': [5, 3],
      'sliders.loose.confidence': ['low', 'med'],
      archetype: ['unknown', 'rock'],
    });
  });

  it('duplicates as a template with a new id and no notes', () => {
    const withNotes = { ...p, notes: [{ date: 'd', text: 'x' }] };
    const d = duplicateProfile(withNotes, 'Copy');
    expect(d.id).not.toBe(p.id);
    expect(d.name).toBe('Copy');
    expect(d.notes).toEqual([]);
    expect(d.sliders).toEqual(p.sliders);
    expect(blankProfile('  New  ').name).toBe('New');
  });
});

describe('logging a real hand', () => {
  it('suggests a one-step nudge per slider, never changing anything by itself', () => {
    const p = makeProfile({ id: 'a', name: 'A', sliders: sliders([5, 5, 5, 5, 5, 5, 5, 5], 'low') });
    const n = suggestNudges(p, ['weakShowdown', 'bluffShown']);
    expect(n.find((x) => x.key === 'sticky')).toMatchObject({ from: 5, to: 6 });
    expect(n.find((x) => x.key === 'bluff')).toMatchObject({ from: 5, to: 6 });
    expect(n.find((x) => x.key === 'loose')).toMatchObject({ from: 5, to: 6 });
    expect(p.sliders.sticky.value).toBe(5);
    const accepted = applyNudges(p, n.filter((x) => x.key === 'bluff'));
    expect(accepted.sliders.bluff.value).toBe(6);
    expect(accepted.sliders.sticky.value).toBe(5);
  });

  it('when it matches your read, it suggests being more sure instead', () => {
    const p = makeProfile({ id: 'a', name: 'A', sliders: sliders([9, 5, 5, 5, 5, 5, 5, 5], 'low') });
    const n = suggestNudges(p, ['playedLots']);
    expect(n).toEqual([expect.objectContaining({ key: 'loose', from: 9, to: 9, confidence: 'med' })]);
  });

  it('straddling and re-checking cards move those traits, starting from what the sliders worked out', () => {
    const p = makeProfile({ id: 'a', name: 'A', sliders: sliders([5, 5, 5, 5, 5, 5, 5, 5], 'low') });
    const n = suggestNudges(p, ['straddled', 'recheckedCards']);
    const s = n.find((x) => x.key === 'straddle')!, m = n.find((x) => x.key === 'memory')!;
    expect(s.to).toBe(s.from + 2);
    expect(m.to).toBe(m.from - 2);
    const next = applyNudges(p, n);
    expect(next.straddle).toBe(s.to);
    expect(next.memory).toBe(m.to);
    // Its own setting is the starting point once set, and the scale stops at 10.
    expect(suggestNudges({ ...p, straddle: 9 }, ['straddled'])).toEqual([expect.objectContaining({ key: 'straddle', from: 9, to: 10 })]);
    expect(suggestNudges({ ...p, straddle: 10 }, ['straddled'])).toEqual([]);
  });

  it('opposite observations cancel out', () => {
    const p = makeProfile({ id: 'a', name: 'A' });
    expect(suggestNudges(p, ['playedLots', 'playedFew'])).toEqual([]);
  });
});

describe('luck ledger', () => {
  const recs = session(500);
  const ledger = luckLedger(recs);

  it('counts draws for players who stay in pots, and hits stay close to the odds', () => {
    const station = ledger.find((l) => l.playerId === 'ph_jordan')!;
    const rock = ledger.find((l) => l.playerId === 'ph_alex')!;
    expect(station.draws).toBeGreaterThan(rock.draws);
    for (const l of ledger.filter((x) => x.draws >= 20)) {
      expect(Math.abs(l.hits - l.expected)).toBeLessThan(4 * l.sd + 1);
    }
  });

  it('explains whether a player is lucky or just in a lot of pots', () => {
    const total = ledger.reduce((s, l) => s + l.draws, 0) / ledger.reduce((s, l) => s + l.hands, 0);
    const station = ledger.find((l) => l.playerId === 'ph_jordan')!;
    const text = luckVerdict(station, 'Jordan', total);
    expect(text).toMatch(/completed \d+ of \d+ draws/);
  });
});

describe('mirror seat', () => {
  it('a calling hero makes a sticky, loose mirror', () => {
    const m = mirrorProfile(heroNumbers(session(300, true)));
    expect(m.id).toBe(MIRROR_ID);
    expect(m.sliders.loose.value).toBeGreaterThanOrEqual(8);
    expect(m.sliders.sticky.value).toBeGreaterThanOrEqual(8);
  });
});
