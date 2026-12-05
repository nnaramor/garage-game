import type { Card } from '../engine/cards';
import { evaluate, categoryOf, Cat } from '../engine/evaluator';
import { suitOf } from '../engine/cards';
import { rankOf } from '../engine/cards';
import type { Profile, SliderValues, StreetName } from '../profiles/types';
import { boardTexture } from './buckets';

/**
 * Peeking: with peek mode on you only see your cards while you hold them up, and the table can see you do it.
 * A look right after a scary card (a third card of a suit, a card that makes a straight possible, a pair on
 * the board) is the classic tell. What it means depends on who's reading: a beginner thinks you're checking
 * that you made it; a sharp player thinks you'd remember being suited, so you probably didn't.
 */

/** What just came that might make you look again. */
export type Scare = 'flush' | 'straight' | 'pair';
/** What a bot takes a scare-card peek to mean: you have it, or you don't. */
export type PeekRead = 'has' | 'lacks';

export interface PeekEvent {
  street: StreetName;
  /** `hand.events.length` when you peeked: the actions from this index on came after it. */
  at: number;
  /** Cards on the board when you peeked. */
  boardLen: number;
  scare: Scare | null;
  /** The bots that saw it, and what they took it to mean (null: noticed, but it told them nothing). */
  seen: { id: string; read: PeekRead | null }[];
}

/** Did the latest street bring a scary card? Compares the board with the board before this street. */
export function scareOf(board: Card[]): Scare | null {
  if (board.length < 3) return null;
  const now = boardTexture(board);
  const before = board.length === 3 ? null : boardTexture(board.slice(0, -1));
  if (now.maxSuit >= 3 && (!before || before.maxSuit < 3)) return 'flush';
  if (now.paired && (!before || !before.paired)) return 'pair';
  if (now.straighty && (!before || !before.straighty)) return 'straight';
  return null;
}

/** Did you hold the hand the scary card was about, when you peeked? */
export function hadIt(hole: Card[], board: Card[], scare: Scare): boolean {
  if (scare === 'flush') {
    const counts = [0, 0, 0, 0];
    for (const c of board) counts[suitOf(c)]++;
    const s = counts.indexOf(Math.max(...counts));
    return hole.filter((c) => suitOf(c) === s).length + counts[s] >= 5;
  }
  const cat = categoryOf(evaluate([...hole, ...board]));
  return scare === 'straight' ? cat >= Cat.Straight : cat >= Cat.Trips;
}

/** Chance one bot catches one peek: attention 1 → about 1 in 10, 5 → about 1 in 3, 10 → about 2 in 3. */
export const noticeChance = (attention: number) => Math.max(0, Math.min(0.9, 0.03 + 0.065 * attention));

/**
 * Where a bot starts on what a scare-card peek means, from -1 (you don't have it) to +1 (you do).
 * Beginners believe the peek; sharp players believe the opposite; the middle ignores it.
 */
export const peekPrior = (skill: number) => Math.max(-0.8, Math.min(0.8, ((5.5 - skill) / 4.5) * 0.8));

export function readFromBelief(b: number): PeekRead | null {
  return b >= 0.25 ? 'has' : b <= -0.25 ? 'lacks' : null;
}

/** Can this bot learn from seeing your cards after a peek? Beginners never revise. */
export const learnsPeeks = (skill: number, attention: number) => skill >= 5 && attention >= 4;

/** Move a belief toward what the showdown showed. */
export const learnPeek = (belief: number, had: boolean) => belief + 0.5 * ((had ? 1 : -1) - belief);

/** What this bot believes about you before the action at `eventIndex`: its latest read from a peek it saw. */
export function peekReadAt(peeks: PeekEvent[] | undefined, id: string, eventIndex: number): PeekRead | undefined {
  let read: PeekRead | undefined;
  for (const p of peeks ?? []) {
    if (p.at > eventIndex) break;
    const s = p.seen.find((x) => x.id === id);
    if (s?.read) read = s.read;
  }
  return read;
}

// ───────────────────────── Bots that peek ─────────────────────────
//
// The other direction: a forgetful player looks at their own cards again when a card comes, and mostly when it
// might have helped them (one of the suit, the rank that paired, a card in the straight). So a second look says
// "I've got a piece of that". Purely a tell: it never changes how the bot plays, and it's rolled from its own seed.

/** A bot looked at its cards again. */
export interface BotPeek {
  playerId: string;
  street: StreetName;
  /** `hand.events.length` when it looked (right after the street was dealt). */
  at: number;
  boardLen: number;
}

/** How well a player remembers their cards, 1–10: the profile's own value, or from attention and skill. */
export function memoryOf(p: Profile, v: SliderValues): number {
  if (p.memory !== undefined) return Math.max(1, Math.min(10, p.memory));
  return Math.max(1, Math.min(10, Math.round(2 + 0.4 * v.attention + 0.4 * v.skill)));
}

/** How the newest card relates to this hand: it might have helped ('piece'), it's scary but not for them, or calm. */
export type Relation = 'piece' | 'scaryMiss' | 'calm';

/** Ranks with the ace also low, for straight windows. */
const lowAce = (rs: number[]) => (rs.includes(12) ? [...rs, -1] : rs);

export function relationOf(hole: Card[], board: Card[]): Relation {
  const scare = scareOf(board);
  if (!scare) return 'calm';
  if (scare === 'flush') {
    const counts = [0, 0, 0, 0];
    for (const c of board) counts[suitOf(c)]++;
    const s = counts.indexOf(Math.max(...counts));
    return hole.some((c) => suitOf(c) === s) ? 'piece' : 'scaryMiss';
  }
  if (scare === 'pair') {
    const br = board.map(rankOf);
    const paired = br.filter((r, i) => br.indexOf(r) !== i);
    const hr = hole.map(rankOf);
    return hr[0] === hr[1] || hr.some((r) => paired.includes(r)) ? 'piece' : 'scaryMiss';
  }
  // Straight: a hole card inside a five-rank window that already holds three board cards.
  const br = lowAce(board.map(rankOf));
  const hr = lowAce(hole.map(rankOf));
  for (let lo = -1; lo <= 8; lo++) {
    const inWin = (r: number) => r >= lo && r <= lo + 4;
    if (new Set(br.filter(inWin)).size >= 3 && hr.some(inWin)) return 'piece';
  }
  return 'scaryMiss';
}

/** Chance a bot looks again as a street comes: memory 10 never; memory 3 about 3 in 5 when the card might help. */
export function botPeekChance(memory: number, rel: Relation): number {
  const base = 0.85 * Math.pow((10 - memory) / 9, 1.3);
  return rel === 'piece' ? base : rel === 'scaryMiss' ? base * 0.12 : base * 0.06;
}

// ───────────────────────── "Haven't even looked" ─────────────────────────

/** One bot's take on your claim that you haven't looked: caught you looking, or how much it believes you (0–1). */
export interface NoLookVerdict { id: string; caught: boolean; credence: number }
export interface NoLookClaim {
  /** `hand.events.length` when you said it. */
  at: number;
  /** Was it true? */
  honest: boolean;
  verdicts: NoLookVerdict[];
}

/** How much a bot that didn't see you look believes the claim: beginners about 90%, sharp players about 25%. */
export const noLookCredence = (skill: number) => Math.max(0.25, Math.min(0.9, 0.25 + 0.65 * (10 - skill) / 9));

/** A bot's belief in your claim before the action at `eventIndex` (for reading ranges back from a record). */
export function noLookAt(claim: NoLookClaim | undefined, id: string, eventIndex: number): number | undefined {
  if (!claim || claim.at > eventIndex) return undefined;
  const v = claim.verdicts.find((x) => x.id === id);
  return v && !v.caught ? v.credence : undefined;
}
