import { useMemo } from 'react';
import { useApp } from '../store/app';
import { SKILLS, SKILL_NAMES, TOLERANCE, skillStats } from '../training/skills';
import { Btn, Screen } from './bits';

const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)}%`);

function tolText(skill: string, level: number): string {
  const t = TOLERANCE[skill as keyof typeof TOLERANCE]?.[level];
  if (t === undefined) return '';
  if (skill === 'outs') return t === 0 ? 'exact' : `±${t}`;
  if (skill === 'range') return level === 0 ? 'loose' : level === 1 ? 'medium' : 'tight';
  return `±${t}`;
}

export function Progress() {
  const { answers, go } = useApp();
  const stats = useMemo(() => skillStats(answers), [answers]);
  return (
    <Screen title="Your progress" kicker={`${answers.length} ANSWERS`} back={() => go('home')}>
      <p className="-mt-2 text-sm leading-5 text-muted">Scored on how accurate your reads are, not on whether you won the hand. The margin for "right" tightens as you get better.</p>
      <ul className="flex flex-col gap-2">
        {SKILLS.map((s) => {
          const st = stats[s];
          return (
            <li key={s} className="rounded-xl border border-line bg-surface p-3">
              <div className="flex items-baseline justify-between">
                <span className="font-semibold">{SKILL_NAMES[s]}</span>
                <span className="font-display text-lg font-semibold">{pct(st.recent)}</span>
              </div>
              <div className="mt-1.5 h-2 rounded bg-[#2a3833]">
                <div className="h-2 rounded bg-gold" style={{ width: `${(st.recent ?? 0) * 100}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-muted">
                {st.answered ? `Last 20: ${pct(st.recent)} · all time ${pct(st.allTime)} · ${st.answered} answered` : 'Not asked yet'}
                {st.answered && tolText(s, st.level) ? ` · margin ${tolText(s, st.level)}` : ''}
                {st.speedCounts && st.medianS ? ` · ${st.medianS.toFixed(1)}s typical, target ${st.targetS}s` : ''}
              </p>
            </li>
          );
        })}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <Btn kind="primary" onClick={() => go('leaks')}>Leak report</Btn>
        <Btn onClick={() => go('drills')}>Drills</Btn>
      </div>
      <Btn onClick={() => go('hero')}>Your character sheet</Btn>
    </Screen>
  );
}
