import { useApp, type Speed } from '../../store/app';
import { Btn } from '../bits';

export function Menu({ speed, fourColor, onSpeed, onFourColor, onClose, onHome, onEnd }: {
  speed: Speed; fourColor: boolean; onSpeed: (s: Speed) => void; onFourColor: (v: boolean) => void; onClose: () => void; onHome: () => void; onEnd: () => void;
}) {
  const autoNext = useApp((st) => st.settings.autoNext);
  const freq = useApp((st) => st.settings.checkpointFreq);
  const banterOn = useApp((st) => st.settings.banter);
  const setSettings = useApp((st) => st.setSettings);
  return (
    <div className="fixed inset-0 z-20 flex items-end bg-black/60" onClick={onClose}>
      <div className="mx-auto flex w-full max-w-[520px] flex-col gap-3 rounded-t-2xl border-t border-line bg-surface p-4 pb-[max(20px,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto h-1 w-10 rounded bg-[#3a4a43]" />
        <p className="font-display text-xs tracking-[.1em] text-gold">BOT SPEED</p>
        <div className="grid grid-cols-3 gap-2">
          {(['slow', 'normal', 'fast'] as Speed[]).map((s) => (
            <button key={s} onClick={() => onSpeed(s)} aria-pressed={speed === s} className={`h-11 rounded-xl border font-display font-semibold capitalize ${speed === s ? 'border-gold bg-[#2a2312] text-gold' : 'border-line bg-raised'}`}>{s}</button>
          ))}
        </div>
        <label className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-raised px-3">
          <span>Four-color deck</span>
          <input type="checkbox" checked={fourColor} onChange={(e) => onFourColor(e.target.checked)} className="h-6 w-6 accent-[#e8b64c]" />
        </label>
        <p className="font-display text-xs tracking-[.1em] text-gold">CHECKPOINTS (READ-CHECK MODE)</p>
        <div className="grid grid-cols-4 gap-2">
          {([['every', 'Every'], ['big', 'Big pots'], ['random', '1 in 4'], ['off', 'Off']] as const).map(([id, name]) => (
            <button key={id} onClick={() => void setSettings({ checkpointFreq: id })} aria-pressed={freq === id} className={`h-11 rounded-xl border font-display text-sm font-semibold ${freq === id ? 'border-gold bg-[#2a2312] text-gold' : 'border-line bg-raised'}`}>{name}</button>
          ))}
        </div>
        <label className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-raised px-3">
          <span>Deal the next hand automatically</span>
          <input type="checkbox" checked={autoNext} onChange={(e) => void setSettings({ autoNext: e.target.checked })} className="h-6 w-6 accent-[#e8b64c]" />
        </label>
        <label className="flex min-h-12 items-center justify-between rounded-xl border border-line bg-raised px-3">
          <span>Table talk (speech bubbles and quick chat)</span>
          <input type="checkbox" checked={banterOn} onChange={(e) => void setSettings({ banter: e.target.checked })} className="h-6 w-6 accent-[#e8b64c]" />
        </label>
        <Btn onClick={onHome}>Pause and go home</Btn>
        <Btn kind="primary" onClick={onEnd}>End session and see results</Btn>
      </div>
    </div>
  );
}
