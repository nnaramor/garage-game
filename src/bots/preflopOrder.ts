import { CLASS_COMBOS, classLabel } from '../equity/combos';
import { HAND_ORDER } from './handOrder';

/** Equity vs two random hands for each of the 169 grid classes. */
const STD_SCORE = new Float64Array(169);
const labelToClass = new Map<string, number>();
for (let c = 0; c < 169; c++) labelToClass.set(classLabel(c), c);
for (const [label, eq] of HAND_ORDER) STD_SCORE[labelToClass.get(label)!] = eq;

const RANKS = '23456789TJQKA';
/** How an amateur rates hands: loves any ace, faces and suited cards; underrates small pairs and connectors. */
function amateurScore(c: number): number {
  const label = classLabel(c);
  const hi = RANKS.indexOf(label[0]);
  const lo = RANKS.indexOf(label[1]);
  const suited = label.endsWith('s');
  let s = STD_SCORE[c];
  if (hi === 12) s += 0.045;
  if (hi === 11) s += 0.015;
  if (lo >= 9) s += 0.03;
  if (suited) s += 0.02;
  if (hi === lo && hi <= 4) s -= 0.04;
  if (hi !== lo && hi <= 7 && hi - lo <= 2) s -= 0.02;
  return s;
}

const cache = new Map<number, Float64Array>();

/**
 * For a skill level, the strength percentile of each class: 0 = best hand, 1 = worst.
 * "Play the top 20%" means play every class with percentile below 0.20.
 */
export function percentiles(skill: number): Float64Array {
  const key = Math.round(skill * 2) / 2;
  const hit = cache.get(key);
  if (hit) return hit;
  const w = (key - 1) / 9;
  const scores = Array.from({ length: 169 }, (_, c) => ({ c, s: w * STD_SCORE[c] + (1 - w) * amateurScore(c) }));
  scores.sort((a, b) => b.s - a.s);
  const out = new Float64Array(169);
  let cum = 0;
  for (const { c } of scores) {
    out[c] = cum / 1326; // fraction of combos strictly better
    cum += CLASS_COMBOS[c].length;
  }
  cache.set(key, out);
  return out;
}
