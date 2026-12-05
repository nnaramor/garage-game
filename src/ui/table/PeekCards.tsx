import { useEffect, useState, type HTMLAttributes, type KeyboardEvent, type PointerEvent } from 'react';
import type { Card } from '../../engine/cards';
import { CardBack, CardFace } from '../bits';

type Size = Parameters<typeof CardFace>[0]['size'];

export interface PeekHold {
  open: boolean;
  /** Press-and-hold handlers for any button that should turn the cards over (the cards themselves, the Look button). */
  bind: HTMLAttributes<HTMLButtonElement>;
}

/**
 * Peek mode: your cards stay face down until you press and hold. Each press is one look (`onPeek`), and the
 * table may see it. Letting go, a cancelled touch, or leaving the app puts them face down again.
 */
export function usePeekHold(onPeek: () => void): PeekHold {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const hide = () => setOpen(false);
    const onVis = () => { if (document.hidden) hide(); };
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', onVis);
    return () => { window.removeEventListener('blur', hide); document.removeEventListener('visibilitychange', onVis); };
  }, [open]);

  const start = () => { setOpen(true); onPeek(); };
  const up = () => setOpen(false);
  return {
    open,
    bind: {
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0 || open) return;
        e.preventDefault();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not supported */ }
        start();
      },
      onPointerUp: up,
      onPointerCancel: up,
      onLostPointerCapture: up,
      onContextMenu: (e) => e.preventDefault(),
      onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => { if ((e.key === ' ' || e.key === 'Enter') && !open && !e.repeat) { e.preventDefault(); start(); } },
      onKeyUp: (e: KeyboardEvent<HTMLButtonElement>) => { if (e.key === ' ' || e.key === 'Enter') up(); },
      onBlur: up,
    },
  };
}

/** Your cards, face down unless held. Holding the cards themselves works too. */
export function PeekCards({ cards, size = 'lg', dim, hold }: { cards: Card[]; size?: Size; dim?: boolean; hold: PeekHold }) {
  return (
    <button
      type="button"
      aria-label={hold.open ? 'Your cards (let go to hide)' : 'Your cards, face down: hold to look'}
      aria-pressed={hold.open}
      data-testid="peek-cards"
      {...hold.bind}
      className="peek-cards relative flex shrink-0 select-none gap-1.5 rounded-md"
    >
      {hold.open
        ? cards.map((c) => <CardFace key={c} c={c} size={size} dim={dim} />)
        : cards.map((c) => <CardBack key={c} size={size} />)}
    </button>
  );
}

/** The Look button, away from the cards so your thumb doesn't cover what you're looking at. */
export function PeekButton({ hold, small }: { hold: PeekHold; small?: boolean }) {
  return (
    <button
      type="button"
      aria-label="Hold to look at your cards"
      aria-pressed={hold.open}
      data-testid="peek-button"
      {...hold.bind}
      className={`peek-cards ml-auto flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border font-display font-semibold transition-colors ${hold.open ? 'border-gold bg-gold-tint text-gold-soft' : 'border-line-strong bg-raised text-ink'} ${small ? 'h-11 w-14 text-[11px]' : 'h-16 w-[72px] text-xs'}`}
    >
      <svg width={small ? 18 : 22} height={small ? 12 : 14} viewBox="0 0 22 14" aria-hidden="true">
        <path d="M1.5 7C4 3 7.2 1.2 11 1.2S18 3 20.5 7C18 11 14.8 12.8 11 12.8S4 11 1.5 7z" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="11" cy="7" r="2.6" fill="currentColor" />
      </svg>
      <span className="text-center leading-[13px]">{hold.open ? 'Looking' : small ? 'Look' : 'Hold to look'}</span>
    </button>
  );
}
