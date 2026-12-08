import { describe, it, expect } from 'vitest';
import { makeProfile } from '../src/profiles/build';
import { buildPack, groupCopy, houseRulesOf, isGroupMember, privateParts } from '../src/profiles/share';
import { mergeIntoExisting, normalizeProfile } from '../src/db/backup';
import { DEFAULT_RULES } from '../src/engine/session';
import { withRise } from '../src/engine/stakes';
import type { Profile } from '../src/profiles/types';

/** A made-up player with one of everything, some of it private. */
function sam(): Profile {
  const p = makeProfile({ id: 'p_sam', name: 'Sam' });
  p.sliders.tilt = { value: 9, confidence: 'high', shared: 6 };
  p.sliders.loose = { value: 3, confidence: 'med' };
  p.quirks = [
    { id: 'q1', label: 'Never folds AA', when: [{ kind: 'hand', range: 'AA' }], then: { kind: 'neverFold' }, private: true },
    { id: 'q2', label: 'Bets big with KK', when: [{ kind: 'hand', range: 'KK' }], then: { kind: 'betEveryStreet', potFraction: 1 } },
  ];
  p.states = [
    { id: 'calm', name: 'Calm', mods: {}, exits: [{ to: 'steam', on: { kind: 'badBeat' }, p: 0.8 }, { to: 'quiet', on: { kind: 'lostPot', minBB: 50 }, p: 0.5 }] },
    { id: 'steam', name: 'Steaming', mods: { aggro: 3 }, exits: [], duration: { min: 3, max: 8, then: 'calm' }, private: true },
    { id: 'quiet', name: 'Quiet', mods: { loose: -2 }, exits: [], duration: { min: 3, max: 8, then: 'steam' } },
  ];
  p.initialState = 'steam';
  p.banter = {
    wonPot: [{ text: 'Ship it.' }, { text: 'Lucky as always, me.', private: true }],
    stateEnter: [{ text: 'Unbelievable.', state: 'steam' }],
  };
  p.adapts = { enabled: true, requiresState: 'steam' };
  p.notes = [{ date: '2026-01-01', text: 'Bluffs rivers when he sighs' }];
  return p;
}

describe('sharing a group', () => {
  it('the group copy leaves out everything private', () => {
    const g = groupCopy(sam());
    expect(g.sliders.tilt).toEqual({ value: 6, confidence: 'high' });
    expect(g.sliders.loose.value).toBe(3);
    expect(g.quirks.map((q) => q.id)).toEqual(['q2']);
    expect(g.states.map((s) => s.id)).toEqual(['calm', 'quiet']);
    expect(g.states[0].exits.map((e) => e.to)).toEqual(['quiet']);
    expect(g.states[1].duration).toBeUndefined();
    expect(g.initialState).toBe('calm');
    expect(g.banter).toEqual({ wonPot: [{ text: 'Ship it.' }] });
    expect(g.adapts.enabled).toBe(false);
    expect(g.notes).toEqual([]);
    expect(JSON.stringify(g)).not.toMatch(/private|shared|Never folds AA|Steaming|sighs/);
  });

  it("doesn't touch your own copy", () => {
    const p = sam();
    groupCopy(p);
    expect(p.quirks).toHaveLength(2);
    expect(p.sliders.tilt.value).toBe(9);
  });

  it('says what stays private', () => {
    expect(privateParts(sam())).toEqual(['1 number', '1 quirk', '1 mood', '1 line', '1 note']);
    expect(privateParts(makeProfile({ id: 'p_x', name: 'Riley' }))).toEqual([]);
  });

  it('a pack carries the house game, cash rules only', () => {
    const house = houseRulesOf({ ...withRise({ ...DEFAULT_RULES, maxRebuys: 2 }, 20), rake: 5, chipsOnly: true }, 'garage');
    const pack = buildPack('  ', [sam()], house);
    expect(pack.version).toBe(2);
    expect(pack.name).toBe('Our game');
    expect(pack.house!.rules.maxRebuys).toBe(2);
    expect(pack.house!.rules.rising?.handsPerLevel).toBe(20);
    expect(pack.house!.rules.rake).toBeUndefined();
    expect(pack.house!.rules.chipsOnly).toBeUndefined();
    expect(pack.profiles[0].quirks).toHaveLength(1);
  });

  it('only real group members are shared', () => {
    expect(isGroupMember(makeProfile({ id: 'p_a', name: 'Alex' }))).toBe(true);
    expect(isGroupMember(makeProfile({ id: 'ph_alex', name: 'Alex' }))).toBe(false);
    expect(isGroupMember(makeProfile({ id: 'n_1', name: 'Dana', neighbor: true }))).toBe(false);
    expect(isGroupMember(makeProfile({ id: 'guest_special', name: 'Guest' }))).toBe(false);
  });

  it('an updated pack keeps your private lines, even when it replaces the banter', () => {
    const mine = sam();
    const theirs = { ...groupCopy(sam()), banter: { wonPot: [{ text: 'New line.' }] }, banterReplace: true } as Partial<Profile>;
    const { merged } = mergeIntoExisting(mine, theirs);
    expect(merged.banter.wonPot!.map((l) => l.text)).toEqual(['New line.', 'Lucky as always, me.']);
    // Plain merge: your sheet wins.
    const plain = mergeIntoExisting(mine, groupCopy(sam())).merged;
    expect(plain.quirks).toHaveLength(2);
    expect(plain.sliders.tilt.value).toBe(9);
  });

  it('a backup keeps your group numbers', () => {
    expect(normalizeProfile(sam()).sliders.tilt.shared).toBe(6);
  });
});
