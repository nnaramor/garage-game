import { useEffect, useState } from 'react';
import { useApp } from '../store/app';
import { db } from '../db/db';
import type { HandRecord } from '../db/records';
import { isBadSpot, type SpotOption, type StoredFeedback } from '../coach/instant';
import type { AnswerRecord } from '../training/skills';
import { Btn, CardFace, EmptySlot, PosChip, Screen } from './bits';

export interface BadSpot { id: string; handId: string; startedAt: string; f: StoredFeedback }

/** Right answers needed before a spot stops coming back. */
const RETIRE_AFTER = 2;

/** Your saved mistakes that still need work, newest first. */
export async function loadBadSpots(): Promise<BadSpot[]> {
  const fixed = ((await db.settings.get('spotsFixed'))?.value as Record<string, number> | undefined) ?? {};
  const hands = (await db.hands.toArray()) as HandRecord[];
  const out: BadSpot[] = [];
  for (const h of hands) {
    (h.feedback ?? []).forEach((f, k) => {
      const id = `${h.id}:${k}`;
      if (isBadSpot(f) && (fixed[id] ?? 0) < RETIRE_AFTER) out.push({ id, handId: h.id, startedAt: h.startedAt, f });
    });
  }
  return out.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 30);
}

const TONE_TEXT = { good: 'text-win', ok: 'text-gold-soft', bad: 'text-loss' } as const;
const MARK = { good: '✓', ok: '~', bad: '✗' } as const;

/** Replays spots where the instant feedback said you went wrong: same cards, same price, choose again. */
export function BadSpots({ back }: { back: () => void }) {
  const { saveAnswers } = useApp();
  const [spots, setSpots] = useState<BadSpot[] | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<SpotOption | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });

  useEffect(() => { void loadBadSpots().then(setSpots); }, []);
  if (!spots) return null;

  if (!spots.length) {
    return (
      <Screen title="Your bad spots" kicker="REPLAY" back={back}>
        <p className="text-[15px] leading-6 text-muted">Nothing to replay yet. Play with instant feedback on (Read-check or Open mode); any action it marks as a mistake shows up here so you can try it again.</p>
        <Btn kind="primary" className="h-14" onClick={back}>Back to drills</Btn>
      </Screen>
    );
  }

  if (i >= spots.length) {
    return (
      <Screen title="Done for now" kicker="REPLAY" back={back}>
        <p className="text-[15px] leading-6">You got {score.right} of {score.total} right this time.</p>
        <p className="text-sm leading-5 text-muted">A spot stops coming back once you've picked a good play in it {RETIRE_AFTER} times.</p>
        <Btn kind="primary" className="h-14" onClick={back}>Back to drills</Btn>
      </Screen>
    );
  }

  const s = spots[i];
  const f = s.f;
  const choose = async (o: SpotOption) => {
    if (picked) return;
    setPicked(o);
    const right = o.tone === 'good';
    setScore((x) => ({ right: x.right + (right ? 1 : 0), total: x.total + 1 }));
    const fixed = ((await db.settings.get('spotsFixed'))?.value as Record<string, number> | undefined) ?? {};
    if (right) fixed[s.id] = (fixed[s.id] ?? 0) + 1;
    await db.settings.put({ key: 'spotsFixed', value: fixed });
    const rec: AnswerRecord = {
      date: new Date().toISOString(), sessionId: 'drills', handId: `spot:${s.id}`, street: f.street, villainId: '', skill: 'decision',
      answer: o.label, truth: f.options.filter((x) => x.tone === 'good').map((x) => x.label).join(' or '), correct: right, error: null, ms: 0, level: 0, tags: ['drill', 'spots'],
    };
    void saveAnswers([rec]);
  };
  const next = () => {
    // A miss comes back once at the end of this round.
    if (picked && picked.tone !== 'good' && !spots.slice(i + 1).some((x) => x.id === s.id)) setSpots([...spots, s]);
    setPicked(null);
    setI(i + 1);
  };
  const best = f.options.filter((o) => o.tone === 'good');

  return (
    <Screen title="What's the play?" kicker={`REPLAY · ${i + 1} OF ${spots.length}`} back={back}>
      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">{f.hero.map((c) => <CardFace key={c} c={c} size="lg" />)}</div>
          <PosChip label={f.position} />
        </div>
        {f.street !== 'preflop' && (
          <div className="mt-3 flex gap-1.5">
            {[0, 1, 2, 3, 4].map((k) => (f.board[k] !== undefined ? <CardFace key={k} c={f.board[k]} /> : <EmptySlot key={k} />))}
          </div>
        )}
        <p className="mt-3 text-[15px] leading-6">{f.situation}</p>
      </section>

      <div className={`grid gap-2 ${f.options.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {f.options.map((o) => (
          <Btn
            key={o.label}
            kind={o.action.type === 'fold' ? 'fold' : o.action.type === 'raise' ? 'raise' : 'call'}
            className={`h-14 !px-2 text-[15px] ${picked && picked !== o ? 'opacity-50' : ''}`}
            disabled={!!picked && picked !== o}
            onClick={() => void choose(o)}
          >
            {o.label}
          </Btn>
        ))}
      </div>

      {picked && (
        <section className="fade-in flex flex-col gap-2 rounded-xl border border-line bg-raised p-4 text-sm leading-5" role="status">
          <p className={`font-display text-lg font-semibold ${TONE_TEXT[picked.tone]}`}>{MARK[picked.tone]} {picked.verdict}</p>
          <p className="text-ink-soft">{picked.detail}</p>
          {picked.tone !== 'good' && best.length > 0 && (
            <p><span className="font-semibold text-win">Better: {best.map((b) => b.label).join(' or ')}.</span> <span className="text-ink-soft">{best[0].detail}</span></p>
          )}
          <p className="border-t border-line pt-2 text-faint">At the table you chose {f.chosen}: {f.label.toLowerCase()}.</p>
          <Btn kind="primary" className="mt-1 h-12" onClick={next}>Next spot</Btn>
        </section>
      )}
    </Screen>
  );
}
