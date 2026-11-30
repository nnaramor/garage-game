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

/** The table screen: wires the game loop, checkpoints and banter to the pieces in ./table. */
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
      <TopBar game={game} onMenu={() => setMenu(true)} />
      <Pegged game={game} tick={tick} />
      <TableArea game={game} hand={hand} tick={tick} bubbles={banter.bubbles} onHeroTap={settings.banter ? () => setChatOpen(!chatOpen) : undefined} />
      {chatOpen && settings.banter && <ChatRow bounty={bountyContext(game).kind} onChat={(c) => { banter.chat(c); setChatOpen(false); }} />}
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
