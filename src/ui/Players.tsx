import { useState } from 'react';
import { useApp } from '../store/app';
import { SLIDER_KEYS, SLIDER_LABELS, SLIDER_HELP, ARCHETYPE_LABELS, type Profile } from '../profiles/types';
import { Screen } from './bits';

const CONF = { low: 'Low', med: 'Med', high: 'High' };

export function Players() {
  const { profiles, go } = useApp();
  const [open, setOpen] = useState<Profile | null>(null);
  if (open) return <Sheet p={open} back={() => setOpen(null)} />;
  return (
    <Screen title="Players" back={() => go('home')}>
      <p className="-mt-2 text-sm text-muted">Tap a player to see their character sheet. Editing comes in a later phase.</p>
      <ul className="flex flex-col gap-2">
        {profiles.map((p) => (
          <li key={p.id}>
            <button onClick={() => setOpen(p)} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-line bg-raised px-3 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#4b6157] bg-[#26332d] font-display text-sm font-semibold">{p.initials}</span>
              <span>
                <span className="block font-semibold">{p.name}</span>
                <span className="block text-xs text-muted">{ARCHETYPE_LABELS[p.archetype]}{p.label ? ` · ${p.label}` : ''}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Screen>
  );
}

function Sheet({ p, back }: { p: Profile; back: () => void }) {
  return (
    <Screen title={p.name} kicker={ARCHETYPE_LABELS[p.archetype].toUpperCase()} back={back}>
      {p.label && <p className="-mt-2 text-muted">"{p.label}"</p>}
      <section className="rounded-2xl border border-[#22302a] bg-surface p-4">
        <h2 className="mb-2 font-display text-xs tracking-[.1em] text-gold">STATS</h2>
        {SLIDER_KEYS.map((k) => {
          const s = p.sliders[k];
          return (
            <div key={k} className="grid grid-cols-[100px_1fr_22px_36px] items-center gap-2 py-1.5" title={SLIDER_HELP[k]}>
              <span className="text-[13px]">{SLIDER_LABELS[k]}</span>
              <span className="grid grid-cols-10 gap-0.5" aria-label={`${s.value} out of 10`}>
                {Array.from({ length: 10 }, (_, i) => <span key={i} className={`h-2.5 rounded-sm ${i < s.value ? 'bg-gold' : 'bg-[#2a3833]'}`} />)}
              </span>
              <span className="text-right font-display font-bold">{s.value}</span>
              <span className="text-right text-[11px] text-muted">{CONF[s.confidence]}</span>
            </div>
          );
        })}
        <p className="mt-2 text-xs text-[#8fa198]">Right column: how sure you are of each read.</p>
      </section>
      {p.states.length > 0 && (
        <section className="rounded-2xl border border-[#22302a] bg-surface p-4">
          <h2 className="mb-2 font-display text-xs tracking-[.1em] text-gold">STATES</h2>
          <div className="flex flex-col gap-2">
            {p.states.map((s) => (
              <div key={s.id} className="rounded-xl bg-raised p-3">
                <p className="font-display font-semibold">{s.name}{(p.initialState ?? p.states[0].id) === s.id ? <span className="ml-2 text-xs font-normal text-muted">starts here</span> : null}</p>
                <p className="mt-1 text-xs text-[#cfd9d3]">
                  {Object.entries(s.mods).map(([k, v]) => `${SLIDER_LABELS[k as keyof typeof SLIDER_LABELS]} ${v! > 0 ? '+' : ''}${v}`).join(' · ') || 'No changes'}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {s.duration && `Lasts ${s.duration.min}–${s.duration.max} hands. `}
                  {s.exits.map((e) => `→ ${p.states.find((x) => x.id === e.to)?.name}: ${triggerText(e.on)} (${Math.round(e.p * 100)}%)`).join(' ')}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
      {p.quirks.length > 0 && (
        <section className="rounded-2xl border border-[#22302a] bg-surface p-4">
          <h2 className="mb-2 font-display text-xs tracking-[.1em] text-gold">QUIRKS</h2>
          <ul className="list-disc pl-5 text-sm">{p.quirks.map((q) => <li key={q.id}>{q.label}</li>)}</ul>
        </section>
      )}
      {p.notes.length > 0 && (
        <section className="rounded-2xl border border-[#22302a] bg-surface p-4">
          <h2 className="mb-2 font-display text-xs tracking-[.1em] text-gold">NOTES</h2>
          {p.notes.map((n) => <p key={n.date + n.text} className="text-sm"><span className="text-muted">{n.date.slice(0, 10)} · </span>{n.text}</p>)}
        </section>
      )}
    </Screen>
  );
}

function triggerText(t: Profile['states'][number]['exits'][number]['on']): string {
  switch (t.kind) {
    case 'perHand': return 'each hand';
    case 'lostPot': return `loses ${t.minBB}+ big blinds`;
    case 'wonPot': return `wins ${t.minBB}+ big blinds`;
    case 'badBeat': return 'after a bad beat';
    case 'foldStreak': return `after folding ${t.n} in a row`;
    case 'heroChat': return `when you ${t.chat}`;
  }
}
