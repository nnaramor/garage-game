import type { CSSProperties } from 'react';
import { chipStacks, type Denom } from './chipMath';

/** Face color, edge-spot color, and the darker rim. */
const COLORS: Record<Denom, [string, string, string]> = {
  1: ['#f1ede2', '#4b9cd3', '#b9b3a3'],
  5: ['#c8312f', '#f6efe0', '#7d1d1b'],
  25: ['#2f7d3c', '#f6efe0', '#1b4c24'],
  100: ['#22262a', '#f2c12e', '#08090a'],
  500: ['#7a405c', '#f6efe0', '#4a2337'],
};

const SIZE = { sm: { w: 16, h: 6, step: 2.6 }, md: { w: 20, h: 7, step: 3.2 } } as const;

/** One chip seen from the side, a little from above: a squat ellipse with striped edge. */
function Chip({ d, size, top }: { d: Denom; size: keyof typeof SIZE; top: number }) {
  const [face, spot, rim] = COLORS[d];
  const s = SIZE[size];
  return (
    <span
      className="absolute left-0 rounded-[50%]"
      style={{
        bottom: top,
        width: s.w,
        height: s.h,
        background: `repeating-linear-gradient(90deg, ${face} 0 ${s.w / 6}px, ${spot} ${s.w / 6}px ${s.w / 6 + 2}px), ${face}`,
        boxShadow: `inset 0 -1.5px 0 ${rim}, inset 0 1px 0 rgba(255,255,255,.35), 0 1px 1px rgba(0,0,0,.35)`,
      }}
    />
  );
}

/** A pile of chips worth `amount`: one stack per color, side by side. */
export function ChipPile({ amount, size = 'md', maxStacks = 4, className = '', style }: { amount: number; size?: keyof typeof SIZE; maxStacks?: number; className?: string; style?: CSSProperties }) {
  const stacks = chipStacks(amount, maxStacks, size === 'sm' ? 6 : 9);
  const s = SIZE[size];
  const tallest = Math.max(0, ...stacks.map((x) => x.shown));
  const h = s.h + (tallest - 1) * s.step;
  return (
    <span aria-hidden="true" className={`inline-flex items-end gap-[1px] ${className}`} style={{ height: h, ...style }}>
      {stacks.map((x, k) => (
        <span key={x.denom} className="relative inline-block" style={{ width: s.w, height: s.h + (x.shown - 1) * s.step, marginBottom: k % 2 ? 1 : 0 }}>
          {Array.from({ length: x.shown }, (_, i) => <Chip key={i} d={x.denom} size={size} top={i * s.step} />)}
        </span>
      ))}
    </span>
  );
}

/** A tiny three-chip icon in the color of the biggest chip a player holds, for nameplates. */
export function StackDot({ amount }: { amount: number }) {
  const top = chipStacks(amount, 1)[0];
  if (!top) return null;
  const [face, spot, rim] = COLORS[top.denom];
  return (
    <span aria-hidden="true" className="relative mr-1 inline-block h-[9px] w-[10px] align-[-1px]">
      {[0, 1, 2].map((i) => (
        <span key={i} className="absolute left-0 h-[4px] w-[10px] rounded-[50%]" style={{ bottom: i * 2.4, background: `repeating-linear-gradient(90deg, ${face} 0 2px, ${spot} 2px 3px)`, boxShadow: `inset 0 -1px 0 ${rim}` }} />
      ))}
    </span>
  );
}
