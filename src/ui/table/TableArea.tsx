import { useEffect, useMemo, useRef, useState } from 'react';
import type { Hand } from '../../engine/hand';
import type { GameController } from '../../game/controller';
import { CardFace, EmptySlot } from '../bits';
import type { Bubble } from '../useBanter';
import { SLOTS, pct, toward, offsetX } from './geometry';
import { shownCards, summaryFor } from './handView';
import { Seat } from './Seat';
import { SpeechBubble } from './SpeechBubble';

export function TableArea({ game, hand, tick, bubbles, onHeroTap }: { game: GameController; hand: Hand; tick: number; bubbles: Bubble[]; onHeroTap?: () => void }) {
  const heroSeat = game.heroSeat;
  const shown = shownCards(hand);
  const open = game.mode === 'open';
  const equity = useMemo(() => (open && !hand.done ? game.liveEquity() : null), [open, game, hand, hand.done, hand.board.length, hand.live.length, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const potBehind = hand.pot - hand.players.reduce((s, p) => s + p.committed, 0);
  const byseat = new Map(hand.players.map((p, i) => [p.seat, i]));
  const winning = hand.done && hand.result!.showdown ? summaryFor(game, hand).winningCards : null;
  const btnSlot = (hand.players[hand.btnIdx].seat - heroSeat + 9) % 9;
  const scale = useFitScale();

  return (
    <div ref={scale.ref} className="relative min-h-0 w-full flex-1 overflow-hidden">
    <div
      className="absolute left-1/2 top-0 h-[520px] w-[390px] origin-top"
      style={{ transform: `translateX(-50%) scale(${scale.k})` }}
    >
      <div
        className="absolute rounded-[50%] border-[10px] border-[#3b2b1e] shadow-[inset_0_0_30px_rgba(0,0,0,.45)]"
        style={{ left: '6%', right: '6%', top: '8%', bottom: '10%', background: 'radial-gradient(ellipse at center,#22684a 0%,#174a34 70%,#123b2a 100%)' }}
      />
      <div className="absolute left-0 right-0 text-center font-display text-sm font-semibold text-[#f3e7c4]" style={{ top: `${(196 / 520) * 100}%` }}>
        Pot ${hand.done ? hand.result!.pots.reduce((t, p) => t + p.amount, 0) : potBehind}
      </div>
      <div className="absolute left-1/2 flex -translate-x-1/2 gap-1.5" style={{ top: `${(222 / 520) * 100}%` }}>
        {[0, 1, 2, 3, 4].map((k) => (hand.board[k] !== undefined ? <CardFace key={k} c={hand.board[k]} dim={!!winning && !winning.includes(hand.board[k])} /> : <EmptySlot key={k} />))}
      </div>

      {/* Dealer button */}
      <span
        className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#fbfaf6] font-display text-xs font-bold text-[#151c19]"
        style={pct(offsetX(toward(SLOTS[btnSlot], 0.22), 34))}
        aria-label="Dealer button"
      >
        D
      </span>

      {bubbles.map((b) => {
        const seat = game.session.seats.findIndex((s) => s?.playerId === b.playerId);
        if (seat < 0) return null;
        const slot = (seat - heroSeat + 9) % 9;
        return <SpeechBubble key={b.id} b={b} xy={SLOTS[slot]} />;
      })}

      {SLOTS.map((xy, slot) => {
        const seat = (heroSeat + slot) % 9;
        const s = game.session.seats[seat];
        if (!s) {
          return (
            <div key={slot} className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center opacity-50" style={pct(xy)}>
              <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-dashed border-[#4b6157] text-[#6d8077]">+</span>
            </div>
          );
        }
        const idx = byseat.get(seat);
        return <Seat key={slot} game={game} hand={hand} idx={idx} seatId={s.playerId} stack={idx !== undefined ? hand.players[idx].stack : s.stack} xy={xy} slot={slot} shown={idx !== undefined ? shown.get(idx) : undefined} equity={idx !== undefined && equity ? equity[idx] : null} onHeroTap={onHeroTap} />;
      })}
    </div>
    </div>
  );
}

/** Scale factor that fits the 390×520 table design into the space available, keeping its proportions. */
function useFitScale() {
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => setK(Math.min(el.clientWidth / 390, el.clientHeight / 520, 1.25));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, k };
}
