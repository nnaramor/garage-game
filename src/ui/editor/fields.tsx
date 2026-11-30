import type { ReactNode } from 'react';

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#22302a] bg-surface p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-xs tracking-[.1em] text-gold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Step({ value, set, min = 1, max = 10, label, signed }: { value: number; set: (v: number) => void; min?: number; max?: number; label: string; signed?: boolean }) {
  return (
    <span className="flex items-center gap-1">
      <button aria-label={`Lower ${label}`} onClick={() => set(Math.max(min, value - 1))} className="h-9 w-9 rounded-full border border-line">−</button>
      <span className="w-7 text-center font-display font-semibold">{signed && value > 0 ? `+${value}` : value}</span>
      <button aria-label={`Raise ${label}`} onClick={() => set(Math.min(max, value + 1))} className="h-9 w-9 rounded-full border border-line">+</button>
    </span>
  );
}

export function Chips<T extends string>({ options, value, set, label }: { options: [T, string][]; value: T; set: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {options.map(([id, name]) => (
        <button
          key={id}
          role="radio"
          aria-checked={value === id}
          onClick={() => set(id)}
          className={`min-h-9 rounded-full border px-3 text-sm ${value === id ? 'border-gold bg-[#2a2312] text-gold' : 'border-line bg-raised'}`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

export function TextField({ label, value, set, placeholder }: { label: string; value: string; set: (v: string) => void; placeholder?: string }) {
  return (
    <label className="block">
      <span className="text-xs text-muted">{label}</span>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => set(e.target.value)}
        className="mt-1 h-11 w-full rounded-xl border border-line bg-raised px-3 outline-none focus:border-gold"
      />
    </label>
  );
}

export function Toggle({ label, help, on, set }: { label: string; help?: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-3 py-1">
      <span>
        <span className="block text-sm">{label}</span>
        {help && <span className="block text-xs text-muted">{help}</span>}
      </span>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="h-6 w-6 shrink-0 accent-[#e8b64c]" />
    </label>
  );
}

export const removeBtn = 'h-9 shrink-0 rounded-full border border-[#7a3c35] px-3 text-xs text-[#ff9d90]';
