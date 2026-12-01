import { useApp } from '../store/app';
import { backupNow } from '../db/backup';
import { Btn } from './bits';
import { BankCard } from './Bankroll';
import { useState, type ReactNode } from 'react';

/** Something different under the sign each time you open the app. */
const TAGLINES = [
  'Practice against the people you actually play with.',
  'Door up at seven. Cards in the air by seven thirty.',
  'Somebody bring ice. And the good chips.',
  'The garage fridge is stocked. Your read on the table should be too.',
  'Two cars moved to the driveway for this.',
  'Lawn is mowed. Time to mow down the table.',
  'Same garage, same guys, new leaks to plug.',
  'Practice here so the real game is cheaper.',
  'The HOA does not need to know about this.',
  'Pollen on the windshield, chips on the felt.',
];

/** A tool-chest drawer: label on the front, a pull underneath. */
function Drawer({ children, onClick, icon }: { children: ReactNode; onClick: () => void; icon: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="gbtn group relative flex min-h-[58px] items-center gap-2.5 rounded-lg border border-[#5c2a1c] border-b-[#2a110a] bg-[linear-gradient(180deg,#9c3f27,#7f301c)] px-2.5 pb-3 pt-1.5 text-left font-display text-[14px] font-semibold text-[#fbeee6] shadow-[inset_0_1px_0_rgba(255,255,255,.2)]"
    >
      <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-black/20 text-[#ffd9c7]">{icon}</span>
      <span className="min-w-0 flex-1 leading-tight">{children}</span>
      <span aria-hidden="true" className="absolute bottom-[5px] left-1/2 h-[3px] w-10 -translate-x-1/2 rounded-full bg-[linear-gradient(90deg,#9aa2a6,#e8ecee,#9aa2a6)] opacity-80" />
    </button>
  );
}

const I = (d: string) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const ICONS = {
  drills: I('M13 2L4 14h7l-1 8 9-12h-7z'),
  history: I('M12 7v5l3 2M3 12a9 9 0 1 0 3-6.7M3 4v4h4'),
  progress: I('M4 20V10M10 20V4M16 20v-7M22 20H2'),
  log: I('M4 20h4L19 9l-4-4L4 16zM13 7l4 4'),
  players: I('M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 3a4 4 0 0 1 0 8M22 21c0-3-2-5-4-5.5'),
  data: I('M12 3v12M7 10l5 5 5-5M4 21h16'),
};

/** The sign over the workbench: pegboard, a couple of tools hung up, the name in paint. */
function Sign() {
  const [tag] = useState(() => TAGLINES[Math.floor(Math.random() * TAGLINES.length)]);
  return (
    <header className="pegboard relative -mx-4 overflow-hidden border-b-4 border-[#3a2a1a] px-4 pb-5 pt-[max(22px,env(safe-area-inset-top))] shadow-[inset_0_-12px_24px_rgba(0,0,0,.35)]">
      <svg aria-hidden="true" className="absolute right-3 top-[max(10px,env(safe-area-inset-top))] opacity-90" width="112" height="86" viewBox="0 0 112 86">
        {/* wrench */}
        <g transform="rotate(14 20 40)"><rect x="17" y="10" width="7" height="58" rx="3" fill="#9aa4a8" /><path d="M12 6 a9 9 0 1 0 17 0 l-4 0 -1 7 -7 0 -1 -7z" fill="#b8c0c3" /></g>
        {/* hammer */}
        <g transform="rotate(-8 60 40)"><rect x="57" y="20" width="7" height="58" rx="2" fill="#a0703f" /><rect x="46" y="10" width="30" height="12" rx="2" fill="#3b4144" /></g>
        {/* tape measure */}
        <rect x="84" y="34" width="24" height="22" rx="5" fill="#f2c12e" /><circle cx="96" cy="45" r="5" fill="#2a2a24" /><rect x="84" y="54" width="9" height="3" fill="#c9c9bd" />
        {/* pegs */}
        {[21, 61, 96].map((x) => <circle key={x} cx={x} cy="4" r="2.2" fill="#c9c9bd" />)}
      </svg>
      <p className="tape">HOME GAME · $1/$2</p>
      <h1 className="mt-2 font-display text-[40px] font-bold leading-none tracking-tight [text-shadow:0_2px_0_rgba(0,0,0,.45)]">Garage<br />Game</h1>
      <p className="mt-3 max-w-[30ch] text-[15px] leading-6 text-ink-soft">{tag}</p>
    </header>
  );
}

export function Home() {
  const { go, profiles, backupDays, handsStored, persisted, game, updateReady } = useApp();
  const nudge = handsStored >= 30 && (backupDays === null || backupDays >= 14);
  const onlyPlaceholders = profiles.every((p) => p.id.startsWith('ph_'));
  return (
    <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col gap-5 px-4 pb-[max(24px,env(safe-area-inset-bottom))]">
      <Sign />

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
          These are stand-in players. Import your table pack to play against your real game.
          <Btn className="mt-3 w-full" onClick={() => go('data')}>Import table pack</Btn>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {game ? (
          <Btn kind="primary" className="h-16 text-lg" onClick={() => go('table')}>Back to the table</Btn>
        ) : (
          <Btn kind="primary" className="h-16 text-lg" onClick={() => go('roster')}>Start a session</Btn>
        )}
        <div className="rounded-xl border border-[#2a110a] bg-[#4a1d12] p-2 shadow-[0_10px_24px_-12px_rgba(0,0,0,.8),inset_0_1px_0_rgba(255,255,255,.08)]">
          <div className="grid grid-cols-2 gap-2">
            <Drawer icon={ICONS.drills} onClick={() => go('drills')}>Drills</Drawer>
            <Drawer icon={ICONS.history} onClick={() => go('history')}>Hand history</Drawer>
            <Drawer icon={ICONS.progress} onClick={() => go('progress')}>Your progress</Drawer>
            <Drawer icon={ICONS.log} onClick={() => { useApp.setState({ logFor: null }); go('logHand'); }}>Log a real hand</Drawer>
            <Drawer icon={ICONS.players} onClick={() => go('players')}>Players ({profiles.length})</Drawer>
            <Drawer icon={ICONS.data} onClick={() => go('data')}>Backup and import</Drawer>
          </div>
        </div>
      </div>

      <p className="mt-auto text-center text-xs text-faint">
        {handsStored} hands played · storage {persisted ? 'protected' : 'not yet protected'} · offline ready
      </p>
    </div>
  );
}
