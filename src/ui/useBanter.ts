import { useCallback, useEffect, useRef, useState } from 'react';
import type { Hand } from '../engine/hand';
import type { GameController } from '../game/controller';
import { BanterEngine, type Said } from '../banter/banter';
import type { QuickChat } from '../banter/lines';

export interface Bubble extends Said {
  leaving: boolean;
}

const engines = new WeakMap<GameController, BanterEngine>();
const engineFor = (g: GameController) => {
  let e = engines.get(g);
  if (!e) { e = new BanterEngine(); engines.set(g, e); }
  return e;
};

/** Speech bubbles: what bots say after their actions, at the end of a hand, and back to you. */
export function useBanter(game: GameController | null, hand: Hand | null, tick: number, enabled: boolean) {
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const lastSeq = useRef(0);
  const endedFor = useRef<Hand | null>(null);
  const startedFor = useRef<Hand | null>(null);
  const timers = useRef<number[]>([]);

  const add = useCallback((said: Said[], delay = 0) => {
    said.forEach((s, k) => {
      const show = window.setTimeout(() => {
        setBubbles((bs) => [...bs.filter((b) => b.playerId !== s.playerId), { ...s, leaving: false }]);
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
    if (hand.done && endedFor.current !== hand) {
      endedFor.current = hand;
      add(e.onHandEnd(game, hand), 400);
    }
  }, [tick, game, hand, enabled, add]);

  useEffect(() => {
    if (!enabled) setBubbles([]);
  }, [enabled]);

  const chat = (c: QuickChat) => {
    if (!game) return;
    const { hero, replies } = engineFor(game).onHeroChat(game, c);
    add(hero);
    add(replies, 900);
  };

  return { bubbles, chat };
}
