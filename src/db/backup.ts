import { db } from './db';
import { makeProfile } from '../profiles/build';
import { placeholderProfiles } from '../profiles/placeholders';
import { SLIDER_KEYS, type Profile, type TablePack } from '../profiles/types';

export interface Backup {
  kind: 'garage-game/backup';
  version: 1;
  exportedAt: string;
  profiles: unknown[];
  profileHistory: unknown[];
  sessions: unknown[];
  hands: unknown[];
  settings: unknown[];
  answers?: unknown[];
  realHands?: unknown[];
}

export async function exportAll(): Promise<Backup> {
  const [profiles, profileHistory, sessions, hands, settings, answers, realHands] = await Promise.all([
    db.profiles.toArray(), db.profileHistory.toArray(), db.sessions.toArray(), db.hands.toArray(), db.settings.toArray(), db.answers.toArray(), db.realHands.toArray(),
  ]);
  return { kind: 'garage-game/backup', version: 1, exportedAt: new Date().toISOString(), profiles, profileHistory, sessions, hands, settings, answers, realHands };
}

/** Download a JSON file. On iOS this opens the share sheet / Files save. */
export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function backupNow() {
  const data = await exportAll();
  const day = new Date().toISOString().slice(0, 10);
  downloadJson(data, `garage-game-backup-${day}.json`);
  await db.settings.put({ key: 'lastBackupAt', value: new Date().toISOString() });
}

/** Fill in anything missing from an imported profile so old or hand-written files still load. */
export function normalizeProfile(raw: Partial<Profile> & { id: string; name: string }): Profile {
  const base = makeProfile({ id: raw.id, name: raw.name });
  const sliders = { ...base.sliders };
  for (const k of SLIDER_KEYS) {
    const s = raw.sliders?.[k];
    if (s && typeof s.value === 'number') {
      sliders[k] = { value: Math.max(1, Math.min(10, s.value)), confidence: s.confidence ?? 'low' };
    }
  }
  return { ...base, ...raw, sliders };
}

export type ImportResult = { kind: 'pack'; added: number; updated: number; name: string } | { kind: 'backup'; profiles: number; hands: number };

export async function importFile(text: string): Promise<ImportResult> {
  let data: { kind?: string };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  if (data.kind === 'garage-game/table-pack') {
    const pack = data as TablePack;
    if (!Array.isArray(pack.profiles)) throw new Error('The table pack has no players.');
    let added = 0, updated = 0;
    await db.transaction('rw', db.profiles, async () => {
      for (const raw of pack.profiles) {
        if (!raw?.id || !raw?.name) throw new Error('A player in the pack is missing an id or a name.');
        const exists = await db.profiles.get(raw.id);
        await db.profiles.put(normalizeProfile(raw));
        if (exists) updated++; else added++;
      }
    });
    return { kind: 'pack', added, updated, name: pack.name ?? 'Table pack' };
  }
  if (data.kind === 'garage-game/backup') {
    const b = data as Backup;
    await db.transaction('rw', [db.profiles, db.profileHistory, db.sessions, db.hands, db.settings, db.answers, db.realHands], async () => {
      await Promise.all([db.profiles.clear(), db.profileHistory.clear(), db.sessions.clear(), db.hands.clear(), db.settings.clear(), db.answers.clear(), db.realHands.clear()]);
      if (b.answers) await db.answers.bulkPut(b.answers as never[]);
      if (b.realHands) await db.realHands.bulkPut(b.realHands as never[]);
      await db.profiles.bulkPut((b.profiles as Profile[]).map(normalizeProfile));
      await db.profileHistory.bulkPut(b.profileHistory as never[]);
      await db.sessions.bulkPut(b.sessions as never[]);
      await db.hands.bulkPut(b.hands as never[]);
      await db.settings.bulkPut(b.settings as never[]);
    });
    return { kind: 'backup', profiles: b.profiles.length, hands: b.hands.length };
  }
  throw new Error("This doesn't look like a Garage Game table pack or backup.");
}

/** First run: add the placeholder players. Ask the browser not to clear our storage. */
export async function initStorage(): Promise<{ persisted: boolean }> {
  if ((await db.profiles.count()) === 0) await db.profiles.bulkPut(placeholderProfiles());
  let persisted = false;
  try {
    persisted = (await navigator.storage?.persist?.()) ?? false;
  } catch {
    persisted = false;
  }
  await db.settings.put({ key: 'persisted', value: persisted });
  return { persisted };
}

/** Days since the last backup, or null if never. */
export async function daysSinceBackup(): Promise<number | null> {
  const row = await db.settings.get('lastBackupAt');
  if (!row) return null;
  return Math.floor((Date.now() - Date.parse(row.value as string)) / 86_400_000);
}
