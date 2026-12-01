import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../store/app';
import { db } from '../db/db';
import type { HandRecord, SessionRecord } from '../db/records';
import { HERO } from '../game/controller';
import { filterHands, frames, involved, type HistoryFilter } from '../history/history';
import { summarize } from '../coach/handSummary';
import { replayHand } from '../hero/stats';
import { Btn, CardBack, CardFace, EmptySlot, PosChip, Screen, signed } from './bits';

const POSITIONS = ['', 'UTG', 'UTG+1', 'MP', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'];

export function History() {
  const { go, allProfiles, answers } = useApp();
  const [hands, setHands] = useState<HandRecord[] | null>(null);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [f, setF] = useState<HistoryFilter>({});
  const [open, setOpen] = useState<HandRecord | null>(null);

  useEffect(() => {
    void (async () => {
      const [hs, ss] = await Promise.all([db.hands.toArray() as Promise<HandRecord[]>, db.sessions.toArray()]);
      setHands(hs.sort((a, b) => b.startedAt.localeCompare(a.startedAt)));
      setSessions(ss);
    })();
  }, []);

  /** Names for everyone, including random neighbors who only exist in their session's record. */
  const nameOf = useMemo(() => {
    const m = new Map<string, string>(allProfiles.map((p) => [p.id, p.name]));
    for (const s of sessions) for (const [id, n] of Object.entries(s.neighbors ?? {})) m.set(id, n.name);
    return (id: string) => (id === HERO ? 'You' : m.get(id) ?? 'Someone');
  }, [allProfiles, sessions]);

  const missed = useMemo(() => new Set(answers.filter((a) => !a.correct && a.sessionId !== 'drills').map((a) => a.handId)), [answers]);
  const opponents = useMemo(() => {
    const ids = new Set<string>();
    for (const h of hands ?? []) for (const id of involved(h)) ids.add(id);
    return [...ids].map((id) => ({ id, name: nameOf(id) })).sort((a, b) => a.name.localeCompare(b.name));
  }, [hands, nameOf]);

  if (open) return <Replay rec={open} nameOf={nameOf} back={() => setOpen(null)} />;
  if (!hands) return <Screen title="Hand history" back={() => go('home')}><p className="text-muted">Loading…</p></Screen>;

  const shown = filterHands(hands, f, missed).slice(0, 150);
  const chip = (on: boolean, label: string, onClick: () => void) => (
    <button key={label} onClick={onClick} aria-pressed={on} className={`min-h-9 rounded-full border px-3 text-sm ${on ? 'border-gold bg-[#2a2312] text-gold' : 'border-line bg-raised'}`}>{label}</button>
  );

  return (
    <Screen title="Hand history" kicker={`${hands.length} HANDS`} back={() => go('home')}>
      <div className="flex flex-wrap gap-1.5">
        {chip(f.result === 'won', 'Won', () => setF({ ...f, result: f.result === 'won' ? undefined : 'won' }))}
        {chip(f.result === 'lost', 'Lost', () => setF({ ...f, result: f.result === 'lost' ? undefined : 'lost' }))}
        {chip(!!f.sevenDeuce, '7-2', () => setF({ ...f, sevenDeuce: !f.sevenDeuce }))}
        {chip(!!f.missedCheckpoint, 'Missed a checkpoint', () => setF({ ...f, missedCheckpoint: !f.missedCheckpoint }))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="text-xs text-muted">Against</span>
          <select value={f.playerId ?? ''} onChange={(e) => setF({ ...f, playerId: e.target.value || undefined })} className="mt-1 h-11 w-full rounded-xl border border-line bg-raised px-2">
            <option value="">Anyone</option>
            {opponents.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-xs text-muted">Your position</span>
          <select value={f.position ?? ''} onChange={(e) => setF({ ...f, position: e.target.value || undefined })} className="mt-1 h-11 w-full rounded-xl border border-line bg-raised px-2">
            {POSITIONS.map((p) => <option key={p} value={p}>{p || 'Any'}</option>)}
          </select>
        </label>
      </div>
      {shown.length === 0 && <p className="text-sm text-muted">No hands match.</p>}
      <ul className="flex flex-col gap-1.5">
        {shown.map((r) => {
          const me = r.players[r.heroIdx];
          const net = r.result.net[r.heroIdx];
          return (
            <li key={r.id}>
              <button onClick={() => setOpen(r)} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-line bg-raised px-3 text-left">
                <span className="flex gap-0.5">{me.hole.map((c) => <CardFace key={c} c={c} size="sm" />)}</span>
                <span className="flex-1 text-sm">
                  <span className="block"><PosChip label={me.position} /> <span className="text-muted">{r.startedAt.slice(0, 10)} · hand {r.handNo + 1}</span></span>
                  <span className="block truncate text-xs text-muted">{involved(r).map(nameOf).join(', ') || 'Everyone folded'}{r.result.bounties.length ? ' · 7-2!' : ''}{missed.has(r.id) ? ' · missed checkpoint' : ''}</span>
                </span>
                <span className={`font-display font-semibold ${net > 0 ? 'text-[#7fe0a8]' : net < 0 ? 'text-[#ff9d90]' : 'text-muted'}`}>{signed(net)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Screen>
  );
}

function Replay({ rec, nameOf, back }: { rec: HandRecord; nameOf: (id: string) => string; back: () => void }) {
  const byIdx = (i: number) => nameOf(rec.players[i].playerId);
  const fs = useMemo(() => frames(rec, byIdx), [rec]); // eslint-disable-line react-hooks/exhaustive-deps
  const [k, setK] = useState(0);
  const [reveal, setReveal] = useState(false);
  const fr = fs[k];
  const last = k === fs.length - 1;
  const summary = useMemo(() => {
    const h = replayHand(rec);
    for (const e of rec.events) if (e.kind === 'action' && !h.done) h.act(e.action);
    return h.done ? summarize(h, byIdx, rec.heroIdx) : null;
  }, [rec]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownAtEnd = new Set(rec.events.flatMap((e) => (e.kind === 'show' ? [e.player] : [])));

  return (
    <Screen title={`Hand ${rec.handNo + 1}`} kicker={rec.startedAt.slice(0, 10)} back={back}>
      <div className="rounded-2xl bg-felt p-3">
        <div className="flex items-center justify-between text-sm">
          <span className="font-display font-semibold text-[#f3e7c4]">Pot ${fr.pot}</span>
          <span className="text-xs uppercase tracking-wide text-[#cfd9d3]">{fr.street}</span>
        </div>
        <div className="mt-2 flex justify-center gap-1.5">
          {[0, 1, 2, 3, 4].map((i) => (fr.board[i] !== undefined ? <CardFace key={i} c={fr.board[i]} /> : <EmptySlot key={i} />))}
        </div>
      </div>
      <p className="min-h-12 rounded-xl bg-raised p-3 text-[15px] font-medium" role="status">{fr.caption}</p>
      <ul className="flex flex-col">
        {rec.players.map((p, i) => {
          const isHero = i === rec.heroIdx;
          const faceUp = isHero || reveal || (last && shownAtEnd.has(i));
          return (
            <li key={i} className={`grid grid-cols-[1fr_auto_auto] items-center gap-2 border-b border-[#22302a] py-1.5 ${fr.folded[i] ? 'opacity-40' : ''} ${fr.actor === i ? 'text-gold' : ''}`}>
              <span className="flex items-center gap-2 text-sm"><PosChip label={p.position} /> {byIdx(i)}</span>
              <span className="flex gap-0.5">{faceUp ? p.hole.map((c) => <CardFace key={c} c={c} size="sm" />) : <><CardBack size="sm" /><CardBack size="sm" /></>}</span>
              <span className="w-20 text-right font-display text-sm">${fr.stacks[i]}{fr.committed[i] ? <span className="text-muted"> · ${fr.committed[i]}</span> : null}</span>
            </li>
          );
        })}
      </ul>
      <div className="grid grid-cols-4 gap-2">
        <Btn aria-label="First" onClick={() => setK(0)} disabled={k === 0}>⏮</Btn>
        <Btn aria-label="Back one step" onClick={() => setK(Math.max(0, k - 1))} disabled={k === 0}>◀</Btn>
        <Btn aria-label="Forward one step" kind="primary" onClick={() => setK(Math.min(fs.length - 1, k + 1))} disabled={last}>▶</Btn>
        <Btn aria-label="Last" onClick={() => setK(fs.length - 1)} disabled={last}>⏭</Btn>
      </div>
      <label className="flex min-h-11 items-center justify-between rounded-xl border border-line bg-raised px-3 text-sm">
        <span>Show everyone's cards</span>
        <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} className="h-6 w-6 accent-[#e8b64c]" />
      </label>
      {last && summary && (
        <div className="rounded-xl bg-raised p-3 text-sm leading-5">
          <p className="font-semibold">{summary.headline}.</p>
          <p className="mt-1 text-muted">{summary.ended}</p>
          {summary.why && <p className="mt-1">{summary.why}</p>}
        </div>
      )}
    </Screen>
  );
}
