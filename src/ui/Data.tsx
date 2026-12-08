import { useRef, useState } from 'react';
import { useApp } from '../store/app';
import { backupNow, importFile } from '../db/backup';
import { Btn, Screen } from './bits';
import { describeGame } from '../engine/stakes';
import { SHARING_GUIDE } from '../profiles/share';
import { ShareGroup } from './ShareGroup';

export function Data() {
  const { go, reloadProfiles, backupDays, persisted, setSettings } = useApp();
  // After a pack loads: which player in it is you? (You play as yourself, so that sheet never gets a seat.)
  const [whoAmI, setWhoAmI] = useState<{ id: string; name: string }[] | null>(null);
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
      if (r.kind === 'pack') {
        const st = useApp.getState().settings;
        if (r.house) await setSettings({ rules: { ...r.house.rules }, ...(r.house.tableStyle ? { tableStyle: r.house.tableStyle } : {}), groupName: r.name });
        else await setSettings({ groupName: r.name });
        const game = r.house ? ` House game: ${describeGame(r.house.rules)}.` : '';
        setMsg({ ok: true, text: `Loaded "${r.name}": ${r.added} new player${r.added === 1 ? '' : 's'}${r.updated ? `, ${r.lines} new line${r.lines === 1 ? '' : 's'} for ${r.updated} you already had` : ''}. Your edits were kept.${game}` });
        if (!r.players.some((x) => x.id === st.selfId) && r.players.length) setWhoAmI(r.players);
      } else setMsg({ ok: true, text: `Restored ${r.profiles} players and ${r.hands} hands.` });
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
        {msg && <p role="status" className={`mt-3 text-sm ${msg.ok ? 'text-win' : 'text-loss'}`}>{msg.text}</p>}
        {whoAmI && (
          <div className="fade-in mt-3 rounded-xl border border-gold-line bg-gold-tint p-3">
            <p className="font-semibold">Which one is you?</p>
            <p className="mt-1 text-xs leading-5 text-muted">You play as yourself, so your own sheet won't get a seat at the table. {SHARING_GUIDE.receiving}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {whoAmI.map((x) => (
                <button key={x.id} onClick={() => { void setSettings({ selfId: x.id }); setWhoAmI(null); }} className="min-h-10 rounded-full border border-line bg-raised px-3 text-sm">{x.name}</button>
              ))}
              <button onClick={() => setWhoAmI(null)} className="min-h-10 rounded-full border border-line px-3 text-sm text-muted">I'm not in it</button>
            </div>
          </div>
        )}
      </section>
      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="font-semibold">Share your group</h2>
        <p className="mt-1 mb-3 text-sm leading-5 text-muted">Send your players and house game to the people you play with, as a file. What you've marked private stays on this phone.</p>
        <ShareGroup />
      </section>
      <p className="text-xs leading-5 text-faint">
        Everything stays on this device. Nothing is sent anywhere. Storage is {persisted ? 'marked as protected' : 'not protected yet (add the app to your home screen to help)'}.
      </p>
    </Screen>
  );
}
