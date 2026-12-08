import { useState } from 'react';
import { useApp } from '../store/app';
import { downloadJson } from '../db/backup';
import { buildPack, houseRulesOf, isGroupMember, privateParts } from '../profiles/share';
import { describeGame } from '../engine/stakes';
import { Btn } from './bits';
import { SharingGuide } from './SharingGuide';

/** Send your group (players and house rules) to the people in it. Private parts stay behind. */
export function ShareGroup() {
  const { allProfiles, settings, setSettings } = useApp();
  const members = allProfiles.filter((p) => isGroupMember(p) && !p.retired);
  const [name, setName] = useState(settings.groupName ?? 'Our game');
  const [picked, setPicked] = useState<Set<string>>(() => new Set(members.map((p) => p.id)));
  const [withHouse, setWithHouse] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  if (!members.length) {
    return <p className="text-sm text-muted">Add your players first (Players, then New player), or import a table pack.</p>;
  }

  const house = houseRulesOf(settings.rules, settings.tableStyle);
  const share = async () => {
    const pack = buildPack(name, members.filter((p) => picked.has(p.id)), withHouse ? house : undefined);
    void setSettings({ groupName: pack.name });
    const filename = `${pack.name.replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'table-pack'}.json`;
    const file = new File([JSON.stringify(pack)], filename, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: pack.name });
        setMsg('Sent. Everyone opens it in the app: Backup and import, then Choose a file.');
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    downloadJson(pack, filename);
    setMsg('Saved. Send the file to your group; they open it in the app: Backup and import, then Choose a file.');
  };

  return (
    <div className="flex flex-col gap-3">
      <SharingGuide />
      <label className="block">
        <span className="text-xs text-muted">Group name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-line bg-raised px-3 outline-none focus:border-gold" />
      </label>
      <div>
        <p className="text-xs text-muted">Players to include</p>
        <ul className="mt-1 flex flex-col gap-1.5">
          {members.map((p) => {
            const kept = privateParts(p);
            return (
              <li key={p.id}>
                <label className="flex min-h-12 items-center justify-between gap-3 rounded-lg bg-raised px-3 py-1.5">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{p.name}{p.id === settings.selfId ? ' (you)' : ''}</span>
                    <span className="block text-xs text-muted">{kept.length ? `Kept private: ${kept.join(', ')}` : 'Everything is shared'}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={picked.has(p.id)}
                    onChange={(e) => { const n = new Set(picked); if (e.target.checked) n.add(p.id); else n.delete(p.id); setPicked(n); }}
                    className="h-6 w-6 shrink-0 accent-gold"
                  />
                </label>
              </li>
            );
          })}
        </ul>
      </div>
      <label className="flex min-h-12 items-center justify-between gap-3 rounded-lg bg-raised px-3 py-1.5">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Include the house game</span>
          <span className="block text-xs text-muted">{describeGame(house.rules)}. Set it on the new-session screen; everyone's new sessions start from it.</span>
        </span>
        <input type="checkbox" checked={withHouse} onChange={(e) => setWithHouse(e.target.checked)} className="h-6 w-6 shrink-0 accent-gold" />
      </label>
      <Btn kind="primary" disabled={!picked.size} onClick={() => void share()}>Share with the group</Btn>
      {msg && <p role="status" className="text-sm text-win">{msg}</p>}
    </div>
  );
}
