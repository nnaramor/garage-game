import { makeProfile, sliders } from '../profiles/build';
import type { Profile } from '../profiles/types';

/** The special guest who joins once you're a million up. Fictional, loose, and there for the 7-2. */
export function guestProfile(): Profile {
  return makeProfile({
    id: 'guest_special',
    name: 'Destiny',
    gender: 'f',
    chattiness: 0.7,
    archetype: 'maniac',
    label: 'Just showed up one night',
    drift: false,
    sliders: sliders([9, 7, 3, 6, 8, 4, 6, 9], 'med'),
    banter: {
      wonPot: [{ text: 'Oh, is that how this works?' }, { text: "Beginner's luck, boys." }],
      lostBigPot: [{ text: 'Well, that was rude.' }],
      sevenDeuceWin: [{ text: 'Seven-deuce! Everybody pay up.' }],
      otherSevenDeuce: [{ text: "I don't know what that is, but here's your dollar." }],
      needleHero: [{ text: 'Big spender. Prove it.' }],
      reactCompliment: [{ text: "Flattery won't get you a free card." }],
      reactNeedle: [{ text: 'Cute. Bet.' }],
      foldedToRaise: [{ text: 'Fine. This time.' }],
    },
  });
}
