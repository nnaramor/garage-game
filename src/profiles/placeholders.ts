import { makeProfile, sliders } from './build';
import type { Profile } from './types';

/**
 * Generic players the app ships with. Each one shows off a different piece of the bot model,
 * so the app is useful before a table pack is imported. Real players live only in an imported pack.
 */
export function placeholderProfiles(): Profile[] {
  return [
    makeProfile({
      id: 'ph_alex', name: 'Alex', archetype: 'rock', label: 'Only plays the good stuff',
      sliders: sliders([2, 4, 5, 3, 2, 3, 7, 2]),
      banter: {
        wonPot: [{ text: 'Told you I had it.' }],
        foldedToRaise: [{ text: 'Not with this. Next.' }],
      },
    }),
    makeProfile({
      id: 'ph_sam', name: 'Sam', archetype: 'TAG', label: 'Solid and hard to read',
      sliders: sliders([5, 7, 8, 4, 6, 2, 8, 2]),
      adapts: { enabled: true },
      banter: { wonPot: [{ text: 'Nice hand.' }] },
    }),
    makeProfile({
      id: 'ph_jordan', name: 'Jordan', archetype: 'station', label: 'Calls everything',
      sliders: sliders([8, 2, 2, 9, 2, 4, 5, 4]),
      banter: {
        wonPot: [{ text: 'See? Had to see it.' }],
        lostBigPot: [{ text: 'I knew you had it. Had to call though.' }],
      },
    }),
    makeProfile({
      id: 'ph_casey', name: 'Casey', archetype: 'maniac', label: 'Raises first, thinks later',
      sliders: sliders([9, 9, 4, 6, 8, 5, 6, 8]),
      banter: { wonPot: [{ text: 'Ship it!' }], sevenDeuceWin: [{ text: 'SEVEN. DEUCE. Pay up, everybody.' }] },
    }),
    makeProfile({
      id: 'ph_riley', name: 'Riley', archetype: 'rock', label: 'Naps, then wakes up swinging',
      sliders: sliders([4, 4, 4, 4, 3, 3, 5, 5]),
      initialState: 'asleep',
      states: [
        {
          id: 'asleep', name: 'Asleep', tell: 'dozing',
          mods: { loose: -1.5, aggro: -2, attention: -3 },
          exits: [{ to: 'awake', on: { kind: 'perHand' }, p: 0.08 }],
        },
        {
          id: 'awake', name: 'Awake-Aggressive', tell: 'none',
          mods: { loose: 3, aggro: 5, bluff: 3, attention: 3 },
          duration: { min: 2, max: 3, then: 'asleep' },
          exits: [],
        },
      ],
      banter: {
        stateEnter: [
          { text: '*yawns*', state: 'asleep' },
          { text: 'Wait, is it on me? Raise.', state: 'awake' },
        ],
      },
    }),
    makeProfile({
      id: 'ph_morgan', name: 'Morgan', archetype: 'rock', label: 'Tight until a bad beat',
      sliders: sliders([3, 5, 6, 4, 3, 8, 7, 2]),
      initialState: 'calm',
      states: [
        { id: 'calm', name: 'Calm', mods: {}, exits: [
          { to: 'tilted', on: { kind: 'badBeat' }, p: 0.8 },
          { to: 'tilted', on: { kind: 'lostPot', minBB: 30 }, p: 0.6 },
        ] },
        {
          id: 'tilted', name: 'Tilted', mods: { loose: 3, aggro: 3, bluff: 2, skill: -2 },
          duration: { min: 5, max: 12, then: 'calm' }, exits: [],
        },
      ],
      banter: {
        lostBigPot: [{ text: 'Every. Single. Time.' }],
        stateEnter: [{ text: "Fine. Let's gamble.", state: 'tilted' }],
      },
    }),
    makeProfile({
      id: 'ph_taylor', name: 'Taylor', archetype: 'TAG', label: 'Good when not on the phone',
      sliders: sliders([4, 6, 7, 4, 4, 3, 7, 2]),
      adapts: { enabled: true, requiresState: 'focused' },
      initialState: 'focused',
      states: [
        { id: 'focused', name: 'Focused', tell: 'none', mods: {}, exits: [{ to: 'bored', on: { kind: 'foldStreak', n: 6 }, p: 0.5 }] },
        {
          id: 'bored', name: 'Bored', tell: 'phone', mods: { attention: -5, loose: -1, aggro: -3 },
          duration: { min: 4, max: 10, then: 'focused' }, exits: [],
        },
      ],
      banter: { stateEnter: [{ text: 'Hang on, my move.', state: 'bored' }] },
    }),
    makeProfile({
      id: 'ph_jamie', name: 'Jamie', archetype: 'rock', label: 'Few hands, played big',
      sliders: sliders([2, 7, 4, 9, 2, 3, 6, 3]),
      quirks: [
        { id: 'q1', label: 'Never folds AA or KK', when: [{ kind: 'hand', range: 'AA,KK' }], then: { kind: 'neverFold' } },
        { id: 'q2', label: 'Bets big every street with AA or KK', when: [{ kind: 'hand', range: 'AA,KK' }], then: { kind: 'betEveryStreet', potFraction: 1 } },
      ],
    }),
  ];
}
