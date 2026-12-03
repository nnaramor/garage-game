import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../store/app';
import { db } from '../db/db';
import { DRILLS, SOLID_OPEN, RANGE_GROUPS, makeDrill, nextDrill, positionName, recordDrill, type DrillItem, type DrillKind, type DrillQueue } from '../drills/drills';
import { GROUP_LABELS } from '../bots/inverse';
import { POSITION_NAMES } from '../bots/positions';
import { normalizeRange, type RangeAnswer } from '../training/checkpoint';
import { TOLERANCE, skillStats, type AnswerRecord, type Skill } from '../training/skills';
import { isStandIn } from '../profiles/edit';
import { Btn, CardFace, PosChip, Screen } from './bits';
import { Bars, Stepper } from './Checkpoint';
import { BadSpots, loadBadSpots } from './BadSpots';
import { CombosQuestion, RangeFilterQuestion } from './NewDrills';
import { buzz } from './haptics';

const SKILL_OF: Record<DrillKind, Skill> = { outs: 'outs', potodds: 'potodds', nuts: 'nuts', beats: 'nuts', range: 'range', opening: 'opening', combos: 'combos', rangefilter: 'rangefilter' };
const ROUND_SECONDS = 300;

export function Drills() {
  const { go, answers } = useApp();
  const [mode, setMode] = useState<'menu' | 'lesson' | 'spots' | { kinds: DrillKind[] }>('menu');
  const [badCount, setBadCount] = useState<number | null>(null);
  useEffect(() => { if (mode === 'menu') void loadBadSpots().then((x) => setBadCount(x.length)); }, [mode]);
  const stats = useMemo(() => skillStats(answers), [answers]);
  if (mode === 'spots') return <BadSpots back={() => setMode('menu')} />;
  if (mode === 'lesson') return <PositionsLesson back={() => setMode('menu')} start={() => setMode({ kinds: ['opening'] })} />;
  if (mode !== 'menu') return <Run kinds={mode.kinds} back={() => setMode('menu')} />;
  const pct = (s: Skill) => (stats[s].recent === null ? 'new' : `${Math.round(stats[s].recent! * 100)}%`);
  return (
    <Screen title="Drills" kicker="5 MINUTES" back={() => go('home')}>
      <p className="-mt-2 text-sm leading-5 text-muted">Short, fast reps. Anything you miss comes back a few questions later, then less often as you get it right.</p>
      <Btn kind="primary" className="h-14" onClick={() => setMode({ kinds: DRILLS.map((d) => d.kind) })}>Mixed round</Btn>
      <button onClick={() => setMode('spots')} className="flex min-h-14 w-full items-center justify-between rounded-xl border border-loss-line bg-loss-tint px-3 py-2 text-left">
        <span>
          <span className="block font-semibold">Replay your bad spots</span>
          <span className="block text-xs text-muted">Hands where instant feedback flagged a mistake. Same cards, choose again.</span>
        </span>
        <span className="font-display text-sm text-loss">{badCount ?? ''}</span>
      </button>
      <ul className="flex flex-col gap-2">
        {DRILLS.map((d) => (
          <li key={d.kind}>
            <button onClick={() => setMode({ kinds: [d.kind] })} className="flex min-h-14 w-full items-center justify-between rounded-xl border border-line bg-raised px-3 text-left">
              <span>
                <span className="block font-semibold">{d.name}</span>
                <span className="block text-xs text-muted">{d.desc}</span>
              </span>
              <span className="font-display text-sm text-muted">{pct(SKILL_OF[d.kind])}</span>
            </button>
          </li>
        ))}
      </ul>
      <Btn onClick={() => setMode('lesson')}>Lesson: positions</Btn>
    </Screen>
  );
}

interface Result { kind: DrillKind; correct: boolean; ms: number }

function Run({ kinds, back }: { kinds: DrillKind[]; back: () => void }) {
  const { allProfiles, answers, saveAnswers, settings } = useApp();
  const players = useMemo(() => {
    const real = allProfiles.filter((p) => !p.retired && !p.neighbor && !isStandIn(p) && p.id !== 'guest_special');
    return real.length ? real : allProfiles.filter((p) => !p.retired);
  }, [allProfiles]);
  const stats = useMemo(() => skillStats(answers), [answers]);
  const seedCtx = { comboLevel: stats.combos.level, profiles: players, answers };
  const [queue, setQueue] = useState<DrillQueue | null>(null);
  const [item, setItem] = useState<{ d: DrillItem; review: boolean } | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string } | null>(null);
  const [left, setLeft] = useState(ROUND_SECONDS);
  /** Bumped only when you move to the next question, so your answer stays on screen with the feedback. */
  const [turn, setTurn] = useState(0);
  const started = useRef(performance.now());

  useEffect(() => {
    void (async () => {
      const q = ((await db.settings.get('drillQueue'))?.value as DrillQueue | undefined) ?? { counter: 0, entries: [] };
      setQueue(q);
      const n = nextDrill(q, kinds, Math.random, seedCtx);
      setItem({ d: makeDrill(n.kind, n.seed, players), review: n.review });
      started.current = performance.now();
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const id = window.setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (!queue || !item) return null;
  const done = left === 0 && !feedback;

  const submit = (correct: boolean, text: string, answer: unknown, truth: unknown, error: number | null, extraTags: string[] = []) => {
    if (!correct && settings.haptics) buzz('bad');
    const ms = Math.round(performance.now() - started.current);
    const d = item.d;
    const skill = SKILL_OF[d.kind];
    const rec: AnswerRecord = {
      date: new Date().toISOString(), sessionId: 'drills', handId: `drill:${d.kind}:${d.seed}`, street: 'drill',
      villainId: d.kind === 'range' || d.kind === 'rangefilter' ? d.profileId : '', skill, answer, truth, correct, error, ms, level: d.kind === 'combos' ? d.level : stats[skill].level, tags: ['drill', d.kind, ...extraTags],
    };
    void saveAnswers([rec]);
    const q = recordDrill(queue, d.kind, d.seed, correct);
    setQueue(q);
    void db.settings.put({ key: 'drillQueue', value: q });
    setResults([...results, { kind: d.kind, correct, ms }]);
    setFeedback({ correct, text });
  };

  const next = () => {
    const n = nextDrill(queue, kinds, Math.random, seedCtx);
    setItem({ d: makeDrill(n.kind, n.seed, players), review: n.review });
    setFeedback(null);
    setTurn((t) => t + 1);
    started.current = performance.now();
  };

  if (done) {
    const right = results.filter((r) => r.correct).length;
    const avg = results.length ? results.reduce((s, r) => s + r.ms, 0) / results.length / 1000 : 0;
    return (
      <Screen title="Time's up" back={back}>
        <p className="text-[15px] leading-6">{right} of {results.length} right, about {avg.toFixed(1)} seconds each.</p>
        <p className="text-sm text-muted">{queue.entries.length ? `${queue.entries.length} item${queue.entries.length === 1 ? '' : 's'} queued to come back.` : 'Nothing queued for review.'}</p>
        <Btn kind="primary" className="h-14" onClick={back}>Done</Btn>
      </Screen>
    );
  }

  const tol = (s: Skill) => TOLERANCE[s]?.[stats[s].level] ?? 0;
  return (
    <Screen title={DRILLS.find((x) => x.kind === item.d.kind)!.name} kicker={`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} · ${results.filter((r) => r.correct).length}/${results.length}${item.review ? ' · REVIEW' : ''}`} back={back}>
      <Question key={`${item.d.kind}:${item.d.seed}:${turn}`} d={item.d} tol={tol} locked={!!feedback} submit={submit} />
      {feedback && (
        <div className={`rounded-xl border p-3 text-sm leading-5 ${feedback.correct ? 'border-win-line bg-win-tint' : 'border-loss-line bg-loss-tint'}`}>
          <p className="font-display font-semibold">{feedback.correct ? 'Right.' : 'Not quite.'}</p>
          <p className="mt-1">{feedback.text}</p>
        </div>
      )}
      {feedback && <Btn kind="primary" className="h-14" onClick={next}>Next</Btn>}
    </Screen>
  );
}

/** "Pair of kings" → "a pair of kings"; "Two pair, …" stays as is. */
const withA = (d: string) => (/^(Pair|Flush|Straight|Full house|Royal)/.test(d) ? `a ${d[0].toLowerCase()}${d.slice(1)}` : d[0].toLowerCase() + d.slice(1));

type Submit = (correct: boolean, text: string, answer: unknown, truth: unknown, error: number | null, tags?: string[]) => void;

function Cards({ label, cs }: { label: string; cs: number[] }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 text-xs text-muted">{label}</span>
      <span className="flex gap-1">{cs.map((c) => <CardFace key={c} c={c} />)}</span>
    </div>
  );
}

function Question({ d, tol, locked, submit }: { d: DrillItem; tol: (s: Skill) => number; locked: boolean; submit: Submit }) {
  const [num, setNum] = useState(d.kind === 'outs' ? 8 : d.kind === 'potodds' ? 25 : 0);
  const [picked, setPicked] = useState<number[]>([]);
  const [range, setRange] = useState<RangeAnswer>({ strong: 0, pair: 0, draw: 0, air: 0 });

  switch (d.kind) {
    case 'outs': {
      const t = d.outs.length;
      return (
        <>
          <Cards label="You" cs={d.hero} />
          <Cards label="Board" cs={d.board} />
          <p className="text-sm text-muted">Cards that give you a straight or better.</p>
          <Stepper value={num} set={setNum} min={0} max={20} />
          {!locked && <Btn kind="primary" className="h-14" onClick={() => submit(Math.abs(num - t) <= tol('outs'), `${t} outs: ${d.explain}.`, num, t, num - t)}>Check</Btn>}
        </>
      );
    }
    case 'potodds':
      return (
        <>
          <p className="text-[17px] leading-7">The pot is <b>${d.pot}</b>. He bets <b>${d.bet}</b>. What equity do you need to call?</p>
          <Stepper value={num} set={setNum} min={0} max={60} unit="%" />
          {!locked && (
            <Btn kind="primary" className="h-14" onClick={() => submit(Math.abs(num - d.needed) <= tol('potodds'), `You'd call $${d.bet} to win $${d.pot + d.bet}: ${d.bet} ÷ ${d.pot + 2 * d.bet} = ${Math.round(d.needed)}%.`, num, d.needed, num - d.needed)}>
              Check
            </Btn>
          )}
        </>
      );
    case 'nuts':
      return (
        <>
          <Cards label="Board" cs={d.board} />
          <p className="text-sm text-muted">What's the best hand anyone could have here?</p>
          <div className="flex flex-col gap-2" role="group" aria-label="Choices">
            {d.options.map((o, k) => (
              <button
                key={o}
                disabled={locked}
                onClick={() => submit(k === d.answer, `The nuts here is ${withA(d.options[d.answer])}. One way to hold it is shown below.`, o, d.options[d.answer], null)}
                className={`min-h-12 rounded-xl border px-3 text-left ${locked && k === d.answer ? 'border-win-line bg-win-tint' : 'border-line bg-raised'}`}
              >
                {o}
              </button>
            ))}
          </div>
          {locked && <Cards label="Like" cs={d.example} />}
        </>
      );
    case 'beats': {
      const truth = d.hands.map((h, i) => (h.beats ? i : -1)).filter((i) => i >= 0);
      const ok = picked.length === truth.length && picked.every((i) => truth.includes(i));
      return (
        <>
          <Cards label="You" cs={d.hero} />
          <Cards label="Board" cs={d.board} />
          <p className="text-sm text-muted">You have {withA(d.heroDesc)}. Tap every hand that beats you.</p>
          <div className="flex flex-col gap-2" role="group" aria-label="Choices">
            {d.hands.map((h, i) => (
              <button
                key={i}
                disabled={locked}
                aria-pressed={picked.includes(i)}
                onClick={() => setPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i])}
                className={`flex min-h-14 items-center gap-3 rounded-xl border px-3 ${picked.includes(i) ? 'border-gold bg-gold-tint' : 'border-line bg-raised'}`}
              >
                <span className="flex gap-1">{h.cards.map((c) => <CardFace key={c} c={c} size="sm" />)}</span>
                {locked && <span className={`text-sm ${h.beats ? 'text-loss' : 'text-muted'}`}>{h.desc}{h.beats ? ': beats you' : ''}</span>}
              </button>
            ))}
          </div>
          {!locked && <Btn kind="primary" className="h-14" onClick={() => submit(ok, `${truth.length} of these beat ${withA(d.heroDesc)}.`, picked, truth, null)}>Check</Btn>}
        </>
      );
    }
    case 'range': {
      const mine = normalizeRange(range);
      const tv = 0.5 * RANGE_GROUPS.reduce((s, g) => s + Math.abs(mine[g] - d.groups[g]), 0);
      return (
        <>
          <p className="text-[15px] leading-6">{d.story}</p>
          <Cards label="Flop" cs={d.board} />
          <p className="text-sm text-muted">What is {d.name} betting with? Tap to weight each group.</p>
          <div className="flex flex-col gap-2" role="group" aria-label="Choices">
            {RANGE_GROUPS.map((g) => (
              <button key={g} disabled={locked} onClick={() => setRange({ ...range, [g]: (range[g] + 1) % 4 })} className={`flex min-h-12 items-center justify-between rounded-xl border px-3 text-left ${range[g] ? 'border-raise' : 'border-line'} bg-raised`}>
                <span className="font-display font-semibold">{GROUP_LABELS[g].name}</span>
                <span className="flex gap-1.5">{[1, 2, 3].map((n) => <span key={n} className={`h-3 w-3 rounded-full border-[1.5px] ${range[g] >= n ? 'border-raise bg-raise' : 'border-faint-2'}`} />)}</span>
              </button>
            ))}
          </div>
          {locked && <Bars mine={mine} truth={d.groups} />}
          {!locked && (
            <Btn kind="primary" className="h-14" disabled={!RANGE_GROUPS.some((g) => range[g])} onClick={() => submit(tv <= tol('range'), `${d.name}'s profile range here: ${RANGE_GROUPS.map((g) => `${Math.round(d.groups[g] * 100)}% ${GROUP_LABELS[g].name.toLowerCase()}`).join(', ')}.`, range, d.groups, Math.round(tv * 100) / 100)}>
              Check
            </Btn>
          )}
        </>
      );
    }
    case 'combos':
      return <CombosQuestion d={d} locked={locked} submit={submit} />;
    case 'rangefilter':
      return <RangeFilterQuestion d={d} tol={tol('rangefilter')} locked={locked} submit={submit} />;
    case 'opening': {
      const answer = (open: boolean) =>
        submit(open === d.open, `${d.hand} is in the top ${Math.round(d.handPct * 100)}% of hands. From ${positionName(d.position).toLowerCase()} a solid player opens about the top ${Math.round(d.openPct * 100)}%, so ${d.open ? 'open' : 'fold'}.`, open, d.open, null);
      return (
        <>
          <div className="flex flex-col items-center gap-3 py-4">
            <PosChip label={d.position} />
            <span className="text-sm text-muted">{positionName(d.position)}, folded to you</span>
            <span className="font-display text-5xl font-bold">{d.hand}</span>
          </div>
          {!locked && (
            <div className="grid grid-cols-2 gap-2">
              <Btn kind="fold" className="h-14" onClick={() => answer(false)}>Fold</Btn>
              <Btn kind="raise" className="h-14" onClick={() => answer(true)}>Open</Btn>
            </div>
          )}
        </>
      );
    }
  }
}

const LESSON_SEATS = ['UTG', 'UTG+1', 'MP', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const TIPS: Record<string, string> = {
  UTG: 'First to act before the flop. Eight players still to come: play only strong hands.',
  'UTG+1': 'Almost as early. Still tight.',
  MP: 'Add a few more pairs and suited aces.',
  LJ: 'Three seats before the button.',
  HJ: 'Two before the button. Starting to widen.',
  CO: 'Right before the button. Open often.',
  BTN: 'Acts last on every street after the flop. The best seat.',
  SB: "Half a bet in, but you act first after the flop all hand. The worst seat.",
  BB: "Acts last before the flop. Call raises fairly wide: you've already paid.",
};

function PositionsLesson({ back, start }: { back: () => void; start: () => void }) {
  return (
    <Screen title="Positions" kicker="LESSON · 1 MIN" back={back}>
      <p className="-mt-1 text-[15px] leading-6 text-ink-soft">Acting later is an advantage: you see what everyone else did before you decide. So the later your seat, the more hands you can play.</p>
      <ul className="flex flex-col">
        {LESSON_SEATS.map((s) => (
          <li key={s} className="grid grid-cols-[62px_1fr_48px] items-start gap-2.5 border-b border-raised-2 py-2.5">
            <span className="justify-self-start"><PosChip label={s} /></span>
            <span>
              <span className="block text-sm font-semibold">{POSITION_NAMES[s]}</span>
              <span className="block text-xs leading-4 text-muted">{TIPS[s]}</span>
            </span>
            <span className="text-right font-display text-sm font-semibold">{s === 'BB' ? 'defend' : `~${Math.round(SOLID_OPEN(s) * 100)}%`}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs leading-4 text-faint">The right column is roughly how many starting hands a solid player raises when everyone before has folded. At a limpy home game, tighten up a little in early seats: more people call behind you.</p>
      <Btn kind="primary" className="h-14" onClick={start}>Drill it: open or fold?</Btn>
    </Screen>
  );
}
