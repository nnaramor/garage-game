import { useEffect, useRef, useState } from 'react';
import type { Action, Hand } from '../../engine/hand';
import type { GameController } from '../../game/controller';
import { judgeAction, logFeedback, prepareSpot, spotKey, storedFeedback, type Feedback, type Spot } from '../../coach/instant';
import { buzz } from '../haptics';
import { amtText } from './money';

const TONE = {
  good: { box: 'border-win-line bg-win-tint/95 text-win', mark: '✓' },
  ok: { box: 'border-gold-line bg-gold-tint/95 text-gold-soft', mark: '~' },
  bad: { box: 'border-loss-line bg-loss-tint/95 text-loss', mark: '✗' },
} as const;

/**
 * Instant feedback: works out the spot while you think (so acting stays instant), judges your action as you
 * make it, and shows the verdict for a few seconds.
 */
export function useInstantFeedback(game: GameController | null, hand: Hand | null, heroTurn: boolean, on: boolean, haptics = false) {
  const [shown, setShown] = useState<(Feedback & { id: number }) | null>(null);
  const spot = useRef<Spot | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const nextId = useRef(1);

  // A tick when the action comes to you (any mode).
  useEffect(() => { if (haptics && heroTurn) buzz('turn'); }, [haptics, heroTurn, hand?.events.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!on || !game || !hand || !heroTurn || hand.street === 'preflop') return;
    const key = spotKey(game);
    if (spot.current?.key === key) return;
    // Let the screen paint first; the range math takes a moment.
    const t = window.setTimeout(() => { if (game.isHeroTurn() && spotKey(game) === key) spot.current = prepareSpot(game); }, 60);
    return () => window.clearTimeout(t);
  }, [on, game, hand, heroTurn, hand?.events.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => setShown(null), [hand]);

  /** Call with the action you're about to take, before it's applied. */
  const before = (a: Action) => {
    if (!on || !game || !hand) return;
    let f: Feedback | null = null;
    try {
      const s = spot.current ?? undefined;
      f = judgeAction(game, a, s);
      if (f) logFeedback(hand, storedFeedback(game, a, f, s));
    } catch { f = null; }
    if (!f) return;
    if (haptics && f.tone === 'bad') buzz('bad');
    setShown({ ...f, id: nextId.current++ });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setShown(null), f.tone === 'bad' ? 5200 : 3600);
  };

  return { shown, before, dismiss: () => setShown(null) };
}

export function FeedbackToast({ f, onClose }: { f: Feedback & { id: number }; onClose: () => void }) {
  const t = TONE[f.tone];
  return (
    <button
      key={f.id}
      onClick={onClose}
      role="status"
      aria-label={`${f.label}. ${f.detail}`}
      className={`sheet-up pointer-events-auto mx-3 mb-2 flex w-[calc(100%-24px)] items-start gap-2.5 rounded-xl border px-3 py-2 text-left shadow-[0_8px_24px_rgba(0,0,0,.5)] backdrop-blur ${t.box}`}
    >
      <span aria-hidden="true" className="mt-[1px] flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/25 font-display text-sm font-bold">{t.mark}</span>
      <span className="min-w-0">
        <span className="block font-display text-[15px] font-semibold leading-5">{f.label}</span>
        <span className="block text-[12.5px] leading-[17px] text-ink-soft">{amtText(f.detail)}</span>
      </span>
    </button>
  );
}

/** The hand's verdicts, for the end-of-hand summary. */
export function FeedbackList({ items }: { items: Feedback[] }) {
  if (!items.length) return null;
  const street = (s: string) => (s === 'preflop' ? 'Before the flop' : s[0].toUpperCase() + s.slice(1));
  return (
    <ul className="mt-2 flex flex-col gap-1 border-t border-line pt-2" aria-label="Your actions this hand">
      {items.map((f, k) => (
        <li key={k} className="flex items-baseline gap-2 text-[13px] leading-[18px]">
          <span aria-hidden="true" className={`w-3 shrink-0 font-display font-bold ${f.tone === 'good' ? 'text-win' : f.tone === 'bad' ? 'text-loss' : 'text-gold-soft'}`}>{TONE[f.tone].mark}</span>
          <span className="min-w-0"><span className="font-semibold">{street(f.street)}: {f.label}.</span> <span className="text-ink-soft">{amtText(f.detail)}</span></span>
        </li>
      ))}
    </ul>
  );
}
