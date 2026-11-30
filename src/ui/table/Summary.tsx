import { useState, type ReactNode } from 'react';
import type { HandSummary } from '../../coach/handSummary';
import { CardFace, signed } from '../bits';

export function Summary({ s, cards, retro }: { s: HandSummary; cards: ReactNode; retro: string[] }) {
  const [recap, setRecap] = useState(false);
  const h = s.hero;
  const heroLine = h.won > 0
    ? `You won $${h.won}${h.net !== h.won ? ` (${signed(h.net)} after what you put in)` : ''}`
    : h.folded
      ? `You folded ${h.foldStreet === 'preflop' ? 'before the flop' : `on the ${h.foldStreet}`} (${signed(h.net)})`
      : `You lost $${-h.net}`;
  return (
    <div className="flex max-h-[46dvh] flex-col gap-2 overflow-y-auto">
      <div className="flex items-center gap-3">
        {cards}
        <div>
          <p className={`font-display text-lg font-semibold ${h.net > 0 ? 'text-[#7fe0a8]' : h.net < 0 ? 'text-[#ff9d90]' : ''}`}>{heroLine}</p>
          <p className="text-[13px] leading-[18px] text-muted">{s.ended}</p>
        </div>
      </div>
      <div className="rounded-xl bg-raised p-3 text-sm leading-5">
        <p className="font-semibold">{s.headline}.</p>
        {s.why && <p className="mt-1 text-[#cfd9d3]">{s.why}</p>}
        {s.bounties.map((b) => (
          <p key={b.winner} className="mt-1 font-display font-semibold text-gold">7-2! Everyone pays {b.winner === 'You' ? 'you' : b.winner} $1.</p>
        ))}
        {s.shown.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1.5">
            {s.shown.map((x) => (
              <li key={x.idx} className="flex items-center gap-2">
                <span className="w-14 shrink-0 truncate text-[13px] font-semibold">{x.name}</span>
                <span className="flex gap-0.5">{x.cards.map((c) => <CardFace key={c} c={c} size="sm" />)}</span>
                <span className={`text-[13px] ${x.won > 0 ? 'text-gold' : 'text-muted'}`}>{x.desc}</span>
              </li>
            ))}
          </ul>
        )}
        {retro.map((l) => <p key={l} className="mt-2 border-t border-[#2c3a34] pt-2 text-[13px] text-[#cfd9d3]">{l}</p>)}
        <button onClick={() => setRecap(!recap)} className="mt-2 min-h-9 text-[13px] font-semibold text-gold" aria-expanded={recap}>
          {recap ? 'Hide' : 'Show'} the hand, street by street
        </button>
        {recap && (
          <ol className="mt-1 flex flex-col gap-1 text-[13px] text-[#cfd9d3]">
            {s.recap.map((r) => (
              <li key={r.street}>
                <span className="font-display font-semibold text-ink">{r.street === 'preflop' ? 'Before the flop' : r.street[0].toUpperCase() + r.street.slice(1)}:</span> {r.text}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
