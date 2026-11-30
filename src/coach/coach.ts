import type { Profile, SliderValues } from '../profiles/types';
import { pro, type Pronouns } from '../profiles/pronouns';
import { describeOuts, outsMath, type CheckpointTruth, type Grade, type Verdict } from '../training/checkpoint';
import type { Skill } from '../training/skills';

export interface CoachInput {
  t: CheckpointTruth;
  asked: Skill[];
  grades: Grade[];
  verdict: Verdict | null;
  profile: Profile;
  stateName: string | null;
  stateMods: Partial<SliderValues>;
  /** Full worked explanation or just the numbers, per skill. */
  depth: Partial<Record<Skill, 'full' | 'short'>>;
  seen?: { dealt: number; played: number; raised: number };
  pegged: boolean;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const he = (p: Profile) => p.name;

function stateText(mods: Partial<SliderValues>, P: Pronouns): string {
  const bits: string[] = [];
  if ((mods.loose ?? 0) >= 1) bits.push('playing more hands');
  if ((mods.loose ?? 0) <= -1) bits.push('playing fewer hands');
  if ((mods.aggro ?? 0) >= 1) bits.push('betting and raising more');
  if ((mods.aggro ?? 0) <= -1) bits.push('playing passively');
  if ((mods.bluff ?? 0) >= 1) bits.push('bluffing more');
  if ((mods.attention ?? 0) <= -2) bits.push(`not paying attention: folds a lot, calls when ${P.he} does play`);
  if ((mods.skill ?? 0) <= -1) bits.push('making worse decisions');
  return bits.length ? bits.join(', ') : `playing ${P.his} normal game`;
}

/** Short, concrete coaching from the spot, your answers and the profile. No generic advice. */
export function coach(i: CoachInput): string[] {
  const { t, profile: p } = i;
  const P = pro(p);
  const lines: string[] = [];
  const wrong = (s: Skill) => i.grades.some((g) => g.skill === s && !g.correct);
  const depth = (s: Skill) => (wrong(s) ? 'full' : i.depth[s] ?? 'full');

  if (t.cardsToCome > 0 && t.drawOuts.length >= 2) {
    const m = outsMath(t);
    lines.push(
      depth('outs') === 'full'
        ? `You have ${m.n} outs: ${describeOuts(t.drawOuts)}. With ${m.toCome === 2 ? 'two cards' : 'one card'} to come, the rule of ${m.toCome === 2 ? 4 : 2} says about ${m.rule}%; the exact chance is ${m.exact}%.`
        : `${m.n} outs: ${m.exact}% to hit (rule of ${m.toCome === 2 ? 4 : 2}: ${m.rule}%).`,
    );
  }

  if (t.needed !== null) {
    lines.push(
      depth('potodds') === 'full'
        ? `The pot is $${t.pot} and calling costs $${t.toCall}: odds of ${(t.pot / t.toCall).toFixed(1)}-to-1, so you need ${Math.round(t.needed)}% to call (the call divided by the pot after you call).`
        : `Calling needs ${Math.round(t.needed)}%.`,
    );
  }

  lines.push(`Against ${he(p)}'s likely hands you have about ${Math.round(t.equityRange)}%.`);

  const g = t.range.groups;
  const rangeLine = `${he(p)}'s range here: ${pct(g.strong)} strong, ${pct(g.pair)} one pair, ${pct(g.draw)} draws, ${pct(g.air)} air.`;
  const skill = p.sliders.skill.value;
  const sizeTell = skill <= 4
    ? `${he(p)} sizes by hand strength: a big bet from ${P.him} usually means a big hand.`
    : skill >= 7
      ? `${he(p)} uses the same bet sizes with bluffs and strong hands, so ${P.his} size tells you little.`
      : '';
  if (i.asked.includes('range') || depth('range') === 'full') lines.push(sizeTell && t.villainBet ? `${rangeLine} ${sizeTell}` : rangeLine);

  if (i.stateName && p.states.length > 1) {
    lines.push(`${he(p)} is ${i.stateName.toLowerCase()}: ${stateText(i.stateMods, P)}.${(i.stateMods.loose ?? 0) >= 1 ? ` Widen ${P.his} range.` : ''}`);
  }

  if (i.seen && i.seen.dealt >= 15) {
    const rate = i.seen.played / i.seen.dealt;
    const tail = rate < 0.2 ? ` When ${P.he} plays, ${P.his} range is narrow and strong.` : rate > 0.45 ? ` ${P.He} plays a lot of hands, so ${P.his} range is wide.` : '';
    lines.push(`${he(p)} has played ${i.seen.played} of ${i.seen.dealt} hands tonight${i.seen.raised ? `, raising ${i.seen.raised}` : ''}.${tail}`);
  }

  if (i.pegged) {
    lines.push(`${he(p)} has you pegged as a draw-chaser: expect bigger bets on boards with draws, and fewer calls when your card comes.`);
  }

  if (i.verdict) lines.push(i.verdict.text);
  return lines;
}
