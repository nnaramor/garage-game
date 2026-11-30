import { useState } from 'react';
import { useApp } from '../store/app';
import { newId } from '../profiles/build';
import { saveProfile } from '../profiles/edit';
import { HERO } from '../game/controller';
import { SLIDER_KEYS, SLIDER_LABELS, ARCHETYPE_LABELS, type Archetype, type Profile, type SliderValues } from '../profiles/types';
import { Btn, Screen, signed } from './bits';
import { Assessment } from './Assessment';
import { BankNote } from './Bankroll';

export function Results() {
  const { results, go } = useApp();
  if (!results) return null;
  const { record, game } = results;
  const rows = Object.entries(record.net).sort((a, b) => b[1] - a[1]);
  const bots = [...game.runtimes.keys()];

  return (
    <Screen title="Session results" kicker={`${record.hands} HANDS`} back={() => go('home')}>
      <ol className="flex flex-col divide-y divide-[#22302a] rounded-xl border border-line bg-surface">
        {rows.map(([id, net]) => (
          <li key={id} className={`flex min-h-12 items-center justify-between px-3 ${id === HERO ? 'bg-[#1a2320]' : ''}`}>
            <span className="font-semibold">{game.nameOf(id)}</span>
            <span className="flex items-center gap-3 text-sm text-muted">
              {record.rebuys[id] ? <span>{record.rebuys[id]} rebuy{record.rebuys[id] > 1 ? 's' : ''}</span> : null}
              {record.sevenDeuceWins[id] ? <span className="text-gold">7-2 ×{record.sevenDeuceWins[id]}</span> : null}
              <span className={`w-16 text-right font-display text-base font-semibold ${net >= 0 ? 'text-[#7fe0a8]' : 'text-[#ff9d90]'}`}>{signed(net)}</span>
            </span>
          </li>
        ))}
      </ol>

      <BankNote />

      <Assessment record={record} game={game} />

      {game.corrections > 0 && (
        <p className="rounded-xl border border-[#6e5a26] bg-[#2a2312] px-3 py-2 text-sm text-[#f0cb6a]">Rules corrections tonight: {game.corrections}. Worth it.</p>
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
    ? <p className="mt-2 text-sm text-[#7fe0a8]">Saved to your players.</p>
    : <button onClick={() => void keep()} className="mt-2 min-h-10 rounded-full border border-gold px-3 text-sm font-semibold text-gold">Keep this player</button>;
}
