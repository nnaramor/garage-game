import { type Card, fullDeck, isSevenDeuce } from './cards';
import { evaluate } from './evaluator';
import { makeRng, shuffle } from './rng';

export type Street = 'preflop' | 'flop' | 'turn' | 'river';
export const STREETS: Street[] = ['preflop', 'flop', 'turn', 'river'];

export type Action =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  /** Bet or raise. `to` is the player's total commitment on this street after the action. */
  | { type: 'raise'; to: number };

export interface SeatInput {
  playerId: string;
  stack: number;
}

export interface HandConfig {
  sb: number;
  bb: number;
  /** One entry per seat (9 for 9-max). null = empty seat. Players with stack 0 must be passed as null. */
  seats: (SeatInput | null)[];
  /** Seat index of the dealer button. Must be an occupied seat. */
  button: number;
  deckSeed: number;
  /** For tests and drills: fix some hole cards (by player id) and/or the board. The rest is shuffled. */
  preset?: { hole?: Record<string, Card[]>; board?: Card[] };
  /** Whether a player who wins with 7-2 without a showdown shows it to claim the bounty. Default: always. */
  claimSevenDeuce?: (playerId: string) => boolean;
  /** Bounty paid by each other player dealt in. Default $1. */
  sevenDeuceBounty?: number;
  /**
   * Straddles (optional blind raises before the cards). The player after the big blind may post twice the big
   * blind; only if they do, the next player may post twice that (a double straddle). Ask with `straddle`, called in
   * seat order before any action; or replay a recorded hand with `straddles` (how many there were).
   */
  straddle?: (playerId: string, level: 1 | 2) => boolean;
  straddles?: number;
}

export interface PlayerState {
  seat: number;
  playerId: string;
  startStack: number;
  /** Chips behind (not yet committed). */
  stack: number;
  hole: Card[];
  /** Committed on the current street. */
  committed: number;
  /** Committed over the whole hand. */
  total: number;
  folded: boolean;
  allIn: boolean;
  actedThisStreet: boolean;
  /** The bet level this player last matched or set on this street (for the re-open rule). */
  levelWhenActed: number;
}

export type HandEvent =
  | { kind: 'post'; player: number; blind: 'sb' | 'bb' | 'straddle'; amount: number }
  | { kind: 'action'; player: number; street: Street; action: Action; amount: number; allIn: boolean }
  | { kind: 'street'; street: Street; cards: Card[] }
  | { kind: 'uncalled'; player: number; amount: number }
  | { kind: 'show'; player: number; cards: Card[]; value: number }
  | { kind: 'muck'; player: number }
  | { kind: 'award'; pot: number; player: number; amount: number }
  | { kind: 'bounty'; winner: number; payer: number; paid: number; owed: number };

export interface Pot {
  amount: number;
  /** Indices into `players`. */
  eligible: number[];
  winners: number[];
  shares: number[];
}

export interface Bounty {
  winner: number;
  /** Total collected from stacks. */
  collected: number;
  /** Debts: payers who were felted and owe the rest out of their next buy-in. */
  debts: { payer: number; amount: number }[];
}

export interface HandResult {
  pots: Pot[];
  showdown: boolean;
  /** Indices of players in showdown order (only for a showdown). */
  showOrder: number[];
  bounties: Bounty[];
  /** Net chip change per player index, including bounties. */
  net: number[];
}

export interface Legal {
  player: number;
  canCheck: boolean;
  callAmount: number;
  canRaise: boolean;
  minRaiseTo: number;
  maxRaiseTo: number;
}

export class Hand {
  readonly cfg: HandConfig;
  /** The biggest forced bet before the flop: the big blind, or the straddle (it plays as the big blind). */
  readonly bigPost: number;
  /** Straddles posted this hand (0, 1 or 2). */
  readonly straddles: number;
  readonly players: PlayerState[];
  readonly events: HandEvent[] = [];
  readonly sbIdx: number;
  readonly bbIdx: number;
  /** players[btnIdx] has the button. Players are ordered clockwise starting left of the button. */
  readonly btnIdx: number;
  street: Street = 'preflop';
  board: Card[] = [];
  currentBet = 0;
  lastRaiseSize: number;
  /** Index of the player to act, or -1 when no action is pending. */
  toAct = -1;
  /** Last player to bet or raise on the current street. */
  lastAggressor = -1;
  done = false;
  result: HandResult | null = null;
  private deck: Card[];
  private deckPos = 0;
  private presetBoard: Card[];

  constructor(cfg: HandConfig) {
    this.cfg = cfg;
    const n = cfg.seats.length;
    if (!cfg.seats[cfg.button]) throw new Error('Button must be on an occupied seat');
    const players: PlayerState[] = [];
    for (let k = 1; k <= n; k++) {
      const seat = (cfg.button + k) % n;
      const s = cfg.seats[seat];
      if (!s) continue;
      if (s.stack <= 0) throw new Error(`Player ${s.playerId} has no chips`);
      players.push({
        seat, playerId: s.playerId, startStack: s.stack, stack: s.stack, hole: [],
        committed: 0, total: 0, folded: false, allIn: false, actedThisStreet: false, levelWhenActed: 0,
      });
    }
    if (players.length < 2) throw new Error('Need at least two players');
    this.players = players;
    const np = players.length;
    this.btnIdx = np - 1;
    // Heads-up: the button posts the small blind and acts first preflop.
    this.sbIdx = np === 2 ? this.btnIdx : 0;
    this.bbIdx = np === 2 ? 0 : 1;
    this.lastRaiseSize = cfg.bb;

    // Build the deck: preset cards removed, the rest shuffled with the deck seed.
    const presetHole = cfg.preset?.hole ?? {};
    this.presetBoard = cfg.preset?.board ?? [];
    const used = new Set<Card>([...Object.values(presetHole).flat(), ...this.presetBoard]);
    if (used.size !== Object.values(presetHole).flat().length + this.presetBoard.length) {
      throw new Error('Duplicate preset card');
    }
    this.deck = shuffle(fullDeck().filter((c) => !used.has(c)), makeRng(cfg.deckSeed));

    // Deal two cards each, one at a time, starting with the small blind seat.
    for (let round = 0; round < 2; round++) {
      for (let k = 0; k < np; k++) {
        const p = players[(this.sbIdx + k) % np];
        const fixed = presetHole[p.playerId];
        p.hole.push(fixed ? fixed[round] : this.draw());
      }
    }

    this.post(this.sbIdx, cfg.sb, 'sb');
    this.post(this.bbIdx, cfg.bb, 'bb');
    // Straddles: the player after the big blind, then (only if that one did) the next. Never a blind.
    let straddles = 0;
    if (np >= 3) {
      for (const level of [1, 2] as const) {
        const i = (this.bbIdx + level) % np;
        if (i === this.sbIdx || i === this.bbIdx) break;
        const want = cfg.straddles !== undefined ? level <= cfg.straddles : !!cfg.straddle?.(players[i].playerId, level);
        if (!want) break;
        this.post(i, cfg.bb * 2 ** level, 'straddle');
        straddles = level;
      }
    }
    this.straddles = straddles;
    this.bigPost = cfg.bb * 2 ** straddles;
    // Replays (range reading, history) get the count, never the question.
    this.cfg = { ...cfg, straddles, straddle: undefined };
    // The amount to call is the full big blind (or straddle) even if that player is short.
    this.currentBet = this.bigPost;
    this.lastRaiseSize = this.bigPost;
    // The last straddler acts last before the flop, like the big blind (the "option").
    const first = np === 2 ? this.sbIdx : (this.bbIdx + 1 + straddles) % np;
    this.toAct = this.nextNeedingAction(first, true);
    if (this.toAct < 0) this.endStreet();
  }

  private draw(): Card {
    return this.deck[this.deckPos++];
  }

  private post(i: number, amount: number, blind: 'sb' | 'bb' | 'straddle') {
    const p = this.players[i];
    const a = Math.min(amount, p.stack);
    p.stack -= a;
    p.committed += a;
    p.total += a;
    if (p.stack === 0) p.allIn = true;
    this.events.push({ kind: 'post', player: i, blind, amount: a });
  }

  /** Players still holding cards. */
  get live(): number[] {
    return this.players.flatMap((p, i) => (p.folded ? [] : [i]));
  }

  /** Players who can still bet (not folded, not all-in). */
  private get able(): number[] {
    return this.players.flatMap((p, i) => (!p.folded && !p.allIn ? [i] : []));
  }

  get pot(): number {
    return this.players.reduce((s, p) => s + p.total, 0);
  }

  private needsAction(p: PlayerState): boolean {
    return !p.folded && !p.allIn && (!p.actedThisStreet || p.committed < this.currentBet);
  }

  /** First player at or after `from` (clockwise) who needs to act, or -1. */
  private nextNeedingAction(from: number, inclusive: boolean): number {
    const np = this.players.length;
    // If everyone else who is live is all-in and this player has matched the bet, nobody needs to act.
    for (let k = inclusive ? 0 : 1; k <= np; k++) {
      const i = (from + k) % np;
      const p = this.players[i];
      if (this.needsAction(p)) {
        const othersAble = this.able.filter((j) => j !== i).length;
        if (othersAble === 0 && p.committed >= this.currentBet) continue;
        return i;
      }
    }
    return -1;
  }

  legal(): Legal {
    if (this.toAct < 0) throw new Error('No action pending');
    const p = this.players[this.toAct];
    const callAmount = Math.min(this.currentBet - p.committed, p.stack);
    const maxRaiseTo = p.committed + p.stack;
    const othersAble = this.able.filter((j) => j !== this.toAct).length;
    const reopened = !p.actedThisStreet || this.currentBet - p.levelWhenActed >= this.lastRaiseSize;
    const canRaise = reopened && othersAble > 0 && maxRaiseTo > this.currentBet;
    return {
      player: this.toAct,
      canCheck: p.committed >= this.currentBet,
      callAmount: Math.max(0, callAmount),
      canRaise,
      minRaiseTo: Math.min(this.currentBet + this.lastRaiseSize, maxRaiseTo),
      maxRaiseTo,
    };
  }

  act(action: Action): void {
    if (this.done || this.toAct < 0) throw new Error('No action pending');
    const i = this.toAct;
    const p = this.players[i];
    const L = this.legal();
    let amount = 0;
    switch (action.type) {
      case 'fold':
        p.folded = true;
        break;
      case 'check':
        if (!L.canCheck) throw new Error('Cannot check facing a bet');
        break;
      case 'call':
        if (L.canCheck) throw new Error('Nothing to call; check instead');
        amount = L.callAmount;
        break;
      case 'raise': {
        if (!L.canRaise) throw new Error('Raising is not allowed here');
        const to = action.to;
        if (!Number.isInteger(to)) throw new Error('Bets are whole dollars');
        if (to > L.maxRaiseTo) throw new Error('Not enough chips');
        if (to < L.minRaiseTo) throw new Error(`Minimum raise is to ${L.minRaiseTo}`);
        const increment = to - this.currentBet;
        if (increment >= this.lastRaiseSize) this.lastRaiseSize = increment; // a full raise
        this.currentBet = to;
        this.lastAggressor = i;
        amount = to - p.committed;
        break;
      }
    }
    p.stack -= amount;
    p.committed += amount;
    p.total += amount;
    if (p.stack === 0 && !p.folded) p.allIn = true;
    p.actedThisStreet = true;
    p.levelWhenActed = this.currentBet;
    this.events.push({ kind: 'action', player: i, street: this.street, action, amount, allIn: p.allIn && amount > 0 });

    if (this.live.length === 1) {
      this.toAct = -1;
      this.settle();
      return;
    }
    this.toAct = this.nextNeedingAction(i, false);
    if (this.toAct < 0) this.endStreet();
  }

  private endStreet() {
    while (true) {
      if (this.street === 'river') {
        this.settle();
        return;
      }
      const nextStreet = STREETS[STREETS.indexOf(this.street) + 1];
      const count = nextStreet === 'flop' ? 3 : 1;
      this.draw(); // burn
      const cards: Card[] = [];
      for (let k = 0; k < count; k++) {
        const idx = this.board.length;
        cards.push(idx < this.presetBoard.length ? this.presetBoard[idx] : this.draw());
        this.board.push(cards[k]);
      }
      this.street = nextStreet;
      this.currentBet = 0;
      this.lastRaiseSize = this.cfg.bb;
      this.lastAggressor = -1;
      for (const p of this.players) {
        p.committed = 0;
        p.actedThisStreet = false;
        p.levelWhenActed = 0;
      }
      this.events.push({ kind: 'street', street: nextStreet, cards });
      if (this.able.length >= 2) {
        this.toAct = this.nextNeedingAction(0, true);
        if (this.toAct >= 0) return;
      }
      // Fewer than two players can bet: run the board out.
    }
  }

  /** Pots built from total contributions. Folded players' chips count, but they are not eligible. */
  static buildPots(totals: number[], folded: boolean[]): { amount: number; eligible: number[] }[] {
    const levels = [...new Set(totals.filter((_, i) => !folded[i]))].filter((v) => v > 0).sort((a, b) => a - b);
    const pots: { amount: number; eligible: number[] }[] = [];
    let prev = 0;
    for (const level of levels) {
      let amount = 0;
      for (const t of totals) amount += Math.max(0, Math.min(t, level) - prev);
      const eligible = totals.flatMap((t, i) => (!folded[i] && t >= level ? [i] : []));
      const last = pots[pots.length - 1];
      if (last && last.eligible.length === eligible.length) last.amount += amount; // same players: merge
      else pots.push({ amount, eligible });
      prev = level;
    }
    // Chips from folded players above the top live level (only possible via uncalled bets, already refunded).
    const leftover = totals.reduce((s, t) => s + Math.max(0, t - prev), 0);
    if (leftover && pots.length) pots[pots.length - 1].amount += leftover;
    return pots;
  }

  private settle() {
    const P = this.players;
    // 1. Return any uncalled part of the biggest bet.
    const sorted = P.map((p, i) => [p.total, i]).sort((a, b) => b[0] - a[0]);
    const [topTotal, topIdx] = sorted[0];
    const second = sorted[1][0];
    if (topTotal > second) {
      const refund = topTotal - second;
      P[topIdx].total -= refund;
      P[topIdx].stack += refund;
      if (P[topIdx].stack > 0) P[topIdx].allIn = false;
      this.events.push({ kind: 'uncalled', player: topIdx, amount: refund });
    }

    const live = this.live;
    const showdown = live.length > 1;
    const values = P.map((p) => (p.folded ? -1 : showdown ? evaluate([...p.hole, ...this.board]) : 0));
    const pots: Pot[] = Hand.buildPots(P.map((p) => p.total), P.map((p) => p.folded)).map((pt) => ({
      ...pt, winners: [], shares: [],
    }));

    const won = new Array(P.length).fill(0);
    const awards: HandEvent[] = [];
    pots.forEach((pot, k) => {
      let best = -1;
      for (const i of pot.eligible) best = Math.max(best, values[i]);
      // Winners in seat order starting left of the button: odd chips go to the first of them.
      pot.winners = pot.eligible.filter((i) => values[i] === best).sort((a, b) => a - b);
      const share = Math.floor(pot.amount / pot.winners.length);
      let odd = pot.amount - share * pot.winners.length;
      pot.shares = pot.winners.map(() => share + (odd-- > 0 ? 1 : 0));
      pot.winners.forEach((w, j) => {
        won[w] += pot.shares[j];
        P[w].stack += pot.shares[j];
        awards.push({ kind: 'award', pot: k, player: w, amount: pot.shares[j] });
      });
    });

    // 2. Showdown order and who shows.
    let showOrder: number[] = [];
    if (showdown) {
      const np = P.length;
      const riverBet = this.street === 'river' && this.lastAggressor >= 0 && !P[this.lastAggressor].folded;
      const start = riverBet ? this.lastAggressor : 0;
      for (let k = 0; k < np; k++) {
        const i = (start + k) % np;
        if (!P[i].folded) showOrder.push(i);
      }
      // If betting ended with someone all-in before the river was dealt out, all hands are tabled.
      const tabled = live.some((i) => P[i].allIn);
      showOrder.forEach((i, k) => {
        if (tabled || k === 0 || won[i] > 0) this.events.push({ kind: 'show', player: i, cards: P[i].hole, value: values[i] });
        else this.events.push({ kind: 'muck', player: i });
      });
    }
    // Pots are pushed after the cards are shown, so replays read in table order.
    this.events.push(...awards);

    // 3. The 7-2 bounty: every other player dealt in pays the winner.
    const bountyAmt = this.cfg.sevenDeuceBounty ?? 1;
    const bounties: Bounty[] = [];
    for (let w = 0; w < P.length; w++) {
      if (won[w] === 0 || !isSevenDeuce(P[w].hole)) continue;
      if (!showdown) {
        const claim = this.cfg.claimSevenDeuce ? this.cfg.claimSevenDeuce(P[w].playerId) : true;
        if (!claim) continue;
        this.events.push({ kind: 'show', player: w, cards: P[w].hole, value: -1 });
      }
      const b: Bounty = { winner: w, collected: 0, debts: [] };
      for (let j = 0; j < P.length; j++) {
        if (j === w) continue;
        const paid = Math.min(bountyAmt, P[j].stack);
        const owed = bountyAmt - paid;
        P[j].stack -= paid;
        P[w].stack += paid;
        b.collected += paid;
        if (owed > 0) b.debts.push({ payer: j, amount: owed });
        this.events.push({ kind: 'bounty', winner: w, payer: j, paid, owed });
      }
      bounties.push(b);
    }

    this.done = true;
    this.toAct = -1;
    this.result = { pots, showdown, showOrder, bounties, net: P.map((p) => p.stack - p.startStack) };
  }
}
