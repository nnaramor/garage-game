import { HERO, type GameController } from '../../game/controller';
import type { Hand } from '../../engine/hand';
import { CardBack, CardFace, PosChip } from '../bits';
import { ChipPile } from './Chips';
import { betSpot, pct } from './geometry';
import { amt } from './money';
import { lastActionLabel, wonAmount } from './handView';

const ACTION_STYLE: Record<string, string> = {
  Fold: 'bg-[#3a4040] text-ink-soft',
  Check: 'bg-paper text-card-ink',
  Call: 'bg-call text-on-call',
  Bet: 'bg-raise text-on-raise',
  Raise: 'bg-raise text-on-raise',
  'All-in': 'bg-gold text-on-gold',
};

export function Seat({ game, hand, idx, seatId, stack, xy, slot, shown, equity, onHeroTap, settled = true }: {
  game: GameController; hand: Hand; idx: number | undefined; seatId: string; stack: number; xy: [number, number]; slot: number; shown?: number[]; equity: number | null; onHeroTap?: () => void; settled?: boolean;
}) {
  const isHero = seatId === HERO;
  const p = idx !== undefined ? hand.players[idx] : null;
  const folded = !p || p.folded;
  const acting = !!p && !hand.done && hand.toAct === idx;
  const profile = game.profiles.get(seatId);
  const tell = game.tellOf(seatId);
  const blind = !hand.done && !!p && !p.folded && game.blindBots().includes(seatId);
  const action = p && idx !== undefined ? lastActionLabel(hand, idx) : null;
  const open = game.mode === 'open';
  const faceUp = !isHero && p && !p.folded && (shown || open) ? (shown ?? p.hole) : null;
  const inHand = !isHero && p && !p.folded;
  const won = hand.done && settled && idx !== undefined ? wonAmount(hand, idx) : 0;
  const name = isHero ? 'You' : game.nameOf(seatId);
  // The top row has no room above it: its badges go underneath.
  const badgeAt = xy[1] < 120 ? '-bottom-5' : '-top-5';
  const money = (
    <div className="tabular truncate font-display text-[11px] leading-[14px] text-muted">
      {stack === 0 && idx === undefined ? 'Out' : <>{amt(stack)}{equity !== null && !folded ? ` · ${Math.round(equity * 100)}%` : ''}</>}
    </div>
  );

  return (
    <>
      <div className={`absolute flex w-[80px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[3px] transition-opacity duration-300 ${folded && !isHero ? 'opacity-45' : ''}`} style={pct(xy)}>
        {!isHero && (
          faceUp ? (
            <div className="flex h-[44px] items-center gap-0.5">{faceUp.map((c) => <CardFace key={c} c={c} size="sm" deal />)}</div>
          ) : (
            <div className={`relative flex h-11 w-11 items-center justify-center rounded-full border-2 bg-avatar font-display text-[15px] font-semibold shadow-[inset_0_-3px_0_rgba(0,0,0,.25),0_2px_4px_rgba(0,0,0,.35)] transition-colors ${acting ? 'acting-glow border-gold' : 'border-line-strong'}`}>
              {profile?.initials ?? '??'}
              {tell === 'dozing' && <span className="absolute -right-2 -top-2 rounded-full border border-line-strong bg-surface px-1 font-display text-[10px] text-ink-soft">zz</span>}
              {tell === 'phone' && (
                <span className="absolute -right-2 -top-2 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-line-strong bg-surface" aria-label="on the phone">
                  <svg width="9" height="12" viewBox="0 0 9 12" aria-hidden="true"><rect x="0.75" y="0.75" width="7.5" height="10.5" rx="1.5" fill="none" stroke="currentColor" className="text-ink-soft" strokeWidth="1.3" /></svg>
                </span>
              )}
              {game.sawPeek(seatId) && (
                <span className="pop-in absolute -left-2 -top-2 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-gold-line bg-surface text-gold" aria-label="saw you peek" title="Saw you peek">
                  <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 4c1.4-2 3-3 5-3s3.6 1 5 3c-1.4 2-3 3-5 3S2.4 6 1 4z" fill="none" stroke="currentColor" strokeWidth="1.2" /><circle cx="6" cy="4" r="1.4" fill="currentColor" /></svg>
                </span>
              )}
              {blind && (
                <span className="absolute -top-3 left-1/2 z-[1] -translate-x-1/2" aria-label="playing blind">
                  <span className="block rounded-full bg-paper px-1.5 font-display text-[10px] font-bold leading-[14px] text-card-ink shadow-[0_2px_6px_rgba(0,0,0,.4)]">blind</span>
                </span>
              )}
              {game.botPeekedNow(seatId) && (
                <span className="absolute -top-3 left-1/2 z-[1] -translate-x-1/2" aria-label="looked at their cards again">
                  <span key={hand.board.length} className="pop-in block rounded-full bg-gold px-1.5 font-display text-[10px] font-bold leading-[14px] text-on-gold shadow-[0_2px_6px_rgba(0,0,0,.4)]">peek</span>
                </span>
              )}
              {inHand && (
                <span className="absolute -bottom-1 -right-4 flex" aria-label="in the hand">
                  <span className="-rotate-12"><CardBack size="xs" /></span>
                  <span className="-ml-1.5 rotate-6"><CardBack size="xs" /></span>
                </span>
              )}
            </div>
          )
        )}
        {isHero && onHeroTap ? (
          <button
            onClick={onHeroTap}
            aria-label="Quick chat"
            className={`relative min-w-[72px] max-w-[80px] rounded-lg border bg-plate px-1.5 py-[3px] text-center transition-colors active:bg-raised ${acting ? 'border-gold' : 'border-line'}`}
          >
            <div className="truncate text-xs font-semibold leading-[15px]">You</div>
            {money}
            <svg className="absolute -left-2 -top-2 rounded-full bg-raised-2 p-[3px] text-gold" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
          </button>
        ) : (
          <div className={`min-w-[64px] max-w-[80px] rounded-lg bg-plate/90 px-1.5 py-[3px] text-center shadow-[0_1px_0_rgba(255,255,255,.04)] ${isHero ? `border ${acting ? 'border-gold' : 'border-line'}` : ''}`}>
            <div className="truncate text-xs font-semibold leading-[15px]">{seatId === 'guest_special' && <span className="text-gold" aria-hidden="true">✦ </span>}{name}</div>
            {money}
          </div>
        )}
        <div className="flex h-[18px] items-center gap-1">
          {idx !== undefined && <PosChip label={game.labels[idx]} />}
        </div>
        {won > 0 && (
          <span key={`w${hand.events.length}`} className={`pop-in absolute ${badgeAt} z-[1] whitespace-nowrap rounded-full bg-gold px-2 py-[1px] font-display text-[11px] font-bold text-on-gold shadow-[0_2px_6px_rgba(0,0,0,.4)]`}>+{amt(won)}</span>
        )}
        {action && !hand.done && (
          <span key={action} className={`pop-in absolute ${badgeAt} z-[1] whitespace-nowrap rounded-full px-2 py-[1px] text-[11px] font-semibold shadow-[0_2px_6px_rgba(0,0,0,.35)] ${ACTION_STYLE[action.split(' ')[0]] ?? 'bg-paper text-card-ink'}`}>{action}</span>
        )}
      </div>
      {p && p.committed > 0 && !hand.done && (
        <div className="absolute flex -translate-x-1/2 -translate-y-1/2 items-end gap-1" style={pct(betSpot(xy, slot))}>
          <ChipPile key={p.committed} amount={p.committed} size="sm" maxStacks={3} className="pop-in" />
          <span className="tabular rounded-full bg-black/35 px-1.5 font-display text-[12px] font-semibold leading-[16px] text-paper">{amt(p.committed)}</span>
        </div>
      )}
    </>
  );
}
