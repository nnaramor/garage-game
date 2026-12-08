/** Profiles are data, not code: everything a bot does comes from this sheet. */

export const SLIDER_KEYS = ['loose', 'aggro', 'skill', 'sticky', 'bluff', 'tilt', 'attention', 'swagger'] as const;
export type SliderKey = (typeof SLIDER_KEYS)[number];

export const SLIDER_LABELS: Record<SliderKey, string> = {
  loose: 'Looseness',
  aggro: 'Aggression',
  skill: 'Skill',
  sticky: 'Stickiness',
  bluff: 'Bluffing',
  tilt: 'Tilt',
  attention: 'Attention',
  swagger: '7-2 swagger',
};

export const SLIDER_HELP: Record<SliderKey, string> = {
  loose: 'How many starting hands they play',
  aggro: 'How often they bet and raise instead of checking and calling',
  skill: 'How well their bet sizes and hand choices fit the spot',
  sticky: 'How rarely they fold once they are in a pot',
  bluff: 'How often they bet with nothing',
  tilt: 'How much a bad beat or big loss loosens them up',
  attention: 'How often they are actually paying attention',
  swagger: 'How often they play 7-2, and how hard they bluff with it',
};

export type Confidence = 'low' | 'med' | 'high';
export interface Slider {
  /** 1–10 */
  value: number;
  confidence: Confidence;
  /** What the group copy says, when your own read is sharper (see src/profiles/share.ts). Unset: the group sees `value`. */
  shared?: number;
}
export type Sliders = Record<SliderKey, Slider>;
/** Plain numbers, after state modifiers and drift are applied. */
export type SliderValues = Record<SliderKey, number>;

export type Archetype = 'rock' | 'TAG' | 'station' | 'maniac' | 'unknown';
export const ARCHETYPE_LABELS: Record<Archetype, string> = {
  rock: 'Rock',
  TAG: 'TAG',
  station: 'Calling station',
  maniac: 'Maniac',
  unknown: 'Unknown',
};

export type Bucket = 'nuts' | 'strong' | 'medium' | 'weakMade' | 'strongDraw' | 'weakDraw' | 'air';
export const BUCKETS: Bucket[] = ['nuts', 'strong', 'medium', 'weakMade', 'strongDraw', 'weakDraw', 'air'];

export type StreetName = 'preflop' | 'flop' | 'turn' | 'river';

/** Game events that can move a bot between states. Checked after each hand unless noted. */
export type Trigger =
  | { kind: 'perHand' } // pure chance each hand
  | { kind: 'lostPot'; minBB: number }
  | { kind: 'wonPot'; minBB: number }
  | { kind: 'badBeat' } // lost at showdown after being a big favourite on the turn
  | { kind: 'foldStreak'; n: number }
  | { kind: 'heroChat'; chat: 'needle' | 'compliment' | 'groan' | 'brag' | 'noLook' };

export interface StateDef {
  id: string;
  name: string;
  /** Slider deltas while in this state. */
  mods: Partial<SliderValues>;
  /** If set, the bot leaves after a random number of hands in [min, max]. */
  duration?: { min: number; max: number; then: string };
  exits: { to: string; on: Trigger; p: number }[];
  /** A physical tell you'd see across the table (shown in Blind mode). */
  tell?: 'dozing' | 'phone' | 'none';
  /** Yours only: left out when you share the group. */
  private?: boolean;
}

export type QuirkCond =
  | { kind: 'hand'; range: string } // range notation, e.g. "AA,KK"
  | { kind: 'street'; street: StreetName }
  | { kind: 'bucket'; buckets: Bucket[] }
  | { kind: 'facing'; facing: 'none' | 'bet' };

export type QuirkAction =
  | { kind: 'neverFold' }
  | { kind: 'betEveryStreet'; potFraction: number }
  | { kind: 'onlyRaiseWith'; buckets: Bucket[] }
  | { kind: 'alwaysRaise'; potFraction: number };

export interface Quirk {
  id: string;
  label: string;
  when: QuirkCond[];
  then: QuirkAction;
  /** Yours only: left out when you share the group. */
  private?: boolean;
}

export type BanterEvent =
  | 'wonPot' | 'lostBigPot' | 'foldedToRaise' | 'sevenDeuceWin' | 'otherSevenDeuce'
  | 'stateEnter' | 'beingBluffed' | 'needleHero' | 'reactNeedle' | 'reactCompliment' | 'reactGroan' | 'reactBrag'
  | 'correctTerm' | 'idle'
  /** Said while betting; tag lines with buckets to make them leak hand strength. */
  | 'betting'
  /** Someone else won a pot. */
  | 'otherWon'
  /** You paid this player's 7-2 bounty and grumbled about it. */
  | 'collectBounty'
  /** You won a big pot. */
  | 'heroWon'
  /** Someone else went all-in (said by players not in the pot). */
  | 'allInReact'
  /** A new flop, turn or river (said by players not in the hand). */
  | 'boardReact'
  /** Answering someone else's table chatter. */
  | 'chatReply'
  /** Sitting down: the first hand of the session. */
  | 'entrance'
  /** Caught you looking at your cards again after a scary card (peek mode). */
  | 'heroPeek'
  /** Announcing a hand played blind, without looking. */
  | 'playBlind'
  /** Won a pot playing blind. */
  | 'blindWin'
  /** You said you haven't looked, and they saw you look. */
  | 'callOutLook'
  /** Reacting to someone playing (or winning) without looking. */
  | 'noLookReact';

export interface BanterLine {
  text: string;
  /** Only said in this state (by state id). */
  state?: string;
  /** Only said when the bot's hand is in these buckets (a low-skill leak). */
  buckets?: Bucket[];
  /** Yours only: left out when you share the group. */
  private?: boolean;
}

export interface Profile {
  id: string;
  name: string;
  /** For he/she in coaching and on screens. Unset reads as he. */
  gender?: import('./pronouns').Gender;
  /** How much this player talks, 0–1. Unset is 0.4. */
  chattiness?: number;
  /**
   * How well this player remembers their cards, 1–10. Forgetful players look again when a card comes that might
   * have helped them, which is a tell. Unset: worked out from attention and skill.
   */
  memory?: number;
  /**
   * How keen this player is to straddle, 0–10: 0 never, 10 nearly every time the seat comes round (90%).
   * A double straddle is about 0.6× as likely. Unset: worked out from aggro, swagger and looseness.
   */
  straddle?: number;
  /** Short initials for the avatar. */
  initials: string;
  retired: boolean;
  sliders: Sliders;
  archetype: Archetype;
  label?: string;
  quirks: Quirk[];
  states: StateDef[];
  initialState?: string;
  banter: Partial<Record<BanterEvent, BanterLine[]>>;
  adapts: { enabled: boolean; requiresState?: string };
  notes: { date: string; text: string }[];
  /** Real values may drift from these reads each session (see PLAN.md). */
  drift: boolean;
  /** The special guest's line set version (app-owned lines get refreshed when it's behind). */
  guestVersion?: number;
  /** A generated random neighbor. Its real archetype stays hidden until the session report. */
  neighbor?: boolean;
  hiddenArchetype?: Archetype;
  createdAt: string;
  updatedAt: string;
}

/** A group's house rules: the game it plays. Travels in a table pack so everyone sets up the same game. */
export interface HouseRules {
  /** Cash-game rules: blinds, buy-in, rebuys, rising blinds, 7-2 bounty. */
  rules: import('../engine/session').SessionRules;
  tableStyle?: 'garage' | 'cardroom';
}

export interface TablePack {
  kind: 'garage-game/table-pack';
  /** 1: players only. 2: adds `house`. */
  version: 1 | 2;
  name: string;
  house?: HouseRules;
  profiles: Profile[];
}
