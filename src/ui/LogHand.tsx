import { useMemo, useState } from 'react';
import { useApp } from '../store/app';
import { db } from '../db/db';
import { parseCards } from '../engine/cards';
import { saveProfile } from '../profiles/edit';
import { OBSERVATIONS, applyNudges, suggestNudges, type Nudge, type ObservationId } from '../profiles/realHands';
import { SLIDER_LABELS } from '../profiles/types';
import { Btn, Screen } from './bits';
import { pro } from '../profiles/pronouns';

const POSITIONS = ['', 'UTG', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const today = () => new Date().toISOString().slice(0, 10);

/** After game night: record what you saw, get suggested changes to his sheet, keep only the ones you agree with. */
export function LogHand() {
  const { profiles, logFor, go, reloadProfiles } = useApp();
  const regulars = profiles.filter((p) => !p.neighbor && p.id !== 'mirror_you');
  const [who, setWho] = useState<string>(logFor ?? regulars[0]?.id ?? '');
  const [date, setDate] = useState(today());
  const [pos, setPos] = useState('');
  const [obs, setObs] = useState<ObservationId[]>([]);
  const [shown, setShown] = useState('');
  const [note, setNote] = useState('');
  const [nudges, setNudges] = useState<Nudge[] | null>(null);
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  const [done, setDone] = useState<string | null>(null);

  const p = profiles.find((x) => x.id === who);
  let cardsError: string | null = null;
  const cards = useMemo(() => {
    if (!shown.trim()) return undefined;
    try { return parseCards(shown); } catch { return null; }
  }, [shown]);
  if (cards === null) cardsError = 'Cards look like Ah Kd (rank then suit: c d h s).';

  const toggle = (id: ObservationId) => setObs(obs.includes(id) ? obs.filter((x) => x !== id) : [...obs, id]);

  const save = async () => {
    if (!p) return;
    const text = [pos && `${pos}:`, note.trim(), cards ? `Showed ${shown.trim()}.` : '', obs.length ? `(${obs.map((id) => OBSERVATIONS.find((o) => o.id === id)!.text.toLowerCase()).join('; ')})` : '']
      .filter(Boolean).join(' ');
    await db.realHands.add({ profileId: p.id, date, position: pos || undefined, observations: obs, shown: cards ?? undefined, note: note.trim() });
    await saveProfile({ ...p, notes: [...p.notes, { date, text: text || 'Logged a hand.' }] }, 'Logged a real hand');
    await reloadProfiles();
    const n = suggestNudges(p, obs);
    setNudges(n);
    setAccepted(new Set());
    if (!n.length) setDone(`Saved to ${p.name}'s notes. Nothing to change on ${pro(p).his} sheet.`);
  };

  const apply = async () => {
    const fresh = await db.profiles.get(who);
    if (!fresh || !nudges) return;
    const keep = nudges.filter((n) => accepted.has(n.key));
    if (keep.length) await saveProfile(applyNudges(fresh, keep), 'Logged a real hand');
    await reloadProfiles();
    setDone(keep.length ? `Updated ${fresh.name}: ${keep.map((n) => SLIDER_LABELS[n.key].toLowerCase()).join(', ')}.` : `Saved to ${fresh.name}'s notes. Sheet unchanged.`);
  };

  if (done) {
    return (
      <Screen title="Logged" back={() => go('home')}>
        <p className="text-[15px] leading-6">{done}</p>
        <Btn kind="primary" className="h-14" onClick={() => { setDone(null); setNudges(null); setObs([]); setNote(''); setShown(''); setPos(''); }}>Log another</Btn>
        <Btn onClick={() => go('home')}>Done</Btn>
      </Screen>
    );
  }

  if (nudges && nudges.length) {
    return (
      <Screen title="Suggested changes" kicker={p?.name.toUpperCase()} back={() => setNudges(null)}>
        <p className="-mt-2 text-sm leading-5 text-muted">Based on what you saw. Nothing changes unless you tick it.</p>
        <ul className="flex flex-col gap-2">
          {nudges.map((n) => {
            const on = accepted.has(n.key);
            return (
              <li key={n.key}>
                <button
                  aria-pressed={on}
                  onClick={() => { const s = new Set(accepted); if (on) s.delete(n.key); else s.add(n.key); setAccepted(s); }}
                  className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left ${on ? 'border-gold bg-[#2a2312]' : 'border-line bg-raised'}`}
                >
                  <span aria-hidden="true" className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-gold bg-gold text-[#1a1208]' : 'border-[#4b6157]'}`}>{on ? '✓' : ''}</span>
                  <span>
                    <span className="block font-semibold">
                      {SLIDER_LABELS[n.key]}: {n.from === n.to ? `stays ${n.to}, more sure (${n.confidence})` : `${n.from} → ${n.to}`}
                    </span>
                    <span className="block text-xs leading-4 text-muted">{n.why}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <Btn kind="primary" className="h-14" onClick={() => void apply()}>{accepted.size ? `Apply ${accepted.size}` : `Keep ${pro(p).his} sheet as is`}</Btn>
      </Screen>
    );
  }

  return (
    <Screen title="Log a real hand" back={() => go('home')}>
      <p className="-mt-2 text-sm text-muted">Something you noticed at the game. Quick is fine.</p>
      <div>
        <span className="text-xs text-muted">Who</span>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {regulars.map((x) => (
            <button key={x.id} onClick={() => setWho(x.id)} aria-pressed={who === x.id} className={`min-h-10 rounded-full border px-3 text-sm ${who === x.id ? 'border-gold bg-[#2a2312] text-gold' : 'border-line bg-raised'}`}>{x.name}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="text-xs text-muted">Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-line bg-raised px-2" />
        </label>
        <label className="block">
          <span className="text-xs text-muted">Position (optional)</span>
          <select value={pos} onChange={(e) => setPos(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-line bg-raised px-2">
            {POSITIONS.map((x) => <option key={x} value={x}>{x || '—'}</option>)}
          </select>
        </label>
      </div>
      <div>
        <span className="text-xs text-muted">What you saw (tap any)</span>
        <div className="mt-1 flex flex-col gap-1.5">
          {OBSERVATIONS.map((o) => (
            <button key={o.id} onClick={() => toggle(o.id)} aria-pressed={obs.includes(o.id)} className={`min-h-11 rounded-xl border px-3 text-left text-sm ${obs.includes(o.id) ? 'border-gold bg-[#2a2312]' : 'border-line bg-raised'}`}>
              {o.text}
            </button>
          ))}
        </div>
      </div>
      <label className="block">
        <span className="text-xs text-muted">Cards shown (optional)</span>
        <input value={shown} onChange={(e) => setShown(e.target.value)} placeholder="Ah Kd" autoCapitalize="none" className="mt-1 h-11 w-full rounded-xl border border-line bg-raised px-3 font-display" />
        {cardsError && <span className="mt-1 block text-xs text-[#ff9d90]">{cardsError}</span>}
      </label>
      <label className="block">
        <span className="text-xs text-muted">Note</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Shoved the river with second pair" className="mt-1 w-full rounded-xl border border-line bg-raised p-3" />
      </label>
      <Btn kind="primary" className="h-14" disabled={!p || !!cardsError || (!obs.length && !note.trim() && !cards)} onClick={() => void save()}>
        Save
      </Btn>
    </Screen>
  );
}
