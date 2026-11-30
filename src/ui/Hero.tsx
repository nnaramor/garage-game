import { useEffect, useState } from 'react';
import { useApp } from '../store/app';
import { db } from '../db/db';
import type { HandRecord } from '../db/records';
import { HERO_TRAITS, heroNumbers, heroSheet, tableView, type HeroNumbers } from '../hero/stats';
import { Screen } from './bits';

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function Hero() {
  const { go, settings, setSettings, profiles } = useApp();
  const [n, setN] = useState<HeroNumbers | null>(null);
  const [bySession, setBySession] = useState<{ date: string; vpip: number; chase: number | null; hands: number }[]>([]);

  useEffect(() => {
    void (async () => {
      const all = (await db.hands.toArray()) as HandRecord[];
      setN(heroNumbers(all));
      const sessions = new Map<string, HandRecord[]>();
      for (const h of all) sessions.set(h.sessionId, [...(sessions.get(h.sessionId) ?? []), h]);
      const rows = [...sessions.values()]
        .filter((hs) => hs.length >= 15)
        .map((hs) => {
          const x = heroNumbers(hs);
          return { date: hs[0].startedAt.slice(0, 10), vpip: x.vpip, chase: x.drawSpots >= 3 ? x.drawChase : null, hands: x.hands };
        })
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-8);
      setBySession(rows);
    })();
  }, []);

  if (!n) return <Screen title="You" back={() => go('progress')}><p className="text-muted">Reading your hands…</p></Screen>;
  const sheet = heroSheet(n);
  const self = settings.heroSelf ?? {};
  const setSelf = (k: string, v: number) => void setSettings({ heroSelf: { ...self, [k]: v } });

  return (
    <Screen title="Your character sheet" kicker={`${n.hands} HANDS`} back={() => go('progress')}>
      <p className="-mt-2 text-sm leading-5 text-muted">
        Grey is how you think you play: set it once with − and +. Gold is what the app measures from your hands. The gap is the lesson.
      </p>
      <section className="rounded-2xl border border-[#22302a] bg-surface p-4">
        {HERO_TRAITS.map((t) => {
          const m = sheet[t.key];
          const mine = (self[t.key] as number | undefined) ?? null;
          return (
            <div key={t.key} className="border-b border-[#22302a] py-2.5 last:border-0">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{t.name}</span>
                <span className="flex items-center gap-1">
                  <button aria-label={`Lower your ${t.name} read`} onClick={() => setSelf(t.key, Math.max(1, (mine ?? 5) - 1))} className="h-9 w-9 rounded-full border border-line">−</button>
                  <span className="w-6 text-center font-display text-sm text-muted">{mine ?? '–'}</span>
                  <button aria-label={`Raise your ${t.name} read`} onClick={() => setSelf(t.key, Math.min(10, (mine ?? 5) + 1))} className="h-9 w-9 rounded-full border border-line">+</button>
                </span>
              </div>
              <div className="mt-1.5 flex flex-col gap-1">
                <Bar value={mine} tone="bg-[#6d8077]" />
                <Bar value={m.value} tone="bg-gold" />
              </div>
              <p className="mt-1 text-xs text-[#8fa198]">
                {t.help}. {m.value === null ? `Measured: not enough data yet (${m.sample} so far).` : `Measured ${m.value} from ${m.sample}.`}
              </p>
            </div>
          );
        })}
      </section>
      <section className="rounded-2xl border border-[#22302a] bg-surface p-4">
        <h2 className="font-display text-xs tracking-[.1em] text-gold">HOW THE TABLE SEES YOU</h2>
        <div className="mt-2 flex flex-col gap-2 text-sm leading-5">{tableView(n, profiles.filter((p) => p.adapts.enabled).map((p) => p.name)).map((l) => <p key={l}>{l}</p>)}</div>
      </section>
      <section className="rounded-2xl border border-[#22302a] bg-surface p-4">
        <h2 className="font-display text-xs tracking-[.1em] text-gold">THE NUMBERS</h2>
        <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <li>Hands played: {pct(n.vpip)}</li>
          <li>Raised first: {pct(n.pfr)}</li>
          <li>Bets after the flop: {pct(n.aggression)}</li>
          <li>Chased draws: {n.drawSpots ? pct(n.drawChase) : '–'}</li>
          <li>Showdown when you see a flop: {pct(n.wentToShowdown)}</li>
          <li>Result: {n.hands >= 50 ? `${n.net >= 0 ? '+' : '−'}$${Math.abs(Math.round((100 * n.net) / n.hands))} per 100 hands` : `${n.net >= 0 ? '+' : '−'}$${Math.abs(n.net)} so far`}</li>
        </ul>
      </section>
      {bySession.length > 1 && (
        <section className="rounded-2xl border border-[#22302a] bg-surface p-4">
          <h2 className="font-display text-xs tracking-[.1em] text-gold">OVER TIME</h2>
          <table className="mt-2 w-full text-sm">
            <thead><tr className="text-left text-xs text-muted"><th className="font-normal">Session</th><th className="font-normal">Hands</th><th className="font-normal">Played</th><th className="font-normal">Chased</th></tr></thead>
            <tbody>
              {bySession.map((r, i) => (
                <tr key={i}><td>{r.date}</td><td>{r.hands}</td><td>{pct(r.vpip)}</td><td>{r.chase === null ? '–' : pct(r.chase)}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </Screen>
  );
}

function Bar({ value, tone }: { value: number | null; tone: string }) {
  return (
    <div className="h-2.5 rounded bg-[#2a3833]">
      {value !== null && <div className={`h-2.5 rounded ${tone}`} style={{ width: `${value * 10}%` }} />}
    </div>
  );
}
