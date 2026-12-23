import { useApp, type Speed } from '../../store/app';
import { Btn } from '../bits';

export function Menu({ speed, fourColor, onSpeed, onFourColor, onClose, onHome, onEnd, tourney, final, casino }: {
  speed: Speed; fourColor: boolean; onSpeed: (s: Speed) => void; onFourColor: (v: boolean) => void; onClose: () => void; onHome: () => void; onEnd: () => void; tourney?: boolean; final?: boolean; casino?: boolean;
}) {
  const autoNext = useApp((st) => st.settings.autoNext);
  const freq = useApp((st) => st.settings.checkpointFreq);
  const banterOn = useApp((st) => st.settings.banter);
  const instant = useApp((st) => st.settings.instantFeedback);
  const haptics = useApp((st) => st.settings.haptics);
  const peekMode = useApp((st) => st.settings.peekMode);
  const setSettings = useApp((st) => st.setSettings);
  return (
    <div className="fade-in fixed inset-0 z-30 flex items-end bg-black/60" onClick={onClose}>
      <div className="sheet-up mx-auto flex max-h-[92dvh] w-full max-w-[520px] flex-col gap-3 overflow-y-auto [&>*]:shrink-0 overscroll-contain rounded-t-2xl border-t border-line bg-surface p-4 pb-[max(20px,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto h-1 w-10 rounded bg-line-strong" />
        <p className="font-display text-xs tracking-[.1em] text-gold">BOT SPEED</p>
        <div className="grid grid-cols-3 gap-2">
          {(['slow', 'normal', 'fast'] as Speed[]).map((s) => (
            <button key={s} onClick={() => onSpeed(s)} aria-pressed={speed === s} className="seg h-11 rounded-xl font-display font-semibold capitalize">{s}</button>
          ))}
        </div>
        <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-raised px-3 py-2">
          <span>Four-color deck</span>
          <input type="checkbox" checked={fourColor} onChange={(e) => onFourColor(e.target.checked)} className="h-6 w-6 accent-gold" />
        </label>
        <p className="font-display text-xs tracking-[.1em] text-gold">CHECKPOINTS (READ-CHECK MODE)</p>
        <div className="grid grid-cols-4 gap-2">
          {([['every', 'Every'], ['big', 'Big pots'], ['random', '1 in 4'], ['off', 'Off']] as const).map(([id, name]) => (
            <button key={id} onClick={() => void setSettings({ checkpointFreq: id })} aria-pressed={freq === id} className="seg h-11 rounded-xl font-display text-sm font-semibold">{name}</button>
          ))}
        </div>
        <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-raised px-3 py-2">
          <span>
            <span className="block">Instant feedback on each action</span>
            <span className="block text-xs text-muted">Good fold, right call, bet too small… right as you act. Works in every mode, with checkpoints on or off.</span>
          </span>
          <input type="checkbox" checked={instant} onChange={(e) => void setSettings({ instantFeedback: e.target.checked })} />
        </label>
        <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-raised px-3 py-2">
          <span>
            <span className="block">Buzz on your turn and on mistakes</span>
            <span className="block text-xs text-muted">On iPhone (iOS 18 or later) the mistake buzz works; the turn buzz may not.</span>
          </span>
          <input type="checkbox" checked={haptics} onChange={(e) => void setSettings({ haptics: e.target.checked })} />
        </label>
        <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-raised px-3 py-2">
          <span>
            <span className="block">Peek mode: cards face down, hold Look to see them</span>
            <span className="block text-xs text-muted">Like a real table: look, then remember. Players who are paying attention can see you look again after the flop, and some read something into it.</span>
          </span>
          <input type="checkbox" checked={peekMode} onChange={(e) => void setSettings({ peekMode: e.target.checked, peekModeChosen: true })} />
        </label>
        <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-raised px-3 py-2">
          <span>Deal the next hand automatically</span>
          <input type="checkbox" checked={autoNext} onChange={(e) => void setSettings({ autoNext: e.target.checked })} className="h-6 w-6 accent-gold" />
        </label>
        <label className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-raised px-3 py-2">
          <span>Table talk (speech bubbles and quick chat)</span>
          <input type="checkbox" checked={banterOn} onChange={(e) => void setSettings({ banter: e.target.checked })} className="h-6 w-6 accent-gold" />
        </label>
        <Btn onClick={onHome}>Pause and go home</Btn>
        <Btn kind="primary" onClick={onEnd}>{casino ? 'Leave: the event finishes without you' : final ? 'End it now: the chip leader wins' : tourney ? 'End the night: everyone cashes out' : 'End session and see results'}</Btn>
      </div>
    </div>
  );
}
