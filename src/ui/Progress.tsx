import { useMemo } from 'react';
import { useApp } from '../store/app';
import { SKILLS, SKILL_NAMES, TOLERANCE, skillStats, type AnswerRecord } from '../training/skills';
import { Btn, Screen } from './bits';

const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)}%`);

function tolText(skill: string, level: number): string {
  const t = TOLERANCE[skill as keyof typeof TOLERANCE]?.[level];
  if (t === undefined) return '';
  if (skill === 'outs') return t === 0 ? 'exact' : `±${t}`;
  if (skill === 'range') return level === 0 ? 'loose' : level === 1 ? 'medium' : 'tight';
  return `±${t}`;
}

/** The skill you miss most, and on what kind of board. */
function leaks(history: AnswerRecord[]): string[] {
  const out: string[] = [];
  const recent = history.slice(-200);
  const miss = (f: (r: AnswerRecord) => boolean) => {
    const rs = recent.filter(f);
    return rs.length >= 5 ? rs.filter((r) => !r.correct).length / rs.length : null;
  };
  const tags = ['two-tone', 'flush-board', 'paired', 'big-draw'];
  for (const skill of ['outs', 'equity', 'range'] as const) {
    for (const tag of tags) {
      const m = miss((r) => r.skill === skill && !!r.tags?.includes(tag));
      const base = miss((r) => r.skill === skill);
      if (m !== null && base !== null && m >= 0.5 && m > base + 0.15) out.push(`You miss ${SKILL_NAMES[skill].toLowerCase()} more on ${tag.replace('-', ' ')} boards (${pct(m)} wrong).`);
    }
  }
  const eq = recent.filter((r) => r.skill === 'equity' && r.error !== null);
  if (eq.length >= 8) {
    const bias = eq.reduce((s, r) => s + (r.error ?? 0), 0) / eq.length;
    if (Math.abs(bias) >= 4) out.push(`You ${bias > 0 ? 'overestimate' : 'underestimate'} your equity by about ${Math.round(Math.abs(bias))} points on average.`);
  }
  const byVillain = new Map<string, { n: number; miss: number }>();
  for (const r of recent.filter((x) => x.skill === 'range' || x.skill === 'player')) {
    const v = byVillain.get(r.villainId) ?? { n: 0, miss: 0 };
    v.n++;
    if (!r.correct) v.miss++;
    byVillain.set(r.villainId, v);
  }
  for (const [id, v] of byVillain) if (v.n >= 5 && v.miss / v.n >= 0.6) out.push(`You misread ${id} often (${v.miss} of ${v.n}).`);
  return out;
}

export function Progress() {
  const { answers, go, profiles } = useApp();
  const stats = useMemo(() => skillStats(answers), [answers]);
  const nameOf = (id: string) => profiles.find((p) => p.id === id)?.name ?? id;
  const leakLines = useMemo(() => leaks(answers).map((l) => l.replace(/misread (\S+)/, (_, id) => `misread ${nameOf(id)}`)), [answers, profiles]); // eslint-disable-line react-hooks/exhaustive-deps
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
      <section className="rounded-xl border border-line bg-surface p-3">
        <h2 className="font-display text-xs tracking-[.1em] text-gold">LEAKS</h2>
        {leakLines.length ? (
          <ul className="mt-2 list-disc pl-5 text-sm leading-5">{leakLines.map((l) => <li key={l}>{l}</li>)}</ul>
        ) : (
          <p className="mt-2 text-sm text-muted">Nothing stands out yet. It takes a few dozen checkpoints.</p>
        )}
      </section>
      <Btn onClick={() => go('hero')}>Your character sheet</Btn>
    </Screen>
  );
}
