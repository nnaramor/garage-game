import { useState } from 'react';
import type { GameController } from '../../game/controller';

/** A small, dismissable note when a player has figured out how you play. */
export function Pegged({ game, tick }: { game: GameController; tick: number }) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  void tick;
  const who = [...game.reads].filter(([id, r]) => r.drawChaser && !dismissed.includes(id)).map(([id]) => id);
  if (!who.length) return null;
  const names = who.map((id) => game.nameOf(id));
  const text = names.length === 1 ? `${names[0]} has you pegged as a draw-chaser` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} have you pegged as a draw-chaser`;
  return (
    <div className="pop-in mx-auto mt-1 flex max-w-[92%] shrink-0 items-center gap-1.5 rounded-full border border-gold-line bg-gold-tint/95 py-1 pl-3 pr-1 shadow-[0_4px_12px_rgba(0,0,0,.4)]">
      <span className="text-xs text-gold-soft">{text}</span>
      <button aria-label="Dismiss" onClick={() => setDismissed([...dismissed, ...who])} className="h-7 w-7 rounded-full bg-gold-tint-2 text-gold-soft">×</button>
    </div>
  );
}
