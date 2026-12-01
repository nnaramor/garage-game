import { describe, it, expect } from 'vitest';
import { leakReport } from '../src/training/leaks';
import type { AnswerRecord, Skill } from '../src/training/skills';

const rec = (skill: Skill, correct: boolean, extra: Partial<AnswerRecord> = {}): AnswerRecord => ({
  date: '', sessionId: 's', handId: 'h', street: 'flop', villainId: '', skill, answer: 0, truth: 0, correct, error: 0, ms: 4000, level: 0, ...extra,
});
const who = (id: string) => ({ name: id === 'casey' ? 'Casey' : id === 'dee' ? 'Dee' : id, gender: id === 'dee' ? ('f' as const) : undefined });

describe('leak report', () => {
  it('finds a player whose bluffs you overestimate', () => {
    const answers = [...Array(6)].map(() => rec('range', false, {
      villainId: 'casey', answer: { strong: 0, pair: 1, draw: 0, air: 3 }, truth: { strong: 0.3, pair: 0.4, draw: 0.2, air: 0.1 },
    }));
    const text = leakReport(answers, [], who).map((l) => l.text).join('\n');
    expect(text).toContain("You overestimate Casey's bluffs");
  });

  it('uses her when the player is a woman', () => {
    const answers = [...Array(6)].map(() => rec('equity', false, { villainId: 'dee', error: 12 }));
    expect(leakReport(answers, [], who).map((l) => l.text).join('\n')).toContain('Her range is stronger than you give her credit for');
  });

  it('spots outs miscounted on two-tone boards', () => {
    const answers = [
      ...[...Array(10)].map(() => rec('outs', true, { tags: ['rainbow'] })),
      ...[...Array(6)].map(() => rec('outs', false, { tags: ['two-tone'], error: 3 })),
    ];
    const text = leakReport(answers, [], who).map((l) => l.text).join('\n');
    expect(text).toContain('You miss counting outs on two-tone boards');
  });

  it('spots a lean toward bad calls across sessions', () => {
    const sessions = [1, 2, 3].map((i) => ({ id: `s${i}`, decisions: { graded: 10, right: 6, cost: 20, badCalls: 4, badFolds: 0 } })) as never[];
    expect(leakReport([], sessions, who).map((l) => l.text).join('\n')).toContain('were calls you should have folded');
  });

  it('says nothing when there is nothing to say', () => {
    expect(leakReport([rec('outs', true)], [], who)).toEqual([]);
  });
});
