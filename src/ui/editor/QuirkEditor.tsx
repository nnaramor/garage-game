import { useState } from 'react';
import { parseRange } from '../../equity/combos';
import { newId } from '../../profiles/build';
import type { Quirk } from '../../profiles/types';
import { Chips, Section, TextField, removeBtn } from './fields';
import { LockToggle } from '../SharingGuide';

type Template = 'neverFold' | 'betBig' | 'alwaysRaise' | 'monsterRaise';
const TEMPLATES: [Template, string][] = [
  ['neverFold', 'Never folds these hands'],
  ['betBig', 'Bets big every street with these'],
  ['alwaysRaise', 'Always raises with these'],
  ['monsterRaise', 'Only raises after the flop with a monster'],
];

function build(t: Template, range: string, pot: number): Quirk {
  const id = newId('q');
  switch (t) {
    case 'neverFold': return { id, label: `Never folds ${range}`, when: [{ kind: 'hand', range }], then: { kind: 'neverFold' } };
    case 'betBig': return { id, label: `Bets ${pot}× pot every street with ${range}`, when: [{ kind: 'hand', range }], then: { kind: 'betEveryStreet', potFraction: pot } };
    case 'alwaysRaise': return { id, label: `Always raises with ${range}`, when: [{ kind: 'hand', range }], then: { kind: 'alwaysRaise', potFraction: pot } };
    case 'monsterRaise': return { id, label: 'Only raises after the flop with a monster', when: [{ kind: 'facing', facing: 'bet' }], then: { kind: 'onlyRaiseWith', buckets: ['nuts'] } };
  }
}

export function QuirkEditor({ quirks, set }: { quirks: Quirk[]; set: (q: Quirk[]) => void }) {
  const [adding, setAdding] = useState(false);
  const [t, setT] = useState<Template>('neverFold');
  const [range, setRange] = useState('AA,KK');
  const [pot, setPot] = useState(1);
  let error: string | null = null;
  if (t !== 'monsterRaise') {
    try { parseRange(range); } catch (e) { error = (e as Error).message; }
  }
  return (
    <Section title="QUIRKS" aside={!adding && <button onClick={() => setAdding(true)} className="text-sm font-semibold text-gold">Add</button>}>
      <p className="mb-2 text-xs text-muted">Hard rules that override the sliders. A specific one, like never folding aces, is usually your edge: lock it to keep it out of the group copy.</p>
      {quirks.length === 0 && !adding && <p className="text-sm text-muted">None.</p>}
      <ul className="flex flex-col gap-2">
        {quirks.map((q) => (
          <li key={q.id} className="flex items-center justify-between gap-2 rounded-lg bg-raised px-3 py-2 text-sm">
            <span className="min-w-0 flex-1">{q.label}{q.private && <span className="ml-1 text-xs text-gold">private</span>}</span>
            <LockToggle what={q.label} on={!!q.private} set={(v) => set(quirks.map((x) => (x.id === q.id ? { ...x, private: v || undefined } : x)))} />
            <button className={removeBtn} onClick={() => set(quirks.filter((x) => x.id !== q.id))}>Remove</button>
          </li>
        ))}
      </ul>
      {adding && (
        <div className="mt-3 flex flex-col gap-3 rounded-xl border border-line p-3">
          <Chips options={TEMPLATES} value={t} set={setT} label="Quirk type" />
          {t !== 'monsterRaise' && <TextField label="Hands (like AA,KK or TT+, AKs)" value={range} set={setRange} />}
          {error && <p className="text-xs text-loss">{error}</p>}
          {(t === 'betBig' || t === 'alwaysRaise') && (
            <Chips options={[['0.5', '½ pot'], ['0.75', '¾ pot'], ['1', 'Pot'], ['1.5', '1½ pot']]} value={String(pot) as '1'} set={(v) => setPot(Number(v))} label="Bet size" />
          )}
          <div className="flex gap-2">
            <button disabled={!!error} onClick={() => { set([...quirks, build(t, range.trim(), pot)]); setAdding(false); }} className="h-11 flex-1 rounded-xl bg-gold font-display font-semibold text-on-gold disabled:opacity-40">Add quirk</button>
            <button onClick={() => setAdding(false)} className="h-11 rounded-xl border border-line px-4">Cancel</button>
          </div>
        </div>
      )}
    </Section>
  );
}
