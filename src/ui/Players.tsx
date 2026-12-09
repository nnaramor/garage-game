import { useEffect, useState } from 'react';
import { useApp } from '../store/app';
import { db, type ProfileHistoryRow } from '../db/db';
import { deleteProfiles, duplicateProfile, historyOf, isStandIn, saveProfile } from '../profiles/edit';
import { SLIDER_KEYS, SLIDER_LABELS, SLIDER_HELP, ARCHETYPE_LABELS, type Profile } from '../profiles/types';
import { Btn, Screen } from './bits';

const CONF = { low: 'Low', med: 'Med', high: 'High' };

export function Players() {
  const { allProfiles, go, showRetired, settings } = useApp();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = allProfiles.find((p) => p.id === openId);
  if (open) return <Sheet p={open} back={() => setOpenId(null)} />;
  const list = allProfiles.filter((p) => showRetired || !p.retired);
  const standIns = allProfiles.filter(isStandIn);
  const hasReal = allProfiles.some((p) => !isStandIn(p) && !p.neighbor && p.id !== 'guest_special');
  const removeStandIns = async () => {
    if (!window.confirm(`Remove the ${standIns.length} stand-in players (${standIns.map((p) => p.name).join(', ')})? Your hand history stays.`)) return;
    await deleteProfiles(standIns.map((p) => p.id));
    await useApp.getState().reloadProfiles();
  };
  return (
    <Screen title="Players" back={() => go('home')}>
      <div className="grid grid-cols-2 gap-2">
        <Btn onClick={() => { useApp.setState({ editingId: null }); go('editor'); }}>New player</Btn>
        <Btn onClick={() => go('luck')}>Luck ledger</Btn>
        <Btn className="col-span-2" onClick={() => go('describe')}>{hasReal ? 'Add players by answering questions' : 'Describe your group'}</Btn>
        {hasReal && <Btn className="col-span-2" onClick={() => go('data')}>Share your group</Btn>}
      </div>
      {standIns.length > 0 && hasReal && (
        <div className="rounded-xl border border-line bg-surface p-3 text-sm text-muted">
          The stand-in players from before you imported your table are still here.
          <Btn className="mt-2 w-full" onClick={() => void removeStandIns()}>Remove the stand-in players</Btn>
        </div>
      )}
      <ul className="flex flex-col gap-2">
        {list.map((p) => (
          <li key={p.id}>
            <button onClick={() => setOpenId(p.id)} className={`flex min-h-14 w-full items-center gap-3 rounded-xl border border-line bg-raised px-3 text-left ${p.retired ? 'opacity-50' : ''}`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-line-strong bg-avatar font-display text-sm font-semibold">{p.initials}</span>
              <span>
                <span className="block font-semibold">{p.name}{p.id === settings.selfId ? ' (you)' : ''}{p.retired ? ' (retired)' : ''}</span>
                <span className="block text-xs text-muted">{ARCHETYPE_LABELS[p.archetype]}{p.label ? ` · ${p.label}` : ''}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <label className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-raised px-3 text-sm">
        <span>Show retired players</span>
        <input type="checkbox" checked={showRetired} onChange={(e) => useApp.setState({ showRetired: e.target.checked })} className="h-6 w-6 accent-gold" />
      </label>
    </Screen>
  );
}

function describeChange(field: string, [a, b]: [unknown, unknown]): string {
  const m = field.match(/^sliders\.(\w+)\.(value|confidence)$/);
  if (m) {
    const name = SLIDER_LABELS[m[1] as keyof typeof SLIDER_LABELS] ?? m[1];
    return m[2] === 'value' ? `${name} ${a} → ${b}` : `${name}: ${a} → ${b} sure`;
  }
  if (field === 'archetype') return `Type ${ARCHETYPE_LABELS[a as keyof typeof ARCHETYPE_LABELS]} → ${ARCHETYPE_LABELS[b as keyof typeof ARCHETYPE_LABELS]}`;
  return `${field}: "${a}" → "${b}"`;
}

function Sheet({ p, back }: { p: Profile; back: () => void }) {
  const { go, reloadProfiles, settings, setSettings } = useApp();
  const isMe = settings.selfId === p.id;
  const [history, setHistory] = useState<ProfileHistoryRow[]>([]);
  useEffect(() => { void historyOf(p.id).then(setHistory); }, [p.id, p.updatedAt]);

  const duplicate = async () => {
    const name = window.prompt('Name for the copy', `${p.name} (copy)`);
    if (!name) return;
    const copy = duplicateProfile(p, name.trim());
    await db.profiles.put(copy);
    await reloadProfiles();
    useApp.setState({ editingId: copy.id });
    go('editor');
  };
  const remove = async () => {
    if (!window.confirm(`Delete ${p.name} for good? This removes the sheet, notes and logged hands. Retire instead if you might want them back.`)) return;
    await deleteProfiles([p.id]);
    await reloadProfiles();
    back();
  };
  const retire = async () => {
    await saveProfile({ ...p, retired: !p.retired }, p.retired ? 'Brought back' : 'Retired');
    await reloadProfiles();
  };

  return (
    <Screen title={p.name} kicker={ARCHETYPE_LABELS[p.archetype].toUpperCase()} back={back}>
      {p.label && <p className="-mt-2 text-muted">"{p.label}"</p>}
      <div className="grid grid-cols-2 gap-2">
        <Btn kind="primary" onClick={() => { useApp.setState({ editingId: p.id }); go('editor'); }}>Edit</Btn>
        <Btn onClick={() => { useApp.setState({ logFor: p.id }); go('logHand'); }}>Log a real hand</Btn>
        <Btn onClick={() => void duplicate()}>Duplicate</Btn>
        <Btn onClick={() => void retire()}>{p.retired ? 'Bring back' : 'Retire (hide)'}</Btn>
      </div>
      {!isStandIn(p) && (
        <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-raised px-3 py-1.5">
          <span>
            <span className="block text-sm font-semibold">This is me</span>
            <span className="block text-xs text-muted">Your own sheet in the group: it's shared with the others, but you never play against it.</span>
          </span>
          <input type="checkbox" checked={isMe} onChange={(e) => void setSettings({ selfId: e.target.checked ? p.id : undefined })} className="h-6 w-6 shrink-0 accent-gold" />
        </label>
      )}
      <button onClick={() => void remove()} className="min-h-11 rounded-xl border border-loss-line text-sm text-loss">Delete {p.name}</button>
      <section className="rounded-2xl border border-raised-2 bg-surface p-4">
        <h2 className="mb-2 font-display text-xs tracking-[.1em] text-gold">STATS</h2>
        {SLIDER_KEYS.map((k) => {
          const s = p.sliders[k];
          return (
            <div key={k} className="grid grid-cols-[100px_1fr_22px_36px] items-center gap-2 py-1.5" title={SLIDER_HELP[k]}>
              <span className="text-[13px]">{SLIDER_LABELS[k]}</span>
              <span className="grid grid-cols-10 gap-0.5" aria-label={`${s.value} out of 10`}>
                {Array.from({ length: 10 }, (_, i) => <span key={i} className={`h-2.5 rounded-sm ${i < s.value ? 'bg-gold' : 'bg-raised-3'}`} />)}
              </span>
              <span className="text-right font-display font-bold">{s.value}</span>
              <span className="text-right text-[11px] text-muted">{CONF[s.confidence]}</span>
            </div>
          );
        })}
      </section>
      {p.states.length > 0 && (
        <section className="rounded-2xl border border-raised-2 bg-surface p-4">
          <h2 className="mb-2 font-display text-xs tracking-[.1em] text-gold">MOODS</h2>
          <ul className="text-sm">{p.states.map((s) => <li key={s.id}>{s.name}{(p.initialState ?? p.states[0].id) === s.id ? ' (starts here)' : ''}</li>)}</ul>
        </section>
      )}
      {p.quirks.length > 0 && (
        <section className="rounded-2xl border border-raised-2 bg-surface p-4">
          <h2 className="mb-2 font-display text-xs tracking-[.1em] text-gold">QUIRKS</h2>
          <ul className="list-disc pl-5 text-sm">{p.quirks.map((q) => <li key={q.id}>{q.label}</li>)}</ul>
        </section>
      )}
      <section className="rounded-2xl border border-raised-2 bg-surface p-4">
        <h2 className="mb-2 font-display text-xs tracking-[.1em] text-gold">NOTES</h2>
        {p.notes.length === 0 ? <p className="text-sm text-muted">No notes yet. Log a real hand to add one.</p> : (
          <ul className="flex flex-col gap-1.5 text-sm">
            {[...p.notes].reverse().map((n, k) => <li key={k}><span className="text-muted">{n.date.slice(0, 10)} · </span>{n.text}</li>)}
          </ul>
        )}
      </section>
      <section className="rounded-2xl border border-raised-2 bg-surface p-4">
        <h2 className="mb-2 font-display text-xs tracking-[.1em] text-gold">HOW YOUR READ HAS CHANGED</h2>
        {history.length === 0 ? <p className="text-sm text-muted">No changes yet.</p> : (
          <ul className="flex flex-col gap-2 text-sm">
            {history.map((h) => (
              <li key={h.id}>
                <span className="text-muted">{h.date.slice(0, 10)}{h.reason ? ` · ${h.reason}` : ''}</span>
                <span className="block">{Object.entries(h.changes).map(([f, c]) => describeChange(f, c)).join(', ')}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Screen>
  );
}
