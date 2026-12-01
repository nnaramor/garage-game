import type { ReactNode } from 'react';
import { type Card, rankOf, suitOf, RANKS, SUIT_SYMBOLS, cardToString } from '../engine/cards';
import { useApp } from '../store/app';
import { positionGroup } from '../bots/positions';

const FOUR = ['text-[#1f7a43]', 'text-[#2563c4]', 'text-[#c8312f]', 'text-card-ink'];
const TWO = ['text-card-ink', 'text-[#c8312f]', 'text-[#c8312f]', 'text-card-ink'];
const SUIT_NAMES = ['clubs', 'diamonds', 'hearts', 'spades'];
const RANK_NAMES = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king', 'ace'];

type Size = 'xs' | 'sm' | 'md' | 'lg';
const SIZES: Record<Size, string> = {
  xs: 'h-[17px] w-[12px] text-[8px] rounded-[3px]',
  sm: 'h-[34px] w-[24px] text-[13px] rounded',
  md: 'h-[50px] w-[36px] text-[17px] rounded-md',
  // Shrinks on short phones so the table keeps its room.
  lg: 'h-[72px] w-[52px] text-[24px] rounded-md [@media(max-height:700px)]:h-[56px] [@media(max-height:700px)]:w-[41px] [@media(max-height:700px)]:text-[19px]',
};

export function CardFace({ c, size = 'md', dim, deal }: { c: Card; size?: Size; dim?: boolean; deal?: boolean }) {
  const four = useApp((s) => s.settings.fourColor);
  return (
    <span
      role="img"
      aria-label={`${RANK_NAMES[rankOf(c)]} of ${SUIT_NAMES[suitOf(c)]}`}
      title={cardToString(c)}
      className={`card-face no-select inline-flex shrink-0 flex-col items-center justify-center font-display font-bold leading-none shadow-[0_2px_4px_rgba(0,0,0,.35),inset_0_0_0_1px_rgba(0,0,0,.08)] transition-[opacity,filter] duration-300 ${SIZES[size]} ${(four ? FOUR : TWO)[suitOf(c)]} ${dim ? 'opacity-45 saturate-50' : ''} ${deal ? 'deal-in' : ''}`}
    >
      <span>{RANKS[rankOf(c)]}</span>
      <span>{SUIT_SYMBOLS[suitOf(c)]}</span>
    </span>
  );
}

export function CardBack({ size = 'sm' }: { size?: Size }) {
  return (
    <span
      aria-hidden="true"
      className={`card-back inline-block shrink-0 ${size === 'xs' ? 'border' : 'border-2'} border-paper shadow-[0_1px_2px_rgba(0,0,0,.4)] ${SIZES[size]}`}
    />
  );
}

export function EmptySlot({ size = 'md' }: { size?: Size }) {
  return <span aria-hidden="true" className={`inline-block shrink-0 border-[1.5px] border-dashed border-white/25 ${SIZES[size]}`} />;
}

const POS_STYLE = {
  early: 'text-loss border-loss-line',
  mid: 'text-gold-soft border-gold-line',
  late: 'text-win border-win-line',
  blind: 'text-[#9cc9ea] border-[#2f5a7c]',
};

export function PosChip({ label }: { label: string }) {
  return (
    <span className={`rounded-full border bg-plate px-[7px] py-[1px] font-display text-[10px] font-semibold tracking-[.06em] ${POS_STYLE[positionGroup(label)]}`}>
      {label}
    </span>
  );
}

export function Screen({ title, back, children, kicker }: { title: string; back?: () => void; children: ReactNode; kicker?: string }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col gap-4 px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))]">
      <header className="flex items-center gap-2">
        {back && (
          <button onClick={back} aria-label="Back" className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center self-end rounded-full transition-colors active:bg-raised-2">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
        )}
        <div className="min-w-0 flex-1">
          {kicker && <p className="tape mb-1.5 max-w-full truncate">{kicker}</p>}
          <h1 className="break-words font-display text-2xl font-bold leading-tight">{title}</h1>
        </div>
      </header>
      {children}
    </div>
  );
}

export function Btn({ children, onClick, kind = 'ghost', className = '', disabled, ...rest }: {
  children: ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'call' | 'raise' | 'fold'; className?: string; disabled?: boolean; 'aria-label'?: string;
}) {
  return (
    <button onClick={onClick} disabled={disabled} className={`gbtn gbtn-${kind} min-h-12 rounded-xl px-4 font-display text-base font-semibold disabled:opacity-40 ${className}`} {...rest}>
      {children}
    </button>
  );
}

export const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n)}`;
export const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}$${Math.abs(n)}`;
