import type { Card } from '../engine/cards';
import { Hand } from '../engine/hand';
import { COMBOS, NUM_COMBOS, type Range } from '../equity/combos';
import type { Bucket, Profile, SliderValues } from '../profiles/types';
import { classify } from './buckets';
import { policy, swaggerChance, type Spot } from './policy';
import type { TableStyle } from './style';

export type RangeGroup = 'strong' | 'pair' | 'draw' | 'air';
export const RANGE_GROUPS: RangeGroup[] = ['strong', 'pair', 'draw', 'air'];
export const GROUP_LABELS: Record<RangeGroup, { name: string; desc: string }> = {
  strong: { name: 'Strong', desc: 'Two pair or better, or a big pair' },
  pair: { name: 'One pair', desc: 'Top pair weak kicker, middle or small pair' },
  draw: { name: 'Draw', desc: 'Needs a card: flush or straight draw' },
  air: { name: 'Air', desc: 'Nothing: no pair, no draw' },
};

export function groupOf(b: Bucket): RangeGroup {
  if (b === 'nuts' || b === 'strong') return 'strong';
  if (b === 'medium' || b === 'weakMade') return 'pair';
  if (b === 'strongDraw' || b === 'weakDraw') return 'draw';
  return 'air';
}

export interface InferredRange {
  weights: Range;
  /** Share of the range in each group on the current board (sums to 1). Empty before the flop. */
  groups: Record<RangeGroup, number>;
  /** Effective number of combos (sum of weights). */
  combos: number;
}

export interface InferContext {
  profile: Profile;
  /** The sliders used to read him: your read of the profile plus his current state. */
  sliders: SliderValues;
  style?: TableStyle;
  labels: string[];
  /** Cards the person reading can see: their own hole cards and the board. */
  dead: Card[];
  /** Extra fields for the spot (e.g. adaptation reads), as the live game passed them. */
  spotExtras?: Partial<Spot>;
  /**
   * Extras that changed during the hand (a peek the villain saw), by the index of the action in `hand.events`.
   * Laid over `spotExtras`.
   */
  extrasAt?: (eventIndex: number) => Partial<Spot>;
}

/**
 * The villain's range, worked out by replaying the hand and weighting every combo by how likely
 * this profile would have taken each action he took (and, for bets, chosen that size) holding it.
 * Because the bots are scripted, this is exact for the profile, not a guess.
 */
export function inferRange(hand: Hand, villain: number, ctx: InferContext): InferredRange {
  const dead = new Set(ctx.dead);
  const w = new Float32Array(NUM_COMBOS);
  for (let i = 0; i < NUM_COMBOS; i++) {
    const [a, b] = COMBOS[i];
    w[i] = dead.has(a) || dead.has(b) ? 0 : 1;
  }

  const replay = new Hand({ ...hand.cfg });
  for (const [k, e] of hand.events.entries()) {
    if (e.kind !== 'action') continue;
    if (replay.done || replay.toAct !== e.player) break; // safety: replay diverged
    if (e.player === villain) {
      const legal = replay.legal();
      const spot: Spot = { hand: replay, idx: villain, legal, labels: ctx.labels, bb: replay.bigPost, style: ctx.style, ...ctx.spotExtras, ...ctx.extrasAt?.(k) };
      const kind = e.action.type === 'fold' ? 'fold' : e.action.type === 'raise' ? 'aggressive' : 'passive';
      const sigma = Math.max(replay.cfg.bb, 0.15 * replay.pot);
      for (let i = 0; i < NUM_COMBOS; i++) {
        if (w[i] === 0) continue;
        const hole = COMBOS[i] as unknown as Card[];
        const like = (swag: boolean) => {
          const d = policy(ctx.profile, ctx.sliders, spot, hole, swag);
          let p = d[kind];
          if (kind === 'aggressive' && e.action.type === 'raise') {
            const z = (e.action.to - d.raiseTo) / sigma;
            p *= Math.max(0.05, Math.exp(-0.5 * z * z));
          }
          return p;
        };
        const s = swaggerChance(ctx.sliders.swagger, hole);
        w[i] *= s > 0 ? (1 - s) * like(false) + s * like(true) : like(false);
      }
    }
    replay.act(e.action);
  }

  let combos = 0;
  for (let i = 0; i < NUM_COMBOS; i++) combos += w[i];
  const groups: Record<RangeGroup, number> = { strong: 0, pair: 0, draw: 0, air: 0 };
  const board = hand.board;
  if (board.length >= 3 && combos > 0) {
    for (let i = 0; i < NUM_COMBOS; i++) {
      if (w[i] < 1e-6) continue;
      groups[groupOf(classify(COMBOS[i] as unknown as Card[], board).bucket)] += w[i];
    }
    for (const g of RANGE_GROUPS) groups[g] /= combos;
  }
  return { weights: w, groups, combos };
}
