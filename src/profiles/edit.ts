import { db, type ProfileHistoryRow } from '../db/db';
import { makeProfile, newId, sliders } from './build';
import { SLIDER_KEYS, type Profile } from './types';

/** What changed between two versions of a profile, as "field": [before, after]. Sliders, archetype and label only. */
export function diffProfile(before: Profile, after: Profile): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  for (const k of SLIDER_KEYS) {
    const a = before.sliders[k], b = after.sliders[k];
    if (a.value !== b.value) out[`sliders.${k}.value`] = [a.value, b.value];
    if (a.confidence !== b.confidence) out[`sliders.${k}.confidence`] = [a.confidence, b.confidence];
  }
  if (before.archetype !== after.archetype) out.archetype = [before.archetype, after.archetype];
  if ((before.label ?? '') !== (after.label ?? '')) out.label = [before.label ?? '', after.label ?? ''];
  return out;
}

/** Save a profile, recording any slider/archetype changes in its history. */
export async function saveProfile(p: Profile, reason?: string): Promise<void> {
  const before = await db.profiles.get(p.id);
  const now = new Date().toISOString();
  const next = { ...p, updatedAt: now };
  await db.transaction('rw', db.profiles, db.profileHistory, async () => {
    if (before) {
      const changes = diffProfile(before, next);
      if (Object.keys(changes).length) await db.profileHistory.add({ profileId: p.id, date: now, changes, reason });
    }
    await db.profiles.put(next);
  });
}

export async function historyOf(profileId: string): Promise<ProfileHistoryRow[]> {
  return (await db.profileHistory.where('profileId').equals(profileId).toArray()).sort((a, b) => b.date.localeCompare(a.date));
}

/** Remove a player for good: the sheet, its change history and logged real hands. Past hands stay in your history. */
export async function deleteProfiles(ids: string[]): Promise<void> {
  await db.transaction('rw', db.profiles, db.profileHistory, db.realHands, async () => {
    await db.profiles.bulkDelete(ids);
    await db.profileHistory.where('profileId').anyOf(ids).delete();
    await db.realHands.where('profileId').anyOf(ids).delete();
  });
}

export const isStandIn = (p: Profile) => p.id.startsWith('ph_');

export function blankProfile(name: string): Profile {
  return makeProfile({ id: newId('p'), name: name.trim() || 'New player', sliders: sliders([5, 5, 5, 5, 5, 5, 5, 3], 'low') });
}

/** A copy to use as a template: same sheet, new id and name, no notes or history. */
export function duplicateProfile(p: Profile, name: string): Profile {
  const copy: Profile = JSON.parse(JSON.stringify(p));
  const fresh = makeProfile({ id: newId('p'), name });
  return { ...copy, id: fresh.id, name, initials: fresh.initials, notes: [], neighbor: false, hiddenArchetype: undefined, createdAt: fresh.createdAt, updatedAt: fresh.updatedAt };
}
