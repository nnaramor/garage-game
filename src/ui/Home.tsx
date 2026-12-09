import { useApp } from '../store/app';
import { backupNow } from '../db/backup';
import { Btn } from './bits';
import { BankCard } from './Bankroll';
import { nextNight } from '../season/season';
import { useState } from 'react';

/** Something different under the title each time you open the app. */
const TAGLINES = [
  'Practice against the people you actually play with.',
  'Door up at seven. Cards in the air by seven thirty.',
  'Same table, same players, new leaks to plug.',
  'Practice here so the real game is cheaper.',
  'Learn how your table really plays.',
  'Somebody bring ice. And the good chips.',
];

export function Home() {
  const { go, settings, profiles, backupDays, handsStored, persisted, game, updateReady, season, resumeInfo, resume, abandonResume } = useApp();
  const nudge = handsStored >= 30 && (backupDays === null || backupDays >= 14);
  const [tagline] = useState(() => TAGLINES[Math.floor(Math.random() * TAGLINES.length)]);
  const onlyPlaceholders = profiles.every((p) => p.id.startsWith('ph_'));
  return (
    <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col gap-5 px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(28px,env(safe-area-inset-top))]">
      <div>
        <p className="kicker">HOME GAME · ${settings.rules.sb}/${settings.rules.bb}</p>
        <h1 className="mt-1 font-display text-4xl font-bold">Garage Game</h1>
        <p className="mt-2 text-[15px] leading-6 text-muted">{tagline}</p>
      </div>

      <BankCard />

      {updateReady && (
        <button onClick={updateReady} className="rounded-xl border border-win-line bg-win-tint p-3 text-left text-sm text-win">
          A new version is ready. Tap to update.
        </button>
      )}

      {nudge && (
        <div className="rounded-xl border border-gold-line bg-gold-tint p-4">
          <p className="font-semibold text-gold-soft">Time for a backup</p>
          <p className="mt-1 text-sm leading-5 text-gold-ink">
            {backupDays === null ? "You haven't backed up yet." : `Last backup was ${backupDays} days ago.`} iPhones can clear web app storage, so save a copy to Files.
          </p>
          <Btn kind="primary" className="mt-3 w-full" onClick={() => void backupNow().then(() => useApp.getState().reloadProfiles())}>Back up now</Btn>
        </div>
      )}

      {onlyPlaceholders && (
        <div className="rounded-xl border border-line bg-surface p-4 text-sm leading-5 text-muted">
          These are stand-in players. Describe your group in a few plain questions, or import a table pack someone sent you, to play against your real game.
          <Btn kind="primary" className="mt-3 w-full" onClick={() => go('describe')}>Describe your group</Btn>
          <Btn className="mt-2 w-full" onClick={() => go('data')}>Import a table pack</Btn>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {game ? (
          <Btn kind="primary" className="h-16 text-lg" onClick={() => go('table')}>Back to the table</Btn>
        ) : resumeInfo ? (
          <div className="flex flex-col gap-1.5">
            <Btn kind="primary" className="h-16 text-lg" onClick={resume}>Resume: {resumeInfo.label}</Btn>
            <button
              className="min-h-10 text-sm text-muted underline-offset-2 active:underline"
              onClick={() => {
                const what = resumeInfo.kind === 'casino' ? 'The rest of the event plays out without you, and you get the place you finish.'
                  : resumeInfo.kind === 'final' ? 'The chip leader wins the final table.'
                  : 'Everyone cashes out what they have now.';
                if (window.confirm(`End it here instead? ${what}`)) void abandonResume();
              }}
            >
              End it here instead
            </button>
          </div>
        ) : (
          <Btn kind="primary" className="h-16 text-lg" onClick={() => go('roster')}>Start a session</Btn>
        )}
        <Btn onClick={() => go('season')}>
          {season && nextNight(season) >= 0 ? `Tourney night: ${season.nights[nextNight(season)].month}` : season && !season.finalTable ? 'Season: the final table' : season?.prize?.shares.hero && !season.casino ? 'Season: your casino trip' : season ? 'Season standings' : 'Tourney nights'}
        </Btn>
        <div className="grid grid-cols-2 gap-3">
          <Btn onClick={() => go('drills')}>Drills</Btn>
          <Btn onClick={() => go('history')}>Hand history</Btn>
        </div>
        <Btn onClick={() => go('progress')}>Your progress</Btn>
        <Btn onClick={() => { useApp.setState({ logFor: null }); go('logHand'); }}>Log a real hand</Btn>
        <Btn onClick={() => go('players')}>Players ({profiles.length})</Btn>
        <Btn onClick={() => go('data')}>Backup and import</Btn>
      </div>

      <p className="mt-auto text-center text-xs text-faint">
        {handsStored} hands played · storage {persisted ? 'protected' : 'not yet protected'} · offline ready
      </p>
    </div>
  );
}
