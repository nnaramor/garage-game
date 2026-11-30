import { useEffect, useState } from 'react';
import { useApp } from '../store/app';
import { db } from '../db/db';
import type { HandRecord } from '../db/records';
import { HERO } from '../game/controller';
import { luckLedger, luckVerdict, type LuckLine } from '../hero/luck';
import { Screen } from './bits';

/** Who gets there: draws completed against what the odds say, for everyone you've played. */
export function Luck() {
  const { go, allProfiles } = useApp();
  const [lines, setLines] = useState<LuckLine[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const hands = (await db.hands.toArray()) as HandRecord[];
      await new Promise((r) => setTimeout(r, 0));
      setLines(luckLedger(hands));
    })();
  }, []);

  const nameOf = (id: string) => (id === HERO ? 'You' : allProfiles.find((p) => p.id === id)?.name ?? 'A neighbor');
  if (!lines) return <Screen title="Luck ledger" back={() => go('players')}><p className="text-muted">Counting draws…</p></Screen>;

  const shown = lines.filter((l) => l.hands >= 10);
  const tableRate = shown.reduce((s, l) => s + l.draws, 0) / Math.max(1, shown.reduce((s, l) => s + l.hands, 0));
  const max = Math.max(1, ...shown.map((l) => Math.max(l.hits, l.expected)));
  return (
    <Screen title="Luck ledger" back={() => go('players')}>
      <p className="-mt-2 text-sm leading-5 text-muted">
        Every time a player was still in the hand with a straight or flush draw and another card was coming: did it come, against how often it should have? Tap a name for the verdict.
      </p>
      {shown.length === 0 && <p className="text-sm text-muted">Play some sessions first.</p>}
      <ul className="flex flex-col gap-2">
        {shown.map((l) => (
          <li key={l.playerId} className="rounded-xl border border-line bg-surface p-3">
            <button className="w-full text-left" onClick={() => setOpen(open === l.playerId ? null : l.playerId)} aria-expanded={open === l.playerId}>
              <div className="flex items-baseline justify-between">
                <span className="font-semibold">{nameOf(l.playerId)}</span>
                <span className="font-display text-sm">
                  {l.hits} of {l.draws} <span className="text-muted">· expected {l.expected.toFixed(1)}</span>
                </span>
              </div>
              <div className="mt-2 flex flex-col gap-1">
                <div className="h-2 rounded bg-[#2a3833]"><div className="h-2 rounded bg-gold" style={{ width: `${(l.hits / max) * 100}%` }} /></div>
                <div className="h-2 rounded bg-[#2a3833]"><div className="h-2 rounded bg-[#6d8077]" style={{ width: `${(l.expected / max) * 100}%` }} /></div>
              </div>
              <p className="mt-1 text-xs text-muted">{((100 * l.draws) / l.hands).toFixed(0)} draws per 100 hands · saw the river in {((100 * l.rivers) / l.hands).toFixed(0)}% of hands</p>
            </button>
            {open === l.playerId && <p className="mt-2 border-t border-[#22302a] pt-2 text-sm leading-5">{luckVerdict(l, nameOf(l.playerId), tableRate, allProfiles.find((p) => p.id === l.playerId)?.gender)}</p>}
          </li>
        ))}
      </ul>
      <p className="text-xs text-[#8fa198]"><span className="inline-block h-2 w-3 rounded-sm bg-gold" /> draws completed · <span className="inline-block h-2 w-3 rounded-sm bg-[#6d8077]" /> what the odds say</p>
    </Screen>
  );
}
