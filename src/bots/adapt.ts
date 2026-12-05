import type { Profile } from '../profiles/types';
import type { BotRuntime } from './runtime';
import { currentState, effectiveSliders } from './runtime';

/** What the table has seen you do this session. */
export interface HeroTendencies {
  /** Times you faced a bet on the flop or turn while holding a straight or flush draw. */
  drawSpots: number;
  /** Times you called or raised in those spots. */
  drawChases: number;
}

export const emptyTendencies = (): HeroTendencies => ({ drawSpots: 0, drawChases: 0 });

export interface Reads {
  drawChaser: boolean;
  /** What a peek after a scary card means to this bot, -1 (you don't have it) to +1 (you do). Unset until it first sees one. */
  peekBelief?: number;
}

/**
 * Spots a bot needs to see before it forms a read. Sharp, attentive players notice fast;
 * Skill 9 with attention 8 needs about 4; skill 7 with attention 7 about 6.
 */
export function spotsNeeded(skill: number, attention: number): number {
  return Math.max(3, Math.round(12 - skill * 0.6 - attention * 0.3));
}

/** Can this bot adapt right now? Needs the trait, enough skill, and (for some) a particular state. */
export function canAdapt(p: Profile, rt: BotRuntime): boolean {
  if (!p.adapts.enabled) return false;
  if (p.adapts.requiresState && rt.stateId !== p.adapts.requiresState) return false;
  const v = effectiveSliders(rt, p);
  return v.skill >= 6 && v.attention >= 5;
}

/** Update a bot's read on you. Returns true when it newly decides you're a draw-chaser. */
export function updateReads(reads: Reads, p: Profile, rt: BotRuntime, t: HeroTendencies): boolean {
  if (reads.drawChaser || !canAdapt(p, rt)) return false;
  const v = effectiveSliders(rt, p);
  if (t.drawSpots >= spotsNeeded(v.skill, v.attention) && t.drawChases / t.drawSpots >= 0.6) {
    reads.drawChaser = true;
    return true;
  }
  return false;
}

export function describeState(p: Profile, rt: BotRuntime): string | null {
  return currentState(rt, p)?.name ?? null;
}
