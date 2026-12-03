import { useState, type CSSProperties } from 'react';
import { RANGE_GROUPS, GROUP_LABELS } from '../bots/inverse';
import type { CombosItem } from '../drills/combos';
import { rankOrder } from '../drills/combos';
import { scoreRangeFilter, type Groups, type RangeFilterItem } from '../drills/rangefilter';
import { Btn, CardFace, EmptySlot } from './bits';
import { Bars, RangeGrid, Stepper } from './Checkpoint';

export type Submit = (correct: boolean, text: string, answer: unknown, truth: unknown, error: number | null, tags?: string[]) => void;

const pct = (x: number) => `${Math.round(x * 100)}%`;

function Row({ label, cs, slots = 0 }: { label: string; cs: number[]; slots?: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0 text-xs text-muted">{label}</span>
      <span className="flex gap-1">
        {cs.map((c) => <CardFace key={c} c={c} />)}
        {Array.from({ length: Math.max(0, slots - cs.length) }, (_, k) => <EmptySlot key={`e${k}`} />)}
      </span>
    </div>
  );
}

// ───────────────────────── Combo count ─────────────────────────

export function CombosQuestion({ d, locked, submit }: { d: CombosItem; locked: boolean; submit: Submit }) {
  const [order, setOrder] = useState<number[]>([]);
  const [num, setNum] = useState(6);
  const truthOrder = rankOrder(d.hands);
  const tap = (i: number) => { if (!locked) setOrder(order.includes(i) ? order.filter((x) => x !== i) : [...order, i]); };
  const levelNote = d.level === 0 ? 'Count only the board cards as gone.' : 'Your cards are gone too.';

  return (
    <>
      <Row label="Board" cs={d.board} />
      {d.hero.length > 0 && <Row label="You" cs={d.hero} />}
      {d.prompt === 'rank' ? (
        <>
          <p className="text-sm leading-5 text-muted">Tap from most combos to fewest. {levelNote}</p>
          <div className="flex flex-col gap-2" role="group" aria-label="Choices">
            {d.hands.map((h, i) => {
              const at = order.indexOf(i);
              return (
                <button
                  key={h.label}
                  disabled={locked}
                  onClick={() => tap(i)}
                  aria-pressed={at >= 0}
                  className={`flex min-h-14 items-center gap-3 rounded-xl border px-3 text-left ${at >= 0 ? 'border-gold bg-gold-tint' : 'border-line bg-raised'}`}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-display text-sm font-semibold ${at >= 0 ? 'border-gold text-gold' : 'border-line-strong text-faint'}`}>{at >= 0 ? at + 1 : ''}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-lg font-semibold">{h.label}</span>
                    {locked && <span className="block text-xs leading-4 text-ink-soft"><b className="text-ink">{h.count} combo{h.count === 1 ? '' : 's'}.</b> {h.why}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          {!locked && (
            <Btn
              kind="primary"
              className="h-14"
              disabled={order.length < d.hands.length}
              onClick={() => {
                const ok = order.every((i, k) => i === truthOrder[k]);
                submit(ok, `Most to fewest: ${truthOrder.map((i) => `${d.hands[i].label} (${d.hands[i].count})`).join(', ')}.`, order.map((i) => d.hands[i].label), truthOrder.map((i) => d.hands[i].label), null, [`level${d.level}`, 'rank']);
              }}
            >
              Check
            </Btn>
          )}
        </>
      ) : (
        <>
          <p className="text-[17px] leading-7">How many combos of <b className="font-display">{d.hands[0].label}</b> are possible?</p>
          <p className="-mt-2 text-sm text-muted">{levelNote}</p>
          <Stepper value={num} set={setNum} min={0} max={30} />
          {!locked && (
            <Btn kind="primary" className="h-14" onClick={() => submit(num === d.hands[0].count, `${d.hands[0].count} combos. ${d.hands[0].why}`, num, d.hands[0].count, num - d.hands[0].count, [`level${d.level}`, 'count'])}>
              Check
            </Btn>
          )}
        </>
      )}
      <p className="text-center text-xs text-faint">Aim for under 30 seconds.</p>
    </>
  );
}

// ───────────────────────── Range filter ─────────────────────────

const toPct = (g: Groups): Groups => ({ strong: Math.round(g.strong * 100), pair: Math.round(g.pair * 100), draw: Math.round(g.draw * 100), air: Math.round(g.air * 100) });
function normalize(g: Groups): Groups {
  const t = RANGE_GROUPS.reduce((s, k) => s + g[k], 0);
  if (t <= 0) return { strong: 0.25, pair: 0.25, draw: 0.25, air: 0.25 };
  return { strong: g.strong / t, pair: g.pair / t, draw: g.draw / t, air: g.air / t };
}

/** Four sliders for a range's shape; the shares are normalized to add up to 100%. */
function Sliders({ value, set, disabled }: { value: Groups; set: (g: Groups) => void; disabled: boolean }) {
  const n = normalize(value);
  return (
    <div className="flex flex-col gap-2.5" role="group" aria-label="Your read">
      {RANGE_GROUPS.map((g) => (
        <label key={g} className="grid grid-cols-[72px_1fr_40px] items-center gap-2">
          <span className="text-sm font-semibold">{GROUP_LABELS[g].name}</span>
          <input
            type="range"
            min={0}
            max={100}
            value={value[g]}
            disabled={disabled}
            aria-label={GROUP_LABELS[g].name}
            onChange={(e) => set({ ...value, [g]: Number(e.target.value) })}
            className="slider h-8 min-w-0"
            style={{ '--fill': `${value[g]}%` } as CSSProperties}
          />
          <span className="tabular text-right font-display text-sm">{pct(n[g])}</span>
        </label>
      ))}
    </div>
  );
}

export function RangeFilterQuestion({ d, tol, locked, submit }: { d: RangeFilterItem; tol: number; locked: boolean; submit: Submit }) {
  const [step, setStep] = useState(-1); // -1: the preflop range
  const [revealed, setRevealed] = useState(false);
  const [guesses, setGuesses] = useState<Groups[]>([]);
  const [cur, setCur] = useState<Groups>(() => toPct(d.start));
  const s = step >= 0 ? d.steps[step] : null;
  const last = step === d.steps.length - 1;

  const begin = (k: number) => { setStep(k); setRevealed(false); setCur(toPct(d.steps[k].before)); };
  const check = () => { setGuesses([...guesses.slice(0, step), normalize(cur)]); setRevealed(true); };
  const finish = () => {
    const sc = scoreRangeFilter(d, guesses);
    const w = d.steps[sc.worst];
    const text = `Off by ${Math.round(sc.avg * 100)} points per group on average. Hardest step: the ${w.street} (${Math.round(sc.perStep[sc.worst] * 100)} points off).`;
    submit(sc.avg <= tol, text, guesses, d.steps.map((x) => x.after), Math.round(sc.avg * 1000) / 1000, [`worst:${sc.worst}`, `worst-street:${w.street}`]);
  };

  if (locked) return <RangeFilterSummary d={d} guesses={guesses} />;

  if (!s) {
    return (
      <>
        <p className="text-[15px] leading-6">{d.preflop}</p>
        <Row label="You" cs={d.hero} />
        <p className="text-sm text-muted">{d.name}'s range after that, by {d.name}'s profile:</p>
        <RangeGrid weights={d.preflopWeights} />
        <Row label="Flop" cs={d.board.slice(0, 3)} slots={3} />
        <p className="text-sm text-muted">On this flop, that range breaks down like this:</p>
        <Bars mine={d.start} truth={d.start} />
        <Btn kind="primary" className="h-14" onClick={() => begin(0)}>First action</Btn>
      </>
    );
  }

  const err = revealed && guesses[step] ? RANGE_GROUPS.reduce((t, g) => t + Math.abs(guesses[step][g] - s.after[g]), 0) / 4 : 0;
  return (
    <>
      <p className="font-display text-xs tracking-[.1em] text-muted">STEP {step + 1} OF {d.steps.length}</p>
      <Row label="Board" cs={s.board} slots={5} />
      <Row label="You" cs={d.hero} />
      <p className="text-[15px] leading-6">{s.text}</p>
      <p className="text-sm text-muted">{revealed ? `${d.name}'s range after that:` : `Adjust ${d.name}'s range for what that action tells you. It starts where it stood before.`}</p>
      {revealed ? (
        <>
          <Bars mine={guesses[step]} truth={s.after} />
          <p className="text-sm">Off by <b>{Math.round(err * 100)}</b> points per group. About {Math.max(1, Math.round(s.combos))} combos left.</p>
          <Btn kind="primary" className="h-14" onClick={() => (last ? finish() : begin(step + 1))}>{last ? 'See the summary' : 'Next action'}</Btn>
        </>
      ) : (
        <>
          <Sliders value={cur} set={setCur} disabled={false} />
          <Btn kind="primary" className="h-14" onClick={check}>Check</Btn>
        </>
      )}
    </>
  );
}

/** The lesson: the same line means different things from different players. */
function RangeFilterSummary({ d, guesses }: { d: RangeFilterItem; guesses: Groups[] }) {
  const sc = scoreRangeFilter(d, guesses);
  const me = d.compare.find((c) => c.who === 'villain');
  const others = d.compare.filter((c) => c.who !== 'villain');
  const tight = d.compare.find((c) => c.who === 'tight');
  return (
    <>
      <p className="font-display text-xs tracking-[.1em] text-muted">SAME BET, DIFFERENT PLAYER</p>
      <p className="text-[15px] leading-6">
        From the flop to the end of this line, {me?.moved == null ? `${d.name} would rarely play it this way` : `${d.name}'s range moved ${Math.round(me.moved * 100)} points`}.{' '}
        {others.map((o, k) => { const n = k ? 'and ' + o.name[0].toLowerCase() + o.name.slice(1) : o.name; return o.moved === null ? `${n} almost never plays it this way` : `${n}'s moved ${Math.round(o.moved * 100)} points`; }).join(', ')}.
      </p>
      {me?.final && tight?.final && (
        <p className="text-sm leading-5 text-ink-soft">
          {d.name} ends this line {pct(me.final.strong)} strong; a tight-passive player taking the same line would be {pct(tight.final.strong)} strong.{' '}
          {me.final.strong < tight.final.strong - 0.1 ? `From ${d.name}, this line is weaker than it looks.` : me.final.strong > tight.final.strong + 0.1 ? `From ${d.name}, take this line even more seriously.` : `From ${d.name}, it means about what it would from anyone careful.`}
        </p>
      )}
      <div className="overflow-hidden rounded-xl border border-line">
        <table className="w-full text-sm">
          <thead className="bg-raised text-xs text-muted">
            <tr>
              <th className="px-2 py-1.5 text-left font-normal">At the end</th>
              {RANGE_GROUPS.map((g) => <th key={g} className="px-1 py-1.5 text-right font-normal">{GROUP_LABELS[g].name}</th>)}
            </tr>
          </thead>
          <tbody>
            {d.compare.map((c) => (
              <tr key={c.who} className="border-t border-line-soft">
                <td className={`px-2 py-1.5 ${c.who === 'villain' ? 'font-semibold' : 'text-ink-soft'}`}>{c.who === 'villain' ? d.name : c.who === 'tight' ? 'Tight-passive' : 'Calling station'}</td>
                {RANGE_GROUPS.map((g) => <td key={g} className="tabular px-1 py-1.5 text-right">{c.final ? pct(c.final[g]) : '–'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {d.steps.map((s, i) => (
          <li key={i} className={`flex justify-between gap-2 ${i === sc.worst ? 'text-loss' : 'text-ink-soft'}`}>
            <span className="min-w-0 truncate">{s.street[0].toUpperCase() + s.street.slice(1)}: {s.text.split('. ').pop()}</span>
            <span className="tabular shrink-0">{Math.round(sc.perStep[i] * 100)} pts</span>
          </li>
        ))}
      </ul>
    </>
  );
}
