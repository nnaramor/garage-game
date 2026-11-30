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
}

export const DEFAULT_RULES: SessionRules = { sb: 1, bb: 2, buyIn: 100, rebuyAmount: 50, rebuyBelow: 0, sevenDeuceBounty: 1 };

export interface SessionSeat {
  playerId: string;
  stack: number;
  /** Total money put on the table this session (buy-in + rebuys). */
  invested: number;
  rebuys: number;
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
    this.seats[seat] = { playerId, stack: this.rules.buyIn, invested: this.rules.buyIn, rebuys: 0 };
  }

  /** Leave the table. Returns the seat record so the session result keeps their net. */
  leave(playerId: string): SessionSeat | null {
    const i = this.seats.findIndex((s) => s?.playerId === playerId);
    if (i < 0) return null;
    const s = this.seats[i];
    this.seats[i] = null;
    return s;
  }

  seatOf(playerId: string): SessionSeat | undefined {
    return this.seats.find((s) => s?.playerId === playerId) ?? undefined;
  }

  net(playerId: string): number {
    const s = this.seatOf(playerId);
    return s ? s.stack - s.invested : 0;
  }

  newHand(extra: Partial<HandConfig> = {}): Hand {
    if (this.current && !this.current.done) throw new Error('Hand in progress');
    const seats = this.seats.map((s) => (s && s.stack > 0 ? { playerId: s.playerId, stack: s.stack } : null));
    this.current = new Hand({
      sb: this.rules.sb, bb: this.rules.bb, seats, button: this.button,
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
    // Rebuys first, so bounty IOUs come out of the new chips.
    for (const s of this.seats) {
      if (!s) continue;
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
