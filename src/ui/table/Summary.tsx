import { useState, type ReactNode } from 'react';
import type { HandSummary } from '../../coach/handSummary';
import { CardFace } from '../bits';
import { amt, amtText, signedAmt } from './money';
import type { Feedback } from '../../coach/instant';
import { FeedbackList } from './Feedback';

export function Summary({ s, cards, retro, feedback = [] }: { s: HandSummary; cards: ReactNode; retro: string[]; feedback?: Feedback[] }) {
  const [recap, setRecap] = useState(false);
  const h = s.hero;
  const heroLine = h.won > 0
    ? `You won ${amt(h.won)}${h.net !== h.won ? ` (${signedAmt(h.net)} after what you put in)` : ''}`
    : h.folded
      ? `You folded ${h.foldStreet === 'preflop' ? 'before the flop' : `on the ${h.foldStreet}`} (${signedAmt(h.net)})`
      : `You lost ${amt(-h.net)}`;
  return (
    <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-1">
      <div className="flex shrink-0 items-center gap-3">
        {cards}
        <div className="min-w-0">
          <p className={`font-display text-lg font-semibold ${h.net > 0 ? 'text-win' : h.net < 0 ? 'text-loss' : ''}`}>{heroLine}</p>
          <p className="text-[13px] leading-[18px] text-muted">{amtText(s.ended)}</p>
        </div>
      </div>
      <div className="shrink-0 rounded-xl border border-line-soft bg-raised p-3 text-sm leading-5">
        <p className="font-semibold">{amtText(s.headline)}.</p>
        {s.why && <p className="mt-1 text-ink-soft">{amtText(s.why)}</p>}
        {s.bounties.map((b) => (
          <p key={b.winner} className="mt-1 font-display font-semibold text-gold">7-2! Everyone pays {b.winner === 'You' ? 'you' : b.winner} $1.</p>
        ))}
        {s.shown.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1.5">
            {s.shown.map((x) => (
              <li key={x.idx} className="flex items-center gap-2">
                <span className="w-14 shrink-0 truncate text-[13px] font-semibold">{x.name}</span>
                <span className="flex gap-0.5">{x.cards.map((c) => <CardFace key={c} c={c} size="sm" />)}</span>
                <span className={`text-[13px] ${x.won > 0 ? 'text-gold' : 'text-muted'}`}>{amtText(x.desc)}</span>
              </li>
            ))}
          </ul>
        )}
        <FeedbackList items={feedback} />
        {retro.map((l) => <p key={l} className="mt-2 border-t border-line pt-2 text-[13px] text-ink-soft">{l}</p>)}
        <button onClick={() => setRecap(!recap)} className="mt-2 min-h-9 text-[13px] font-semibold text-gold" aria-expanded={recap}>
          {recap ? 'Hide' : 'Show'} the hand, street by street
        </button>
        {recap && (
          <ol className="mt-1 flex flex-col gap-1 text-[13px] text-ink-soft">
            {s.recap.map((r) => (
              <li key={r.street}>
                <span className="font-display font-semibold text-ink">{r.street === 'preflop' ? 'Before the flop' : r.street[0].toUpperCase() + r.street.slice(1)}:</span> {amtText(r.text)}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
