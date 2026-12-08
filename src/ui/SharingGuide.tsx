import { useState } from 'react';
import { SHARING_GUIDE as G } from '../profiles/share';

/** What to share and what to keep private, with examples. Collapsed to one line until opened. */
export function SharingGuide({ open: startOpen = false }: { open?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className="rounded-xl border border-line bg-raised p-3 text-sm leading-5">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-9 w-full items-center justify-between text-left font-semibold">
        <span>What to share, what to keep private</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="fade-in mt-2 flex flex-col gap-3 text-muted">
          <p>{G.intro}</p>
          {[G.share, G.keep].map((b) => (
            <div key={b.title}>
              <p className="font-semibold text-ink-soft">{b.title}</p>
              <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">{b.examples.map((e) => <li key={e}>{e}</li>)}</ul>
            </div>
          ))}
          <p className="text-ink-soft">{G.rule}</p>
          <p>{G.dont}</p>
          <p>Private things are marked with a lock in the player editor: a quirk, a mood, a banter line, or a sharper number than the one the group sees. Notes are always private.</p>
        </div>
      )}
    </div>
  );
}

/** A small lock toggle: private (yours only) or shared with the group. */
export function LockToggle({ on, set, what }: { on: boolean; set: (v: boolean) => void; what: string }) {
  return (
    <button
      onClick={() => set(!on)}
      aria-pressed={on}
      aria-label={on ? `${what}: private, tap to share with the group` : `${what}: shared with the group, tap to keep private`}
      title={on ? 'Private: stays on your phone' : 'Shared with your group'}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${on ? 'border-gold bg-gold-tint text-gold' : 'border-line text-faint'}`}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d={on ? 'M8 11V8a4 4 0 0 1 8 0v3' : 'M8 11V8a4 4 0 0 1 7.5-2'} />
      </svg>
    </button>
  );
}
