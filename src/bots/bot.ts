import type { Card } from '../engine/cards';
import type { Action, Hand } from '../engine/hand';
import type { Rng } from '../engine/rng';
import type { Profile } from '../profiles/types';
import { policy, swaggerChance, type Dist, type Spot } from './policy';
import { effectiveSliders, type BotRuntime } from './runtime';
import type { TableStyle } from './style';

export interface BotHandState {
  /** Decided once when dealt: is this bot playing its 7-2 for the bounty? */
  swagger: boolean;
  /** Playing this hand blind, without looking at its cards. */
  blind?: boolean;
}

export function dealBot(rt: BotRuntime, p: Profile, hole: Card[], rng: Rng): BotHandState {
  const v = effectiveSliders(rt, p);
  return { swagger: rng.next() < swaggerChance(v.swagger, hole) };
}

export interface BotDecision {
  action: Action;
  dist: Dist;
}

/** Sample a concrete action from the bot's policy. */
export function decide(hand: Hand, idx: number, labels: string[], p: Profile, rt: BotRuntime, hs: BotHandState, rng: Rng, style?: TableStyle, extras?: Partial<Spot>): BotDecision {
  const legal = hand.legal();
  const v = effectiveSliders(rt, p);
  const dist = policy(p, v, { hand, idx, legal, labels, bb: hand.bigPost, style, ...extras }, hand.players[idx].hole, hs.swagger);
  const r = rng.next();
  let action: Action;
  if (r < dist.fold) action = { type: 'fold' };
  else if (r < dist.fold + dist.aggressive && legal.canRaise) action = { type: 'raise', to: dist.raiseTo };
  else action = legal.canCheck ? { type: 'check' } : { type: 'call' };
  return { action, dist };
}
