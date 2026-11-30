import { type Card, rankOf, suitOf, makeCard } from '../engine/cards';
import { evaluate, categoryOf, Cat } from '../engine/evaluator';
import type { Bucket } from '../profiles/types';

export interface Texture {
  /** Most cards of one suit on the board. */
  maxSuit: number;
  paired: boolean;
  /** Three board cards fit inside a five-rank window: a straight is possible. */
  straighty: boolean;
  /** 0 = dry … 3 = soaking wet. */
  wetness: number;
}

export function boardTexture(board: Card[]): Texture {
  const suits = [0, 0, 0, 0];
  const ranks = new Set<number>();
  let paired = false;
  for (const c of board) {
    suits[suitOf(c)]++;
    if (ranks.has(rankOf(c))) paired = true;
    ranks.add(rankOf(c));
  }
  const maxSuit = Math.max(...suits);
  const rs = [...ranks];
  if (rs.includes(12)) rs.push(-1); // ace plays low
  let straighty = false;
  for (let lo = -1; lo <= 8; lo++) {
    if (rs.filter((r) => r >= lo && r <= lo + 4).length >= 3) straighty = true;
  }
  const wetness = (maxSuit >= 3 ? 2 : maxSuit === 2 ? 1 : 0) + (straighty ? 1 : 0);
  return { maxSuit, paired, straighty, wetness: Math.min(3, wetness) };
}

export interface Classified {
  bucket: Bucket;
  value: number;
  cat: Cat;
  flushDraw: boolean;
  straightDraw: 'oesd' | 'gutshot' | null;
  texture: Texture;
  /** Short plain-language reason, for coaching and debugging. */
  why: string;
}

/** Ranks (0–12) that would complete a straight using at least one hole card. */
function straightOuts(hole: Card[], board: Card[]): number {
  const all = [...hole, ...board];
  const before = evaluate(all);
  if (categoryOf(before) >= Cat.Straight) return 0;
  const boardOnly = board.length >= 4 ? evaluate(board) : -1;
  let n = 0;
  const present = new Set(all.map(rankOf));
  for (let r = 0; r < 13; r++) {
    if (present.has(r)) continue;
    // Pick a suit unlikely to make a flush; flush interference doesn't matter here.
    const c = makeCard(r, (suitOf(hole[0]) + 1) % 4);
    const v = evaluate([...all, c]);
    if (categoryOf(v) === Cat.Straight && (boardOnly < 0 || categoryOf(evaluate([...board, c])) !== Cat.Straight)) n++;
  }
  return n;
}

const TIERS: Bucket[] = ['air', 'weakMade', 'medium', 'strong', 'nuts'];

/** Classify a hand on the flop, turn or river into a strength bucket. */
export function classify(hole: Card[], board: Card[]): Classified {
  const texture = boardTexture(board);
  const value = evaluate([...hole, ...board]);
  const cat = categoryOf(value);
  const boardVal = evaluate(board);
  const boardCat = categoryOf(boardVal);
  const river = board.length === 5;
  const boardRanks = board.map(rankOf).sort((a, b) => b - a);
  const top = boardRanks[0];
  const second = [...new Set(boardRanks)][1] ?? -1;
  const [h1, h2] = hole.map(rankOf).sort((a, b) => b - a);
  const pocketPair = h1 === h2;

  let made: Bucket = 'air';
  let why = 'nothing yet';

  const usesHole = value > boardVal && cat > boardCat;
  if (cat >= Cat.FullHouse && usesHole) { made = 'nuts'; why = cat === Cat.FullHouse ? 'a full house' : 'a monster'; }
  else if (cat === Cat.Flush && usesHole) {
    const fs = [0, 1, 2, 3].find((s) => board.filter((c) => suitOf(c) === s).length >= 3)!;
    const onBoard = new Set(board.filter((c) => suitOf(c) === fs).map(rankOf));
    let nutRank = 12;
    while (onBoard.has(nutRank)) nutRank--;
    const mine = hole.filter((c) => suitOf(c) === fs).map(rankOf);
    if (mine.includes(nutRank)) { made = 'nuts'; why = 'the nut flush'; }
    else if (Math.max(...mine) >= 9 && !texture.paired) { made = 'strong'; why = 'a big flush'; }
    else { made = texture.paired ? 'medium' : 'strong'; why = 'a small flush'; }
  } else if (cat === Cat.Straight && usesHole) {
    made = texture.maxSuit >= 4 ? 'medium' : texture.maxSuit === 3 || texture.paired ? 'strong' : 'nuts';
    why = 'a straight';
  } else if (cat === Cat.Trips && usesHole) {
    if (pocketPair) { made = texture.maxSuit >= 4 ? 'medium' : 'strong'; why = 'a set'; }
    else {
      const kicker = hole.map(rankOf).find((r) => !board.map(rankOf).includes(r)) ?? 0;
      made = kicker >= 8 ? 'strong' : 'medium';
      why = 'trips';
    }
  } else if (cat === Cat.TwoPair && usesHole) {
    const boardHasPair = texture.paired;
    if (!boardHasPair || (board.map(rankOf).includes(h1) && board.map(rankOf).includes(h2) && !pocketPair)) {
      made = 'strong';
      why = 'two pair';
    } else {
      // One pair of ours plus a pair on the board: grade it like one pair.
      made = onePair();
    }
  } else if (cat === Cat.Pair && usesHole) {
    made = onePair();
  }

  function onePair(): Bucket {
    const br = board.map(rankOf);
    if (pocketPair && h1 > top) { why = 'an overpair'; return h1 >= 8 ? 'strong' : 'medium'; }
    const paired = [h1, h2].find((r) => br.includes(r));
    if (paired === top) {
      const kicker = paired === h1 ? h2 : h1;
      why = kicker >= 8 ? 'top pair, good kicker' : 'top pair, weak kicker';
      return kicker >= 8 ? 'strong' : 'medium';
    }
    if (paired === second || (pocketPair && h1 > second)) { why = 'second pair'; return 'medium'; }
    why = 'a small pair';
    return 'weakMade';
  }

  // Draws (none on the river).
  let flushDraw = false;
  let straightDraw: 'oesd' | 'gutshot' | null = null;
  if (!river && cat < Cat.Flush) {
    for (let s = 0; s < 4; s++) {
      const mine = hole.filter((c) => suitOf(c) === s).length;
      const total = mine + board.filter((c) => suitOf(c) === s).length;
      if (mine > 0 && total === 4) flushDraw = true;
    }
    const so = straightOuts(hole, board);
    straightDraw = so >= 2 ? 'oesd' : so === 1 ? 'gutshot' : null;
  }

  let bucket: Bucket = made;
  const strongDraw = flushDraw || straightDraw === 'oesd';
  const overcards = board.length === 3 && h2 > top;
  if (strongDraw) {
    const drawWhy = flushDraw && straightDraw === 'oesd' ? 'a flush and straight draw' : flushDraw ? 'a flush draw' : 'an open-ended straight draw';
    if (made === 'medium') { bucket = 'strong'; why += ` plus ${drawWhy}`; }
    else if (made === 'air' || made === 'weakMade') { bucket = 'strongDraw'; why = drawWhy; }
  } else if ((straightDraw === 'gutshot' || overcards) && made === 'air') {
    bucket = 'weakDraw';
    why = straightDraw === 'gutshot' ? 'a gutshot straight draw' : 'two overcards';
  }
  return { bucket, value, cat, flushDraw, straightDraw, texture, why };
}

/** How a bot of this skill *thinks* its hand is doing. Low skill overrates made hands; high skill respects scary boards. */
export function perceivedBucket(c: Classified, skill: number): Bucket {
  const b = c.bucket;
  const t = TIERS.indexOf(b);
  if (t < 0) return b; // draws stay draws
  if (skill <= 4 && t >= 1 && t <= 3) return TIERS[t + 1];
  if (skill >= 7 && b === 'strong' && (c.texture.maxSuit >= 4 || (c.texture.paired && c.cat < Cat.FullHouse && c.cat >= Cat.Straight))) return 'medium';
  return b;
}
