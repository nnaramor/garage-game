import { useRef, useState } from 'react';
import { useApp } from '../store/app';
import { backupNow, importFile } from '../db/backup';
import { Btn, Screen } from './bits';

export function Data() {
  const { go, reloadProfiles, backupDays, persisted } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const text = await f.text();
      const parsed = JSON.parse(text);
      if (parsed.kind === 'garage-game/backup' && !window.confirm('Restoring a backup replaces everything on this device. Continue?')) return;
      const r = await importFile(text);
      await reloadProfiles();
      setMsg({ ok: true, text: r.kind === 'pack' ? `Loaded "${r.name}": ${r.added} new player${r.added === 1 ? '' : 's'}${r.updated ? `, ${r.lines} new line${r.lines === 1 ? '' : 's'} for ${r.updated} you already had` : ''}. Your edits were kept.` : `Restored ${r.profiles} players and ${r.hands} hands.` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      if (input.current) input.current.value = '';
    }
  };

  return (
    <Screen title="Backup and import" back={() => go('home')}>
      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="font-semibold">Back up everything</h2>
        <p className="mt-1 text-sm leading-5 text-muted">
          Saves players, hand history and settings to one file. On iPhone, choose "Save to Files". {backupDays === null ? 'No backup yet.' : `Last backup ${backupDays} day${backupDays === 1 ? '' : 's'} ago.`}
        </p>
        <Btn kind="primary" className="mt-3 w-full" onClick={() => void backupNow().then(reloadProfiles)}>Save a backup</Btn>
      </section>
      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="font-semibold">Import a table pack or restore a backup</h2>
        <p className="mt-1 text-sm leading-5 text-muted">A table pack adds new players and new banter lines; your edits to existing players are kept. A backup replaces everything.</p>
        <input ref={input} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
        <Btn className="mt-3 w-full" onClick={() => input.current?.click()}>Choose a file</Btn>
        {msg && <p role="status" className={`mt-3 text-sm ${msg.ok ? 'text-[#7fe0a8]' : 'text-[#ff9d90]'}`}>{msg.text}</p>}
      </section>
      <p className="text-xs leading-5 text-[#8fa198]">
        Everything stays on this device. Nothing is sent anywhere. Storage is {persisted ? 'marked as protected' : 'not protected yet (add the app to your home screen to help)'}.
      </p>
    </Screen>
  );
}
