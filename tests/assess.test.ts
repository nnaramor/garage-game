import { describe, it, expect } from 'vitest';
import { GameController } from '../src/game/controller';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { DEFAULT_RULES } from '../src/engine/session';
import { reviewDecisions, assess } from '../src/training/assess';
import type { HandRecord } from '../src/db/records';
import type { AnswerRecord } from '../src/training/skills';

async function play(policy: 'call' | 'fold', hands = 120) {
  const c = new GameController(placeholderProfiles(), { roster: ['ph_casey', 'ph_sam', 'ph_jordan'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 31 });
  const recs: HandRecord[] = [];
  for (let n = 0; n < hands; n++) {
    const h = c.startHand();
    while (!h.done) {
      if (c.isHeroTurn()) {
        const L = h.legal();
        if (L.canCheck) c.heroAct({ type: 'check' });
        else if (h.street === 'preflop') c.heroAct({ type: 'call' });
        else c.heroAct(policy === 'call' ? { type: 'call' } : { type: 'fold' });
      } else c.botStep();
    }
    recs.push(c.finishHand());
  }
  return reviewDecisions(recs, c.profiles, c.style, (id) => c.nameOf(id));
}

describe('session assessment', () => {
  it('a hero who calls every bet gets mostly bad calls flagged', async () => {
    const r = await play('call');
    const a = assess(r, [], 's', []);
    expect(a.decisions.graded).toBeGreaterThan(10);
    expect(a.decisions.badCalls).toBeGreaterThan(0);
    expect(a.decisions.badFolds).toBe(0);
    expect(a.decisions.worst.length).toBeGreaterThan(0);
    expect(a.decisions.worst[0].cost).toBeGreaterThanOrEqual(a.decisions.worst.at(-1)!.cost);
  }, 60000);

  it('a hero who folds to every bet gets bad folds flagged', async () => {
    const r = await play('fold');
    const a = assess(r, [], 's', []);
    expect(a.decisions.badFolds).toBeGreaterThan(0);
    expect(a.decisions.badCalls).toBe(0);
  }, 60000);

  it('compares reads tonight with earlier sessions', () => {
    const rec = (sessionId: string, correct: boolean): AnswerRecord => ({ date: '', sessionId, handId: '', street: 'flop', villainId: 'v', skill: 'range', answer: 0, truth: 0, correct, error: 0, ms: 1, level: 0 });
    const answers = [...Array(10)].map(() => rec('old', false)).concat([...Array(5)].map(() => rec('new', true)));
    const a = assess([], answers, 'new', [{ decisions: { graded: 10, right: 5 } }]);
    const range = a.trend.find((t) => t.label === 'Range read')!;
    expect(range.before).toBe(0);
    expect(range.now).toBe(1);
    expect(a.verdict.join(' ')).toContain('Better than your recent sessions at range read');
  });
});
