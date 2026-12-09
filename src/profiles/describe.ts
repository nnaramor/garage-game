import { makeProfile, newId, sliders as mkSliders } from './build';
import { pro, type Gender } from './pronouns';
import type { Archetype, BanterEvent, Confidence, Profile, Quirk, SliderKey, StateDef } from './types';
import { SLIDER_KEYS } from './types';

/**
 * "Tell me about your group": plain questions about each player, turned into a player sheet.
 * Every question has a "Not sure" answer, which leaves the middle value with low confidence
 * (the bot drifts more from an unsure read). Answers are deliberately coarse: the editor is there for fine-tuning.
 */

export interface Choice {
  label: string;
  value: number;
}

export interface Question {
  id: SliderKey | 'chattiness' | 'straddle';
  /** Uses {name}, {he}, {his}: filled in for the player. */
  text: string;
  choices: Choice[];
  /** Used for "Not sure". */
  middle: number;
}

export const QUESTIONS: Question[] = [
  {
    id: 'loose', text: 'How many hands does {name} play?', middle: 5,
    choices: [{ label: 'Hardly any: waits for good cards', value: 2 }, { label: 'Fewer than most', value: 4 }, { label: 'About average', value: 5 }, { label: 'A lot', value: 7 }, { label: 'Nearly every hand', value: 9 }],
  },
  {
    id: 'aggro', text: 'When {he} plays a hand, does {he} bet and raise, or check and call?', middle: 5,
    choices: [{ label: 'Checks and calls', value: 2 }, { label: 'A mix', value: 5 }, { label: 'Bets and raises a lot', value: 8 }, { label: 'Raises almost everything', value: 10 }],
  },
  {
    id: 'sticky', text: 'Once {he}\'s in a pot, can {he} let it go?', middle: 5,
    choices: [{ label: 'Folds easily', value: 2 }, { label: 'Like most people', value: 5 }, { label: 'Hard to shake', value: 8 }, { label: 'Calls down with anything', value: 10 }],
  },
  {
    id: 'bluff', text: 'Does {he} bluff?', middle: 4,
    choices: [{ label: 'Almost never', value: 1 }, { label: 'Now and then', value: 4 }, { label: 'Often', value: 7 }, { label: 'All the time', value: 9 }],
  },
  {
    id: 'skill', text: 'How good is {he}?', middle: 5,
    choices: [{ label: 'Still learning', value: 2 }, { label: 'Casual', value: 4 }, { label: 'Solid', value: 6 }, { label: 'Best at the table', value: 9 }],
  },
  {
    id: 'tilt', text: 'After a bad beat or a big loss?', middle: 4,
    choices: [{ label: 'Shrugs it off', value: 2 }, { label: 'Loosens up a little', value: 5 }, { label: 'Goes on tilt', value: 8 }],
  },
  {
    id: 'attention', text: 'Does {he} follow the action?', middle: 6,
    choices: [{ label: 'Watches everything', value: 9 }, { label: 'Mostly', value: 6 }, { label: 'On the phone, misses things', value: 3 }],
  },
  {
    id: 'swagger', text: 'A show-off? Plays 7-2 for the bounty, plays hands without looking?', middle: 3,
    choices: [{ label: 'Never', value: 1 }, { label: 'Now and then', value: 4 }, { label: 'Every chance {he} gets', value: 9 }],
  },
  {
    id: 'chattiness', text: 'How much does {he} talk?', middle: 4,
    choices: [{ label: 'Barely says a word', value: 1 }, { label: 'Some', value: 4 }, { label: 'Never stops', value: 9 }],
  },
  {
    id: 'straddle', text: 'Does {he} straddle (put in a double blind before the cards come)?', middle: 2,
    choices: [{ label: 'Never', value: 0 }, { label: 'Sometimes', value: 3 }, { label: 'Whenever {he} can', value: 8 }],
  },
];

/** Specific habits. They start private: a habit like this is usually your edge (see SHARING_GUIDE). */
export const HABITS: { id: string; label: string; quirk: () => Quirk }[] = [
  { id: 'aces', label: 'Never folds aces or kings', quirk: () => ({ id: newId('q'), label: 'Never folds AA, KK', when: [{ kind: 'hand', range: 'AA,KK' }], then: { kind: 'neverFold' } }) },
  { id: 'bigpair', label: 'Always raises with a big pair', quirk: () => ({ id: newId('q'), label: 'Always raises with QQ+, AK', when: [{ kind: 'hand', range: 'QQ+,AKs,AKo' }], then: { kind: 'alwaysRaise', potFraction: 1 } }) },
  { id: 'monster', label: 'Only raises after the flop with a monster', quirk: () => ({ id: newId('q'), label: 'Only raises after the flop with a monster', when: [{ kind: 'facing', facing: 'bet' }], then: { kind: 'onlyRaiseWith', buckets: ['nuts'] } }) },
  { id: 'pushes', label: 'Bets big every street with a strong hand', quirk: () => ({ id: newId('q'), label: 'Bets pot every street with a strong hand', when: [{ kind: 'bucket', buckets: ['nuts', 'strong'] }], then: { kind: 'betEveryStreet', potFraction: 1 } }) },
];

/** Things they say, by when. Each is optional. */
export const SAYINGS: { event: BanterEvent; prompt: string }[] = [
  { event: 'wonPot', prompt: 'When {he} wins a pot' },
  { event: 'lostBigPot', prompt: 'When {he} loses a big one' },
  { event: 'idle', prompt: 'Something {he} always says' },
];

export interface PlayerAnswers {
  name: string;
  gender: Gender;
  label?: string;
  /** Question id → chosen value, or null for "Not sure". Unanswered counts as not sure. */
  answers: Partial<Record<Question['id'], number | null>>;
  habits: string[];
  /** Event → line. */
  sayings: Partial<Record<BanterEvent, string>>;
}

/** Rough type from the numbers, for the label on the player list. */
export function archetypeOf(v: Record<SliderKey, number>): Archetype {
  if (v.loose >= 7 && v.aggro >= 7) return 'maniac';
  if (v.aggro <= 4 && (v.sticky >= 7 || v.loose >= 6)) return 'station';
  if (v.loose <= 4 && v.aggro <= 6) return 'rock';
  if (v.aggro >= 6 && v.loose <= 6) return 'TAG';
  if (v.sticky >= 8) return 'station';
  return 'unknown';
}

/** A tilt mood for players who go on tilt: bigger losses set it off, it wears off after a while. Shared: the table sees tilt. */
function tiltMoods(): { states: StateDef[]; initialState: string } {
  return {
    initialState: 'normal',
    states: [
      { id: 'normal', name: 'Normal', mods: {}, exits: [{ to: 'tilt', on: { kind: 'badBeat' }, p: 0.7 }, { to: 'tilt', on: { kind: 'lostPot', minBB: 40 }, p: 0.5 }] },
      { id: 'tilt', name: 'On tilt', mods: { loose: 3, aggro: 2, bluff: 2, skill: -2 }, exits: [], duration: { min: 6, max: 15, then: 'normal' } },
    ],
  };
}

/** Build a player sheet from the answers. */
export function profileFromAnswers(a: PlayerAnswers, id = newId('p')): Profile {
  const name = a.name.trim() || 'New player';
  const pick = (q: Question): { value: number; confidence: Confidence } => {
    const v = a.answers[q.id];
    return typeof v === 'number' ? { value: v, confidence: 'med' } : { value: q.middle, confidence: 'low' };
  };
  const byId = Object.fromEntries(QUESTIONS.map((q) => [q.id, pick(q)]));
  const sl = mkSliders(SLIDER_KEYS.map((k) => byId[k].value), SLIDER_KEYS.map((k) => byId[k].confidence));
  const values = Object.fromEntries(SLIDER_KEYS.map((k) => [k, sl[k].value])) as Record<SliderKey, number>;

  const banter: Profile['banter'] = {};
  for (const s of SAYINGS) {
    const t = a.sayings[s.event]?.trim();
    if (t) banter[s.event] = [{ text: t }];
  }
  const quirks = HABITS.filter((h) => a.habits.includes(h.id)).map((h) => ({ ...h.quirk(), private: true }));
  const moods = values.tilt >= 8 ? tiltMoods() : null;

  return makeProfile({
    id, name, gender: a.gender,
    label: a.label?.trim() || undefined,
    archetype: archetypeOf(values),
    sliders: sl,
    chattiness: byId.chattiness.value / 10,
    straddle: typeof a.answers.straddle === 'number' ? a.answers.straddle : undefined,
    quirks,
    banter,
    // Good players notice your habits.
    adapts: { enabled: values.skill >= 6 },
    ...(moods ?? {}),
  });
}

/** Fill {name}, {he}, {his} into a question for this player. */
export function ask(text: string, name: string, gender: Gender): string {
  const P = pro(gender);
  return text.replace(/\{name\}/g, name || 'this player').replace(/\{he\}/g, P.he).replace(/\{his\}/g, P.his);
}
