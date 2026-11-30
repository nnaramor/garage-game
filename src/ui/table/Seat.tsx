import { HERO, type GameController } from '../../game/controller';
import type { Hand } from '../../engine/hand';
import { CardBack, CardFace, PosChip } from '../bits';
import { pct, toward } from './geometry';
import { lastActionLabel, wonAmount } from './handView';

export function Seat({ game, hand, idx, seatId, stack, xy, slot, shown, equity, onHeroTap }: {
  game: GameController; hand: Hand; idx: number | undefined; seatId: string; stack: number; xy: [number, number]; slot: number; shown?: number[]; equity: number | null; onHeroTap?: () => void;
}) {
  const isHero = seatId === HERO;
  const p = idx !== undefined ? hand.players[idx] : null;
  const folded = !p || p.folded;
  const acting = !!p && !hand.done && hand.toAct === idx;
  const profile = game.profiles.get(seatId);
  const tell = game.tellOf(seatId);
  const action = p && idx !== undefined ? lastActionLabel(hand, idx) : null;
  const open = game.mode === 'open';
  const faceUp = !isHero && p && !p.folded && (shown || open) ? (shown ?? p.hole) : null;
  const inHand = !isHero && p && !p.folded;

  return (
    <>
      <div className={`absolute flex w-[76px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[3px] transition-opacity ${folded && !isHero ? 'opacity-40' : ''}`} style={pct(xy)}>
        {!isHero && (
          faceUp ? (
            <div className="flex h-[44px] items-center gap-0.5">{faceUp.map((c) => <CardFace key={c} c={c} size="sm" />)}</div>
          ) : (
            <div className={`relative flex h-11 w-11 items-center justify-center rounded-full border-2 bg-[#26332d] font-display text-[15px] font-semibold ${acting ? 'border-gold shadow-[0_0_0_3px_rgba(232,182,76,.35)]' : 'border-[#4b6157]'}`}>
              {profile?.initials ?? '??'}
              {tell === 'dozing' && <span className="absolute -right-2 -top-2 rounded-full border border-[#4b6157] bg-surface px-1 font-display text-[10px] text-[#cfd9d3]">zz</span>}
              {tell === 'phone' && (
                <span className="absolute -right-2 -top-2 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-[#4b6157] bg-surface" aria-label="on the phone">
                  <svg width="9" height="12" viewBox="0 0 9 12" aria-hidden="true"><rect x="0.75" y="0.75" width="7.5" height="10.5" rx="1.5" fill="none" stroke="#cfd9d3" strokeWidth="1.3" /></svg>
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
            className={`relative min-w-[72px] rounded-lg border bg-[#0a0e0c] px-1.5 py-[3px] text-center ${acting ? 'border-gold' : 'border-[#2c3a34]'}`}
          >
            <div className="truncate text-xs font-semibold leading-[15px]">You</div>
            <div className="font-display text-[11px] leading-[14px] text-muted">${stack}{equity !== null && !folded ? ` · ${Math.round(equity * 100)}%` : ''}</div>
            <svg className="absolute -left-2 -top-2 rounded-full bg-[#1d2622] p-[3px] text-gold" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
          </button>
        ) : (
          <div className={`min-w-[64px] rounded-lg bg-[#0a0e0c] px-1.5 py-[3px] text-center ${isHero ? `border ${acting ? 'border-gold' : 'border-[#2c3a34]'}` : ''}`}>
            <div className="truncate text-xs font-semibold leading-[15px]">{isHero ? 'You' : game.nameOf(seatId)}</div>
            <div className="font-display text-[11px] leading-[14px] text-muted">${stack}{equity !== null && !folded ? ` · ${Math.round(equity * 100)}%` : ''}</div>
          </div>
        )}
        <div className="flex h-[18px] items-center gap-1">
          {idx !== undefined && <PosChip label={game.labels[idx]} />}
        </div>
        {hand.done && idx !== undefined && wonAmount(hand, idx) > 0 && (
          <span className="absolute -top-4 whitespace-nowrap rounded-full bg-gold px-2 py-[1px] font-display text-[11px] font-bold text-[#1a1208]">+${wonAmount(hand, idx)}</span>
        )}
        {action && !hand.done && (
          <span className="absolute -top-4 whitespace-nowrap rounded-full bg-[#fbfaf6] px-2 py-[1px] text-[11px] font-semibold text-[#151c19]">{action}</span>
        )}
      </div>
      {p && p.committed > 0 && !hand.done && (
        <div className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1" style={pct(toward(xy, slot === 0 ? 0.3 : 0.42))}>
          <span className="h-4 w-4 rounded-full border-[3px] border-dotted border-[#fbfaf6] bg-[#d4313a]" aria-hidden="true" />
          <span className="font-display text-[13px] font-semibold text-[#fbfaf6]">${p.committed}</span>
        </div>
      )}
    </>
  );
}
