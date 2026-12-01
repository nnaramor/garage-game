import { useEffect, useState } from 'react';
import { db } from '../db/db';
import type { HandRecord, SessionRecord } from '../db/records';
import type { GameController } from '../game/controller';
import { useApp } from '../store/app';
import { assess, reviewDecisions, type SessionAssessment } from '../training/assess';
import { SKILL_NAMES } from '../training/skills';

const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)}%`);
const STREET = (s: string) => s[0].toUpperCase() + s.slice(1);

/** End-of-session assessment: calls and folds, reads, and whether you're improving. */
export function Assessment({ record, game }: { record: SessionRecord; game: GameController }) {
  const answers = useApp((s) => s.answers);
  const [progress, setProgress] = useState(0);
  const [a, setA] = useState<SessionAssessment | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const hands = (await db.hands.where('sessionId').equals(record.id).toArray()) as HandRecord[];
      hands.sort((x, y) => x.handNo - y.handNo);
      const reviews = await reviewDecisions(hands, game.profiles, game.style, (id) => game.nameOf(id), (d, t) => !cancelled && setProgress(t ? d / t : 1));
      if (cancelled) return;
      const past = (await db.sessions.orderBy('startedAt').toArray()).filter((s) => s.id !== record.id && s.startedAt < record.startedAt);
      const result = assess(reviews, answers, record.id, past);
      setA(result);
      await db.sessions.update(record.id, { decisions: { graded: result.decisions.graded, right: result.decisions.right, cost: result.decisions.cost, badCalls: result.decisions.badCalls, badFolds: result.decisions.badFolds } });
    })();
    return () => { cancelled = true; };
  }, [record.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!a) {
    return (
      <section className="rounded-xl border border-line bg-surface p-4">
        <h2 className="font-display text-xs tracking-[.1em] text-gold">HOW YOU PLAYED</h2>
        <p className="mt-2 text-sm text-muted">Reviewing every bet you faced after the flop…</p>
        <div className="mt-2 h-2 rounded bg-[#2a3833]"><div className="h-2 rounded bg-gold transition-all" style={{ width: `${progress * 100}%` }} /></div>
      </section>
    );
  }

  const d = a.decisions;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
      <h2 className="font-display text-xs tracking-[.1em] text-gold">HOW YOU PLAYED</h2>
      <div className="flex flex-col gap-2 text-[15px] leading-6">{a.verdict.map((v) => <p key={v}>{v}</p>)}</div>

      {d.graded > 0 && (
        <div>
          <h3 className="text-sm font-semibold">Calls and folds after the flop</h3>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <Stat n={`${d.right}/${d.graded}`} label="right" />
            <Stat n={`${d.badCalls}`} label="bad calls" />
            <Stat n={`${d.badFolds}`} label="bad folds" />
          </div>
          {d.worst.length > 0 && (
            <>
              <h3 className="mt-3 text-sm font-semibold">Biggest mistakes</h3>
              <ul className="mt-1 flex flex-col gap-2 text-sm leading-5">
                {d.worst.map((w) => (
                  <li key={w.handId + w.street} className="rounded-lg bg-raised p-2.5">
                    <p className="font-medium">Hand {w.handNo + 1}, {STREET(w.street)}: {w.bettor} bet, ${w.toCall} to call into ${w.pot}.</p>
                    <p className="mt-0.5 text-[#cfd9d3]">{w.text} Cost about ${Math.max(1, Math.round(w.cost))} on average.</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {a.reads.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold">Your reads tonight (checkpoints)</h3>
          <ul className="mt-1 text-sm">
            {a.reads.map((r) => (
              <li key={r.skill} className="flex justify-between border-b border-[#22302a] py-1.5 last:border-0">
                <span>{SKILL_NAMES[r.skill]}</span>
                <span className="font-display">{r.right} of {r.n}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold">Getting better?</h3>
        <table className="mt-1 w-full text-sm">
          <thead><tr className="text-left text-xs text-muted"><th className="font-normal">Skill</th><th className="font-normal">Before</th><th className="font-normal">Tonight</th><th /></tr></thead>
          <tbody>
            {a.trend.filter((t) => t.before !== null || t.now !== null).map((t) => {
              const delta = t.before !== null && t.now !== null ? t.now - t.before : null;
              return (
                <tr key={t.label} className="border-b border-[#22302a] last:border-0">
                  <td className="py-1.5">{t.label}</td>
                  <td className="font-display">{pct(t.before)}</td>
                  <td className="font-display">{pct(t.now)}</td>
                  <td className={`text-right font-display ${delta === null ? 'text-muted' : delta >= 0.1 ? 'text-[#7fe0a8]' : delta <= -0.1 ? 'text-[#ff9d90]' : 'text-muted'}`}>
                    {delta === null ? '' : delta >= 0.1 ? '▲' : delta <= -0.1 ? '▼' : '–'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-1 text-xs text-[#8fa198]">"Before" is your last few sessions. Calls and folds are judged against each player's profile range, not against the cards they turned out to have.</p>
      </div>
    </section>
  );
}

function Stat({ n, label }: { n: string; label: string }) {
  return (
    <div className="rounded-lg bg-raised py-2">
      <div className="font-display text-xl font-semibold">{n}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}
