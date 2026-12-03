import { makeRng, shuffle, type Rng } from '../engine/rng';
import type { SessionRules } from '../engine/session';
import { GameController, HERO, type GameSnapshot } from '../game/controller';
import type { InfoMode } from '../db/records';
import { makeProfile, sliders } from '../profiles/build';
import type { Archetype, Profile } from '../profiles/types';

/**
 * The casino: what the season's prize buys. A real-feeling multi-table tournament against strangers in
 * card-room style. You play your table; the other tables play a hand every time you do, players bust,
 * tables break, and the last nine meet at the final table. Roughly the top 15% get paid.
 * Simplifications, on purpose: no antes (the engine has none, so the blinds climb a little faster), and
 * the bots don't change their play near the money.
 */
export interface CasinoEvent {
  id: 'daily' | 'weekend';
  name: string;
  /** What the event costs (your ticket covers it). */
  entry: number;
  /** The house's cut of each entry. */
  feePct: number;
  field: number;
  startingStack: number;
  handsPerLevel: number;
  levels: [number, number][];
  /** Share of the prize pool for 1st, 2nd, … (sums to 1). */
  payouts: number[];
}

const LEVELS: [number, number][] = [
  [100, 200], [100, 300], [200, 400], [200, 500], [300, 600], [400, 800], [500, 1000], [600, 1200],
  [800, 1600], [1000, 2000], [1200, 2500], [1500, 3000], [2000, 4000], [2500, 5000], [3000, 6000],
  [4000, 8000], [5000, 10000], [6000, 12000], [8000, 16000], [10000, 20000], [15000, 30000], [20000, 40000],
  [25000, 50000], [30000, 60000], [40000, 80000], [50000, 100000],
];

export const CASINO_EVENTS: Record<CasinoEvent['id'], CasinoEvent> = {
  daily: {
    id: 'daily', name: 'The Daily Deepstack', entry: 540, feePct: 0.12, field: 36, startingStack: 20000, handsPerLevel: 10,
    levels: LEVELS, payouts: [0.4, 0.25, 0.17, 0.11, 0.07],
  },
  weekend: {
    id: 'weekend', name: 'The Weekend Main Event', entry: 1080, feePct: 0.1, field: 54, startingStack: 30000, handsPerLevel: 10,
    levels: LEVELS, payouts: [0.3, 0.19, 0.135, 0.1, 0.08, 0.065, 0.055, 0.045, 0.03],
  },
};

/** The biggest event your ticket covers. */
export const eventFor = (ticket: number): CasinoEvent => (ticket >= CASINO_EVENTS.weekend.entry ? CASINO_EVENTS.weekend : CASINO_EVENTS.daily);

export const prizePool = (e: CasinoEvent) => Math.round(e.entry * e.field * (1 - e.feePct));
/** Dollars for each paid place, whole dollars, adding up to the pool. */
export function payoutTable(e: CasinoEvent): number[] {
  const pool = prizePool(e);
  const pays = e.payouts.map((p) => Math.floor(pool * p));
  pays[0] += pool - pays.reduce((a, b) => a + b, 0);
  return pays;
}
export const payoutFor = (e: CasinoEvent, place: number) => payoutTable(e)[place - 1] ?? 0;

export const casinoRules = (e: CasinoEvent): SessionRules => ({
  sb: e.levels[0][0], bb: e.levels[0][1], buyIn: e.startingStack, rebuyAmount: 0, rebuyBelow: 0, sevenDeuceBounty: 0, rake: 0,
  tournament: { levels: e.levels, handsPerLevel: e.handsPerLevel }, chipsOnly: true,
});

// Made-up names for the casino crowd: first name and last initial, so nobody's mistaken for someone at home.
const FIRST = ['Marco', 'Dmitri', 'Lena', 'Tyrell', 'Hiro', 'Priya', 'Gustavo', 'Ingrid', 'Darnell', 'Yusuf', 'Colette', 'Brandt', 'Wesley', 'Mei', 'Rafael',
  'Oksana', 'Terrence', 'Annika', 'Desmond', 'Lucia', 'Arjun', 'Fiona', 'Kwame', 'Sven', 'Bianca', 'Omar', 'Helga', 'Jun', 'Thaddeus', 'Ximena',
  'Cormac', 'Nadia', 'Leopold', 'Soraya', 'Ezekiel', 'Paloma', 'Anders', 'Keiko', 'Benedict', 'Zora', 'Callum', 'Ines', 'Rocco', 'Saoirse', 'Dariusz',
  'Lorenzo', 'Esme', 'Kofi', 'Magnus', 'Tamsin', 'Ignacio', 'Wren', 'Ravi', 'Odette', 'Stellan', 'Imani', 'Fabian', 'Greer'];
const LAST = 'ABCDEFGHJKLMNPRSTVWZ';
const WOMEN = new Set(['Lena', 'Priya', 'Ingrid', 'Colette', 'Mei', 'Oksana', 'Annika', 'Lucia', 'Fiona', 'Bianca', 'Helga', 'Ximena', 'Nadia', 'Soraya', 'Paloma', 'Keiko', 'Zora', 'Ines', 'Saoirse', 'Esme', 'Tamsin', 'Wren', 'Odette', 'Imani', 'Greer']);

/** A card-room crowd: more solid regulars than the garage gets, some rocks, some fish, a few maniacs. */
export function casinoField(n: number, rng: Rng): Profile[] {
  const names = shuffle([...FIRST], rng);
  const tri = () => (rng.next() + rng.next()) / 2;
  return Array.from({ length: n }, (_, i) => {
    const first = names[i % names.length];
    const name = `${first} ${LAST[rng.int(LAST.length)]}.`;
    const r = rng.next();
    let archetype: Archetype;
    let v: number[];
    if (r < 0.35) { archetype = 'TAG'; v = [3 + 3 * tri(), 5 + 3 * tri(), 6 + 4 * tri(), 3 + 3 * tri(), 3 + 4 * tri(), 2 + 3 * tri(), 6 + 4 * tri(), 1 + 2 * tri()]; }
    else if (r < 0.6) { archetype = 'rock'; v = [1 + 3 * tri(), 2 + 3 * tri(), 4 + 4 * tri(), 2 + 3 * tri(), 1 + 3 * tri(), 2 + 3 * tri(), 6 + 4 * tri(), 1 + 2 * tri()]; }
    else if (r < 0.85) { archetype = 'station'; v = [6 + 4 * tri(), 1 + 3 * tri(), 1 + 4 * tri(), 6 + 4 * tri(), 1 + 3 * tri(), 3 + 4 * tri(), 3 + 5 * tri(), 1 + 3 * tri()]; }
    else { archetype = 'maniac'; v = [7 + 3 * tri(), 7 + 3 * tri(), 3 + 4 * tri(), 4 + 4 * tri(), 6 + 4 * tri(), 4 + 5 * tri(), 4 + 5 * tri(), 1 + 4 * tri()]; }
    return makeProfile({
      id: `cz_${i}`, name, gender: WOMEN.has(first) ? 'f' : 'm', chattiness: 0.1 + 0.3 * rng.next(),
      sliders: sliders(v.map((x) => Math.max(1, Math.min(10, Math.round(x)))), 'low'), archetype: 'unknown', hiddenArchetype: archetype, neighbor: true, drift: false,
    });
  });
}

export interface CasinoNews { text: string; you?: boolean }

/** A whole event, between hands, for picking up later. */
export interface CasinoSnapshot {
  eventId: CasinoEvent['id'];
  heroTableNo: number;
  rngState: number;
  field: Profile[];
  places: [string, number][];
  tables: { n: number; game: GameSnapshot; seen: number }[];
}

/**
 * One event in progress. Tables play in lockstep: one hand at your table, one hand at every other table.
 * Then busted players get their places, and tables break and rebalance like a real tournament floor.
 */
export class CasinoRun {
  readonly event: CasinoEvent;
  readonly tables: { n: number; game: GameController }[] = [];
  /** Finishing place of everyone who's out (and the winner, at the end). */
  readonly places = new Map<string, number>();
  readonly names = new Map<string, string>();
  private seen = new Map<GameController, number>();
  private rng: Rng;
  heroTableNo = 1;
  /** Everyone who entered (for rebuilding tables when resuming). */
  readonly field: Profile[];

  constructor(event: CasinoEvent, seed: number, mode: InfoMode, extras: Profile[] = []) {
    this.event = event;
    this.rng = makeRng(seed);
    const field = [...extras.slice(0, 3), ...casinoField(event.field - 1 - Math.min(3, extras.length), this.rng)];
    this.field = field;
    if (event.field === 0) return; // only when rebuilding from a snapshot
    for (const p of field) this.names.set(p.id, p.name);
    this.names.set(HERO, 'You');
    const nTables = Math.ceil(event.field / 9);
    const order = shuffle(field.map((p) => p.id), this.rng);
    // You take a seat at a random table; everyone else is dealt round the tables evenly.
    this.heroTableNo = 1 + this.rng.int(nTables);
    const byTable: string[][] = Array.from({ length: nTables }, () => []);
    let k = 0;
    for (const id of order) {
      while (byTable[k % nTables].length >= (k % nTables === this.heroTableNo - 1 ? 8 : 9)) k++;
      byTable[k % nTables].push(id);
      k++;
    }
    byTable.forEach((ids, t) => {
      const hero = t === this.heroTableNo - 1;
      const game = new GameController(field, {
        roster: ids, neighbors: 0, mode: hero ? mode : 'blind', style: 'cardroom', rules: casinoRules(event), seed: this.rng.int(2 ** 30), noHero: !hero,
      });
      this.tables.push({ n: t + 1, game });
      this.seen.set(game, 0);
    });
  }

  get heroGame(): GameController { return this.tables.find((t) => t.n === this.heroTableNo)!.game; }

  /** Everyone still with chips, across all tables. */
  aliveIds(): string[] {
    return this.tables.flatMap((t) => t.game.session.seats.filter((s) => s && s.stack > 0).map((s) => s!.playerId));
  }
  get alive() { return this.aliveIds().length; }
  get paidPlaces() { return this.event.payouts.length; }
  get heroAlive() { return this.aliveIds().includes(HERO); }
  get over() { return this.alive <= 1; }

  /** Record new bust-outs from every table: smaller starting stacks that hand finish lower. */
  private collectBusts(news: CasinoNews[]) {
    const fresh: string[] = [];
    for (const t of this.tables) {
      const bo = t.game.session.bustOrder;
      const from = this.seen.get(t.game) ?? 0;
      fresh.push(...bo.slice(from));
      this.seen.set(t.game, bo.length);
    }
    let place = this.alive + fresh.length;
    for (const id of fresh) {
      if (this.places.has(id)) continue;
      this.places.set(id, place);
      const pay = payoutFor(this.event, place);
      if (id === HERO) news.push({ text: `You're out in ${ordinal(place)}${pay ? `, for $${pay.toLocaleString('en-US')}` : ''}.`, you: true });
      else if (pay) news.push({ text: `${this.names.get(id)} out in ${ordinal(place)} ($${pay.toLocaleString('en-US')}).` });
      place--;
    }
    const left = this.alive;
    if (fresh.length && left === this.paidPlaces + 1) news.push({ text: `${left} left: on the bubble. The next one out gets nothing.` });
    if (fresh.length && left === this.paidPlaces && !this.places.has(HERO)) news.push({ text: 'Through the bubble. You’re in the money!', you: true });
    if (this.over) {
      const w = this.aliveIds()[0];
      if (w) this.places.set(w, 1);
    }
  }

  private liveTables() { return this.tables.filter((t) => t.game.session.seats.some((s) => s && s.stack > 0)); }
  private count(g: GameController) { return g.session.seats.filter((s) => s && s.stack > 0).length; }
  private free(g: GameController) { return g.session.seats.filter((s) => !s).length; }

  /** Clear busted players out of their seats, break tables that aren't needed, and even out the rest. */
  private balance(news: CasinoNews[]) {
    for (const t of this.tables) {
      // Busted players leave their seats (you too: once you're out the rest plays without you).
      for (const s of [...t.game.session.seats]) if (s && s.stack === 0) { if (s.playerId === HERO) t.game.session.leave(HERO); else t.game.transferOut(s.playerId); }
    }
    const heroT = this.heroAlive ? this.heroGame : null;
    const move = (from: GameController, id: string, to: { n: number; game: GameController }) => {
      const x = from.transferOut(id);
      if (x && !to.game.transferIn(x)) throw new Error('No seat');
    };
    // Break tables while the field fits on fewer.
    for (let guard = 0; guard < 20; guard++) {
      const live = this.liveTables();
      if (live.length <= Math.ceil(this.alive / 9)) break;
      const breakable = live.filter((t) => t.game !== heroT).sort((a, b) => this.count(a.game) - this.count(b.game));
      const victim = breakable[0];
      if (!victim) break;
      const ids = victim.game.session.seats.filter((s) => s && s.stack > 0).map((s) => s!.playerId);
      let moved = 0;
      for (const id of ids) {
        const to = this.liveTables().filter((t) => t !== victim && this.free(t.game) > 0).sort((a, b) => this.count(a.game) - this.count(b.game))[0];
        if (to) { move(victim.game, id, to); moved++; }
      }
      if (moved < ids.length) throw new Error(`Couldn't seat everyone from table ${victim.n}: ${this.tables.map((t) => `${t.n}:${this.count(t.game)}/${9 - this.free(t.game)}`).join(' ')}`);
      const final = this.liveTables().length === 1;
      news.push({ text: final ? `Final table! Table ${victim.n} broke and the last ${this.alive} are together.` : `Table ${victim.n} broke; its players are moving.` , you: final });
    }
    // Keep tables within two players of each other (you never move).
    for (let guard = 0; guard < 20; guard++) {
      const live = this.liveTables().sort((a, b) => this.count(a.game) - this.count(b.game));
      const small = live[0], big = live[live.length - 1];
      if (!small || this.count(big.game) - this.count(small.game) < 3 || this.free(small.game) === 0) break;
      const id = big.game.session.seats.find((s) => s && s.stack > 0 && s.playerId !== HERO)?.playerId;
      if (!id) break;
      move(big.game, id, small);
      if (small.game === heroT) news.push({ text: `${this.names.get(id)} moves to your table.` });
    }
  }

  /** After a hand at your table: every other table plays one hand, then busts and table moves. */
  afterHand(): CasinoNews[] {
    const news: CasinoNews[] = [];
    for (const t of this.tables) {
      if (t.game === this.heroGame && this.heroAlive) continue;
      playOneHand(t.game);
    }
    this.collectBusts(news);
    if (!this.over) this.balance(news);
    return news;
  }

  /** Run the rest of the event with no input from you (after you bust, or to finish fast). */
  playOut(): void {
    for (let guard = 0; guard < 5000 && !this.over; guard++) {
      if (this.liveTables().every((t) => t.game.tournamentOver)) { this.settleByStacks(); return; }
      for (const t of this.liveTables()) playOneHand(t.game, true);
      const news: CasinoNews[] = [];
      this.collectBusts(news);
      if (!this.over) this.balance(news);
    }
  }

  /** The last level ran out with players left: finish in order of chips. */
  settleByStacks(): void {
    const left = this.tables.flatMap((t) => t.game.session.seats.filter((s) => s && s.stack > 0).map((s) => s!))
      .filter((s) => !this.places.has(s.playerId)).sort((a, b) => b.stack - a.stack);
    left.forEach((s, k) => this.places.set(s.playerId, k + 1));
  }

  /** Done: one player left, or the last level is over everywhere. */
  get finished(): boolean {
    return this.over || this.liveTables().every((t) => t.game.tournamentOver);
  }

  get heroPlace(): number | null { return this.places.get(HERO) ?? null; }

  /** Take between hands (after `afterHand`). */
  snapshot(): CasinoSnapshot {
    return {
      eventId: this.event.id, heroTableNo: this.heroTableNo, rngState: this.rng.state(), field: this.field,
      places: [...this.places.entries()],
      tables: this.tables.map((t) => ({ n: t.n, game: t.game.snapshot(), seen: this.seen.get(t.game) ?? 0 })),
    };
  }

  static restore(s: CasinoSnapshot): CasinoRun {
    const event = CASINO_EVENTS[s.eventId];
    // Build an empty shell, then fill it from the snapshot.
    const run = new CasinoRun({ ...event, field: 0 }, 1, 'blind');
    (run as { event: CasinoEvent }).event = event;
    (run as unknown as { field: Profile[] }).field = s.field;
    run.rng = makeRng(s.rngState);
    run.heroTableNo = s.heroTableNo;
    for (const p of s.field) run.names.set(p.id, p.name);
    run.names.set(HERO, 'You');
    for (const [id, pl] of s.places) run.places.set(id, pl);
    for (const t of s.tables) {
      const game = GameController.restore(t.game, s.field);
      run.tables.push({ n: t.n, game });
      run.seen.set(game, t.seen);
    }
    return run;
  }
}

/** One hand at a table, bots acting (and you folding, if you're there but not playing). */
function playOneHand(g: GameController, heroFolds = false) {
  if (g.session.occupied().length < 2) return;
  if (g.hand && !g.hand.done) return;
  if (g.tournamentOver) return;
  const h = g.startHand();
  while (!h.done) {
    if (g.isHeroTurn()) {
      if (!heroFolds) return; // shouldn't happen: your table isn't driven from here
      g.heroAct(h.legal().canCheck ? { type: 'check' } : { type: 'fold' });
    } else g.botStep();
  }
  g.finishHand();
}

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th'}`;
