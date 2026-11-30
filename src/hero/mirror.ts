import { makeProfile, sliders } from '../profiles/build';
import type { Profile } from '../profiles/types';
import type { HeroNumbers } from './stats';

export const MIRROR_ID = 'mirror_you';

const scale = (x: number, lo: number, hi: number) => Math.round(Math.max(1, Math.min(10, 1 + (9 * (x - lo)) / (hi - lo))));

/**
 * A bot that plays like you, from your measured numbers: how many hands you play, how aggressive you are,
 * how often you chase, how often you bluff missed draws. Play against it to see what the good players see.
 */
export function mirrorProfile(n: HeroNumbers): Profile {
  const enough = (k: number, min: number) => k >= min;
  const loose = enough(n.hands, 20) ? scale(n.vpip, 0.08, 0.6) : 5;
  const aggro = enough(n.postflopActions, 20) ? scale(n.aggression, 0.1, 0.7) : 5;
  const sticky = enough(n.drawSpots, 5) ? scale(n.drawChase, 0, 1) : 5;
  const bluff = enough(n.missedDrawSpots, 3) ? scale(n.missedDrawBet, 0, 0.6) : 4;
  return makeProfile({
    id: MIRROR_ID,
    name: 'Mirror',
    initials: 'ME',
    archetype: loose >= 6 ? (aggro >= 6 ? 'maniac' : 'station') : aggro >= 6 ? 'TAG' : 'rock',
    label: 'Plays like you',
    drift: false,
    sliders: sliders([loose, aggro, 6, sticky, bluff, 3, 8, 3], 'high'),
    banter: {
      wonPot: [{ text: 'Looks familiar?' }],
      needleHero: [{ text: "I know exactly what you're doing." }],
      reactNeedle: [{ text: "You'd say that." }],
    },
  });
}
