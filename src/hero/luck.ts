import { evaluate, categoryOf, Cat } from '../engine/evaluator';
import { drawOuts } from '../equity/outs';
import type { HandRecord } from '../db/records';
import { replayHand } from './stats';
import { pro, type Gender } from '../profiles/pronouns';

export interface LuckLine {
  playerId: string;
  /** Times he had a straight or flush draw with a card to come. */
  draws: number;
  /** Times the next card completed it. */
  hits: number;
  /** Hits you'd expect from the odds. */
  expected: number;
  /** Standard deviation of hits by chance alone. */
  sd: number;
  hands: number;
  /** Hands where he saw the river. */
  rivers: number;
}

/**
 * For every player, every time he was still in on the flop or turn holding a draw:
 * did the next card complete it, against the chance it should have?
 * Cards dealt after he folded don't count; he has to be in the pot to "get there".
 */
export function luckLedger(records: HandRecord[]): LuckLine[] {
  const m = new Map<string, LuckLine>();
  const line = (id: string) => {
    let l = m.get(id);
    if (!l) { l = { playerId: id, draws: 0, hits: 0, expected: 0, sd: 0, hands: 0, rivers: 0 }; m.set(id, l); }
    return l;
  };
  for (const rec of records) {
    let live: Map<number, string[]>;
    try { live = liveByStreet(rec); } catch { continue; }
    for (const p of rec.players) line(p.playerId).hands++;
    for (const [boardLen, ids] of live) {
      const board = rec.board.slice(0, boardLen);
      const next = rec.board[boardLen];
      if (next === undefined) continue;
      for (const id of ids) {
        const hole = rec.players.find((p) => p.playerId === id)!.hole;
        if (categoryOf(evaluate([...hole, ...board])) >= Cat.Straight) continue;
        const outs = drawOuts(hole, board);
        if (outs.length < 4) continue;
        const prob = outs.length / (52 - 2 - board.length);
        const l = line(id);
        l.draws++;
        l.expected += prob;
        l.sd += prob * (1 - prob); // variance here; square-rooted below
        if (outs.includes(next)) l.hits++;
      }
    }
    for (const id of live.get(5) ?? []) line(id).rivers++;
  }
  return [...m.values()].map((l) => ({ ...l, sd: Math.sqrt(l.sd) })).sort((a, b) => b.draws - a.draws);
}

/** Who was still in the hand when the board had 3, 4 and 5 cards (i.e. when the next card came). */
function liveByStreet(rec: HandRecord): Map<number, string[]> {
  const h = replayHand(rec);
  const out = new Map<number, string[]>();
  const snap = () => { if (!out.has(h.board.length)) out.set(h.board.length, h.live.map((i) => h.players[i].playerId)); };
  for (const e of rec.events) {
    if (e.kind !== 'action') continue;
    if (h.done || h.toAct !== e.player) break;
    h.act(e.action);
    if (h.board.length >= 3) snap();
    // When everyone is all-in, the board runs out in one go: everyone live saw every card.
    if (h.done && h.board.length === 5) {
      for (const n of [3, 4, 5]) if (!out.has(n)) out.set(n, h.live.map((i) => h.players[i].playerId));
    }
  }
  return out;
}

/** A plain-language verdict: lucky, unlucky, or just in a lot of pots. */
export function luckVerdict(l: LuckLine, name: string, tableDrawsPerHand: number, gender?: Gender): string {
  const P = pro(gender);
  if (l.draws < 8) return `${name} hasn't had enough draws yet to say (${l.draws} so far).`;
  const diff = l.hits - l.expected;
  const z = l.sd ? diff / l.sd : 0;
  const often = l.draws / Math.max(1, l.hands);
  const busy = often > tableDrawsPerHand * 1.4;
  const luck = z >= 2 ? 'running hot: more than chance would explain'
    : z <= -2 ? 'running cold: fewer than chance would explain'
      : 'right about what the odds say';
  const base = `${name} completed ${l.hits} of ${l.draws} draws; the odds say about ${l.expected.toFixed(1)}. That's ${luck}.`;
  return busy
    ? `${base} ${P.He} gets there a lot because ${P.he}'s chasing a lot: ${(often * 100).toFixed(0)} draws per 100 hands, versus ${(tableDrawsPerHand * 100).toFixed(0)} for the table.`
    : base;
}
