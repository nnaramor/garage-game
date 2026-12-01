import type { Bubble } from '../useBanter';

/** A speech bubble above a seat (below it for the top row), with a tail that points at the speaker. */
export function SpeechBubble({ b, xy }: { b: Bubble; xy: [number, number] }) {
  const x = Math.max(92, Math.min(298, xy[0]));
  const below = xy[1] < 120; // seats at the top get their bubble underneath
  const y = below ? xy[1] + 76 : xy[1] - 58;
  // Tail sits over the speaker even when the bubble is pushed in from the edge.
  const shift = xy[0] - x;
  return (
    <div
      role="status"
      className={`pointer-events-none absolute z-10 -translate-x-1/2 transition-opacity duration-300 ${b.leaving ? 'opacity-0' : 'opacity-100'} ${below ? '' : '-translate-y-full'}`}
      style={{ left: x, top: y }}
    >
      <div className={`bubble ${below ? 'flip' : ''} relative w-max max-w-[170px] rounded-2xl bg-paper px-2.5 py-1.5 text-[12px] leading-4 text-card-ink shadow-[0_4px_14px_rgba(0,0,0,.45)]`}>
        {b.text}
        {b.correction ? <span className="ml-1 whitespace-nowrap rounded-full bg-gold-tint px-1.5 font-display text-[10px] font-semibold text-gold">#{b.correction}</span> : null}
        <span
          aria-hidden="true"
          className={`absolute h-2.5 w-2.5 rotate-45 bg-paper ${below ? '-top-1' : '-bottom-1'}`}
          style={{ left: `clamp(10px, calc(50% + ${shift}px - 5px), calc(100% - 20px))` }}
        />
      </div>
    </div>
  );
}
