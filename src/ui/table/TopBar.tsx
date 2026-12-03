import { HERO, type GameController } from '../../game/controller';
import { signed } from '../bits';

export function TopBar({ game, onMenu }: { game: GameController; onMenu: () => void }) {
  // Include the hand in progress: chips in front of you this hand aren't lost yet.
  const h = game.hand;
  const me = h?.players[game.heroIdx];
  const seat = game.session.seatOf(HERO)!;
  const net = me ? me.stack + (h!.done ? 0 : me.total) - seat.invested : game.session.net(HERO);
  const modeName = { blind: 'BLIND', readcheck: 'READ-CHECK', open: 'OPEN' }[game.mode];
  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-line-soft bg-surface px-2 pt-[env(safe-area-inset-top)] box-content">
      <button aria-label="Menu" onClick={onMenu} className="flex h-11 w-11 items-center justify-center rounded-full transition-colors active:bg-raised-2">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </button>
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-raised-2 px-2.5 py-1 font-display text-xs font-semibold tracking-[.04em] text-gold">{modeName}</span>
        {game.session.rules.tournament ? (
          <span className="tabular font-display text-xs text-muted" title={`${game.session.handsToNextLevel} hands until the blinds go up`}>
            Level {game.session.level + 1} · ${game.session.blinds[0]}/${game.session.blinds[1]}
          </span>
        ) : (
          <span className="tabular font-display text-xs text-muted">Hand {game.session.handNo + 1}</span>
        )}
        <span className={`tabular min-w-[52px] font-display text-sm font-semibold ${net >= 0 ? 'text-win' : 'text-loss'}`}>{signed(net)}</span>
      </div>
      <span className="w-11" />
    </header>
  );
}
