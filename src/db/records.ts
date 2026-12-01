import type { Card } from '../engine/cards';
import type { HandEvent, HandResult } from '../engine/hand';
import type { SessionRules } from '../engine/session';
import type { SliderValues } from '../profiles/types';

export type InfoMode = 'blind' | 'readcheck' | 'open';

export interface SessionRecord {
  id: string;
  startedAt: string;
  endedAt?: string;
  seed: number;
  mode: InfoMode;
  rules: SessionRules;
  /** Seat → player id ("hero" for you). */
  seats: (string | null)[];
  /** The values each bot really played with this session (after drift). */
  realSliders: Record<string, SliderValues>;
  /** Snapshots of neighbor profiles generated for this session. */
  neighbors: Record<string, { name: string; archetype: string }>;
  hands: number;
  /** Final net per player id. */
  net: Record<string, number>;
  rebuys: Record<string, number>;
  sevenDeuceWins: Record<string, number>;
  /** Calls and folds after the flop, checked against ranges, stored for trends. */
  decisions?: { graded: number; right: number; cost: number; badCalls?: number; badFolds?: number };
}

export interface HandRecord {
  id: string;
  sessionId: string;
  handNo: number;
  startedAt: string;
  engineVersion: number;
  deckSeed: number;
  botSeed: number;
  button: number;
  /** Players in hand order (left of the button first); index matches events. */
  players: { playerId: string; seat: number; startStack: number; hole: Card[]; position: string }[];
  board: Card[];
  events: HandEvent[];
  result: HandResult;
  heroIdx: number;
  /** Each bot's state when the hand was dealt. */
  botStates: Record<string, string>;
  /** Instant-feedback verdicts on your actions, with the alternatives judged (for the bad-spots drill). */
  feedback?: import('../coach/instant').StoredFeedback[];
}

export const ENGINE_VERSION = 1;
