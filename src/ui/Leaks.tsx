import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../store/app';
import { db } from '../db/db';
import type { HandRecord, SessionRecord } from '../db/records';
import { leakReport } from '../training/leaks';
import { peekLeaks } from '../training/peeks';
import { heroNumbers, tableView } from '../hero/stats';
import { Btn, Screen } from './bits';

/** Where your mistakes cluster, how the table sees you, and what to practice. */
export function Leaks() {
  const { go, answers, allProfiles } = useApp();
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [table, setTable] = useState<string[] | null>(null);
  const [hands, setHands] = useState<HandRecord[]>([]);

  useEffect(() => {
    void (async () => {
      const ss = (await db.sessions.orderBy('startedAt').toArray());
      setSessions(ss);
      const hands = (await db.hands.toArray()) as HandRecord[];
      setHands(hands);
      setTable(tableView(heroNumbers(hands), allProfiles.filter((p) => p.adapts.enabled && !p.retired).map((p) => p.name)));
    })();
  }, [allProfiles]);

  const who = useMemo(() => {
    const neighborNames = new Map<string, string>();
    for (const s of sessions) for (const [id, n] of Object.entries(s.neighbors ?? {})) neighborNames.set(id, n.name);
    return (id: string) => {
      const p = allProfiles.find((x) => x.id === id);
      return { name: p?.name ?? neighborNames.get(id) ?? 'a neighbor', gender: p?.gender };
    };
  }, [allProfiles, sessions]);
  const leaks = useMemo(() => [...leakReport(answers, sessions, who), ...peekLeaks(hands)].sort((a, b) => b.severity - a.severity), [answers, sessions, who, hands]);
  const max = Math.max(0.01, ...leaks.map((l) => l.severity));

  return (
    <Screen title="Leak report" back={() => go('progress')}>
      <p className="-mt-2 text-sm leading-5 text-muted">Patterns in your checkpoints, drills and decisions, worst first. Based on your recent answers, so habits you've fixed drop off.</p>
      {leaks.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-4 text-sm">No clear leaks yet. That takes a few dozen checkpoints and a couple of sessions, or you're playing well.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {leaks.map((l) => (
            <li key={l.text} className="rounded-xl border border-line bg-surface p-3">
              <div className="mb-2 h-1.5 rounded bg-raised-3"><div className="h-1.5 rounded bg-loss" style={{ width: `${(l.severity / max) * 100}%` }} /></div>
              <p className="text-sm leading-5">{l.text}</p>
              {l.fix && <p className="mt-1 text-xs text-gold">{l.fix}</p>}
            </li>
          ))}
        </ol>
      )}
      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="font-display text-xs tracking-[.1em] text-gold">HOW THE TABLE SEES YOU</h2>
        <div className="mt-2 flex flex-col gap-2 text-sm leading-5">{(table ?? ['Reading your hands…']).map((t) => <p key={t}>{t}</p>)}</div>
      </section>
      <div className="grid grid-cols-2 gap-2">
        <Btn onClick={() => go('drills')}>Drills</Btn>
        <Btn onClick={() => go('hero')}>Your sheet over time</Btn>
      </div>
    </Screen>
  );
}
