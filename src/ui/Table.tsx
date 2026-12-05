import { useEffect, useRef, useState } from 'react';
import { useApp, SPEED_MS } from '../store/app';
import { Btn } from './bits';
import { useCheckpoint } from './useCheckpoint';
import { AskSheet, RevealSheet } from './Checkpoint';
import { useBanter } from './useBanter';
import { bountyContext } from '../banter/banter';
import { TopBar } from './table/TopBar';
import { Pegged } from './table/Pegged';
import { TableArea } from './table/TableArea';
import { ChatRow } from './table/ChatRow';
import { ActionPanel } from './table/ActionPanel';
import { Menu } from './table/Menu';
import { FeedbackToast, useInstantFeedback } from './table/Feedback';
import { useRunout } from './table/runout';
import { setChipsMode } from './table/money';

/** The table screen: wires the game loop, checkpoints and banter to the pieces in ./table. */
export function Table() {
  const { game, tick, bump, settings, saveHand, endSession, go, setSettings, playOutNight, casino, casinoNews, finishCasino } = useApp();
  const [ff, setFf] = useState(false);
  const [menu, setMenu] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  // Chips at the casino, dollars everywhere else.
  setChipsMode(!!game?.session.rules.chipsOnly);
  const hand = game?.hand ?? null;
  // The game needs to know: with peek mode off your cards are face up, which counts as having looked.
  if (game) game.peekMode = settings.peekMode;
  const heroTurn = !!game?.isHeroTurn();
  const cp = useCheckpoint(game, hand, heroTurn, tick);
  // All-in run-outs deal street by street, a little slower than the bots act, for the sweat.
  const run = useRunout(hand, Math.max(900, SPEED_MS[settings.speed] * 1.6));
  const banter = useBanter(game, hand, tick, settings.banter, !run.revealing);
  const [chatOpen, setChatOpen] = useState(false);
  const fb = useInstantFeedback(game, hand, heroTurn, settings.instantFeedback && !!game && game.mode !== 'blind', settings.haptics);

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

  // At the casino: where you'd finish if you're out now, and the field count for the top bar.
  const atCasino = !!casino && casino.heroGame === game;
  const casinoPlace = atCasino && hand ? (() => {
    const mine = game!.session.seats.filter((s) => s && s.stack > 0).length;
    const handAlive = hand.players.filter((p) => p.playerId !== 'hero' && p.stack > 0).length;
    return casino!.alive - mine + handAlive + 1;
  })() : undefined;

  // "Haven't even looked": a claim (true or not) during the hand, or a brag after winning one you never looked at.
  const noLook = !game || !hand ? null
    : game.canClaimNoLook() ? 'claim' as const
    : hand.done && game.heroIdx >= 0 && hand.result!.net[game.heroIdx] > 0 && game.heroNeverLooked ? 'brag' as const
    : null;

  // Peek mode: each look at your cards, which the table may catch.
  const peek = settings.peekMode && game ? () => {
    const ev = game.heroPeek();
    bump();
    if (ev) banter.peeked(ev);
  } : undefined;

  if (!game || !hand) {
    return <div className="p-6"><Btn onClick={() => go('home')}>Home</Btn></div>;
  }

  return (
    <div className="no-select mx-auto flex h-dvh max-w-[520px] flex-col overflow-hidden">
      <TopBar game={game} onMenu={() => setMenu(true)} revealing={run.revealing} right={atCasino ? `${casino!.alive} left · ${casino!.paidPlaces} paid` : undefined} />
      {/* Overlays sit on top of the table so it never resizes when they come and go. */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <TableArea game={game} hand={hand} tick={tick} bubbles={banter.bubbles} boardCount={run.boardCount} revealing={run.revealing} onHeroTap={settings.banter ? () => setChatOpen(!chatOpen) : undefined} />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center [&>*]:pointer-events-auto">
          {atCasino && casinoNews.length > 0 ? <CasinoNewsPill news={casinoNews} /> : <Pegged game={game} tick={tick} />}
        </div>
        {fb.shown && !chatOpen && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
            <FeedbackToast f={fb.shown} onClose={fb.dismiss} />
          </div>
        )}
        {chatOpen && settings.banter && (
          <div className="absolute inset-x-0 bottom-0 z-20">
            <ChatRow bounty={bountyContext(game).kind} noLook={noLook} onChat={(c) => { banter.chat(c); setChatOpen(false); }} />
          </div>
        )}
      </div>
      <ActionPanel game={game} hand={hand} heroTurn={heroTurn && cp.stage?.kind !== 'ask'} ff={ff} setFf={setFf} onNext={() => void saveHand()} bump={bump} beforeAct={(a) => { fb.before(a); cp.onHeroAct(a); }} onPlayOut={() => void (atCasino ? finishCasino() : playOutNight())} casinoPlace={casinoPlace} revealing={run.revealing} onSkip={run.skip} onPeek={peek} />
      {cp.stage?.kind === 'ask' && <AskSheet t={cp.stage.truth} skills={cp.stage.skills} stats={cp.stats} onDone={cp.answered} onPeek={peek} />}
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
          tourney={!!game.session.rules.tournament}
          final={!!game.record.season?.final}
          casino={atCasino}
          onEnd={() => { setMenu(false); void (atCasino ? finishCasino() : endSession()); }}
        />
      )}
    </div>
  );
}

/** The tournament floor's news: table breaks, the bubble, bust-outs in the money. Each item shows for a few seconds. */
function CasinoNewsPill({ news }: { news: { text: string; you?: boolean }[] }) {
  const [shown, setShown] = useState(true);
  const text = news.map((n) => n.text).join(' ');
  useEffect(() => {
    setShown(true);
    const t = window.setTimeout(() => setShown(false), 4500);
    return () => window.clearTimeout(t);
  }, [text]);
  if (!shown) return null;
  return (
    <button onClick={() => setShown(false)} className="pop-in mx-auto mt-1 max-w-[92%] rounded-full border border-gold-line bg-gold-tint/95 px-3 py-1 text-xs text-gold-soft shadow-[0_4px_12px_rgba(0,0,0,.4)]" role="status">
      {text}
    </button>
  );
}

