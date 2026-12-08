import { useState } from 'react';
import { newId } from '../../profiles/build';
import { SLIDER_LABELS, type SliderKey, type StateDef, type Trigger } from '../../profiles/types';
import { Chips, Section, Step, TextField, removeBtn } from './fields';
import { LockToggle } from '../SharingGuide';

const MOD_KEYS: SliderKey[] = ['loose', 'aggro', 'bluff', 'attention', 'skill', 'sticky'];
type TriggerKind = Trigger['kind'];
const TRIGGERS: [TriggerKind, string][] = [
  ['perHand', 'Random, each hand'], ['lostPot', 'Loses a big pot'], ['badBeat', 'Bad beat'],
  ['wonPot', 'Wins a big pot'], ['foldStreak', 'Folds N in a row'], ['heroChat', 'You needle them'],
];

function makeTrigger(k: TriggerKind, n: number): Trigger {
  switch (k) {
    case 'lostPot': return { kind: 'lostPot', minBB: n };
    case 'wonPot': return { kind: 'wonPot', minBB: n };
    case 'foldStreak': return { kind: 'foldStreak', n };
    case 'heroChat': return { kind: 'heroChat', chat: 'needle' };
    case 'badBeat': return { kind: 'badBeat' };
    default: return { kind: 'perHand' };
  }
}
const triggerN = (t: Trigger) => (t.kind === 'lostPot' || t.kind === 'wonPot' ? t.minBB : t.kind === 'foldStreak' ? t.n : 0);

/** Moods: named states with slider changes, how long they last, and what sets them off. */
export function StateEditor({ states, initial, set }: { states: StateDef[]; initial?: string; set: (s: StateDef[], initial?: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const update = (id: string, f: (s: StateDef) => StateDef) => set(states.map((s) => (s.id === id ? f(s) : s)), initial);
  const add = () => {
    const s: StateDef = { id: newId('st'), name: states.length ? 'New mood' : 'Normal', mods: {}, exits: [] };
    set([...states, s], initial ?? s.id);
    setOpen(s.id);
  };
  return (
    <Section title="MOODS (STATES)" aside={<button onClick={add} className="text-sm font-semibold text-gold">Add</button>}>
      <p className="mb-2 text-xs text-muted">Like dozing off then waking up aggressive, or tilting after a bad beat. A player needs two moods for any of this to matter.</p>
      {states.length === 0 && <p className="text-sm text-muted">None.</p>}
      <ul className="flex flex-col gap-2">
        {states.map((s) => (
          <li key={s.id} className="rounded-xl bg-raised p-3">
            <div className="flex items-center gap-2">
              <button className="flex min-h-9 flex-1 items-center justify-between text-left" onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}>
                <span className="font-display font-semibold">{s.name}{(initial ?? states[0]?.id) === s.id && <span className="ml-2 text-xs font-normal text-muted">starts here</span>}{s.private && <span className="ml-2 text-xs font-normal text-gold">private</span>}</span>
                <span className="text-xs text-gold">{open === s.id ? 'Close' : 'Edit'}</span>
              </button>
              <LockToggle what={s.name} on={!!s.private} set={(v) => update(s.id, (x) => ({ ...x, private: v || undefined }))} />
            </div>
            {open === s.id && (
              <div className="mt-3 flex flex-col gap-3">
                <TextField label="Name" value={s.name} set={(v) => update(s.id, (x) => ({ ...x, name: v }))} />
                <div>
                  <p className="text-xs text-muted">Changes while in this mood</p>
                  {MOD_KEYS.map((k) => (
                    <div key={k} className="flex items-center justify-between py-1 text-sm">
                      <span>{SLIDER_LABELS[k]}</span>
                      <Step label={SLIDER_LABELS[k]} signed min={-6} max={6} value={s.mods[k] ?? 0} set={(v) => update(s.id, (x) => ({ ...x, mods: { ...x.mods, [k]: v || undefined } }))} />
                    </div>
                  ))}
                </div>
                <div>
                  <p className="text-xs text-muted">Lasts a set number of hands, then goes back to</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                    <select
                      value={s.duration?.then ?? ''}
                      onChange={(e) => update(s.id, (x) => ({ ...x, duration: e.target.value ? { min: x.duration?.min ?? 2, max: x.duration?.max ?? 4, then: e.target.value } : undefined }))}
                      className="h-10 rounded-lg border border-line bg-surface px-2"
                    >
                      <option value="">(no time limit)</option>
                      {states.filter((o) => o.id !== s.id).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                    {s.duration && (
                      <>
                        <Step label="minimum hands" min={1} max={40} value={s.duration.min} set={(v) => update(s.id, (x) => ({ ...x, duration: { ...x.duration!, min: v, max: Math.max(v, x.duration!.max) } }))} />
                        <span>to</span>
                        <Step label="maximum hands" min={1} max={40} value={s.duration.max} set={(v) => update(s.id, (x) => ({ ...x, duration: { ...x.duration!, max: Math.max(v, x.duration!.min) } }))} />
                        <span>hands</span>
                      </>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-xs text-muted">What switches to another mood</p>
                  {s.exits.map((ex, k) => (
                    <div key={k} className="mt-2 flex flex-col gap-2 rounded-lg border border-line p-2 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>To</span>
                        <select value={ex.to} onChange={(e) => update(s.id, (x) => ({ ...x, exits: x.exits.map((y, j) => (j === k ? { ...y, to: e.target.value } : y)) }))} className="h-10 rounded-lg border border-line bg-surface px-2">
                          {states.filter((o) => o.id !== s.id).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                        </select>
                        <span>chance (%)</span>
                        <Step label="chance" min={1} max={100} value={Math.round(ex.p * 100)} set={(v) => update(s.id, (x) => ({ ...x, exits: x.exits.map((y, j) => (j === k ? { ...y, p: v / 100 } : y)) }))} />
                      </div>
                      <Chips options={TRIGGERS} value={ex.on.kind} label="Trigger" set={(t) => update(s.id, (x) => ({ ...x, exits: x.exits.map((y, j) => (j === k ? { ...y, on: makeTrigger(t, t === 'foldStreak' ? 6 : 25) } : y)) }))} />
                      {(ex.on.kind === 'lostPot' || ex.on.kind === 'wonPot' || ex.on.kind === 'foldStreak') && (
                        <div className="flex items-center gap-2">
                          <span>{ex.on.kind === 'foldStreak' ? 'Hands folded in a row' : 'Big blinds'}</span>
                          <Step label="amount" min={1} max={100} value={triggerN(ex.on)} set={(v) => update(s.id, (x) => ({ ...x, exits: x.exits.map((y, j) => (j === k ? { ...y, on: makeTrigger(y.on.kind, v) } : y)) }))} />
                        </div>
                      )}
                      <button className={`${removeBtn} self-start`} onClick={() => update(s.id, (x) => ({ ...x, exits: x.exits.filter((_, j) => j !== k) }))}>Remove</button>
                    </div>
                  ))}
                  {states.length > 1 && (
                    <button
                      className="mt-2 text-sm font-semibold text-gold"
                      onClick={() => update(s.id, (x) => ({ ...x, exits: [...x.exits, { to: states.find((o) => o.id !== s.id)!.id, on: { kind: 'perHand' }, p: 0.1 }] }))}
                    >
                      Add a switch
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <button className="h-10 rounded-xl border border-line px-3 text-sm" onClick={() => set(states, s.id)}>Start in this mood</button>
                  <button
                    className={removeBtn}
                    onClick={() => {
                      const rest = states.filter((x) => x.id !== s.id).map((x) => ({
                        ...x,
                        exits: x.exits.filter((e) => e.to !== s.id),
                        duration: x.duration?.then === s.id ? undefined : x.duration,
                      }));
                      set(rest, initial === s.id ? rest[0]?.id : initial);
                    }}
                  >
                    Delete mood
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}
