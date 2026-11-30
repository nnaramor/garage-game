import { describe, it, expect } from 'vitest';
import { parseCards } from '../src/engine/cards';
import { makeRng } from '../src/engine/rng';
import { DEFAULT_RULES } from '../src/engine/session';
import { GameController } from '../src/game/controller';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { makeProfile, sliders } from '../src/profiles/build';
import { newRuntime } from '../src/bots/runtime';
import { spotsNeeded, updateReads } from '../src/bots/adapt';
import { policy } from '../src/bots/policy';
import { positionLabels } from '../src/bots/positions';
import { drawOuts } from '../src/equity/outs';
import { buildCheckpoint, grade, judgeDecision, type CheckpointTruth } from '../src/training/checkpoint';
import { pickQuestions, skillStats, type AnswerRecord, type Skill } from '../src/training/skills';
import { mkHand, idx } from './helpers';

describe('adaptation', () => {
  const sharp = makeProfile({ id: 'sharp', name: 'Sharp', adapts: { enabled: true }, sliders: sliders([7, 8, 9, 4, 6, 2, 8, 3], 'high') });
  const donor = makeProfile({ id: 'donor', name: 'Donor', sliders: sliders([8, 2, 2, 8, 2, 4, 5, 3], 'high') });

  it('sharp players need fewer spots to notice', () => {
    expect(spotsNeeded(9, 8)).toBe(4);
    expect(spotsNeeded(7, 7)).toBeGreaterThan(spotsNeeded(9, 8));
  });

  it('A sharp player pegs a draw-chaser; a player who never adapts does not', () => {
    const rng = makeRng(1);
    const rsh = newRuntime(sharp, rng), rs = newRuntime(donor, rng);
    const readsB = { drawChaser: false }, readsS = { drawChaser: false };
    expect(updateReads(readsB, sharp, rsh, { drawSpots: 3, drawChases: 3 })).toBe(false);
    expect(updateReads(readsB, sharp, rsh, { drawSpots: 5, drawChases: 4 })).toBe(true);
    expect(updateReads(readsS, donor, rs, { drawSpots: 20, drawChases: 20 })).toBe(false);
  });

  it('a pegged bot bets bigger into you on a two-tone flop', () => {
    const h = mkHand([['sharp', 200], ['hero', 200]], { hole: { sharp: 'KsQd', hero: 'Ah5h' }, board: 'Kh8h3c2d7s', seed: 3 });
    h.act({ type: 'call' }); // sharp (button) limps
    h.act({ type: 'check' });
    // Flop: hero (bb) acts first and checks; now sharp acts.
    h.act({ type: 'check' });
    const spot = { hand: h, idx: idx(h, 'sharp'), legal: h.legal(), labels: positionLabels(2), bb: 2, heroIdx: idx(h, 'hero') };
    const v = { loose: 7, aggro: 8, skill: 9, sticky: 4, bluff: 6, tilt: 2, attention: 10, swagger: 1 };
    const normal = policy(sharp, v, spot, parseCards('KsQd'), false);
    const pegged = policy(sharp, v, { ...spot, reads: { drawChaser: true } }, parseCards('KsQd'), false);
    expect(pegged.aggressive).toBeGreaterThan(normal.aggressive);
    expect(pegged.raiseTo).toBeGreaterThan(normal.raiseTo);
  });
});

describe('checkpoints', () => {
  const ps = placeholderProfiles();

  function toHeroFlopTurn(seed: number) {
    const c = new GameController(ps, { roster: ['ph_jordan', 'ph_casey'], neighbors: 0, mode: 'readcheck', rules: DEFAULT_RULES, seed });
    for (let n = 0; n < 60; n++) {
      const h = c.startHand();
      while (!h.done) {
        if (c.isHeroTurn()) {
          if (h.street !== 'preflop') return c;
          const L = h.legal();
          c.heroAct(L.canCheck ? { type: 'check' } : { type: 'call' });
        } else c.botStep();
      }
      c.finishHand();
    }
    throw new Error('never reached a postflop decision');
  }

  it('builds the truth for a spot: pot odds, equity vs ranges, eligible questions', () => {
    const c = toHeroFlopTurn(5);
    const cp = buildCheckpoint(c, 'h1')!;
    expect(cp).not.toBeNull();
    const t = cp.truth;
    expect(t.equityRange).toBeGreaterThanOrEqual(0);
    expect(t.equityRange).toBeLessThanOrEqual(100);
    expect(cp.eligible).toContain('equity');
    expect(cp.eligible).toContain('range');
    if (t.toCall > 0) expect(t.needed).toBeCloseTo((100 * t.toCall) / (t.pot + t.toCall), 0);
    const g = t.range.groups;
    expect(g.strong + g.pair + g.draw + g.air).toBeCloseTo(1, 5);
  });

  const truth = (over: Partial<CheckpointTruth>): CheckpointTruth => ({
    handId: 'x', street: 'turn', villainIdx: 1, villainId: 'v', villainName: 'Villain', pot: 56, toCall: 22, needed: 28.2,
    drawOuts: drawOuts(parseCards('Ah7h'), parseCards('Kh9h4c2s')), cardsToCome: 1, equityRange: 31,
    range: { weights: new Float32Array(1326), groups: { strong: 0.2, pair: 0.5, draw: 0.1, air: 0.2 }, combos: 100 },
    villainBet: true, playerAsk: 'state', playerOptions: [{ id: 'calm', name: 'Calm' }, { id: 'tilted', name: 'Tilted' }], playerTruth: 'tilted', playerTruthName: 'Tilted',
    tags: [], heroCards: parseCards('Ah7h'), board: parseCards('Kh9h4c2s'), ...over,
  });

  it('grades numbers within tolerance', () => {
    const t = truth({});
    expect(t.drawOuts.length).toBe(9); // the flush; the aces are not draw outs
    expect(grade('outs', 9, t, 0).correct).toBe(true);
    expect(grade('outs', 12, t, 0).correct).toBe(false);
    expect(grade('potodds', 25, t, 0).correct).toBe(true);
    expect(grade('potodds', 25, t, 2).correct).toBe(false); // tighter at a higher level
    expect(grade('equity', 35, t, 0).correct).toBe(true);
    expect(grade('equity', 40, t, 0).correct).toBe(false);
  });

  it('grades range reads by how close the shape is', () => {
    const t = truth({});
    expect(grade('range', { strong: 1, pair: 2, draw: 0, air: 1 }, t, 0).correct).toBe(true);
    expect(grade('range', { strong: 3, pair: 0, draw: 0, air: 0 }, t, 0).correct).toBe(false);
    expect(grade('range', { strong: 0, pair: 0, draw: 0, air: 0 }, t, 0).correct).toBe(false);
  });

  it('grades player reads', () => {
    expect(grade('player', 'tilted', truth({}), 0).correct).toBe(true);
    expect(grade('player', 'calm', truth({}), 0).correct).toBe(false);
  });

  it('judges the decision against the range, with a little credit for draws', () => {
    expect(judgeDecision(truth({ equityRange: 31 }), { type: 'call' }).correct).toBe(true);
    expect(judgeDecision(truth({ equityRange: 12, drawOuts: [] }), { type: 'call' }).correct).toBe(false);
    expect(judgeDecision(truth({ equityRange: 45 }), { type: 'fold' }).correct).toBe(false);
    expect(judgeDecision(truth({ needed: null, toCall: 0 }), { type: 'check' }).correct).toBeNull();
  });
});

describe('question picking and skill levels', () => {
  const rec = (skill: Skill, correct: boolean, level = 0, ms = 5000): AnswerRecord => ({
    date: '', sessionId: '', handId: '', street: 'flop', villainId: '', skill, answer: 0, truth: 0, correct, error: 0, ms, level,
  });

  it('asks 1 to 3 questions and leans toward weak skills', () => {
    const history = [...Array(20)].map(() => rec('outs', false)).concat([...Array(20)].map(() => rec('potodds', true)));
    const stats = skillStats(history);
    const rng = makeRng(3);
    let outs = 0, pot = 0, last: Skill[] = [];
    for (let i = 0; i < 2000; i++) {
      const q = pickQuestions(['outs', 'potodds', 'equity', 'range'], stats, last, () => rng.next());
      expect(q.length).toBeGreaterThanOrEqual(1);
      expect(q.length).toBeLessThanOrEqual(3);
      expect(new Set(q).size).toBe(q.length);
      if (q.includes('outs')) outs++;
      if (q.includes('potodds')) pot++;
      last = q;
    }
    expect(outs).toBeGreaterThan(pot * 1.5);
  });

  it('never repeats the exact same set twice in a row when there is a choice', () => {
    const stats = skillStats([]);
    const rng = makeRng(9);
    let last: Skill[] = [];
    for (let i = 0; i < 500; i++) {
      const q = pickQuestions(['outs', 'potodds', 'equity'], stats, last, () => rng.next());
      if (q.length < 3) expect(q.length === last.length && q.every((s) => last.includes(s))).toBe(false);
      last = q;
    }
  });

  it('levels up after 20 good answers, and coaching shortens', () => {
    const good = [...Array(20)].map(() => rec('potodds', true));
    const s = skillStats(good).potodds;
    expect(s.level).toBe(1);
    expect(s.coaching).toBe('short');
    expect(s.speedCounts).toBe(true);
    expect(s.targetS).toBeLessThan(10);
    const slip = skillStats([...good, ...[...Array(6)].map(() => rec('potodds', false, 1))]).potodds;
    expect(slip.coaching).toBe('full');
  });
});
