import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card } from '../../engine/cards';
import type { Hand } from '../../engine/hand';
import { computeEquity } from '../../equity/equity';

/**
 * When everyone is all-in, the engine deals the rest of the board at once. This works out which board
 * cards came after the last action, so the table can deal them one street at a time.
 */
export function runoutOf(h: Hand): { base: number; stages: number[] } | null {
  if (!h.done || !h.result?.showdown) return null;
  let lastAction = -1;
  h.events.forEach((e, i) => { if (e.kind === 'action') lastAction = i; });
  // Board cards dealt before the last action were seen while betting; the rest came out with nobody able to act.
  let base = 0;
  let total = 0;
  const stages: number[] = [];
  h.events.forEach((e, i) => {
    if (e.kind !== 'street') return;
    total += e.cards.length;
    if (i < lastAction) base = total;
    else stages.push(total);
  });
  return stages.length ? { base, stages } : null;
}

/** Players whose hands are on their backs during the run-out: everyone still in. */
export const tabled = (h: Hand) => h.players.map((p, i) => (!p.folded ? i : -1)).filter((i) => i >= 0);

/**
 * Deals the run-out one street at a time, at a pace tied to the bot speed. While it runs, the result
 * (winner, chips, banter, summary) waits. `skip` jumps to the end.
 */
export function useRunout(hand: Hand | null, stepMs: number) {
  const plan = useMemo(() => (hand ? runoutOf(hand) : null), [hand, hand?.done]); // eslint-disable-line react-hooks/exhaustive-deps
  const [shown, setShown] = useState<{ hand: Hand | null; n: number }>({ hand: null, n: 0 });
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    window.clearTimeout(timer.current);
    if (!hand || !plan) return;
    setShown({ hand, n: plan.base });
    let k = 0;
    const tickNext = () => {
      timer.current = window.setTimeout(() => {
        setShown({ hand, n: plan.stages[k] });
        k++;
        if (k < plan.stages.length) tickNext();
      }, stepMs);
    };
    tickNext();
    return () => window.clearTimeout(timer.current);
  }, [hand, plan]); // eslint-disable-line react-hooks/exhaustive-deps

  const last = plan ? plan.stages[plan.stages.length - 1] : 0;
  const count = plan && shown.hand === hand ? shown.n : plan ? plan.base : hand?.board.length ?? 0;
  const revealing = !!plan && count < last;
  return {
    revealing,
    /** How many board cards to show. */
    boardCount: plan ? Math.max(count, plan.base) : hand?.board.length ?? 0,
    skip: () => { window.clearTimeout(timer.current); if (hand && plan) setShown({ hand, n: last }); },
  };
}

/** Everyone's chance to win from here, for the run-out (cards are face up, so nothing is hidden). */
export function runoutEquity(h: Hand, boardCount: number): Map<number, number> {
  const idx = tabled(h);
  const board = h.board.slice(0, boardCount) as Card[];
  const eq = computeEquity({ players: idx.map((i) => ({ kind: 'hand' as const, cards: h.players[i].hole as Card[] })), board, iterations: boardCount >= 3 ? 4000 : 6000, seed: 7 });
  return new Map(idx.map((i, k) => [i, eq.equity[k]]));
}
