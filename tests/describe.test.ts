import { describe, it, expect } from 'vitest';
import { QUESTIONS, archetypeOf, ask, profileFromAnswers } from '../src/profiles/describe';
import { groupCopy } from '../src/profiles/share';
import { SLIDER_KEYS } from '../src/profiles/types';

const base = { name: 'Riley', gender: 'f' as const, habits: [], sayings: {} };

describe('describe your group', () => {
  it('unanswered questions start in the middle, with low confidence', () => {
    const p = profileFromAnswers({ ...base, answers: {} });
    for (const k of SLIDER_KEYS) {
      expect(p.sliders[k].confidence).toBe('low');
      expect(p.sliders[k].value).toBe(QUESTIONS.find((q) => q.id === k)!.middle);
    }
    expect(p.straddle).toBeUndefined();
    expect(p.states).toEqual([]);
    expect(p.gender).toBe('f');
  });

  it('answers set the sliders, talk and straddling', () => {
    const p = profileFromAnswers({ ...base, answers: { loose: 2, aggro: 2, sticky: 2, skill: 6, chattiness: 9, straddle: 0, bluff: null } });
    expect(p.sliders.loose).toEqual({ value: 2, confidence: 'med' });
    expect(p.sliders.bluff.confidence).toBe('low');
    expect(p.chattiness).toBe(0.9);
    expect(p.straddle).toBe(0);
    expect(p.archetype).toBe('rock');
    expect(p.adapts.enabled).toBe(true);
  });

  it('a player who goes on tilt gets a tilt mood the table can see', () => {
    const p = profileFromAnswers({ ...base, answers: { tilt: 8 } });
    expect(p.states.map((s) => s.name)).toEqual(['Normal', 'On tilt']);
    expect(p.initialState).toBe('normal');
    expect(groupCopy(p).states).toHaveLength(2);
  });

  it('habits start private; sayings become banter', () => {
    const p = profileFromAnswers({ ...base, answers: {}, habits: ['aces', 'monster'], sayings: { wonPot: ' Pay the lady. ', idle: '' } });
    expect(p.quirks).toHaveLength(2);
    expect(p.quirks.every((q) => q.private)).toBe(true);
    expect(p.banter).toEqual({ wonPot: [{ text: 'Pay the lady.' }] });
    expect(groupCopy(p).quirks).toEqual([]);
  });

  it('types from the numbers', () => {
    const v = (loose: number, aggro: number, sticky = 5) => ({ loose, aggro, sticky, skill: 5, bluff: 5, tilt: 5, attention: 5, swagger: 3 });
    expect(archetypeOf(v(9, 9))).toBe('maniac');
    expect(archetypeOf(v(7, 2))).toBe('station');
    expect(archetypeOf(v(5, 8))).toBe('TAG');
    expect(archetypeOf(v(2, 5))).toBe('rock');
  });

  it('questions read right for he and she', () => {
    expect(ask('Once {he}\'s in a pot, does {name} fold {his} hand?', 'Sam', 'm')).toBe("Once he's in a pot, does Sam fold his hand?");
    expect(ask('Does {he} bluff?', 'Riley', 'f')).toBe('Does she bluff?');
  });
});
