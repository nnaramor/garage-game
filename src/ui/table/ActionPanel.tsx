import { useEffect, useState, type CSSProperties } from 'react';
import type { Action, Hand } from '../../engine/hand';
import type { GameController } from '../../game/controller';
import { useApp } from '../../store/app';
import { Btn, CardFace } from '../bits';
import { checkpointRetro } from '../useCheckpoint';
import { recentActions, summaryFor } from './handView';
import { Summary } from './Summary';
import { PeekButton, PeekCards, usePeekHold } from './PeekCards';
import { peekTells } from '../../coach/tells';
import { pro } from '../../profiles/pronouns';
import { feedbackLog } from '../../coach/instant';
import { amt } from './money';
import { ordinal } from '../../casino/casino';

export function ActionPanel({ game, hand, heroTurn, ff, setFf, onNext, bump, beforeAct, onPlayOut, revealing = false, onSkip, casinoPlace, onPeek }: {
  game: GameController; hand: Hand; heroTurn: boolean; ff: boolean; setFf: (v: boolean) => void; onNext: () => void; bump: () => void; beforeAct: (a: Action) => void; onPlayOut: () => void; revealing?: boolean; onSkip?: () => void; casinoPlace?: number;
  /** Peek mode: your cards stay face down until you hold them, and this is called on each look. */
  onPeek?: () => void;
}) {
  const hi = game.heroIdx;
  const me = hi >= 0 ? hand.players[hi] : null;
  const legal = heroTurn ? hand.legal() : null;
  const [raiseTo, setRaiseTo] = useState(0);
  useEffect(() => { if (legal) setRaiseTo(legal.minRaiseTo); }, [heroTurn, hand.street]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-advance to the next hand, if turned on in the menu.
  const autoNext = useApp((st) => st.settings.autoNext);
  useEffect(() => {
    // A cash game that just ended waits for you: the button says why.
    if (!hand.done || !autoNext || revealing || (!game.session.rules.tournament && game.overAfter(hand))) return;
    const t = window.setTimeout(onNext, 6000);
    return () => window.clearTimeout(t);
  }, [hand.done, hand, autoNext, revealing]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = (a: Action) => { beforeAct(a); game.heroAct(a); bump(); };
  const skipHand = () => {
    while (!hand.done && !game.isHeroTurn()) game.botStep();
    bump();
  };

  // Peek mode: cards face down; hold them, or the Look button on the right (away from the cards), to see them.
  const peeking = !!onPeek && !!me && !hand.done;
  const hold = usePeekHold(() => { if (me && !me.folded) onPeek?.(); });
  const cards = me && (peeking
    ? <PeekCards cards={me.hole} dim={me.folded} hold={hold} />
    : <div className="flex gap-1.5">{me.hole.map((c) => <CardFace key={c} c={c} size="lg" dim={me.folded} />)}</div>
  );
  const lookBtn = peeking && !me!.folded ? <PeekButton hold={hold} /> : null;

  // Tourney nights: is the night over after this hand, and are you still in it?
  const t = game.session.rules.tournament;
  const aliveAfter = game.session.seats.filter((s) => {
    if (!s) return false;
    const p = hand.players.find((x) => x.playerId === s.playerId);
    return (p ? p.stack : s.stack) > 0;
  }).length;
  // At the casino the other tables decide when it's over, so the store works that out after the hand.
  const nightOver = !!t && casinoPlace === undefined && hand.done && (aliveAfter <= 1 || game.session.handNo + 1 >= t.levels.length * t.handsPerLevel);
  const heroOut = !!t && (hi < 0 || (hand.done && hand.players[hi].stack === 0));
  // Cash games with a rebuy limit or few players left: the game can end too.
  const cashOver = !t && hand.done && game.overAfter(hand);
  const heroBroke = cashOver && hi >= 0 && hand.players[hi].stack === 0;
  const place = casinoPlace ?? aliveAfter + 1;
  const nth = ordinal;

  let body;
  if (t && hi < 0) {
    body = (
      <>
        <div>
          <p className="font-display text-lg font-semibold">You're out for the night.</p>
          <p className="text-sm text-muted">The others play on. Their results count for the season, so the night has to finish.</p>
        </div>
        <div className="flex-1" />
        <Btn kind="primary" className="h-14" onClick={onPlayOut}>Play out the rest of the night</Btn>
      </>
    );
  } else if (hand.done && revealing) {
    const inIt = me && !me.folded;
    body = (
      <>
        <div className="flex min-w-0 items-center gap-3">
          {cards}
          <div className="min-w-0">
            <p className="font-display text-lg font-semibold">All in. Running it out<span className="dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span></p>
            <p className="text-sm text-muted">{inIt ? 'Your chances are on your seat, card by card.' : 'Each player’s chances are on their seat, card by card.'}</p>
          </div>
        </div>
        <div className="flex-1" />
        <Btn className="h-12" onClick={onSkip}>Skip to the result</Btn>
      </>
    );
  } else if (hand.done) {
    body = (
      <>
        <Summary s={summaryFor(game, hand)} cards={cards} retro={[...peekTells(hand, game.botPeeks, (id) => ({ name: game.nameOf(id), gender: game.profiles.get(id)?.gender })), ...checkpointRetro(hand)]} feedback={feedbackLog.get(hand)} />
        {nightOver ? (
          <Btn kind="primary" className="h-14 shrink-0" onClick={onNext}>See tonight's results</Btn>
        ) : cashOver ? (
          <Btn kind="primary" className="h-14 shrink-0" onClick={onNext}>{heroBroke ? 'Out of rebuys. See how it went' : 'Nobody left to play. See how it went'}</Btn>
        ) : heroOut ? (
          <Btn kind="primary" className="h-14 shrink-0" onClick={onPlayOut}>You finished {nth(place)}. Play out the rest</Btn>
        ) : (
          <>
            <StraddleToggle game={game} bump={bump} />
            <Btn kind="primary" className="h-14 shrink-0" onClick={onNext}>Next hand</Btn>
          </>
        )}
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
        <div className="flex min-w-0 items-center gap-3">
          {cards}
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[13px] text-muted">{hand.street[0].toUpperCase() + hand.street.slice(1)} · {game.labels[hi]}</span>
            <span className="tabular font-display text-base font-semibold">{legal.canCheck ? (isBet ? 'Check or bet' : 'Check or raise') : `To call ${amt(legal.callAmount)}`} · pot {amt(pot)}</span>
            {!legal.canCheck && hand.street !== 'preflop' && <span className="text-xs text-muted">Calling needs {Math.round((legal.callAmount / (pot + legal.callAmount)) * 100)}% equity</span>}
          </div>
          {lookBtn}
        </div>
        {legal.canRaise && (
          <>
            <div className="grid grid-cols-4 gap-2">
              {quick.map(([l, v]) => (
                <button key={l} onClick={() => setRaiseTo(v)} aria-pressed={raiseTo === v} className={`seg h-10 rounded-[10px] font-display text-sm font-semibold ${raiseTo === v ? '!border-raise !bg-raise-tint !text-raise-soft' : ''}`}>{l}</button>
              ))}
            </div>
            <div className="flex items-center gap-2.5">
              <label htmlFor="amt" className="text-xs text-muted">{isBet ? 'Bet' : 'Raise to'}</label>
              <input id="amt" type="range" min={legal.minRaiseTo} max={legal.maxRaiseTo} step={1} value={raiseTo} onChange={(e) => setRaiseTo(Number(e.target.value))}
                className="slider h-8 min-w-0 flex-1" style={{ '--fill': `${legal.maxRaiseTo > legal.minRaiseTo ? ((raiseTo - legal.minRaiseTo) / (legal.maxRaiseTo - legal.minRaiseTo)) * 100 : 100}%` } as CSSProperties} />
              <span className="tabular min-w-[48px] text-right font-display text-[15px] font-semibold">{amt(raiseTo)}</span>
            </div>
          </>
        )}
        <div className="flex-1" />
        <div className="grid grid-cols-3 gap-2">
          <Btn kind="fold" className="h-14" onClick={() => act({ type: 'fold' })}>Fold</Btn>
          <Btn kind="call" className="h-14" onClick={() => act(legal.canCheck ? { type: 'check' } : { type: 'call' })}>
            {legal.canCheck ? 'Check' : `Call ${amt(legal.callAmount)}`}
          </Btn>
          <Btn kind="raise" className="h-14" disabled={!legal.canRaise} onClick={() => act({ type: 'raise', to: raiseTo })}>
            {allIn ? `All-in ${amt(raiseTo)}` : `${isBet ? 'Bet' : 'Raise'} ${amt(raiseTo)}`}
          </Btn>
        </div>
      </>
    );
  } else {
    const waiting = game.nameOf(hand.players[hand.toAct].playerId);
    const inHand = me && !me.folded;
    body = (
      <>
        <div className="flex min-w-0 items-center gap-3">
          {cards}
          <div className="min-w-0">
            <p className="font-display text-base font-semibold">{waiting} is thinking<span className="dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span></p>
            <p className="text-sm text-muted">{inHand ? (me!.allIn ? "You're all-in" : 'Waiting for your turn') : 'You folded'}</p>
          </div>
          {lookBtn}
        </div>
        <ol className="flex min-h-0 flex-1 flex-col justify-end gap-0.5 overflow-hidden border-l-2 border-line pl-3 text-[13px] leading-5" aria-label="Recent action">
          {recentActions(hand, (i) => game.nameOf(hand.players[i].playerId), 4, game.botPeeks.map((b) => ({ at: b.at, text: `${game.nameOf(b.playerId)} looks at ${pro(game.profiles.get(b.playerId)).his} cards again` }))).map((t, k, xs) => (
            <li key={`${hand.events.length}-${k}`} className={`truncate ${k === xs.length - 1 ? 'fade-in text-ink-soft' : 'text-faint'}`}>{t}</li>
          ))}
        </ol>
        {inHand && !me!.allIn ? (
          <Btn className="h-12" onClick={() => setFf(!ff)}>{ff ? 'Normal speed' : 'Fast-forward to my turn'}</Btn>
        ) : (
          <Btn className="h-12" onClick={skipHand}>Skip to the end of the hand</Btn>
        )}
      </>
    );
  }

  return (
    <section className="relative flex h-[calc(268px+max(16px,env(safe-area-inset-bottom)))] shrink-0 flex-col gap-3 [@media(max-height:700px)]:h-[calc(232px+max(12px,env(safe-area-inset-bottom)))] [@media(max-height:700px)]:gap-2 [@media(max-height:700px)]:pt-3 border-t border-line-soft bg-panel px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
      {body}
    </section>
  );
}

/**
 * Between hands, if you'll sit right after the big blind (or one seat further): straddle next hand, or not.
 * Optional, and only for the one hand; it's off again after the deal.
 */
function StraddleToggle({ game, bump }: { game: GameController; bump: () => void }) {
  const seen = useApp((st) => st.settings.straddleExplained);
  const setSettings = useApp((st) => st.setSettings);
  const seat = game.straddleSeatNext();
  if (!seat) return null;
  const bb = game.session.blinds[1];
  const on = game.heroStraddleNext;
  const toggle = () => {
    game.heroStraddleNext = !on;
    if (!seen) void setSettings({ straddleExplained: true });
    bump();
  };
  const label = seat === 'straddle' ? `Straddle next hand (${amt(2 * bb)})` : `Double straddle next hand, if they straddle (${amt(4 * bb)})`;
  return (
    <div className="flex shrink-0 flex-col gap-1">
      <label className="flex min-h-11 items-center gap-3 rounded-xl border border-line-strong bg-raised px-3 text-sm">
        <input type="checkbox" data-testid="straddle-toggle" checked={on} onChange={toggle} className="h-5 w-5 accent-gold" />
        <span>{label}</span>
      </label>
      {!seen && (
        <p className="text-xs text-muted">
          {seat === 'straddle'
            ? 'A straddle is an optional blind bet of twice the big blind, posted before the cards come by the player after the big blind. It makes the pot bigger, and you act last before the flop.'
            : `The player before you can straddle (post twice the big blind before the cards come). If they do, you may double it to ${amt(4 * bb)} and act last before the flop instead.`}
        </p>
      )}
    </div>
  );
}
