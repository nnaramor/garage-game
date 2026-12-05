import { useEffect, useRef, useState } from 'react';
import { RANGE_GROUPS, GROUP_LABELS, type RangeGroup } from '../bots/inverse';
import { CLASS_COMBOS, classLabel, type Range } from '../equity/combos';
import { normalizeRange, type CheckpointTruth, type Grade, type RangeAnswer } from '../training/checkpoint';
import { SKILL_NAMES, type Skill, type SkillStat } from '../training/skills';
import { Btn, CardFace } from './bits';
import { PeekButton, PeekCards, usePeekHold } from './table/PeekCards';
import { pro } from '../profiles/pronouns';

export interface Asked {
  skill: Skill;
  answer: unknown;
  ms: number;
}

function Sheet({ children, tall }: { children: React.ReactNode; tall?: boolean }) {
  return (
    <div className="fixed inset-0 z-30 flex items-end bg-black/55">
      <section
        role="dialog"
        aria-modal="true"
        className={`mx-auto flex w-full max-w-[520px] flex-col gap-3.5 overflow-y-auto rounded-t-[20px] border-t border-line bg-surface px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-2.5 ${tall ? 'max-h-[92dvh]' : 'max-h-[80dvh]'}`}
      >
        <div className="mx-auto h-1 w-10 shrink-0 rounded bg-line-strong" />
        {children}
      </section>
    </div>
  );
}

export function Stepper({ value, set, min, max, unit = '', step = 1 }: { value: number; set: (v: number) => void; min: number; max: number; unit?: string; step?: number }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-center gap-4">
        <button aria-label="Less" onClick={() => set(Math.max(min, value - step))} className="h-14 w-14 rounded-full border border-line bg-raised text-2xl">−</button>
        <span className="w-28 text-center font-display text-5xl font-bold">{value}{unit}</span>
        <button aria-label="More" onClick={() => set(Math.min(max, value + step))} className="h-14 w-14 rounded-full border border-line bg-raised text-2xl">+</button>
      </div>
      {max > 25 && (
        <input type="range" min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} aria-label="Value" className="h-8 w-full accent-gold" />
      )}
    </div>
  );
}

/** One question at a time, timed. */
export function AskSheet({ t, skills, stats, onDone, onPeek }: { t: CheckpointTruth; skills: Skill[]; stats: Record<Skill, SkillStat>; onDone: (a: Asked[]) => void; onPeek?: () => void }) {
  const [k, setK] = useState(0);
  const [answers, setAnswers] = useState<Asked[]>([]);
  const hold = usePeekHold(() => onPeek?.());
  const started = useRef(performance.now());
  const [elapsed, setElapsed] = useState(0);
  const skill = skills[k];
  const [num, setNum] = useState(0);
  const [range, setRange] = useState<RangeAnswer>({ strong: 0, pair: 0, draw: 0, air: 0 });
  const [pick, setPick] = useState<string | null>(null);

  useEffect(() => {
    started.current = performance.now();
    setNum(skill === 'outs' ? 8 : skill === 'potodds' ? 25 : 50);
    setRange({ strong: 0, pair: 0, draw: 0, air: 0 });
    setPick(null);
  }, [k, skill]);
  useEffect(() => {
    const id = window.setInterval(() => setElapsed((performance.now() - started.current) / 1000), 200);
    return () => window.clearInterval(id);
  }, []);

  const value = skill === 'range' ? range : skill === 'player' ? pick : num;
  const ready = skill === 'player' ? pick !== null : skill === 'range' ? RANGE_GROUPS.some((g) => range[g] > 0) : true;
  const next = () => {
    const done = [...answers, { skill, answer: value, ms: Math.round(performance.now() - started.current) }];
    if (k + 1 >= skills.length) onDone(done);
    else { setAnswers(done); setK(k + 1); }
  };
  const st = stats[skill];
  const P = pro(t.villainGender);

  return (
    <Sheet>
      <div className="flex items-center justify-between">
        <span className="font-display text-[13px] font-semibold tracking-[.08em] text-gold">CHECKPOINT · {k + 1} OF {skills.length}</span>
        <span className={`font-display text-sm ${st.speedCounts && elapsed > st.targetS ? 'text-loss' : 'text-muted'}`}>
          {elapsed.toFixed(0)}s{st.speedCounts ? ` / ${st.targetS}s` : ''}
        </span>
      </div>
      <div className="flex items-center gap-2 text-[13px] text-muted">
        {onPeek
          ? <PeekCards cards={t.heroCards} size="sm" hold={hold} />
          : <span className="flex gap-1">{t.heroCards.map((c) => <CardFace key={c} c={c} size="sm" />)}</span>}
        <span>on</span>
        <span className="flex gap-1">{t.board.map((c) => <CardFace key={c} c={c} size="sm" />)}</span>
        {onPeek && <PeekButton hold={hold} small />}
      </div>

      {skill === 'outs' && (
        <>
          <Q title="How many outs do you have?" sub="Cards that would give you a straight or better. Don't count cards you can see." />
          <Stepper value={num} set={setNum} min={0} max={20} />
        </>
      )}
      {skill === 'potodds' && (
        <>
          <Q title="What equity do you need to call?" sub={`The pot is $${t.pot} and it costs $${t.toCall} to call.`} />
          <Stepper value={num} set={setNum} min={0} max={60} unit="%" />
        </>
      )}
      {skill === 'equity' && (
        <>
          <Q title="What's your equity?" sub={`Your chance to win against ${t.villainName}'s likely hands${t.cardsToCome ? '' : ' (no cards to come)'}.`} />
          <Stepper value={num} set={setNum} min={0} max={100} unit="%" />
        </>
      )}
      {skill === 'range' && (
        <>
          <Q title={`What is ${t.villainName} holding here?`} sub={`Tap a group to weight it: once for sometimes, three times for often. Leave it empty if ${P.hed} never have it.`} />
          <div className="flex flex-col gap-2">
            {RANGE_GROUPS.map((g) => (
              <button
                key={g}
                onClick={() => setRange({ ...range, [g]: (range[g] + 1) % 4 })}
                className={`flex min-h-[58px] items-center justify-between rounded-xl border px-3.5 text-left ${range[g] ? 'border-raise' : 'border-line'} bg-raised`}
              >
                <span>
                  <span className="block font-display font-semibold">{GROUP_LABELS[g].name}</span>
                  <span className="block text-xs text-muted">{GROUP_LABELS[g].desc}</span>
                </span>
                <span className="flex gap-1.5" aria-label={`weight ${range[g]} of 3`}>
                  {[1, 2, 3].map((n) => <span key={n} className={`h-3 w-3 rounded-full border-[1.5px] ${range[g] >= n ? 'border-raise bg-raise' : 'border-faint-2'}`} />)}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      {skill === 'player' && (
        <>
          <Q
            title={t.playerAsk === 'state' ? `What mode is ${t.villainName} in right now?` : `What kind of player is ${t.villainName}?`}
            sub={t.playerAsk === 'state' ? `Go by how ${P.he} has been playing and acting.` : 'Rock: tight and careful. TAG: tight but aggressive. Calling station: calls too much. Maniac: raises everything.'}
          />
          <div className="grid grid-cols-2 gap-2">
            {t.playerOptions.map((o) => (
              <button key={o.id} onClick={() => setPick(o.id)} aria-pressed={pick === o.id} className={`min-h-14 rounded-xl border font-display font-semibold ${pick === o.id ? 'border-gold bg-gold-tint text-gold' : 'border-line bg-raised'}`}>
                {o.name}
              </button>
            ))}
          </div>
        </>
      )}

      <Btn kind="primary" className="mt-1 h-14 shrink-0" disabled={!ready} onClick={next}>
        {k + 1 < skills.length ? 'Next' : 'Done, back to the hand'}
      </Btn>
    </Sheet>
  );
}

function Q({ title, sub }: { title: string; sub: string }) {
  return (
    <div>
      <h2 className="font-display text-[22px] font-semibold leading-7">{title}</h2>
      <p className="mt-1.5 text-[13px] leading-[18px] text-muted">{sub}</p>
    </div>
  );
}

const pctText = (x: number) => `${Math.round(x * 100)}%`;

export function Bars({ mine, truth }: { mine: Record<RangeGroup, number>; truth: Record<RangeGroup, number> }) {
  return (
    <div className="flex flex-col gap-1.5">
      {RANGE_GROUPS.map((g) => (
        <div key={g} className="grid grid-cols-[70px_1fr_40px] items-center gap-2 text-xs">
          <span className="text-muted">{GROUP_LABELS[g].name}</span>
          <span className="flex flex-col gap-0.5">
            <span className="h-2 rounded-sm bg-faint-2" style={{ width: `${Math.max(2, mine[g] * 100)}%` }} />
            <span className="h-2 rounded-sm bg-gold" style={{ width: `${Math.max(2, truth[g] * 100)}%` }} />
          </span>
          <span className="text-right font-display">{pctText(truth[g])}</span>
        </div>
      ))}
      <p className="text-[11px] text-faint"><span className="inline-block h-2 w-3 rounded-sm bg-faint-2" /> your read · <span className="inline-block h-2 w-3 rounded-sm bg-gold" /> the profile's range</p>
    </div>
  );
}

/** 13×13 grid of a range: brighter = more likely. */
export function RangeGrid({ weights }: { weights: Range }) {
  const grid = Array.from({ length: 169 }, (_, c) => {
    let s = 0;
    for (const i of CLASS_COMBOS[c]) s += weights[i];
    return s / CLASS_COMBOS[c].length;
  });
  const max = Math.max(...grid, 1e-9);
  return (
    <div className="grid grid-cols-13 gap-[2px]" style={{ gridTemplateColumns: 'repeat(13, minmax(0, 1fr))' }} role="img" aria-label="Range grid">
      {grid.map((w, c) => {
        const a = w / max;
        return (
          <span
            key={c}
            className="flex aspect-square items-center justify-center rounded-[3px] font-display text-[8px] leading-none"
            style={{ background: a > 0.02 ? `rgba(228,217,195,${0.12 + 0.88 * a})` : 'var(--color-raised)', color: a > 0.55 ? 'var(--color-on-gold)' : 'var(--color-muted)' }}
          >
            {classLabel(c)}
          </span>
        );
      })}
    </div>
  );
}

export function RevealSheet({ t, asked, grades, coaching, decision, stats, onClose }: {
  t: CheckpointTruth; asked: Asked[]; grades: Grade[]; coaching: string[]; decision: { correct: boolean | null; text: string } | null;
  stats: Record<Skill, SkillStat>; onClose: () => void;
}) {
  const [grid, setGrid] = useState(false);
  return (
    <Sheet tall>
      <span className="font-display text-[13px] font-semibold tracking-[.08em] text-gold">HOW YOU DID</span>
      <ul className="flex flex-col">
        {grades.map((g) => {
          const a = asked.find((x) => x.skill === g.skill)!;
          const st = stats[g.skill];
          const fast = st.speedCounts && a.ms / 1000 <= st.targetS;
          return (
            <li key={g.skill} className="border-b border-raised-2 py-2.5 last:border-0">
              <div className="grid grid-cols-[22px_1fr_auto] items-center gap-2.5">
                <span className={`font-bold ${g.correct ? 'text-win' : 'text-loss'}`} aria-label={g.correct ? 'right' : 'off'}>{g.correct ? '✓' : '✗'}</span>
                <span className="text-sm font-medium">{SKILL_NAMES[g.skill]}</span>
                <span className="text-right font-display text-[13px] text-muted">
                  {g.skill === 'range' ? '' : `You ${g.answerText} · actual ${g.truthText}`}
                  {st.speedCounts && <span className={`ml-2 ${fast ? 'text-win' : 'text-loss'}`}>{(a.ms / 1000).toFixed(1)}s</span>}
                </span>
              </div>
              {g.skill === 'range' && <div className="mt-2 pl-8"><Bars mine={normalizeRange(a.answer as RangeAnswer)} truth={t.range.groups} /></div>}
            </li>
          );
        })}
        {decision && decision.correct !== null && (
          <li className="py-2.5">
            <div className="grid grid-cols-[22px_1fr] items-center gap-2.5">
              <span className={`font-bold ${decision.correct ? 'text-win' : 'text-loss'}`}>{decision.correct ? '✓' : '✗'}</span>
              <span className="text-sm font-medium">Your decision</span>
            </div>
          </li>
        )}
      </ul>
      <div className="flex flex-col gap-2 rounded-xl bg-raised p-3 text-sm leading-5">
        {coaching.map((l) => <p key={l}>{l}</p>)}
      </div>
      <button onClick={() => setGrid(!grid)} aria-expanded={grid} className="min-h-10 text-left text-sm font-semibold text-gold">
        {grid ? 'Hide' : 'Show'} {t.villainName}'s range grid
      </button>
      {grid && <RangeGrid weights={t.range.weights} />}
      <p className="text-xs text-faint">You'll see {t.villainName}'s actual cards when the hand is over.</p>
      <Btn kind="primary" className="h-14 shrink-0" onClick={onClose}>Play on</Btn>
    </Sheet>
  );
}
