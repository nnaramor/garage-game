import type { Card } from '../engine/cards';
import { evaluate, describe, categoryOf, Cat } from '../engine/evaluator';
import type { Hand, Street } from '../engine/hand';

const RANK_NAMES = ['deuce', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
/** How many leading rank nibbles define the hand itself; the rest are kickers. */
const MAIN_RANKS: Record<Cat, number> = {
  [Cat.HighCard]: 1, [Cat.Pair]: 1, [Cat.TwoPair]: 2, [Cat.Trips]: 1, [Cat.Straight]: 1,
  [Cat.Flush]: 1, [Cat.FullHouse]: 2, [Cat.Quads]: 1, [Cat.StraightFlush]: 1,
};
const WITH_ARTICLE = ['high card', 'a pair', 'two pair', 'three of a kind', 'a straight', 'a flush', 'a full house', 'four of a kind', 'a straight flush'];
const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
/** "Flush, ace high" → "a flush, ace high"; "Two pair, …" and "Three kings" stay as they are. */
const withArticle = (desc: string) => (/^(Pair|Flush|Straight|Full house|Royal)/.test(desc) ? `a ${lower(desc)}` : lower(desc));
const nib = (v: number, i: number) => (v >> (16 - 4 * i)) & 15;
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);

/** The best five cards out of five to seven. */
export function bestFive(cards: Card[]): Card[] {
  if (cards.length <= 5) return [...cards];
  let best = -1;
  let pick: Card[] = [];
  const chosen: Card[] = [];
  const walk = (start: number) => {
    if (chosen.length === 5) {
      const v = evaluate(chosen);
      if (v > best) { best = v; pick = [...chosen]; }
      return;
    }
    for (let i = start; i <= cards.length - (5 - chosen.length); i++) {
      chosen.push(cards[i]);
      walk(i + 1);
      chosen.pop();
    }
  };
  walk(0);
  return pick;
}

/** Why hand value `w` beats `l`, in plain language. `who`/`whom` are the players' names. */
export function explainWin(w: number, l: number, who: string, whom: string): string {
  if (w === l) return 'Same five-card hand, so the pot is split.';
  const cw = categoryOf(w), cl = categoryOf(l);
  if (cw !== cl) return `${cap(WITH_ARTICLE[cw])} beats ${WITH_ARTICLE[cl]}.`;
  let i = 0;
  while (i < 5 && nib(w, i) === nib(l, i)) i++;
  if (i < MAIN_RANKS[cw]) return `${describe(w)} beats ${lower(describe(l))}.`;
  if (cw === Cat.Flush) return `Both made flushes; ${who === 'You' ? 'your' : `${who}'s`} ${RANK_NAMES[nib(w, i)]} beats ${whom === 'You' ? 'your' : `${whom}'s`} ${RANK_NAMES[nib(l, i)]}.`;
  return `Both had ${lower(describe(w))}; ${who === 'You' ? 'your' : `${who}'s`} ${RANK_NAMES[nib(w, i)]} kicker beats ${whom === 'You' ? 'your' : `${whom}'s`} ${RANK_NAMES[nib(l, i)]}.`;
}

export interface ShownHand {
  idx: number;
  name: string;
  cards: Card[];
  value: number;
  desc: string;
  best5: Card[];
  won: number;
}

export interface HandSummary {
  /** e.g. "You win the $54 pot with two pair, kings and nines" */
  headline: string;
  /** How the hand ended, including any streets that were never dealt. */
  ended: string;
  why: string | null;
  shown: ShownHand[];
  /** Board cards that are in the winning five (for highlighting). */
  winningCards: Card[];
  recap: { street: Street; text: string }[];
  hero: { net: number; won: number; folded: boolean; foldStreet: Street | null };
  bounties: { winner: string }[];
}

const verb = (name: string, s: string, p: string) => (name === 'You' ? p : s);
const joinNames = (ns: string[]) => (ns.length <= 1 ? ns.join('') : `${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}`);

export function summarize(h: Hand, nameOf: (playerIdx: number) => string, heroIdx: number): HandSummary {
  const r = h.result!;
  const won = new Array(h.players.length).fill(0);
  for (const e of h.events) if (e.kind === 'award') won[e.player] += e.amount;
  const totalPot = r.pots.reduce((t, p) => t + p.amount, 0);

  // Who showed what.
  const shown: ShownHand[] = [];
  for (const e of h.events) {
    if (e.kind !== 'show' || e.value < 0) continue;
    const cards = [...e.cards, ...h.board];
    shown.push({ idx: e.player, name: nameOf(e.player), cards: e.cards, value: e.value, desc: describe(e.value), best5: bestFive(cards), won: won[e.player] });
  }

  // Headline and why.
  const mainWinners = r.pots[0].winners;
  const winnerNames = mainWinners.map(nameOf);
  let headline: string;
  let why: string | null = null;
  if (!r.showdown) {
    const w = winnerNames[0];
    headline = `${w} ${verb(w, 'wins', 'win')} the $${totalPot} pot`;
  } else if (mainWinners.length > 1) {
    const v = shown.find((s) => s.idx === mainWinners[0])?.value ?? 0;
    headline = `${joinNames(winnerNames)} split the $${r.pots[0].amount} pot with ${withArticle(describe(v))}`;
    why = explainWin(v, v, '', '');
  } else {
    const wIdx = mainWinners[0];
    const w = shown.find((s) => s.idx === wIdx);
    const name = nameOf(wIdx);
    headline = `${name} ${verb(name, 'wins', 'win')} ${r.pots.length > 1 ? 'the main pot' : 'the pot'} ($${r.pots[0].amount}) with ${w ? withArticle(w.desc) : 'the best hand'}`;
    // Compare with the best other hand that was in the main pot.
    const others = r.pots[0].eligible.filter((i) => i !== wIdx);
    let runner: { idx: number; value: number } | null = null;
    for (const i of others) {
      const v = evaluate([...h.players[i].hole, ...h.board]);
      if (!runner || v > runner.value) runner = { idx: i, value: v };
    }
    if (w && runner) why = explainWin(w.value, runner.value, name, nameOf(runner.idx));
  }
  for (let k = 1; k < r.pots.length; k++) {
    const names = r.pots[k].winners.map(nameOf);
    headline += `. Side pot ($${r.pots[k].amount}): ${joinNames(names)}`;
  }

  // How it ended.
  const undealt = h.board.length === 0 ? 'flop, turn and river' : h.board.length === 3 ? 'turn and river' : h.board.length === 4 ? 'river' : '';
  let ended: string;
  if (!r.showdown) {
    const last = [...h.events].reverse().find((e) => e.kind === 'action' && e.action.type === 'raise');
    const street = h.street;
    if (last && last.kind === 'action') {
      const n = nameOf(last.player);
      const what = last.street === 'preflop' ? 'raise' : 'bet';
      ended = `Everyone folded to ${n === 'You' ? 'your' : `${n}'s`} ${what} ${street === 'preflop' ? 'before the flop' : `on the ${street}`}.`;
    } else {
      ended = `Everyone folded to ${winnerNames[0] === 'You' ? 'you' : winnerNames[0]} in the big blind.`;
    }
    if (undealt) ended += ` No showdown, so the ${undealt} ${undealt.includes('and') ? 'were' : 'was'} never dealt.`;
  } else {
    const allInStreet = h.events.find((e) => e.kind === 'action' && e.allIn);
    const runout = allInStreet && allInStreet.kind === 'action' && allInStreet.street !== 'river';
    ended = runout
      ? `All-in ${allInStreet.street === 'preflop' ? 'before the flop' : `on the ${allInStreet.street}`}, so the rest of the board was dealt out.`
      : 'Showdown after the river.';
  }

  // Street-by-street recap, with runs of folds grouped.
  const recap: { street: Street; text: string }[] = [];
  let street: Street = 'preflop';
  let parts: string[] = [];
  let folds: string[] = [];
  let betMade = true;
  const flushFolds = () => {
    if (folds.length) parts.push(`${joinNames(folds)} ${folds.length === 1 ? verb(folds[0], 'folds', 'fold') : 'fold'}`);
    folds = [];
  };
  const flushStreet = () => {
    flushFolds();
    if (parts.length) recap.push({ street, text: parts.join(', ') });
    parts = [];
  };
  for (const e of h.events) {
    if (e.kind === 'street') {
      flushStreet();
      street = e.street;
      betMade = false;
      continue;
    }
    if (e.kind !== 'action') continue;
    const n = nameOf(e.player);
    const a = e.action;
    if (a.type === 'fold') { folds.push(n); continue; }
    flushFolds();
    if (a.type === 'check') parts.push(`${n} ${verb(n, 'checks', 'check')}`);
    else if (a.type === 'call') parts.push(`${n} ${verb(n, 'calls', 'call')}${e.allIn ? ' all-in' : ''}`);
    else {
      parts.push(`${n} ${betMade ? verb(n, 'raises', 'raise') + ' to' : verb(n, 'bets', 'bet')} $${a.to}${e.allIn ? ' (all-in)' : ''}`);
      betMade = true;
    }
  }
  flushStreet();

  const heroP = h.players[heroIdx];
  let foldStreet: Street | null = null;
  for (const e of h.events) if (e.kind === 'action' && e.player === heroIdx && e.action.type === 'fold') foldStreet = e.street;

  const winningCards = r.showdown && shown.length ? (shown.find((s) => s.idx === mainWinners[0])?.best5 ?? []) : [];
  return {
    headline,
    ended,
    why,
    shown,
    winningCards,
    recap,
    hero: { net: r.net[heroIdx], won: won[heroIdx], folded: heroP.folded, foldStreet },
    bounties: r.bounties.map((b) => ({ winner: nameOf(b.winner) })),
  };
}
