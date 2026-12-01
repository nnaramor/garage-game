import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Hand } from '../../engine/hand';
import type { GameController } from '../../game/controller';
import { CardFace, EmptySlot } from '../bits';
import type { Bubble } from '../useBanter';
import { ChipPile } from './Chips';
import { SLOTS, POT_SPOT, betSpot, dealerSpot, pct } from './geometry';
import { shownCards, summaryFor, wonAmount } from './handView';
import { Seat } from './Seat';
import { SpeechBubble } from './SpeechBubble';

interface Flight { id: number; from: [number, number]; to: [number, number]; amount: number; delay: number }

export function TableArea({ game, hand, tick, bubbles, onHeroTap }: { game: GameController; hand: Hand; tick: number; bubbles: Bubble[]; onHeroTap?: () => void }) {
  const heroSeat = game.heroSeat;
  const shown = shownCards(hand);
  const open = game.mode === 'open';
  const equity = useMemo(() => (open && !hand.done ? game.liveEquity() : null), [open, game, hand, hand.done, hand.board.length, hand.live.length, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const potBehind = hand.pot - hand.players.reduce((s, p) => s + p.committed, 0);
  const potTotal = hand.done ? hand.result!.pots.reduce((t, p) => t + p.amount, 0) : potBehind;
  const byseat = new Map(hand.players.map((p, i) => [p.seat, i]));
  const winning = hand.done && hand.result!.showdown ? summaryFor(game, hand).winningCards : null;
  const btnSlot = (hand.players[hand.btnIdx].seat - heroSeat + 9) % 9;
  const scale = useFitScale();
  const slotOf = (seat: number) => (seat - heroSeat + 9) % 9;
  const flights = useChipFlights(hand, tick, slotOf);
  // Cards that were on the board last render: only new ones get the deal animation.
  const dealtBefore = useRef<{ hand: Hand | null; n: number }>({ hand: null, n: 0 });
  const prevBoard = dealtBefore.current.hand === hand ? dealtBefore.current.n : 0;
  useEffect(() => { dealtBefore.current = { hand, n: hand.board.length }; });

  return (
    <div ref={scale.ref} className="relative min-h-0 w-full flex-1 overflow-hidden">
      <div className="absolute left-1/2 top-0 h-[520px] w-[390px] origin-top" style={{ transform: `translateX(-50%) scale(${scale.k})` }}>
        {/* The table: plywood rail, moss felt, cup holders, a stamp in the middle. */}
        <div
          className="absolute rounded-[50%] p-[11px] shadow-[0_18px_40px_-10px_rgba(0,0,0,.8),0_0_0_1px_rgba(0,0,0,.6)]"
          style={{
            left: '5%', right: '5%', top: '7%', bottom: '9%',
            background: 'repeating-linear-gradient(97deg, rgba(0,0,0,.0) 0 7px, rgba(0,0,0,.09) 7px 9px, rgba(255,230,190,.05) 9px 13px), linear-gradient(180deg,#7a5432,#5d3e24 60%,#4a311c)',
          }}
        >
          <div
            className="relative h-full w-full overflow-hidden rounded-[50%] shadow-[inset_0_0_0_2px_rgba(0,0,0,.35),inset_0_0_34px_rgba(0,0,0,.5)]"
            style={{ background: 'radial-gradient(ellipse at 50% 42%,#4f8340 0%,#3d6b30 55%,#2e5225 100%)' }}
          >
            {/* Felt nap */}
            <div className="absolute inset-0 opacity-[.18]" style={{ backgroundImage: 'radial-gradient(rgba(0,0,0,.5) .6px, transparent 1px)', backgroundSize: '4px 5px' }} />
            {/* Betting line */}
            <div className="absolute rounded-[50%] border border-dashed border-[#e8dda4]/15" style={{ inset: '13% 11%' }} />
            <div className="absolute inset-x-0 text-center font-marker text-[15px] tracking-wide text-black/20" style={{ top: '62%' }}>
              GARAGE GAME · CARY, NC
            </div>
          </div>
        </div>
        {/* Cup holders on the rail, either side of your seat */}
        {[[128, 458], [262, 458]].map(([x, y]) => (
          <span key={`${x}${y}`} aria-hidden="true" className="absolute h-[22px] w-[22px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1a120a] shadow-[inset_0_2px_3px_rgba(0,0,0,.8),0_0_0_2px_#6b4a2b]" style={pct([x, y])} />
        ))}

        <div className="tabular absolute left-0 right-0 text-center font-display text-sm font-semibold text-paper-warm drop-shadow" style={{ top: `${(194 / 520) * 100}%` }}>
          Pot ${potTotal}
        </div>
        <div className="absolute left-1/2 flex -translate-x-1/2 gap-1.5" style={{ top: `${(222 / 520) * 100}%` }}>
          {[0, 1, 2, 3, 4].map((k) => (hand.board[k] !== undefined
            ? <CardFace key={`${k}-${hand.board[k]}`} c={hand.board[k]} dim={!!winning && !winning.includes(hand.board[k])} deal={k >= prevBoard} />
            : <EmptySlot key={k} />))}
        </div>
        {!hand.done && potBehind > 0 && (
          <div className="absolute -translate-x-1/2 -translate-y-1/2" style={pct(POT_SPOT)}>
            <ChipPile amount={potBehind} maxStacks={5} />
          </div>
        )}

        {/* Dealer button */}
        <span
          className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#d8d2c0] bg-paper font-display text-[11px] font-bold text-card-ink shadow-[0_2px_3px_rgba(0,0,0,.45)] transition-[left,top] duration-500 ease-out"
          style={pct(dealerSpot(btnSlot))}
          aria-label="Dealer button"
        >
          D
        </span>

        {flights.map((f) => (
          <div key={f.id} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={pct(f.to)}>
            <ChipPile amount={f.amount} size="sm" maxStacks={3} className="chip-fly" style={{ '--fx': `${f.from[0] - f.to[0]}px`, '--fy': `${f.from[1] - f.to[1]}px`, animationDelay: `${f.delay}ms` } as CSSProperties} />
          </div>
        ))}

        {SLOTS.map((xy, slot) => {
          const seat = (heroSeat + slot) % 9;
          const s = game.session.seats[seat];
          if (!s) {
            return (
              <div key={slot} className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center opacity-40" style={pct(xy)}>
                <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-dashed border-line-strong text-faint-2" aria-label="Empty seat">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                </span>
              </div>
            );
          }
          const idx = byseat.get(seat);
          return <Seat key={slot} game={game} hand={hand} idx={idx} seatId={s.playerId} stack={idx !== undefined ? hand.players[idx].stack : s.stack} xy={xy} slot={slot} shown={idx !== undefined ? shown.get(idx) : undefined} equity={idx !== undefined && equity ? equity[idx] : null} onHeroTap={onHeroTap} />;
        })}

        {bubbles.map((b) => {
          const seat = game.session.seats.findIndex((s) => s?.playerId === b.playerId);
          if (seat < 0) return null;
          return <SpeechBubble key={b.id} b={b} xy={SLOTS[slotOf(seat)]} />;
        })}
      </div>
    </div>
  );
}

/**
 * Chips sliding on the felt: when a street ends, each bet slides into the pot;
 * when the hand ends, the pot slides to whoever won it.
 */
function useChipFlights(hand: Hand, tick: number, slotOf: (seat: number) => number): Flight[] {
  const [flights, setFlights] = useState<Flight[]>([]);
  const prev = useRef<{ hand: Hand; street: string; done: boolean; bets: { seat: number; amount: number }[]; pot: number } | null>(null);
  const nextId = useRef(1);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const p = prev.current;
    const bets = hand.players.filter((x) => x.committed > 0).map((x) => ({ seat: x.seat, amount: x.committed }));
    const pot = hand.pot - bets.reduce((t, b) => t + b.amount, 0);
    prev.current = { hand, street: hand.street, done: hand.done, bets, pot };
    if (!p || p.hand !== hand) return;
    const add: Flight[] = [];
    const streetOver = p.street !== hand.street || (hand.done && !p.done);
    if (streetOver) {
      for (const b of p.bets) add.push({ id: nextId.current++, from: betSpot(SLOTS[slotOf(b.seat)], slotOf(b.seat)), to: POT_SPOT, amount: b.amount, delay: 0 });
    }
    if (hand.done && !p.done) {
      hand.players.forEach((pl, i) => {
        const w = wonAmount(hand, i);
        if (w > 0) add.push({ id: nextId.current++, from: POT_SPOT, to: betSpot(SLOTS[slotOf(pl.seat)], slotOf(pl.seat)), amount: w, delay: p.bets.length ? 380 : 0 });
      });
    }
    if (!add.length) return;
    setFlights((fs) => [...fs, ...add]);
    const ids = new Set(add.map((f) => f.id));
    timers.current.push(window.setTimeout(() => setFlights((fs) => fs.filter((f) => !ids.has(f.id))), 1000));
  }, [hand, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  // A new hand clears anything still in the air.
  useEffect(() => setFlights([]), [hand]);
  return flights;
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
