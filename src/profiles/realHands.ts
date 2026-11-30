import type { Card } from '../engine/cards';
import { SLIDER_LABELS, type Confidence, type Profile, type SliderKey } from './types';

/** Things you notice about a player at the real game, each a small push on their sheet. */
export const OBSERVATIONS = [
  { id: 'weakShowdown', text: 'Called big bets and showed a weak hand', nudge: { sticky: 1, loose: 0.5 } },
  { id: 'bluffShown', text: 'Bluffed and showed it (or got caught)', nudge: { bluff: 1 } },
  { id: 'foldedToPressure', text: 'Folded to a raise or a big bet', nudge: { sticky: -1 } },
  { id: 'raisedLight', text: 'Raised or re-raised with a weak hand', nudge: { aggro: 1, bluff: 0.5 } },
  { id: 'slowplayed', text: 'Just called (or checked) with a monster', nudge: { aggro: -1 } },
  { id: 'sizeTell', text: 'Big bet turned out to be a big hand', nudge: { skill: -1 } },
  { id: 'trickySizing', text: 'Bet sizes gave nothing away', nudge: { skill: 1 } },
  { id: 'playedLots', text: 'Played a lot of hands tonight', nudge: { loose: 1 } },
  { id: 'playedFew', text: 'Hardly played a hand', nudge: { loose: -1 } },
  { id: 'tilted', text: 'Went on tilt after a loss', nudge: { tilt: 1 } },
  { id: 'distracted', text: 'Distracted: phone, TV, missing his turn', nudge: { attention: -1 } },
  { id: 'played72', text: 'Played 7-2 (or bragged about it)', nudge: { swagger: 1 } },
] as const;
export type ObservationId = (typeof OBSERVATIONS)[number]['id'];

export interface RealHand {
  id?: number;
  profileId: string;
  date: string;
  position?: string;
  observations: ObservationId[];
  /** Cards he showed, if any. */
  shown?: Card[];
  note: string;
}

export interface Nudge {
  key: SliderKey;
  from: number;
  to: number;
  /** A small bump in confidence when the observation agrees with your read. */
  confidence: Confidence;
  why: string;
}

const CONF_UP: Record<Confidence, Confidence> = { low: 'med', med: 'high', high: 'high' };
const clamp = (v: number) => Math.max(1, Math.min(10, v));

/**
 * Suggested slider changes from what you saw. Each slider moves by at most 1 per logged hand.
 * If what you saw matches your current read (e.g. "played lots" for someone you already rate loose),
 * the suggestion is to raise your confidence instead of moving the slider.
 */
export function suggestNudges(p: Profile, observations: ObservationId[]): Nudge[] {
  const total: Partial<Record<SliderKey, number>> = {};
  const reasons: Partial<Record<SliderKey, string[]>> = {};
  for (const id of observations) {
    const o = OBSERVATIONS.find((x) => x.id === id);
    if (!o) continue;
    for (const [k, d] of Object.entries(o.nudge) as [SliderKey, number][]) {
      total[k] = (total[k] ?? 0) + d;
      (reasons[k] ??= []).push(o.text.toLowerCase());
    }
  }
  const out: Nudge[] = [];
  for (const [k, d] of Object.entries(total) as [SliderKey, number][]) {
    if (!d) continue;
    const s = p.sliders[k];
    const step = Math.max(-1, Math.min(1, Math.sign(d) * Math.ceil(Math.abs(d))));
    const agrees = (step > 0 && s.value >= 8) || (step < 0 && s.value <= 3);
    out.push({
      key: k,
      from: s.value,
      to: agrees ? s.value : clamp(s.value + step),
      confidence: agrees ? CONF_UP[s.confidence] : s.confidence,
      why: `${SLIDER_LABELS[k]}: ${reasons[k]!.join('; ')}${agrees ? ' (matches your read, so more sure)' : ''}`,
    });
  }
  return out.filter((n) => n.to !== n.from || n.confidence !== p.sliders[n.key].confidence);
}

/** Apply the nudges you accepted. */
export function applyNudges(p: Profile, accepted: Nudge[]): Profile {
  const next: Profile = { ...p, sliders: { ...p.sliders } };
  for (const n of accepted) next.sliders[n.key] = { value: n.to, confidence: n.confidence };
  return next;
}
