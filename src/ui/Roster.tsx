import { useState } from 'react';
import { useApp } from '../store/app';
import type { InfoMode } from '../db/records';
import { ARCHETYPE_LABELS } from '../profiles/types';
import { TABLE_STYLES } from '../bots/style';
import { db } from '../db/db';
import type { HandRecord } from '../db/records';
import { heroNumbers } from '../hero/stats';
import { mirrorProfile } from '../hero/mirror';
import { Btn, Screen } from './bits';

const MODES: { id: InfoMode; name: string; desc: string; ready: boolean }[] = [
  { id: 'blind', name: 'Blind', desc: 'Normal play, no help', ready: true },
  { id: 'readcheck', name: 'Read-check', desc: 'Pauses to quiz you, then shows how you did', ready: true },
  { id: 'open', name: 'Open', desc: 'All cards face up, live odds', ready: true },
];

export function Roster() {
  const { profiles, settings, startSession, go, setSettings } = useApp();
  const [picked, setPicked] = useState<Set<string>>(() => new Set(settings.lastRoster.filter((id) => profiles.some((p) => p.id === id))));
  const [neighbors, setNeighbors] = useState(settings.lastNeighbors);
  const [mode, setMode] = useState<InfoMode>('readcheck');
  const [rebuyBelow, setRebuyBelow] = useState(settings.rules.rebuyBelow);
  const [mirror, setMirror] = useState(false);
  const total = picked.size + neighbors + (mirror ? 1 : 0);
  const full = total >= 8;

  const toggle = (id: string) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else if (!full) next.add(id);
    setPicked(next);
  };

  return (
    <Screen title="Who showed up?" kicker="NEW SESSION" back={() => go('home')}>
      <p className="-mt-2 text-sm text-muted">{total} of 8 seats filled, plus you.</p>
      <ul className="flex flex-col gap-2">
        {profiles.map((p) => {
          const on = picked.has(p.id);
          return (
            <li key={p.id}>
              <button
                onClick={() => toggle(p.id)}
                aria-pressed={on}
                disabled={!on && full}
                className={`flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 text-left disabled:opacity-40 ${on ? 'border-gold bg-[#2a2312]' : 'border-line bg-raised'}`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#4b6157] bg-[#26332d] font-display text-sm font-semibold">{p.initials}</span>
                <span className="flex-1">
                  <span className="block font-semibold">{p.name}</span>
                  <span className="block text-xs text-muted">{ARCHETYPE_LABELS[p.archetype]}{p.label ? ` · ${p.label}` : ''}</span>
                </span>
                <span aria-hidden="true" className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${on ? 'border-gold bg-gold text-[#1a1208]' : 'border-[#4b6157]'}`}>{on ? '✓' : ''}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between rounded-xl border border-line bg-raised px-3 py-2">
        <div>
          <p className="font-semibold">Random neighbors</p>
          <p className="text-xs text-muted">Strangers you'll have to figure out</p>
        </div>
        <div className="flex items-center gap-2">
          <button aria-label="Fewer neighbors" onClick={() => setNeighbors(Math.max(0, neighbors - 1))} className="h-11 w-11 rounded-full border border-line text-xl">−</button>
          <span className="w-5 text-center font-display text-lg font-semibold">{neighbors}</span>
          <button aria-label="More neighbors" disabled={full} onClick={() => setNeighbors(neighbors + 1)} className="h-11 w-11 rounded-full border border-line text-xl disabled:opacity-40">+</button>
        </div>
      </div>

      <label className={`flex items-center justify-between rounded-xl border px-3 py-2 ${mirror ? 'border-gold bg-[#2a2312]' : 'border-line bg-raised'}`}>
        <span>
          <span className="block font-semibold">Mirror seat</span>
          <span className="block text-xs text-muted">A bot that plays like you, built from your hands. See what the good players see.</span>
        </span>
        <input type="checkbox" checked={mirror} disabled={!mirror && full} onChange={(e) => setMirror(e.target.checked)} className="h-6 w-6 shrink-0 accent-[#e8b64c]" />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-display text-xs tracking-[.1em] text-gold">MODE</legend>
        {MODES.map((m) => (
          <button
            key={m.id}
            disabled={!m.ready}
            onClick={() => setMode(m.id)}
            aria-pressed={mode === m.id}
            className={`flex min-h-12 items-center justify-between rounded-xl border px-3 text-left disabled:opacity-40 ${mode === m.id ? 'border-gold bg-[#2a2312]' : 'border-line bg-raised'}`}
          >
            <span className="font-semibold">{m.name}</span>
            <span className="text-xs text-muted">{m.desc}</span>
          </button>
        ))}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-display text-xs tracking-[.1em] text-gold">TABLE STYLE</legend>
        {Object.values(TABLE_STYLES).map((st) => (
          <button
            key={st.id}
            onClick={() => void setSettings({ tableStyle: st.id })}
            aria-pressed={settings.tableStyle === st.id}
            className={`flex min-h-12 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left ${settings.tableStyle === st.id ? 'border-gold bg-[#2a2312]' : 'border-line bg-raised'}`}
          >
            <span className="font-semibold">{st.name}</span>
            <span className="text-xs text-muted">{st.description}</span>
          </button>
        ))}
      </fieldset>

      <label className="flex items-center justify-between rounded-xl border border-line bg-raised px-3 py-2">
        <span>
          <span className="block font-semibold">Auto-rebuy ($50)</span>
          <span className="block text-xs text-muted">When felted or below this stack</span>
        </span>
        <select
          value={rebuyBelow}
          onChange={(e) => setRebuyBelow(Number(e.target.value))}
          className="h-11 rounded-lg border border-line bg-surface px-2 font-display"
        >
          {[0, 10, 20, 30, 40].map((v) => <option key={v} value={v}>{v === 0 ? 'Felted only' : `Under $${v}`}</option>)}
        </select>
      </label>

      <Btn
        kind="primary"
        className="sticky bottom-[max(12px,env(safe-area-inset-bottom))] h-14 text-lg shadow-lg"
        disabled={total < 1}
        onClick={() => {
          const rules = { ...settings.rules, rebuyBelow };
          void setSettings({ rules });
          void (async () => {
            const extra = mirror ? [mirrorProfile(heroNumbers((await db.hands.toArray()) as HandRecord[]))] : [];
            startSession({ roster: [...picked, ...extra.map((x) => x.id)], neighbors, mode, rules }, extra);
          })();
        }}
      >
        Take a seat
      </Btn>
    </Screen>
  );
}
