import { useState } from 'react';
import { useApp } from '../store/app';
import { newId } from '../profiles/build';
import { saveProfile } from '../profiles/edit';
import { HERO } from '../game/controller';
import { SLIDER_KEYS, SLIDER_LABELS, ARCHETYPE_LABELS, type Archetype, type Profile, type SliderValues } from '../profiles/types';
import { Btn, Screen, signed } from './bits';
import { Assessment } from './Assessment';
import { BankNote } from './Bankroll';
import { Standings } from './Season';
import { ordinal } from '../casino/casino';

export function Results() {
  const { results, go, season, profiles } = useApp();
  if (!results) return null;
  const { record, game } = results;
  const rows = Object.entries(record.net).sort((a, b) => b[1] - a[1]);
  const bots = [...game.runtimes.keys()];

  return (
    <Screen title={record.casino ? 'The casino' : record.season?.final ? 'Final table' : record.season && season ? `${season.nights[record.season.night]?.month ?? 'Tourney'} night` : 'Session results'} kicker={`${record.hands} HANDS`} back={() => go('home')}>
      {record.casino && (
        <section className="flex flex-col gap-2 rounded-xl border border-gold-line bg-gold-tint p-4 text-sm leading-5 text-gold-ink">
          <p className="font-display text-lg font-semibold text-ink">{record.casino.name}: {ordinal(record.casino.place)} of {record.casino.field}{record.casino.payout ? `, $${record.casino.payout.toLocaleString('en-US')}` : ''}.</p>
          <ol className="flex flex-col gap-0.5">
            {record.casino.top.map((t) => (
              <li key={t.place} className={`flex justify-between ${t.you ? 'font-semibold text-ink' : ''}`}>
                <span>{ordinal(t.place)} · {t.name}</span>
                <span className="tabular">{t.payout ? `$${t.payout.toLocaleString('en-US')}` : ''}</span>
              </li>
            ))}
          </ol>
          {record.casino.place > record.casino.top.length && <p className="font-semibold text-ink">{ordinal(record.casino.place)} · You</p>}
          <p className="text-xs text-muted">The entry came from the season pot; {record.casino.payout ? 'your cash went into your lifetime money.' : 'no cash this time.'}</p>
        </section>
      )}
      {record.season?.final && season?.finalTable && season.prize && (
        <section className="flex flex-col gap-2 rounded-xl border border-gold-line bg-gold-tint p-4 text-sm leading-5 text-gold-ink">
          <p className="font-display text-lg font-semibold text-ink">{game.nameOf(season.finalTable.winner)} {season.finalTable.winner === HERO ? 'win' : 'wins'} the final table.</p>
          <ol className="flex flex-col gap-0.5">
            {season.finalTable.order.map((id, k) => <li key={id} className={id === HERO ? 'font-semibold text-ink' : ''}>{k + 1}. {game.nameOf(id)}</li>)}
          </ol>
          <p>{Object.entries(season.prize.shares).map(([id, amt]) => `${game.nameOf(id) === id ? profiles.find((p) => p.id === id)?.name ?? id : game.nameOf(id)}: $${amt}`).join(' · ')} toward a casino buy-in.</p>
          <p className="text-xs text-muted">Played for the trip, so your lifetime money doesn't change.</p>
          <Btn onClick={() => go('season')}>Season wrap-up</Btn>
        </section>
      )}
      {record.season && !record.season.final && season && (
        <section className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4 text-sm leading-5">
          <p className="font-semibold">{record.season.winner ? `${game.nameOf(record.season.winner)} took every chip.` : `Ended at level ${record.season.endedLevel}; everyone cashed out their stack.`}</p>
          <p className="text-muted">Net here is what each player cashed out minus the $200 buy-in and $10 for the trip.</p>
          <Standings season={season} name={(id) => game.nameOf(id) === id ? (profiles.find((p) => p.id === id)?.name ?? id) : game.nameOf(id)} playedOnly />
          <Btn onClick={() => go('season')}>Full standings</Btn>
        </section>
      )}
      {!record.season?.final && !record.casino && <ol className="flex flex-col divide-y divide-raised-2 rounded-xl border border-line bg-surface">
        {rows.map(([id, net]) => (
          <li key={id} className={`flex min-h-12 items-center justify-between px-3 ${id === HERO ? 'bg-raised' : ''}`}>
            <span className="font-semibold">{game.nameOf(id)}</span>
            <span className="flex items-center gap-3 text-sm text-muted">
              {record.rebuys[id] ? <span>{record.rebuys[id]} rebuy{record.rebuys[id] > 1 ? 's' : ''}</span> : null}
              {record.sevenDeuceWins[id] ? <span className="text-gold">7-2 ×{record.sevenDeuceWins[id]}</span> : null}
              <span className={`w-16 text-right font-display text-base font-semibold ${net >= 0 ? 'text-win' : 'text-loss'}`}>{signed(net)}</span>
            </span>
          </li>
        ))}
      </ol>}

      {!record.season?.final && <BankNote />}

      {!record.casino && <Assessment record={record} game={game} />}

      {game.corrections > 0 && (
        <p className="rounded-xl border border-gold-line bg-gold-tint px-3 py-2 text-sm text-gold-soft">Rules corrections tonight: {game.corrections}. Worth it.</p>
      )}

      <section>
        <h2 className="mb-2 font-display text-xs tracking-[.1em] text-gold">HOW THEY REALLY PLAYED TONIGHT</h2>
        <p className="mb-3 text-sm leading-5 text-muted">Each player's real settings drift a little from your read, more where you're less sure. Here's where they actually were.</p>
        <div className="flex flex-col gap-3">
          {bots.map((id) => {
            const { profile, real } = game.reveal(id);
            const diffs = SLIDER_KEYS.filter((k) => Math.abs(real[k] - profile.sliders[k].value) >= 0.5);
            return (
              <div key={id} className="rounded-xl border border-line bg-surface p-3">
                <p className="font-semibold">
                  {profile.name}
                  {profile.neighbor && profile.hiddenArchetype && (
                    <span className="ml-2 text-sm font-normal text-gold">was a {ARCHETYPE_LABELS[profile.hiddenArchetype as Archetype].toLowerCase()}</span>
                  )}
                </p>
                {profile.neighbor && <KeepNeighbor profile={profile} real={real} />}
                {profile.neighbor ? (
                  <p className="mt-1 text-sm text-muted">
                    {SLIDER_KEYS.slice(0, 5).map((k) => `${SLIDER_LABELS[k]} ${real[k]}`).join(' · ')}
                  </p>
                ) : diffs.length === 0 ? (
                  <p className="mt-1 text-sm text-muted">Played right on your read.</p>
                ) : (
                  <ul className="mt-1 text-sm text-muted">
                    {diffs.map((k) => (
                      <li key={k}>
                        {SLIDER_LABELS[k]}: your read {profile.sliders[k].value}, really {real[k]}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </section>
      <Btn kind="primary" className="h-14" onClick={() => go(useApp.getState().bankroll.gameOver ? 'broke' : 'home')}>Done</Btn>
    </Screen>
  );
}

/** Save a random neighbor as a regular, with the settings he really played. You still have to read him. */
function KeepNeighbor({ profile, real }: { profile: Profile; real: SliderValues }) {
  const [kept, setKept] = useState(false);
  const keep = async () => {
    const id = newId('p');
    const p: Profile = {
      ...profile,
      id,
      neighbor: false,
      hiddenArchetype: undefined,
      archetype: 'unknown',
      drift: true,
      label: `Neighbor, sat in on ${new Date().toISOString().slice(0, 10)}`,
      sliders: Object.fromEntries(SLIDER_KEYS.map((k) => [k, { value: Math.round(real[k]), confidence: 'low' as const }])) as Profile['sliders'],
    };
    await saveProfile(p, 'Kept a neighbor');
    await useApp.getState().reloadProfiles();
    setKept(true);
  };
  return kept
    ? <p className="mt-2 text-sm text-win">Saved to your players.</p>
    : <button onClick={() => void keep()} className="mt-2 min-h-10 rounded-full border border-gold px-3 text-sm font-semibold text-gold">Keep this player</button>;
}
