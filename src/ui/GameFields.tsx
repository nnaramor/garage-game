import type { ReactNode } from 'react';
import { DEFAULT_RULES, type SessionRules } from '../engine/session';
import { BLIND_CHOICES, DEPTH_CHOICES, REBUY_LIMITS, RISE_CHOICES, withBlinds, withRise } from '../engine/stakes';

/** A labeled dropdown row in the game setup. */
export function Pick<T extends string | number>({ label, hint, value, options, onChange }: { label: string; hint?: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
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
  export function cashRules(saved: SessionRules): SessionRules {
    const r = { ...DEFAULT_RULES, ...saved };
    delete r.tournament;
    delete r.rake;
    delete r.chipsOnly;
    return r;
  }

  /** The game's size: blinds, buy-in, rebuys, rising blinds. Used by the new-session screen and the group setup. */
  export function GameFields({ rules, setRules, title = 'THE GAME' }: { rules: SessionRules; setRules: (r: SessionRules) => void; title?: ReactNode }) {
    const set = (p: Partial<SessionRules>) => setRules({ ...rules, ...p });
    const blindsKey = `${rules.sb}/${rules.bb}`;
    const noRebuys = rules.maxRebuys === 0;
    return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-display text-xs tracking-[.1em] text-gold">{title}</legend>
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
  );
}
