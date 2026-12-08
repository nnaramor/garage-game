import { useEffect, useState } from 'react';
import { useApp } from '../store/app';
import type { InfoMode } from '../db/records';
import { ARCHETYPE_LABELS } from '../profiles/types';
import { TABLE_STYLES } from '../bots/style';
import { db } from '../db/db';
import type { HandRecord } from '../db/records';
import { heroNumbers } from '../hero/stats';
import { mirrorProfile } from '../hero/mirror';
import { Btn, Screen } from './bits';
import { DEFAULT_RULES, type SessionRules } from '../engine/session';
import { BLIND_CHOICES, DEPTH_CHOICES, REBUY_LIMITS, RISE_CHOICES, withBlinds, withRise } from '../engine/stakes';

/** A labeled dropdown row in the game setup. */
function Pick<T extends string | number>({ label, hint, value, options, onChange }: { label: string; hint?: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-xl border border-line bg-raised px-3 py-2">
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <select
        value={String(value)}
        onChange={(e) => onChange(options.find(([v]) => String(v) === e.target.value)![0])}
        className="h-11 shrink-0 rounded-lg border border-line bg-surface px-2 font-display"
      >
        {options.map(([v, name]) => <option key={String(v)} value={String(v)}>{name}</option>)}
      </select>
    </label>
  );
}

/** Dollar choices for a buy-in or rebuy: the usual depths at these blinds, plus whatever is set now. */
const dollarOptions = (bb: number, now: number): [number, string][] =>
  [...new Set([...DEPTH_CHOICES.map((d) => d * bb), now])].sort((a, b) => a - b).map((v) => [v, `$${v} (${Math.round(v / bb)} big blinds)`]);

/** Last time's cash-game rules, without anything tourney-only. */
function cashRules(saved: SessionRules): SessionRules {
  const r = { ...DEFAULT_RULES, ...saved };
  delete r.tournament;
  delete r.rake;
  delete r.chipsOnly;
  return r;
}

const MODES: { id: InfoMode; name: string; desc: string; ready: boolean }[] = [
  { id: 'blind', name: 'Blind', desc: 'Normal play, no help', ready: true },
  { id: 'readcheck', name: 'Read-check', desc: 'Pauses to quiz you, then shows how you did', ready: true },
  { id: 'open', name: 'Open', desc: 'All cards face up, live odds', ready: true },
];

export function Roster() {
  const { profiles, settings, startSession, go, setSettings } = useApp();
  const [picked, setPicked] = useState<Set<string>>(() => new Set(settings.lastRoster.filter((id) => id !== settings.selfId && profiles.some((p) => p.id === id))));
  const [neighbors, setNeighbors] = useState(settings.lastNeighbors);
  const [mode, setMode] = useState<InfoMode>('readcheck');
  const [rules, setRules] = useState<SessionRules>(() => cashRules(settings.rules));
  const set = (p: Partial<SessionRules>) => setRules({ ...rules, ...p });
  // Saved as you change it: it's also the house game you send when you share your group.
  useEffect(() => { if (JSON.stringify(rules) !== JSON.stringify(settings.rules)) void setSettings({ rules }); }, [rules]); // eslint-disable-line react-hooks/exhaustive-deps
  const blindsKey = `${rules.sb}/${rules.bb}`;
  const noRebuys = rules.maxRebuys === 0;
  const [mirror, setMirror] = useState(false);
  const [showStandIns, setShowStandIns] = useState(false);
  const total = picked.size + neighbors + (mirror ? 1 : 0);
  const full = total >= 8;

  const toggle = (id: string) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else if (!full) next.add(id);
    setPicked(next);
  };

  // Two steps: who showed up, then what game you're playing.
  const [step, setStep] = useState<'who' | 'game'>('who');

  if (step === 'who') return (
    <Screen title="Who showed up?" kicker="NEW SESSION" back={() => go('home')}>
      <p className="-mt-2 text-sm text-muted">{total} of 8 seats filled, plus you.</p>
      {(() => {
        const row = (p: (typeof profiles)[number]) => {
          const on = picked.has(p.id);
          return (
            <li key={p.id}>
              <button
                onClick={() => toggle(p.id)}
                aria-pressed={on}
                disabled={!on && full}
                className={`flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors active:scale-[.99] disabled:opacity-40 ${on ? 'border-gold bg-gold-tint' : 'border-line bg-raised'}`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-line-strong bg-avatar font-display text-sm font-semibold">{p.initials}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <span className="block text-xs text-muted">{ARCHETYPE_LABELS[p.archetype]}{p.label ? ` · ${p.label}` : ''}</span>
                </span>
                <span aria-hidden="true" className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${on ? 'border-gold bg-gold text-on-gold' : 'border-line-strong'}`}>{on ? '✓' : ''}</span>
              </button>
            </li>
          );
        };
        const real = profiles.filter((p) => !p.id.startsWith('ph_') && p.id !== settings.selfId);
        const standIns = profiles.filter((p) => p.id.startsWith('ph_'));
        const tuck = real.length > 0 && standIns.length > 0;
        return (
          <>
            <ul className="flex flex-col gap-2">{(tuck ? real : profiles.filter((p) => p.id !== settings.selfId)).map(row)}</ul>
            {tuck && (
              <div>
                <button onClick={() => setShowStandIns(!showStandIns)} aria-expanded={showStandIns} className="flex min-h-11 w-full items-center justify-between rounded-xl px-1 text-sm font-semibold text-muted">
                  <span>Stand-in players ({standIns.length}){standIns.some((p) => picked.has(p.id)) ? ' · some picked' : ''}</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true" className={`transition-transform ${showStandIns ? 'rotate-180' : ''}`}><path d="M6 9l6 6 6-6" /></svg>
                </button>
                {showStandIns && <ul className="fade-in mt-1 flex flex-col gap-2">{standIns.map(row)}</ul>}
              </div>
            )}
          </>
        );
      })()}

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

      <label className={`flex items-center justify-between rounded-xl border px-3 py-2 ${mirror ? 'border-gold bg-gold-tint' : 'border-line bg-raised'}`}>
        <span>
          <span className="block font-semibold">Mirror seat</span>
          <span className="block text-xs text-muted">A bot that plays like you, built from your hands. See what the good players see.</span>
        </span>
        <input type="checkbox" checked={mirror} disabled={!mirror && full} onChange={(e) => setMirror(e.target.checked)} className="h-6 w-6 shrink-0 accent-gold" />
      </label>
      <Btn kind="primary" className="sticky bottom-[max(12px,env(safe-area-inset-bottom))] h-14 text-lg shadow-lg" disabled={total < 1} onClick={() => { setStep('game'); window.scrollTo(0, 0); }}>
        Next: the game
      </Btn>
    </Screen>
  );

  return (
    <Screen title="What are we playing?" kicker={`NEW SESSION · ${total} PLAYER${total === 1 ? '' : 'S'} PLUS YOU`} back={() => { setStep('who'); window.scrollTo(0, 0); }}>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-display text-xs tracking-[.1em] text-gold">THE GAME</legend>
        <Pick
          label="Blinds"
          hint="The forced bets: small blind / big blind"
          value={blindsKey}
          options={[...new Set([...BLIND_CHOICES.map(([a, b]) => `${a}/${b}`), blindsKey])].map((k) => [k, `$${k.replace('/', '/$')}`])}
          onChange={(k) => { const [a, b] = k.split('/').map(Number); setRules(withBlinds(rules, [a, b])); }}
        />
        <Pick label="Buy-in" hint="What everyone sits down with" value={rules.buyIn} options={dollarOptions(rules.bb, rules.buyIn)} onChange={(v) => set({ buyIn: v })} />
        <Pick
          label="Rebuys"
          hint="How many times each player can buy back in"
          value={rules.maxRebuys ?? -1}
          options={REBUY_LIMITS.map((n) => [n ?? -1, n === undefined ? 'No limit' : n === 0 ? 'None' : `Up to ${n}`])}
          onChange={(v) => set({ maxRebuys: v < 0 ? undefined : v })}
        />
        {!noRebuys && (
          <>
            <Pick label="Rebuy amount" value={rules.rebuyAmount} options={dollarOptions(rules.bb, rules.rebuyAmount)} onChange={(v) => set({ rebuyAmount: v })} />
            <Pick
              label="Rebuy when"
              hint="Players buy back in automatically"
              value={rules.rebuyBelow}
              options={[...new Set([0, 5, 10, 15, 20].map((d) => d * rules.bb).concat(rules.rebuyBelow))].sort((a, b) => a - b).map((v) => [v, v === 0 ? 'Felted only' : `Under $${v}`])}
              onChange={(v) => set({ rebuyBelow: v })}
            />
          </>
        )}
        <Pick
          label="Blinds go up"
          hint={rules.rising ? `$${rules.sb}/$${rules.bb}, then $${rules.rising.levels[1].join('/$')}, $${rules.rising.levels[2].join('/$')}, and so on` : 'Same blinds all night'}
          value={rules.rising?.handsPerLevel ?? 0}
          options={RISE_CHOICES.map((n) => [n, n === 0 ? 'Never' : `Every ${n} hands`])}
          onChange={(n) => setRules(withRise(rules, n))}
        />
        {rules.maxRebuys !== undefined && <p className="px-1 text-xs text-muted">Out of rebuys and out of chips means out of the game. It ends when you bust or nobody's left to play you.</p>}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-display text-xs tracking-[.1em] text-gold">TABLE STYLE</legend>
        {Object.values(TABLE_STYLES).map((st) => (
          <button
            key={st.id}
            onClick={() => void setSettings({ tableStyle: st.id })}
            aria-pressed={settings.tableStyle === st.id}
            className={`flex min-h-12 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left ${settings.tableStyle === st.id ? 'border-gold bg-gold-tint' : 'border-line bg-raised'}`}
          >
            <span className="font-semibold">{st.name}</span>
            <span className="text-xs text-muted">{st.description}</span>
          </button>
        ))}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-display text-xs tracking-[.1em] text-gold">HOW YOU PLAY</legend>
        {MODES.map((m) => (
          <button
            key={m.id}
            disabled={!m.ready}
            onClick={() => setMode(m.id)}
            aria-pressed={mode === m.id}
            className={`flex min-h-12 items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-40 ${mode === m.id ? 'border-gold bg-gold-tint' : 'border-line bg-raised'}`}
          >
            <span className="shrink-0 whitespace-nowrap font-semibold">{m.name}</span>
            <span className="ml-3 text-right text-xs text-muted">{m.desc}</span>
          </button>
        ))}
      </fieldset>

      <Btn
        kind="primary"
        className="sticky bottom-[max(12px,env(safe-area-inset-bottom))] h-14 text-lg shadow-lg"
        disabled={total < 1}
        onClick={() => {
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
