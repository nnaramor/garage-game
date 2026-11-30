import type { Bubble } from '../useBanter';

/** A speech bubble above a seat; it fades on its own. */
export function SpeechBubble({ b, xy }: { b: Bubble; xy: [number, number] }) {
  const x = Math.max(88, Math.min(302, xy[0]));
  const below = xy[1] < 120; // seats at the top get their bubble underneath
  const y = below ? xy[1] + 62 : xy[1] - 50;
  return (
    <div
      role="status"
      className={`bubble pointer-events-none absolute z-10 w-max max-w-[170px] -translate-x-1/2 rounded-xl bg-[#fbfaf6] px-2.5 py-1.5 text-[12px] leading-4 text-[#151c19] shadow-lg transition-opacity duration-300 ${b.leaving ? 'opacity-0' : 'opacity-100'} ${below ? '' : '-translate-y-full'}`}
      style={{ left: x, top: y }}
    >
      {b.text}
      {b.correction ? <span className="ml-1 rounded-full bg-[#2a2312] px-1.5 font-display text-[10px] font-semibold text-gold">#{b.correction}</span> : null}
    </div>
  );
}
