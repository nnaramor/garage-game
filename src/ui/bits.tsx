import type { ReactNode } from 'react';
import { type Card, rankOf, suitOf, RANKS, SUIT_SYMBOLS, cardToString } from '../engine/cards';
import { useApp } from '../store/app';
import { positionGroup } from '../bots/positions';

const FOUR = ['text-[#23804a]', 'text-[#2b66cf]', 'text-[#d4313a]', 'text-[#1b1b1b]'];
const TWO = ['text-[#1b1b1b]', 'text-[#d4313a]', 'text-[#d4313a]', 'text-[#1b1b1b]'];
const SUIT_NAMES = ['clubs', 'diamonds', 'hearts', 'spades'];
const RANK_NAMES = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king', 'ace'];

type Size = 'xs' | 'sm' | 'md' | 'lg';
const SIZES: Record<Size, string> = {
  xs: 'h-[17px] w-[12px] text-[8px] rounded-[3px]',
  sm: 'h-[34px] w-[24px] text-[13px] rounded',
  md: 'h-[50px] w-[36px] text-[17px] rounded-md',
  lg: 'h-[72px] w-[52px] text-[24px] rounded-md',
};

export function CardFace({ c, size = 'md', dim }: { c: Card; size?: Size; dim?: boolean }) {
  const four = useApp((s) => s.settings.fourColor);
  return (
    <span
      role="img"
      aria-label={`${RANK_NAMES[rankOf(c)]} of ${SUIT_NAMES[suitOf(c)]}`}
      title={cardToString(c)}
      className={`inline-flex shrink-0 flex-col items-center justify-center bg-[#fbfaf6] font-display font-bold leading-none shadow-[0_2px_4px_rgba(0,0,0,.35)] ${SIZES[size]} ${(four ? FOUR : TWO)[suitOf(c)]} ${dim ? 'opacity-50' : ''}`}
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
      className={`inline-block shrink-0 ${size === 'xs' ? 'border' : 'border-2'} border-[#fbfaf6] bg-[repeating-linear-gradient(45deg,#8a2b2b_0_4px,#a33a3a_4px_8px)] ${SIZES[size]}`}
    />
  );
}

export function EmptySlot({ size = 'md' }: { size?: Size }) {
  return <span aria-hidden="true" className={`inline-block shrink-0 border-[1.5px] border-dashed border-white/25 ${SIZES[size]}`} />;
}

const POS_STYLE = {
  early: 'text-[#ff9d90] border-[#7a3c35]',
  mid: 'text-[#f0cb6a] border-[#6e5a26]',
  late: 'text-[#7fe0a8] border-[#2e6648]',
  blind: 'text-[#9fc0ff] border-[#33507f]',
};

export function PosChip({ label }: { label: string }) {
  return (
    <span className={`rounded-full border bg-[#0a0e0c] px-[7px] py-[1px] font-display text-[10px] font-semibold tracking-[.06em] ${POS_STYLE[positionGroup(label)]}`}>
      {label}
    </span>
  );
}

export function Screen({ title, back, children, kicker }: { title: string; back?: () => void; children: ReactNode; kicker?: string }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col gap-4 px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))]">
      <header className="flex items-center gap-2">
        {back && (
          <button onClick={back} aria-label="Back" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
        )}
        <div>
          {kicker && <p className="font-display text-xs tracking-[.1em] text-gold">{kicker}</p>}
          <h1 className="font-display text-2xl font-bold">{title}</h1>
        </div>
      </header>
      {children}
    </div>
  );
}

export function Btn({ children, onClick, kind = 'ghost', className = '', disabled, ...rest }: {
  children: ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'call' | 'raise' | 'fold'; className?: string; disabled?: boolean; 'aria-label'?: string;
}) {
  const k = {
    primary: 'bg-gold text-[#1a1208]',
    ghost: 'border border-line bg-raised text-ink',
    call: 'bg-call text-white',
    raise: 'bg-raise text-[#1a1208]',
    fold: 'bg-[#2a332f] text-ink',
  }[kind];
  return (
    <button onClick={onClick} disabled={disabled} className={`min-h-12 rounded-xl px-4 font-display text-base font-semibold active:scale-[.98] disabled:opacity-40 ${k} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n)}`;
export const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}$${Math.abs(n)}`;
