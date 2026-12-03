import { useState } from 'react';
import { useApp, seasonRegulars } from '../store/app';
import type { InfoMode } from '../db/records';
import { HERO } from '../game/controller';
import { FINAL_TABLE, NIGHTS, STRANGERS_PER_NIGHT, TOURNEY_BUY_IN, TOURNEY_RAKE, nextNight, qualifiers, rakePool, seasonStage, standings, type Season as SeasonT } from '../season/season';
import { Btn, Screen, signed } from './bits';

const MODES: [InfoMode, string][] = [['blind', 'Blind'], ['readcheck', 'Read-check'], ['open', 'Open']];

/** Tourney nights: the season's next night, the standings, and the nights so far. */
export function Season() {
  const { go, season, profiles, startSeason, playSeasonNight, playFinalTable, simulateFinalTable, game: live, resumeInfo } = useApp();
  // A saved game you can resume counts as in progress too.
  const game = live ?? resumeInfo;
  const [mode, setMode] = useState<InfoMode>('readcheck');
  const name = (id: string) => (id === HERO ? 'You' : profiles.find((p) => p.id === id)?.name ?? 'Someone');

  if (!season) {
    const regs = seasonRegulars(profiles);
    return (
      <Screen title="Tourney nights" kicker="SEASON" back={() => go('home')}>
        <p className="text-[15px] leading-6 text-ink-soft">
          A season is {NIGHTS} nights, one a month. Each night is a ${TOURNEY_BUY_IN} single-table tournament: no rebuys, the blinds go up every 12 hands, and it plays until one player has every chip (or ends after level 20 and everyone cashes out what they have).
        </p>
        <ul className="flex flex-col gap-1.5 text-sm leading-5 text-muted">
          <li>Each night: you, six of your {regs.length} regulars in rotation, and {STRANGERS_PER_NIGHT} strangers.</li>
          <li>${TOURNEY_RAKE} a head goes into the pot for the trip: about ${TOURNEY_RAKE * 9 * NIGHTS} by the end.</li>
          <li>Standings are each player's total net. After {NIGHTS} nights the top {FINAL_TABLE} play a final table.</li>
          <li>The season winner and the final-table winner split the pot as a buy-in for a casino tournament. Win both and it's all yours.</li>
        </ul>
        <p className="text-sm text-faint">Fun nights stay as they are: pick anyone, any time.</p>
        <Btn kind="primary" className="h-14" disabled={regs.length < 2} onClick={() => void startSeason()}>Start a season</Btn>
      </Screen>
    );
  }

  const n = nextNight(season);
  const stage = seasonStage(season);
  const done = stage !== 'nights';
  const pool = rakePool(season);
  return (
    <Screen title={season.name} kicker={stage === 'done' ? 'SEASON COMPLETE' : stage === 'final' ? 'FINAL TABLE' : `NIGHT ${n + 1} OF ${NIGHTS}`} back={() => go('home')}>
      {!done && !game && (
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
          <div>
            <p className="kicker">{season.nights[n].month.toUpperCase()}</p>
            <p className="mt-1 text-[15px] leading-6">{season.nights[n].lineup.map(name).join(', ')}, plus {STRANGERS_PER_NIGHT} strangers.</p>
            <p className="mt-1 text-xs text-muted">${TOURNEY_BUY_IN} buy-in + ${TOURNEY_RAKE} for the trip. Your net is what you cash out minus ${TOURNEY_BUY_IN + TOURNEY_RAKE}.</p>
          </div>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Mode">
            {MODES.map(([id, label]) => (
              <button key={id} onClick={() => setMode(id)} aria-pressed={mode === id} className="seg h-11 rounded-xl font-display text-sm font-semibold">{label}</button>
            ))}
          </div>
          <Btn kind="primary" className="h-14" onClick={() => playSeasonNight(mode)}>Play {season.nights[n].month}'s night</Btn>
        </section>
      )}
      {!done && game && (
        <p className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">A game is in progress. Finish it (or end it from the table menu or the home screen) before the next tourney night.</p>
      )}
      {stage === 'final' && !game && <FinalTableCard season={season} name={name} mode={mode} setMode={setMode} play={playFinalTable} watch={() => void simulateFinalTable()} />}
      {stage === 'final' && game && (
        <p className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">A game is in progress. Finish it (or end it from the table menu or the home screen) before the final table.</p>
      )}
      {stage === 'done' && <Champions season={season} name={name} />}

      <Standings season={season} name={name} />

      {stage !== 'done' && <p className="text-sm text-muted">Pot for the trip: <b className="text-ink">${pool}</b>. Half to the season winner, half to the final-table winner (all of it if one player wins both).</p>}

      {season.nights.some((x) => x.sessionId) && (
        <section>
          <p className="kicker mb-2">NIGHTS</p>
          <ul className="flex flex-col divide-y divide-raised-2 rounded-xl border border-line bg-surface">
            {season.nights.filter((x) => x.sessionId).map((x) => (
              <li key={x.month} className="flex min-h-12 items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block font-semibold">{x.month}</span>
                  <span className="block truncate text-xs text-muted">{x.winner ? `${name(x.winner)} took every chip` : `Ended at level ${x.endedLevel}; stacks cashed out`}</span>
                </span>
                <span className={`tabular shrink-0 font-display font-semibold ${(x.net?.[HERO] ?? 0) >= 0 ? 'text-win' : 'text-loss'}`}>{signed(x.net?.[HERO] ?? 0)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {stage === 'done' && <Btn onClick={() => { if (window.confirm('Start a new season? This one stays in your backups but leaves this screen.')) void startSeason(); }}>Start a new season</Btn>}
    </Screen>
  );
}

const ord = (k: number) => `${k}${k === 1 ? 'st' : k === 2 ? 'nd' : k === 3 ? 'rd' : 'th'}`;

function FinalTableCard({ season, name, mode, setMode, play, watch }: { season: SeasonT; name: (id: string) => string; mode: InfoMode; setMode: (m: InfoMode) => void; play: (m: InfoMode) => void; watch: () => void }) {
  const q = qualifiers(season);
  const st = standings(season);
  const mine = st.findIndex((r) => r.id === HERO) + 1;
  const inIt = q.includes(HERO);
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-gold-line bg-surface p-4">
      <div>
        <p className="kicker">FINAL TABLE</p>
        <p className="mt-1 text-[15px] leading-6">{q.map(name).join(', ')}.</p>
        <p className="mt-1 text-xs leading-4 text-muted">
          Played for the trip: no buy-in, everyone starts with 200 chips, and nothing carries over from the season. If it reaches level 20, the chip leader wins. {name(st[0].id)} already has the season half of the pot.
        </p>
      </div>
      {inIt ? (
        <>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Mode">
            {MODES.map(([id, label]) => (
              <button key={id} onClick={() => setMode(id)} aria-pressed={mode === id} className="seg h-11 rounded-xl font-display text-sm font-semibold">{label}</button>
            ))}
          </div>
          <Btn kind="primary" className="h-14" onClick={() => play(mode)}>Play the final table</Btn>
        </>
      ) : (
        <>
          <p className="text-sm">You finished {ord(mine)} in the standings, outside the top {FINAL_TABLE}. The final table plays without you.</p>
          <Btn kind="primary" className="h-14" onClick={watch}>Play out the final table</Btn>
        </>
      )}
    </section>
  );
}

function Champions({ season, name }: { season: SeasonT; name: (id: string) => string }) {
  const f = season.finalTable!;
  const p = season.prize!;
  const mine = p.shares[HERO] ?? 0;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-gold-line bg-gold-tint p-4 text-sm leading-5 text-gold-ink">
      <p className="font-display text-lg font-semibold text-ink">
        {p.seasonWinner === p.finalWinner ? `${name(p.seasonWinner)} wins both, and the whole $${p.pool}.` : `${name(p.seasonWinner)} wins the season; ${name(p.finalWinner)} wins the final table.`}
      </p>
      <ul className="flex flex-col gap-0.5">
        {Object.entries(p.shares).map(([id, amt]) => <li key={id}>{name(id)}: ${amt} toward a casino buy-in.</li>)}
      </ul>
      {mine > 0 && !season.casino && (
        <>
          <p className="font-semibold text-ink">That's you: ${mine} for the casino.</p>
          <Btn kind="primary" onClick={() => useApp.getState().go('casino')}>Go to the casino</Btn>
        </>
      )}
      {season.casino && (
        <p className="text-ink">At the casino you finished {ord(season.casino.place)} of {season.casino.field}{season.casino.payout ? ` and cashed $${season.casino.payout.toLocaleString('en-US')}` : ''}.</p>
      )}
      <div>
        <p className="kicker mb-1">FINAL TABLE{f.simulated ? ' (WITHOUT YOU)' : ''}</p>
        <ol className="flex flex-col gap-0.5">
          {f.order.map((id, k) => <li key={id} className={id === HERO ? 'font-semibold text-ink' : ''}>{ord(k + 1)} · {name(id)}</li>)}
        </ol>
        <p className="mt-1 text-xs text-muted">{f.endedLevel >= 20 && f.order.length > 1 ? 'Reached level 20; the chip leader took it.' : `Over at level ${f.endedLevel}.`}</p>
      </div>
    </section>
  );
}

export function Standings({ season, name, playedOnly }: { season: SeasonT; name: (id: string) => string; playedOnly?: boolean }) {
  const st = standings(season);
  const rows = playedOnly ? st.filter((r) => r.nights > 0) : st;
  return (
    <section>
      <p className="kicker mb-2">STANDINGS</p>
      <ol className="flex flex-col divide-y divide-raised-2 rounded-xl border border-line bg-surface">
        {rows.map((r) => (
          <li key={r.id} className={`grid min-h-11 grid-cols-[24px_1fr_auto_64px] items-center gap-2 px-3 text-sm ${r.id === HERO ? 'bg-raised' : ''}`}>
            <span className={`tabular font-display ${st.indexOf(r) < FINAL_TABLE ? 'text-gold' : 'text-faint'}`}>{st.indexOf(r) + 1}</span>
            <span className="min-w-0 truncate font-semibold">{name(r.id)}{r.wins ? <span className="ml-1.5 text-xs font-normal text-muted">{r.wins} win{r.wins === 1 ? '' : 's'}</span> : null}</span>
            <span className="text-xs text-muted">{r.nights} night{r.nights === 1 ? '' : 's'}</span>
            <span className={`tabular text-right font-display font-semibold ${r.net > 0 ? 'text-win' : r.net < 0 ? 'text-loss' : 'text-muted'}`}>{r.nights ? signed(r.net) : '–'}</span>
          </li>
        ))}
      </ol>
      <p className="mt-1.5 text-xs text-faint">{playedOnly ? 'Players who have played so far. ' : ''}Top {FINAL_TABLE} (numbers in cream) make the final table.</p>
    </section>
  );
}
