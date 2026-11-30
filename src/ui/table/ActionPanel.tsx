import { useEffect, useState } from 'react';
import type { Action, Hand } from '../../engine/hand';
import type { GameController } from '../../game/controller';
import { useApp } from '../../store/app';
import { Btn, CardFace } from '../bits';
import { checkpointRetro } from '../useCheckpoint';
import { summaryFor } from './handView';
import { Summary } from './Summary';

export function ActionPanel({ game, hand, heroTurn, ff, setFf, onNext, bump, beforeAct }: {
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
