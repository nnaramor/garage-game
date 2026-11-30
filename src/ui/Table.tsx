import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp, SPEED_MS, type Speed } from '../store/app';
import { HERO, type GameController } from '../game/controller';
import type { Hand, HandEvent } from '../engine/hand';
import { summarize, type HandSummary } from '../coach/handSummary';
import { CardBack, CardFace, EmptySlot, PosChip, Btn, signed } from './bits';
import { useCheckpoint, checkpointRetro } from './useCheckpoint';
import { AskSheet, RevealSheet } from './Checkpoint';
import { useBanter, type Bubble } from './useBanter';
import type { QuickChat } from '../banter/lines';
import type { Action } from '../engine/hand';

/** Seat centers on a 390×520 table, slot 0 = you at the bottom, then clockwise (to your left). */
const SLOTS: [number, number][] = [
  [195, 476], [68, 404], [40, 284], [60, 164], [130, 64], [260, 64], [330, 164], [350, 284], [322, 404],
];
const CENTER: [number, number] = [195, 262];
const pct = ([x, y]: [number, number]) => ({ left: `${(x / 390) * 100}%`, top: `${(y / 520) * 100}%` });
const toward = ([x, y]: [number, number], t: number): [number, number] => [x + (CENTER[0] - x) * t, y + (CENTER[1] - y) * t];
const offsetX = ([x, y]: [number, number], dx: number): [number, number] => [x + (x > CENTER[0] ? -dx : dx), y];

function lastActionLabel(h: Hand, idx: number): string | null {
  let label: string | null = null;
  let betMade = h.street === 'preflop';
  for (const e of h.events as HandEvent[]) {
    if (e.kind === 'street') { betMade = false; label = null; continue; }
    if (e.kind !== 'action') continue;
    if (e.street !== h.street) continue;
    if (e.player === idx) {
      const a = e.action;
      label = a.type === 'raise' ? `${e.allIn ? 'All-in' : betMade ? 'Raise' : 'Bet'} $${a.to}` : a.type === 'call' ? (e.allIn ? 'All-in' : 'Call') : a.type === 'check' ? 'Check' : 'Fold';
    }
    if (e.action.type === 'raise') betMade = true;
  }
  if (h.players[idx].folded) return 'Fold';
  return label;
}

function wonAmount(h: Hand, idx: number): number {
  let t = 0;
  for (const e of h.events) if (e.kind === 'award' && e.player === idx) t += e.amount;
  return t;
}

const summaries = new WeakMap<Hand, HandSummary>();
function summaryFor(game: GameController, h: Hand): HandSummary {
  let s = summaries.get(h);
  if (!s) {
    s = summarize(h, (i) => game.nameOf(h.players[i].playerId), game.heroIdx);
    summaries.set(h, s);
  }
  return s;
}

function shownCards(h: Hand): Map<number, number[]> {
  const m = new Map<number, number[]>();
  for (const e of h.events) if (e.kind === 'show') m.set(e.player, e.cards);
  return m;
}

export function Table() {
  const { game, tick, bump, settings, saveHand, endSession, go, setSettings } = useApp();
  const [ff, setFf] = useState(false);
  const [menu, setMenu] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const hand = game?.hand ?? null;
  const heroTurn = !!game?.isHeroTurn();
  const cp = useCheckpoint(game, hand, heroTurn, tick);
  const banter = useBanter(game, hand, tick, settings.banter);
  const [chatOpen, setChatOpen] = useState(false);

  // Drive the bots (they wait while a checkpoint is open).
  useEffect(() => {
    if (!game || !hand || hand.done || heroTurn || cp.paused) {
      if (heroTurn && ff) setFf(false);
      return;
    }
    timer.current = window.setTimeout(() => {
      game.botStep();
      bump();
    }, ff ? 40 : SPEED_MS[settings.speed]);
    return () => window.clearTimeout(timer.current);
  }, [tick, ff, heroTurn, game, hand, bump, settings.speed, cp.paused]);

  // New hand: stop fast-forwarding.
  useEffect(() => setFf(false), [hand]);

  if (!game || !hand) {
    return <div className="p-6"><Btn onClick={() => go('home')}>Home</Btn></div>;
  }

  return (
    <div className="mx-auto flex h-dvh max-w-[520px] flex-col overflow-hidden bg-ground">
      <TopBar game={game} onMenu={() => setMenu(true)} onChat={settings.banter ? () => setChatOpen(!chatOpen) : null} chatOpen={chatOpen} />
      <Pegged game={game} tick={tick} />
      <TableArea game={game} hand={hand} tick={tick} bubbles={banter.bubbles} />
      {chatOpen && settings.banter && <ChatRow onChat={(c) => { banter.chat(c); setChatOpen(false); }} />}
      <ActionPanel game={game} hand={hand} heroTurn={heroTurn && cp.stage?.kind !== 'ask'} ff={ff} setFf={setFf} onNext={() => void saveHand()} bump={bump} beforeAct={cp.onHeroAct} />
      {cp.stage?.kind === 'ask' && <AskSheet t={cp.stage.truth} skills={cp.stage.skills} stats={cp.stats} onDone={cp.answered} />}
      {cp.stage?.kind === 'reveal' && (
        <RevealSheet t={cp.stage.truth} asked={cp.stage.asked} grades={cp.stage.grades} coaching={cp.stage.coaching} decision={cp.stage.verdict} stats={cp.stats} onClose={cp.close} />
      )}
      {menu && (
        <Menu
          speed={settings.speed}
          fourColor={settings.fourColor}
          onSpeed={(s) => void setSettings({ speed: s })}
          onFourColor={(v) => void setSettings({ fourColor: v })}
          onClose={() => setMenu(false)}
          onHome={() => { setMenu(false); go('home'); }}
          onEnd={() => { setMenu(false); void endSession(); }}
        />
      )}
    </div>
  );
}

/** A small, dismissable note when a player has figured out how you play. */
function Pegged({ game, tick }: { game: GameController; tick: number }) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  void tick;
  const who = [...game.reads].filter(([id, r]) => r.drawChaser && !dismissed.includes(id)).map(([id]) => id);
  if (!who.length) return null;
  const names = who.map((id) => game.nameOf(id));
  const text = names.length === 1 ? `${names[0]} has you pegged as a draw-chaser` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} have you pegged as a draw-chaser`;
  return (
    <div className="mx-auto mt-1 flex max-w-[92%] shrink-0 items-center gap-1.5 rounded-full border border-[#6e5a26] bg-[#2a2312] py-1 pl-3 pr-1">
      <span className="text-xs text-[#f0cb6a]">{text}</span>
      <button aria-label="Dismiss" onClick={() => setDismissed([...dismissed, ...who])} className="h-7 w-7 rounded-full bg-[#3a301a] text-[#f0cb6a]">×</button>
    </div>
  );
}

/** A speech bubble above a seat; it fades on its own. */
function SpeechBubble({ b, xy }: { b: Bubble; xy: [number, number] }) {
  const x = Math.max(88, Math.min(302, xy[0]));
  const below = xy[1] < 120; // seats at the top get their bubble underneath
  const y = below ? xy[1] + 62 : xy[1] - 50;
  return (
    <div
      role="status"
      className={`bubble pointer-events-none absolute z-10 w-max max-w-[170px] -translate-x-1/2 rounded-xl bg-[#fbfaf6] px-2.5 py-1.5 text-[12px] leading-4 text-[#151c19] shadow-lg transition-opacity duration-300 ${b.leaving ? 'opacity-0' : 'opacity-100'} ${below ? '' : '-translate-y-full'}`}
      style={{ left: x, top: y }}
    >
      {b.text}
      {b.correction ? <span className="ml-1 rounded-full bg-[#2a2312] px-1.5 font-display text-[10px] font-semibold text-gold">#{b.correction}</span> : null}
    </div>
  );
}

const CHATS: [QuickChat, string][] = [['needle', 'Needle'], ['compliment', 'Nice hand'], ['groan', 'Groan'], ['brag', '7-2 brag'], ['rules', 'Rules talk']];

function ChatRow({ onChat }: { onChat: (c: QuickChat) => void }) {
  return (
    <div className="flex shrink-0 gap-1.5 overflow-x-auto px-3 pb-1.5" role="toolbar" aria-label="Quick chat">
      {CHATS.map(([id, name]) => (
        <button key={id} onClick={() => onChat(id)} className="h-10 shrink-0 rounded-full border border-line bg-raised px-3.5 font-display text-sm font-semibold">
          {name}
        </button>
      ))}
    </div>
  );
}

function TopBar({ game, onMenu, onChat, chatOpen }: { game: GameController; onMenu: () => void; onChat: (() => void) | null; chatOpen: boolean }) {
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

function TableArea({ game, hand, tick, bubbles }: { game: GameController; hand: Hand; tick: number; bubbles: Bubble[] }) {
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
        return <Seat key={slot} game={game} hand={hand} idx={idx} seatId={s.playerId} stack={idx !== undefined ? hand.players[idx].stack : s.stack} xy={xy} slot={slot} shown={idx !== undefined ? shown.get(idx) : undefined} equity={idx !== undefined && equity ? equity[idx] : null} />;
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

function Seat({ game, hand, idx, seatId, stack, xy, slot, shown, equity }: {
  game: GameController; hand: Hand; idx: number | undefined; seatId: string; stack: number; xy: [number, number]; slot: number; shown?: number[]; equity: number | null;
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
        <div className={`min-w-[64px] rounded-lg bg-[#0a0e0c] px-1.5 py-[3px] text-center ${isHero ? `border ${acting ? 'border-gold' : 'border-[#2c3a34]'}` : ''}`}>
          <div className="truncate text-xs font-semibold leading-[15px]">{isHero ? 'You' : game.nameOf(seatId)}</div>
          <div className="font-display text-[11px] leading-[14px] text-muted">${stack}{equity !== null && !folded ? ` · ${Math.round(equity * 100)}%` : ''}</div>
        </div>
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

function ActionPanel({ game, hand, heroTurn, ff, setFf, onNext, bump, beforeAct }: {
  game: GameController; hand: Hand; heroTurn: boolean; ff: boolean; setFf: (v: boolean) => void; onNext: () => void; bump: () => void; beforeAct: (a: Action) => void;
}) {
  const hi = game.heroIdx;
  const me = hi >= 0 ? hand.players[hi] : null;
  const legal = heroTurn ? hand.legal() : null;
  const [raiseTo, setRaiseTo] = useState(0);
  useEffect(() => { if (legal) setRaiseTo(legal.minRaiseTo); }, [heroTurn, hand.street]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-advance to the next hand, if turned on in the menu.
  const autoNext = useApp((st) => st.settings.autoNext);
  useEffect(() => {
    if (!hand.done || !autoNext) return;
    const t = window.setTimeout(onNext, 6000);
    return () => window.clearTimeout(t);
  }, [hand.done, hand, autoNext]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = (a: Action) => { beforeAct(a); game.heroAct(a); bump(); };
  const skipHand = () => {
    while (!hand.done && !game.isHeroTurn()) game.botStep();
    bump();
  };

  const cards = me && (
    <div className="flex gap-1.5">{me.hole.map((c) => <CardFace key={c} c={c} size="lg" dim={me.folded} />)}</div>
  );

  let body;
  if (hand.done) {
    body = (
      <>
        <Summary s={summaryFor(game, hand)} cards={cards} retro={checkpointRetro(hand)} />
        <Btn kind="primary" className="h-14 shrink-0" onClick={onNext}>Next hand</Btn>
      </>
    );
  } else if (heroTurn && legal) {
    const pot = hand.pot;
    const isBet = hand.currentBet === 0;
    const sizeTo = (f: number) => Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, Math.round(isBet ? f * pot : hand.currentBet + f * (pot + legal.callAmount))));
    const quick: [string, number][] = [['½', sizeTo(0.5)], ['⅔', sizeTo(2 / 3)], ['Pot', sizeTo(1)], ['All-in', legal.maxRaiseTo]];
    const allIn = raiseTo >= legal.maxRaiseTo;
    body = (
      <>
        <div className="flex items-center gap-3">
          {cards}
          <div className="flex flex-col gap-0.5">
            <span className="text-[13px] text-muted">{hand.street[0].toUpperCase() + hand.street.slice(1)} · {game.labels[hi]}</span>
            <span className="font-display text-base font-semibold">{legal.canCheck ? (isBet ? 'Check or bet' : 'Check or raise') : `To call $${legal.callAmount}`} · pot ${pot}</span>
            {!legal.canCheck && hand.street !== 'preflop' && <span className="text-xs text-muted">Calling needs {Math.round((legal.callAmount / (pot + legal.callAmount)) * 100)}% equity</span>}
          </div>
        </div>
        {legal.canRaise && (
          <>
            <div className="grid grid-cols-4 gap-2">
              {quick.map(([l, v]) => (
                <button key={l} onClick={() => setRaiseTo(v)} className={`h-10 rounded-[10px] border font-display text-sm font-semibold ${raiseTo === v ? 'border-raise bg-[#2a1f12] text-[#f5b25e]' : 'border-line bg-raised'}`}>{l}</button>
              ))}
            </div>
            <div className="flex items-center gap-2.5">
              <label htmlFor="amt" className="text-xs text-muted">{isBet ? 'Bet' : 'Raise to'}</label>
              <input id="amt" type="range" min={legal.minRaiseTo} max={legal.maxRaiseTo} step={1} value={raiseTo} onChange={(e) => setRaiseTo(Number(e.target.value))} className="h-8 flex-1 accent-[#e8902a]" />
              <span className="min-w-[44px] text-right font-display text-[15px] font-semibold">${raiseTo}</span>
            </div>
          </>
        )}
        <div className="grid grid-cols-3 gap-2">
          <Btn kind="fold" className="h-14" onClick={() => act({ type: 'fold' })}>Fold</Btn>
          <Btn kind="call" className="h-14" onClick={() => act(legal.canCheck ? { type: 'check' } : { type: 'call' })}>
            {legal.canCheck ? 'Check' : `Call $${legal.callAmount}`}
          </Btn>
          <Btn kind="raise" className="h-14" disabled={!legal.canRaise} onClick={() => act({ type: 'raise', to: raiseTo })}>
            {allIn ? `All-in $${raiseTo}` : `${isBet ? 'Bet' : 'Raise'} $${raiseTo}`}
          </Btn>
        </div>
      </>
    );
  } else {
    const waiting = game.nameOf(hand.players[hand.toAct].playerId);
    const inHand = me && !me.folded;
    body = (
      <>
        <div className="flex items-center gap-3">
          {cards}
          <div>
            <p className="font-display text-base font-semibold">{waiting} is thinking…</p>
            <p className="text-sm text-muted">{inHand ? (me!.allIn ? "You're all-in" : 'Waiting for your turn') : 'You folded'}</p>
          </div>
        </div>
        {inHand && !me!.allIn ? (
          <Btn className="h-12" onClick={() => setFf(!ff)}>{ff ? 'Normal speed' : 'Fast-forward to my turn'}</Btn>
        ) : (
          <Btn className="h-12" onClick={skipHand}>Skip to the end of the hand</Btn>
        )}
      </>
    );
  }

  return (
    <section className="flex shrink-0 flex-col gap-3 border-t border-[#1e2925] bg-[#121916] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
      {body}
    </section>
  );
}

function Summary({ s, cards, retro }: { s: HandSummary; cards: ReactNode; retro: string[] }) {
  const [recap, setRecap] = useState(false);
  const h = s.hero;
  const heroLine = h.won > 0
    ? `You won $${h.won}${h.net !== h.won ? ` (${signed(h.net)} after what you put in)` : ''}`
    : h.folded
      ? `You folded ${h.foldStreet === 'preflop' ? 'before the flop' : `on the ${h.foldStreet}`} (${signed(h.net)})`
      : `You lost $${-h.net}`;
  return (
    <div className="flex max-h-[46dvh] flex-col gap-2 overflow-y-auto">
      <div className="flex items-center gap-3">
        {cards}
        <div>
          <p className={`font-display text-lg font-semibold ${h.net > 0 ? 'text-[#7fe0a8]' : h.net < 0 ? 'text-[#ff9d90]' : ''}`}>{heroLine}</p>
          <p className="text-[13px] leading-[18px] text-muted">{s.ended}</p>
        </div>
      </div>
      <div className="rounded-xl bg-raised p-3 text-sm leading-5">
        <p className="font-semibold">{s.headline}.</p>
        {s.why && <p className="mt-1 text-[#cfd9d3]">{s.why}</p>}
        {s.bounties.map((b) => (
          <p key={b.winner} className="mt-1 font-display font-semibold text-gold">7-2! Everyone pays {b.winner === 'You' ? 'you' : b.winner} $1.</p>
        ))}
        {s.shown.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1.5">
            {s.shown.map((x) => (
              <li key={x.idx} className="flex items-center gap-2">
                <span className="w-14 shrink-0 truncate text-[13px] font-semibold">{x.name}</span>
                <span className="flex gap-0.5">{x.cards.map((c) => <CardFace key={c} c={c} size="sm" />)}</span>
                <span className={`text-[13px] ${x.won > 0 ? 'text-gold' : 'text-muted'}`}>{x.desc}</span>
              </li>
            ))}
          </ul>
        )}
        {retro.map((l) => <p key={l} className="mt-2 border-t border-[#2c3a34] pt-2 text-[13px] text-[#cfd9d3]">{l}</p>)}
        <button onClick={() => setRecap(!recap)} className="mt-2 min-h-9 text-[13px] font-semibold text-gold" aria-expanded={recap}>
          {recap ? 'Hide' : 'Show'} the hand, street by street
        </button>
        {recap && (
          <ol className="mt-1 flex flex-col gap-1 text-[13px] text-[#cfd9d3]">
            {s.recap.map((r) => (
              <li key={r.street}>
                <span className="font-display font-semibold text-ink">{r.street === 'preflop' ? 'Before the flop' : r.street[0].toUpperCase() + r.street.slice(1)}:</span> {r.text}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function Menu({ speed, fourColor, onSpeed, onFourColor, onClose, onHome, onEnd }: {
  speed: Speed; fourColor: boolean; onSpeed: (s: Speed) => void; onFourColor: (v: boolean) => void; onClose: () => void; onHome: () => void; onEnd: () => void;
}) {
  const autoNext = useApp((st) => st.settings.autoNext);
  const freq = useApp((st) => st.settings.checkpointFreq);
  const banterOn = useApp((st) => st.settings.banter);
  const setSettings = useApp((st) => st.setSettings);
  return (
    <div className="fixed inset-0 z-20 flex items-end bg-black/60" onClick={onClose}>
      <div className="mx-auto flex w-full max-w-[520px] flex-col gap-3 rounded-t-2xl border-t border-line bg-surface p-4 pb-[max(20px,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto h-1 w-10 rounded bg-[#3a4a43]" />
        <p className="font-display text-xs tracking-[.1em] text-gold">BOT SPEED</p>
        <div className="grid grid-cols-3 gap-2">
          {(['slow', 'normal', 'fast'] as Speed[]).map((s) => (
            <button key={s} onClick={() => onSpeed(s)} aria-pressed={speed === s} className={`h-11 rounded-xl border font-display font-semibold capitalize ${speed === s ? 'border-gold bg-[#2a2312] text-gold' : 'border-line bg-raised'}`}>{s}</button>
          ))}
        </div>
        <label className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-raised px-3">
          <span>Four-color deck</span>
          <input type="checkbox" checked={fourColor} onChange={(e) => onFourColor(e.target.checked)} className="h-6 w-6 accent-[#e8b64c]" />
        </label>
        <p className="font-display text-xs tracking-[.1em] text-gold">CHECKPOINTS (READ-CHECK MODE)</p>
        <div className="grid grid-cols-4 gap-2">
          {([['every', 'Every'], ['big', 'Big pots'], ['random', '1 in 4'], ['off', 'Off']] as const).map(([id, name]) => (
            <button key={id} onClick={() => void setSettings({ checkpointFreq: id })} aria-pressed={freq === id} className={`h-11 rounded-xl border font-display text-sm font-semibold ${freq === id ? 'border-gold bg-[#2a2312] text-gold' : 'border-line bg-raised'}`}>{name}</button>
          ))}
        </div>
        <label className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-raised px-3">
          <span>Deal the next hand automatically</span>
          <input type="checkbox" checked={autoNext} onChange={(e) => void setSettings({ autoNext: e.target.checked })} className="h-6 w-6 accent-[#e8b64c]" />
        </label>
        <label className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-raised px-3">
          <span>Table talk (speech bubbles and quick chat)</span>
          <input type="checkbox" checked={banterOn} onChange={(e) => void setSettings({ banter: e.target.checked })} className="h-6 w-6 accent-[#e8b64c]" />
        </label>
        <Btn onClick={onHome}>Pause and go home</Btn>
        <Btn kind="primary" onClick={onEnd}>End session and see results</Btn>
      </div>
    </div>
  );
}
