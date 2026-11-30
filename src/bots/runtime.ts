import type { Rng } from '../engine/rng';
import { SLIDER_KEYS, type Profile, type SliderValues, type StateDef, type Trigger } from '../profiles/types';
import { sliderValues } from '../profiles/build';

/** Per-session, per-bot mutable state. */
export interface BotRuntime {
  profileId: string;
  /** Slider values this bot really plays with this session (after drift). */
  base: SliderValues;
  stateId: string | null;
  handsInState: number;
  /** Hands to stay in a timed state before leaving. */
  stateDuration: number | null;
  /** Hands in a row this bot folded preflop without putting money in voluntarily. */
  foldStreak: number;
}

const DRIFT = { low: 1, med: 0.5, high: 0 } as const;
const clamp = (v: number) => Math.max(1, Math.min(10, v));

/** The values a bot really plays with: your read plus hidden drift, scaled by how sure you are. */
export function driftSliders(p: Profile, rng: Rng): SliderValues {
  const v = sliderValues(p.sliders);
  if (!p.drift) return v;
  for (const k of SLIDER_KEYS) {
    const d = DRIFT[p.sliders[k].confidence];
    v[k] = Math.round(clamp(v[k] + (rng.next() * 2 - 1) * d) * 10) / 10;
  }
  return v;
}

export function newRuntime(p: Profile, rng: Rng): BotRuntime {
  const rt: BotRuntime = { profileId: p.id, base: driftSliders(p, rng), stateId: null, handsInState: 0, stateDuration: null, foldStreak: 0 };
  const init = p.initialState ?? p.states[0]?.id ?? null;
  if (init) enterState(rt, p, init, rng);
  return rt;
}

export function currentState(rt: BotRuntime, p: Profile): StateDef | undefined {
  return p.states.find((s) => s.id === rt.stateId);
}

/** Sliders after state modifiers. */
export function effectiveSliders(rt: BotRuntime, p: Profile): SliderValues {
  const out = { ...rt.base };
  const st = currentState(rt, p);
  if (st) for (const k of SLIDER_KEYS) out[k] = clamp(out[k] + (st.mods[k] ?? 0));
  return out;
}

function enterState(rt: BotRuntime, p: Profile, id: string, rng: Rng) {
  const st = p.states.find((s) => s.id === id);
  if (!st) return;
  rt.stateId = id;
  rt.handsInState = 0;
  rt.stateDuration = st.duration ? st.duration.min + rng.int(st.duration.max - st.duration.min + 1) : null;
}

export interface HandOutcome {
  /** Chips won or lost this hand, in big blinds. */
  netBB: number;
  /** Put money in voluntarily (not just blinds). */
  voluntary: boolean;
  badBeat: boolean;
}

function triggerFires(t: Trigger, o: HandOutcome, rt: BotRuntime): boolean {
  switch (t.kind) {
    case 'perHand': return true;
    case 'lostPot': return o.netBB <= -t.minBB;
    case 'wonPot': return o.netBB >= t.minBB;
    case 'badBeat': return o.badBeat;
    case 'foldStreak': return rt.foldStreak >= t.n;
    case 'heroChat': return false; // handled by onHeroChat
  }
}

/**
 * Update a bot after a hand. Tilt susceptibility scales the chance of tilt-type triggers
 * (losses and bad beats). Returns the new state id if the bot changed state.
 */
export function afterHand(rt: BotRuntime, p: Profile, o: HandOutcome, rng: Rng): string | null {
  rt.foldStreak = o.voluntary ? 0 : rt.foldStreak + 1;
  rt.handsInState++;
  const st = currentState(rt, p);
  if (!st) return null;
  if (st.duration && rt.stateDuration !== null && rt.handsInState >= rt.stateDuration) {
    enterState(rt, p, st.duration.then, rng);
    return rt.stateId;
  }
  for (const ex of st.exits) {
    if (!triggerFires(ex.on, o, rt)) continue;
    let prob = ex.p;
    if (ex.on.kind === 'lostPot' || ex.on.kind === 'badBeat') prob = Math.min(1, prob * (0.4 + rt.base.tilt / 8));
    if (rng.next() < prob) {
      enterState(rt, p, ex.to, rng);
      return rt.stateId;
    }
  }
  return null;
}

export function onHeroChat(rt: BotRuntime, p: Profile, chat: string, rng: Rng): string | null {
  const st = currentState(rt, p);
  if (!st) return null;
  for (const ex of st.exits) {
    if (ex.on.kind === 'heroChat' && ex.on.chat === chat && rng.next() < ex.p) {
      enterState(rt, p, ex.to, rng);
      return rt.stateId;
    }
  }
  return null;
}
