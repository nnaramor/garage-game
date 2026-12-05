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
  /** Tourney nights: which season and night (0-based), how far it got, and who went out when (first out first). */
  season?: { seasonId: string; night: number; final?: boolean; endedLevel: number; bustOrder: string[]; winner: string | null; standing?: string[] };
  /** A casino event: your table's session, with how the whole event went. Chips, not dollars; the payout is the money. */
  casino?: { event: string; name: string; field: number; entry: number; place: number; payout: number; top: { name: string; place: number; payout: number; you: boolean }[] };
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
  /** Blinds for this hand. Missing on older records, which were all $1/$2. */
  sb?: number;
  bb?: number;
  /** Played as part of a freezeout (bots play short stacks differently). */
  tournament?: boolean;
  /** Tournament chips, not dollars (casino events): left out of money totals. */
  chips?: boolean;
  /** Instant-feedback verdicts on your actions, with the alternatives judged (for the bad-spots drill). */
  feedback?: import('../coach/instant').StoredFeedback[];
  /** Played in peek mode (you looked at your cards at least once). */
  peekMode?: boolean;
  /** Peek mode: each time you looked at your cards after the flop, and who saw it. */
  peeks?: import('../bots/peek').PeekEvent[];
  /** Straddles posted (0–2). Missing on older records, which had none. */
  straddles?: number;
  /** You said you hadn't looked, and how each player took it. */
  noLook?: import('../bots/peek').NoLookClaim;
  /** Bots that played this hand blind. */
  blindBots?: string[];
  /** Bots that looked at their cards again as a street came. */
  botPeeks?: import('../bots/peek').BotPeek[];
  /** Bots that had you down as a draw-chaser during this hand (so its ranges can be read back exactly). */
  drawReads?: string[];
}

export const ENGINE_VERSION = 1;
