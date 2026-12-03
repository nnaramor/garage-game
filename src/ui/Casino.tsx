import { useState } from 'react';
import { useApp } from '../store/app';
import type { InfoMode } from '../db/records';
import { HERO } from '../game/controller';
import { eventFor, ordinal, payoutTable, prizePool } from '../casino/casino';
import { Btn, Screen } from './bits';

const MODES: [InfoMode, string][] = [['blind', 'Blind'], ['readcheck', 'Read-check'], ['open', 'Open']];
const usd = (n: number) => `$${n.toLocaleString('en-US')}`;

/** Your share of the season's pot, spent on a real-feeling casino tournament. */
export function Casino() {
  const { go, season, startCasino, game: live, resumeInfo } = useApp();
  const game = live ?? resumeInfo;
  const [mode, setMode] = useState<InfoMode>('blind');
  const ticket = season?.prize?.shares[HERO] ?? 0;
  if (!season || !ticket) {
    return (
      <Screen title="The casino" back={() => go('home')}>
        <p className="text-[15px] leading-6 text-muted">Win the season or the final table and your share of the pot becomes a casino buy-in.</p>
      </Screen>
    );
  }
  const ev = eventFor(ticket);
  const pays = payoutTable(ev);
  const done = season.casino;
  return (
    <Screen title={ev.name} kicker="THE CASINO" back={() => go('season')}>
      {done ? (
        <section className="rounded-xl border border-gold-line bg-gold-tint p-4 text-sm leading-5 text-gold-ink">
          <p className="font-display text-lg font-semibold text-ink">You finished {ordinal(done.place)} of {done.field}{done.payout ? `, for ${usd(done.payout)}` : ''}.</p>
          <p className="mt-1">{done.payout ? 'That went into your lifetime money.' : 'No cash this time. The trip was still on the house.'} Next season, another shot.</p>
        </section>
      ) : (
        <>
          <p className="text-[15px] leading-6 text-ink-soft">
            Your {usd(ticket)} from the season pot covers the entry. {ev.field} players, mostly strangers who play a tighter, raise-first card-room game. You play your table; the other tables play along with you, players bust, tables break, and the last nine meet at the final table.
          </p>
          <ul className="flex flex-col gap-1 text-sm text-muted">
            <li>Everyone starts with {ev.startingStack.toLocaleString('en-US')} chips. Blinds start at {ev.levels[0][0]}/{ev.levels[0][1]} and go up every {ev.handsPerLevel} hands.</li>
            <li>Prize pool {usd(prizePool(ev))} after the house takes {Math.round(ev.feePct * 100)}%. The top {pays.length} get paid; everyone else gets the story.</li>
            <li>What you cash goes into your lifetime money. Busting costs you nothing: the entry came from the pot.</li>
          </ul>
          <section className="rounded-xl border border-line bg-surface p-3">
            <p className="kicker mb-1.5">PAYOUTS</p>
            <ol className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-sm">
              {pays.map((p, i) => <li key={i} className="flex justify-between"><span className="text-muted">{ordinal(i + 1)}</span><span className="tabular">{usd(p)}</span></li>)}
            </ol>
          </section>
          {game ? (
            <p className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">A game is in progress. Finish it before you head to the casino.</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Mode">
                {MODES.map(([id, label]) => <button key={id} onClick={() => setMode(id)} aria-pressed={mode === id} className="seg h-11 rounded-xl font-display text-sm font-semibold">{label}</button>)}
              </div>
              <Btn kind="primary" className="h-14" onClick={() => startCasino(mode)}>Take your seat</Btn>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
