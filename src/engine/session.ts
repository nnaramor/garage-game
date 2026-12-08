import { Hand, type HandConfig } from './hand';
import { deriveSeed } from './rng';

export interface SessionRules {
  sb: number;
  bb: number;
  buyIn: number;
  rebuyAmount: number;
  /** Rebuy automatically when the stack is below this after a hand. 0 = only when felted. */
  rebuyBelow: number;
  sevenDeuceBounty: number;
  /** Chips aren't dollars (casino events): hand results stay out of your money stats. */
  chipsOnly?: boolean;
  /** Taken from each player when they sit down, on top of the buy-in (tourney nights). Counts against their net. */
  rake?: number;
  /** A freezeout: rising blinds, no rebuys. */
  tournament?: TournamentRules;
  /** Cash games: most rebuys each player gets (a top-up counts as one). Unset = no limit. Out of rebuys and felted = out. */
  maxRebuys?: number;
  /** Cash games: blinds that go up on a schedule. The last level stays until the game ends. */
  rising?: TournamentRules;
}

export interface TournamentRules {
  /** [small blind, big blind] per level, in order. */
  levels: [number, number][];
  handsPerLevel: number;
}

export const DEFAULT_RULES: SessionRules = { sb: 1, bb: 2, buyIn: 100, rebuyAmount: 50, rebuyBelow: 0, sevenDeuceBounty: 1 };

export interface SessionSeat {
  playerId: string;
  stack: number;
  /** Total money put on the table this session (buy-in + rebuys). */
  invested: number;
  rebuys: number;
}

export interface SessionSnapshot {
  seats: (SessionSeat | null)[];
  button: number;
  handNo: number;
  bustOrder: string[];
}

export interface FinishReport {
  rebuys: string[];
  debtsPaid: { payer: string; to: string; amount: number }[];
}

export class Session {
  readonly rules: SessionRules;
  readonly seed: number;
  readonly seats: (SessionSeat | null)[];
  button: number;
  handNo = 0;
  current: Hand | null = null;

  constructor(rules: SessionRules, roster: { playerId: string; seat: number }[], seed: number, nSeats = 9) {
    this.rules = rules;
    this.seed = seed;
    this.seats = new Array(nSeats).fill(null);
    for (const r of roster) this.sit(r.playerId, r.seat);
    const occupied = this.occupied();
    if (occupied.length < 2) throw new Error('Need at least two players');
    this.button = occupied[deriveSeed(seed, 'button') % occupied.length];
  }

  occupied(): number[] {
    return this.seats.flatMap((s, i) => (s && s.stack > 0 ? [i] : []));
  }

  sit(playerId: string, seat: number) {
    if (this.seats[seat]) throw new Error(`Seat ${seat} is taken`);
    if (this.seats.some((s) => s?.playerId === playerId)) throw new Error(`${playerId} is already seated`);
    this.seats[seat] = { playerId, stack: this.rules.buyIn, invested: this.rules.buyIn + (this.rules.rake ?? 0), rebuys: 0 };
  }

  /** Sit someone with a given stack (a player moved from another table in a multi-table tournament). */
  seatWithStack(playerId: string, seat: number, stack: number) {
    if (this.seats[seat]) throw new Error(`Seat ${seat} is taken`);
    this.seats[seat] = { playerId, stack, invested: stack, rebuys: 0 };
    this.fixButton();
  }

  /** Between hands: make sure the button sits on someone who still has chips. */
  fixButton() {
    const s = this.seats[this.button];
    if (s && s.stack > 0) return;
    const n = this.seats.length;
    for (let k = 1; k <= n; k++) {
      const i = (this.button + k) % n;
      if (this.seats[i] && this.seats[i]!.stack > 0) { this.button = i; return; }
    }
  }

  /** Leave the table. Returns the seat record so the session result keeps their net. */
  leave(playerId: string): SessionSeat | null {
    const i = this.seats.findIndex((s) => s?.playerId === playerId);
    if (i < 0) return null;
    const s = this.seats[i];
    this.seats[i] = null;
    if (this.occupied().length) this.fixButton();
    return s;
  }

  seatOf(playerId: string): SessionSeat | undefined {
    return this.seats.find((s) => s?.playerId === playerId) ?? undefined;
  }

  net(playerId: string): number {
    const s = this.seatOf(playerId);
    return s ? s.stack - s.invested : 0;
  }

  /** The blind schedule: a tournament's, or a cash game's rising blinds. */
  get schedule(): TournamentRules | undefined {
    return this.rules.tournament ?? this.rules.rising;
  }

  /** Blind level, from 0. Games with fixed blinds stay at level 0. */
  get level(): number {
    const t = this.schedule;
    return t ? Math.min(t.levels.length - 1, Math.floor(this.handNo / t.handsPerLevel)) : 0;
  }

  /** Blinds for the next hand. */
  get blinds(): [number, number] {
    const t = this.schedule;
    return t ? t.levels[this.level] : [this.rules.sb, this.rules.bb];
  }

  /** Hands left before the blinds go up. 0 with fixed blinds, or once the last level is reached in a cash game. */
  get handsToNextLevel(): number {
    const t = this.schedule;
    if (!t || (!this.rules.tournament && this.level >= t.levels.length - 1)) return 0;
    return t.handsPerLevel - (this.handNo % t.handsPerLevel);
  }

  /** Cash games: can this seat still rebuy? */
  canRebuy(s: SessionSeat): boolean {
    return !this.rules.tournament && (this.rules.maxRebuys === undefined || s.rebuys < this.rules.maxRebuys);
  }

  /** A tournament is over when one player has every chip, or the last level has been played. */
  get tournamentOver(): boolean {
    const t = this.rules.tournament;
    if (!t) return false;
    return this.occupied().length <= 1 || this.handNo >= t.levels.length * t.handsPerLevel;
  }

  /** Busted players in the order they went out (first out first). */
  readonly bustOrder: string[] = [];

  /** Everything that changes between hands, for resuming later. Take it between hands. */
  snapshot(): SessionSnapshot {
    return { seats: this.seats.map((s) => (s ? { ...s } : null)), button: this.button, handNo: this.handNo, bustOrder: [...this.bustOrder] };
  }

  /** Put a snapshot back (on a session built with the same rules and seed). */
  restore(s: SessionSnapshot) {
    s.seats.forEach((x, i) => (this.seats[i] = x ? { ...x } : null));
    this.button = s.button;
    this.handNo = s.handNo;
    this.bustOrder.splice(0, this.bustOrder.length, ...s.bustOrder);
    this.current = null;
  }

  newHand(extra: Partial<HandConfig> = {}): Hand {
    if (this.current && !this.current.done) throw new Error('Hand in progress');
    if (this.tournamentOver) throw new Error('The tournament is over');
    const seats = this.seats.map((s) => (s && s.stack > 0 ? { playerId: s.playerId, stack: s.stack } : null));
    const [sb, bb] = this.blinds;
    this.current = new Hand({
      sb, bb, seats, button: this.button,
      deckSeed: deriveSeed(this.seed, `deck:${this.handNo}`),
      sevenDeuceBounty: this.rules.sevenDeuceBounty,
      ...extra,
    });
    return this.current;
  }

  /** Seed for bot decisions in this hand: separate from the deck so editing a bot never changes the cards. */
  botSeed(): number {
    return deriveSeed(this.seed, `bots:${this.handNo}`);
  }

  finishHand(): FinishReport {
    const h = this.current;
    if (!h || !h.done || !h.result) throw new Error('No finished hand');
    for (const p of h.players) this.seats[p.seat]!.stack = p.stack;

    const report: FinishReport = { rebuys: [], debtsPaid: [] };
    // Rebuys first, so bounty IOUs come out of the new chips. Tournaments have none: a felted player is out.
    for (const s of this.seats) {
      if (!s || !this.canRebuy(s)) continue;
      if (s.stack === 0 || s.stack < this.rules.rebuyBelow) {
        s.stack += this.rules.rebuyAmount;
        s.invested += this.rules.rebuyAmount;
        s.rebuys++;
        report.rebuys.push(s.playerId);
      }
    }
    for (const b of h.result.bounties) {
      const winner = this.seats[h.players[b.winner].seat]!;
      for (const d of b.debts) {
        const payer = this.seats[h.players[d.payer].seat]!;
        const amt = Math.min(d.amount, payer.stack);
        payer.stack -= amt;
        winner.stack += amt;
        report.debtsPaid.push({ payer: payer.playerId, to: winner.playerId, amount: amt });
      }
    }

    {
      // Busted this hand (tournaments, and cash games once the rebuys run out) (after bounties, which can't take a stack below zero).
      for (const p of h.players) {
        const s = this.seats[p.seat]!;
        if (s.stack === 0 && !this.bustOrder.includes(s.playerId)) this.bustOrder.push(s.playerId);
      }
    }
    this.handNo++;
    this.moveButton();
    return report;
  }

  private moveButton() {
    const n = this.seats.length;
    for (let k = 1; k <= n; k++) {
      const i = (this.button + k) % n;
      if (this.seats[i] && this.seats[i]!.stack > 0) {
        this.button = i;
        return;
      }
    }
  }
}
