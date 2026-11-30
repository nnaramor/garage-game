import { HERO, type GameController } from '../../game/controller';
import { signed } from '../bits';

export function TopBar({ game, onMenu, onChat, chatOpen }: { game: GameController; onMenu: () => void; onChat: (() => void) | null; chatOpen: boolean }) {
  // Include the hand in progress: chips in front of you this hand aren't lost yet.
  const h = game.hand;
  const me = h?.players[game.heroIdx];
  const seat = game.session.seatOf(HERO)!;
  const net = me ? me.stack + (h!.done ? 0 : me.total) - seat.invested : game.session.net(HERO);
  const modeName = { blind: 'BLIND', readcheck: 'READ-CHECK', open: 'OPEN' }[game.mode];
  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-[#1e2925] px-2 pt-[env(safe-area-inset-top)] box-content">
      <button aria-label="Menu" onClick={onMenu} className="flex h-11 w-11 items-center justify-center">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </button>
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-[#1d2622] px-2.5 py-1 font-display text-xs font-semibold text-gold">{modeName}</span>
        <span className="font-display text-xs text-muted">Hand {game.session.handNo + 1}</span>
        <span className={`font-display text-sm font-semibold ${net >= 0 ? 'text-[#7fe0a8]' : 'text-[#ff9d90]'}`}>{signed(net)}</span>
      </div>
      {onChat ? (
        <button aria-label="Quick chat" aria-expanded={chatOpen} onClick={onChat} className={`flex h-11 w-11 items-center justify-center rounded-full ${chatOpen ? 'bg-[#2a2312] text-gold' : ''}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
        </button>
      ) : <span className="w-11" />}
    </header>
  );
}
