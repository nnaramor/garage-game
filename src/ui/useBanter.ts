import type { PeekEvent } from '../bots/peek';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Hand } from '../engine/hand';
import { HERO, type GameController } from '../game/controller';
import { BanterEngine, type Said } from '../banter/banter';
import type { QuickChat } from '../banter/lines';

export interface Bubble extends Said {
  leaving: boolean;
}

const MAX_BUBBLES = 3;
const engines = new WeakMap<GameController, BanterEngine>();
const engineFor = (g: GameController) => {
  let e = engines.get(g);
  if (!e) { e = new BanterEngine(); engines.set(g, e); }
  return e;
};

/** Speech bubbles: what bots say after their actions, at the end of a hand, and back to you. */
export function useBanter(game: GameController | null, hand: Hand | null, tick: number, enabled: boolean, settled = true) {
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const lastSeq = useRef(0);
  const endedFor = useRef<Hand | null>(null);
  const startedFor = useRef<Hand | null>(null);
  const timers = useRef<number[]>([]);
  const boardSeen = useRef<{ hand: Hand | null; n: number; events: number }>({ hand: null, n: 0, events: 0 });

  const add = useCallback((said: Said[], delay = 0) => {
    said.forEach((s, k) => {
      const show = window.setTimeout(() => {
        let shown = true;
        setBubbles((bs) => {
          const others = bs.filter((b) => b.playerId !== s.playerId && !b.leaving);
          // At most three people talking at once (your own lines always show).
          if (s.playerId !== HERO && others.length >= MAX_BUBBLES) { shown = false; return bs; }
          return [...bs.filter((b) => b.playerId !== s.playerId), { ...s, leaving: false }];
        });
        if (!shown) return;
        const life = Math.min(6000, 2600 + s.text.length * 45);
        timers.current.push(window.setTimeout(() => setBubbles((bs) => bs.map((b) => (b.id === s.id ? { ...b, leaving: true } : b))), life));
        timers.current.push(window.setTimeout(() => setBubbles((bs) => bs.filter((b) => b.id !== s.id)), life + 400));
      }, delay + k * 700);
      timers.current.push(show);
    });
  }, []);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  useEffect(() => {
    if (!enabled || !game || !hand) return;
    const e = engineFor(game);
    if (startedFor.current !== hand) {
      startedFor.current = hand;
      add(e.onNewHand(game), 300);
    }
    const d = game.lastDecision;
    if (d && d.seq !== lastSeq.current) {
      lastSeq.current = d.seq;
      add(e.onBotAction(game));
    }
    // New cards on the board; your own shove.
    if (boardSeen.current.hand !== hand) boardSeen.current = { hand, n: hand.board.length, events: hand.events.length };
    if (hand.board.length > boardSeen.current.n && !hand.done) add(e.onStreet(game), 500);
    for (const ev of hand.events.slice(boardSeen.current.events)) {
      if (ev.kind === 'action' && ev.allIn && hand.players[ev.player].playerId === HERO) add(e.onHeroAllIn(game), 300);
    }
    boardSeen.current = { hand, n: hand.board.length, events: hand.events.length };
    if (hand.done && settled && endedFor.current !== hand) {
      endedFor.current = hand;
      add(e.onHandEnd(game, hand), 400);
    }
  }, [tick, game, hand, enabled, add, settled]);

  useEffect(() => {
    if (!enabled) setBubbles([]);
  }, [enabled]);

  const chat = (c: QuickChat) => {
    if (!game) return;
    if (c === 'noLook' && !game.hand?.done) game.heroClaimNoLook();
    const { hero, replies } = engineFor(game).onHeroChat(game, c);
    add(hero);
    add(replies, 900);
  };

  /** Someone may say something when they catch you peeking. */
  const peeked = (ev: PeekEvent) => {
    if (!enabled || !game) return;
    add(engineFor(game).onHeroPeek(game, ev), 700);
  };

  return { bubbles, chat, peeked };
}
