import type { Rng } from '../engine/rng';
import { makeProfile, newId, sliders } from './build';
import type { Archetype, Profile } from './types';

const NAMES = [
  'Dale', 'Rhonda', 'Gus', 'Trish', 'Lenny', 'Marcy', 'Vic', 'Doreen', 'Hank', 'Sheila', 'Ray', 'Tammy',
  'Carl', 'Bev', 'Earl', 'Wanda', 'Stu', 'Gail', 'Phil', 'Rosie', 'Duane', 'Lorna', 'Moe', 'Patsy',
];

const clamp = (v: number) => Math.max(1, Math.min(10, Math.round(v)));

/** Roll a fresh unknown player, skewed loose-passive. */
export function rollNeighbor(rng: Rng, usedNames: string[] = [], id: string = newId('nb')): Profile {
  const free = NAMES.filter((n) => !usedNames.includes(n));
  const name = (free.length ? free : NAMES)[rng.int((free.length ? free : NAMES).length)];
  // Average of two uniforms leans toward the middle; shift for the skew.
  const tri = () => (rng.next() + rng.next()) / 2;
  const roll = rng.next();
  let archetype: Archetype;
  let v: number[];
  if (roll < 0.5) {
    archetype = 'station';
    v = [6 + 4 * tri(), 1 + 3 * tri(), 1 + 4 * tri(), 6 + 4 * tri(), 1 + 3 * tri(), 3 + 4 * tri(), 3 + 5 * tri(), 2 + 6 * tri()];
  } else if (roll < 0.7) {
    archetype = 'rock';
    v = [1 + 3 * tri(), 2 + 3 * tri(), 3 + 4 * tri(), 2 + 4 * tri(), 1 + 3 * tri(), 2 + 4 * tri(), 5 + 4 * tri(), 1 + 3 * tri()];
  } else if (roll < 0.85) {
    archetype = 'maniac';
    v = [7 + 3 * tri(), 7 + 3 * tri(), 2 + 4 * tri(), 4 + 4 * tri(), 6 + 4 * tri(), 4 + 5 * tri(), 3 + 5 * tri(), 4 + 6 * tri()];
  } else {
    archetype = 'TAG';
    v = [3 + 3 * tri(), 5 + 3 * tri(), 5 + 4 * tri(), 3 + 3 * tri(), 3 + 4 * tri(), 2 + 4 * tri(), 6 + 4 * tri(), 1 + 3 * tri()];
  }
  return makeProfile({
    id,
    name,
    archetype: 'unknown',
    hiddenArchetype: archetype,
    neighbor: true,
    label: 'Random neighbor',
    drift: false,
    sliders: sliders(v.map(clamp), 'low'),
    banter: {
      wonPot: [{ text: 'Oh! Is that good? That\'s good, right?' }, { text: 'Beginner\'s luck.' }],
      lostBigPot: [{ text: 'Huh. I thought a flush beat that.' }],
      foldedToRaise: [{ text: 'Too rich for me.' }],
    },
  });
}
