import { useEffect, useState } from 'react';
import type { Card } from '../../engine/cards';
import { CardBack, CardFace } from '../bits';

type Size = Parameters<typeof CardFace>[0]['size'];

/**
 * Peek mode: your cards stay face down until you press and hold them. Each press is one look (`onPeek`),
 * and the table may see it. Letting go, a cancelled touch, or leaving the app puts them face down again.
 */
export function PeekCards({ cards, size = 'lg', dim, onPeek }: { cards: Card[]; size?: Size; dim?: boolean; onPeek: () => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const hide = () => setOpen(false);
    const onVis = () => { if (document.hidden) hide(); };
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', onVis);
    return () => { window.removeEventListener('blur', hide); document.removeEventListener('visibilitychange', onVis); };
  }, [open]);

  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || open) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not supported */ }
    setOpen(true);
    onPeek();
  };
  const up = () => setOpen(false);

  return (
    <button
      type="button"
      aria-label={open ? 'Your cards (let go to hide)' : 'Hold to peek at your cards'}
      aria-pressed={open}
      data-testid="peek-cards"
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !open && !e.repeat) { e.preventDefault(); setOpen(true); onPeek(); } }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') setOpen(false); }}
      onBlur={up}
      className="peek-cards relative flex select-none gap-1.5 rounded-md"
    >
      {open
        ? cards.map((c) => <CardFace key={c} c={c} size={size} dim={dim} />)
        : cards.map((c) => <CardBack key={c} size={size} />)}
      {!open && !dim && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rounded-full bg-black/60 px-2 py-[2px] font-display text-[10px] font-semibold tracking-[.08em] text-paper">HOLD</span>
        </span>
      )}
    </button>
  );
}
