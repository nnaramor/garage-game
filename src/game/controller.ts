import type { Card } from '../engine/cards';
import { Hand, type Action } from '../engine/hand';
import { Session, type SessionRules, type SessionSeat, type SessionSnapshot } from '../engine/session';
import { makeRng, deriveSeed, type Rng } from '../engine/rng';
import { computeEquity } from '../equity/equity';
import { dealBot, decide, type BotHandState } from '../bots/bot';
import { positionLabels } from '../bots/positions';
import { newRuntime, afterHand, currentState, effectiveSliders, type BotRuntime } from '../bots/runtime';
import { rollNeighbor } from '../profiles/neighbor';
import { TABLE_STYLES, type TableStyle } from '../bots/style';
import { emptyTendencies, updateReads, type HeroTendencies, type Reads } from '../bots/adapt';
import { drawOuts } from '../equity/outs';
import { evaluate, categoryOf, Cat } from '../engine/evaluator';
import type { Bucket, Profile } from '../profiles/types';
import { scareOf, hadIt, noticeChance, peekPrior, readFromBelief, learnsPeeks, learnPeek, peekReadAt, memoryOf, relationOf, botPeekChance, noLookCredence, type PeekEvent, type BotPeek, type NoLookClaim } from '../bots/peek';
import { blindChance, straddleChance } from '../bots/policy';
import { ENGINE_VERSION, type HandRecord, type InfoMode, type SessionRecord } from '../db/records';

export const HERO = 'hero';

export interface SessionSetup {
  /** Profile ids of the players who showed up. */
  roster: string[];
  /** How many random neighbors to seat. */
  neighbors: number;
  mode: InfoMode;
  rules: SessionRules;
  /** How the table plays preflop. Default: home game. */
  style?: TableStyle['id'];
  seed?: number;
  /** A tourney night of a season (the rules carry the freezeout and the rake), or its final table. */
  season?: { seasonId: string; night: number; final?: boolean };
  /** Bots only (a final table you didn't make): you don't sit down. */
  noHero?: boolean;
}

export interface GameSnapshot {
  setup: SessionSetup;
  profiles: Profile[];
  runtimes: [string, BotRuntime][];
  reads: [string, Reads][];
  seen: [string, { dealt: number; played: number; raised: number }][];
  tendencies: HeroTendencies;
  record: SessionRecord;
  corrections: number;
  prevBounties: string[];
  session: SessionSnapshot;
}

export interface StateChange {
  playerId: string;
  from: string | null;
  to: string;
}

/**
 * Runs one session: seating, dealing, bot decisions, bot states between hands.
 * Pure game logic with no UI or storage; the store wraps it.
 */
export class GameController {
  readonly session: Session;
  readonly mode: InfoMode;
  readonly style: TableStyle;
  readonly profiles = new Map<string, Profile>();
  readonly runtimes = new Map<string, BotRuntime>();
  readonly record: SessionRecord;
  hand: Hand | null = null;
  labels: string[] = [];
  private botStates = new Map<string, BotHandState>();
  private botRng: Rng = makeRng(1);
  private stateAtDeal: Record<string, string> = {};
  private voluntary = new Set<string>();
  private handStartedAt = '';
  /** The most recent bot decision, for banter. */
  lastDecision: { seq: number; idx: number; playerId: string; action: Action; bucket?: Bucket; street: string; facing: boolean } | null = null;
  private decisionSeq = 0;
  /** Who won a 7-2 bounty in the last finished hand (player ids). */
  prevBounties: string[] = [];
  /** Times the rules guy corrected you this session. */
  corrections = 0;
  /** Bot state changes from the last finished hand (for tells and banter). */
  lastChanges: StateChange[] = [];
  /** What the table has seen you do this session. */
  readonly tendencies: HeroTendencies = emptyTendencies();
  /** Each adapting bot's read on you. */
  readonly reads = new Map<string, Reads>();
  /** Bots that formed a new read on you in the last hand. */
  newReads: string[] = [];
  /** Peek mode: your looks at your cards this hand (after the flop) and who caught them. */
  peeks: PeekEvent[] = [];
  /** You chose to straddle (or double straddle, if the player before you does) next hand. Cleared each deal. */
  heroStraddleNext = false;
  private _peekMode = false;
  /** Peek mode is on (set by the table screen): your cards are face down and looking is something you do. */
  get peekMode(): boolean { return this._peekMode; }
  set peekMode(on: boolean) {
    this._peekMode = on;
    if (!on) this.peekedThisHand = true; // face-up cards count as looked
  }
  /** You said "haven't even looked" this hand, and how each player took it. */
  noLookClaim: NoLookClaim | null = null;
  /** Bots that looked at their cards again this hand, as each street came. */
  botPeeks: BotPeek[] = [];
  /** Did you look at your cards at all this hand (peek mode)? */
  private peekedThisHand = false;
  /** Hands dealt and hands played voluntarily, per player, this session. */
  readonly seen = new Map<string, { dealt: number; played: number; raised: number }>();

  /** The setup this game was built from, with the seed it actually used (for resuming). */
  readonly setup: SessionSetup;

  constructor(allProfiles: Profile[], setup: SessionSetup) {
    const seed = setup.seed ?? (Date.now() % 2 ** 31);
    this.setup = { ...setup, seed };
    const rng = makeRng(deriveSeed(seed, 'setup'));
    const chosen = setup.roster.map((id) => allProfiles.find((p) => p.id === id)).filter((p): p is Profile => !!p);
    for (let i = 0; i < setup.neighbors; i++) chosen.push(rollNeighbor(rng, chosen.map((p) => p.name), `nb_${seed.toString(36)}_${i}`));
    if (chosen.length > (setup.noHero ? 9 : 8)) throw new Error('A table seats 9');
    if (chosen.length < 1) throw new Error('Pick at least one opponent');

    // Random seating; empty seats stay empty.
    const seats: (string | null)[] = new Array(9).fill(null);
    const ids = setup.noHero ? chosen.map((p) => p.id) : [HERO, ...chosen.map((p) => p.id)];
    const order = [...Array(9).keys()].sort(() => rng.next() - 0.5);
    ids.forEach((id, k) => (seats[order[k]] = id));

    for (const p of chosen) {
      this.profiles.set(p.id, p);
      this.runtimes.set(p.id, newRuntime(p, rng));
      this.reads.set(p.id, { drawChaser: false });
    }
    this.mode = setup.mode;
    this.style = TABLE_STYLES[setup.style ?? 'garage'];
    this.session = new Session(
      setup.rules,
      seats.flatMap((id, seat) => (id ? [{ playerId: id, seat }] : [])),
      seed,
    );
    this.record = {
      id: `s_${seed.toString(36)}_${Date.now().toString(36)}`,
      startedAt: new Date().toISOString(),
      seed,
      mode: setup.mode,
      rules: setup.rules,
      seats,
      realSliders: Object.fromEntries([...this.runtimes].map(([id, rt]) => [id, rt.base])),
      neighbors: Object.fromEntries(chosen.filter((p) => p.neighbor).map((p) => [p.id, { name: p.name, archetype: p.hiddenArchetype ?? 'unknown' }])),
      hands: 0,
      net: {},
      rebuys: {},
      sevenDeuceWins: {},
      ...(setup.season ? { season: { ...setup.season, endedLevel: 0, bustOrder: [], winner: null } } : {}),
    };
  }

  get heroSeat(): number {
    return this.session.seats.findIndex((s) => s?.playerId === HERO);
  }

  nameOf(id: string): string {
    return id === HERO ? 'You' : this.profiles.get(id)?.name ?? id;
  }

  /** Visible physical tell for a bot right now (dozing, on the phone). */
  tellOf(id: string): 'dozing' | 'phone' | null {
    const p = this.profiles.get(id);
    const rt = this.runtimes.get(id);
    if (!p || !rt) return null;
    const t = currentState(rt, p)?.tell;
    return t === 'dozing' || t === 'phone' ? t : null;
  }

  stateName(id: string): string | null {
    const p = this.profiles.get(id);
    const rt = this.runtimes.get(id);
    return p && rt ? currentState(rt, p)?.name ?? null : null;
  }

  startHand(): Hand {
    // Straddles: cash games only, and each player's own choice. Bots roll from their own seed.
    let straddle: ((id: string, level: 1 | 2) => boolean) | undefined;
    if (!this.session.rules.tournament) {
      const rng = makeRng(deriveSeed(this.session.botSeed(), 'straddle'));
      const hero = this.heroStraddleNext;
      straddle = (id, level) => {
        if (id === HERO) return hero;
        // Bots don't straddle short.
        if ((this.session.seatOf(id)?.stack ?? 0) < 10 * this.session.blinds[1] * 2 ** level) return false;
        const prof = this.profiles.get(id), rt = this.runtimes.get(id);
        if (!prof || !rt) return false;
        const v = effectiveSliders(rt, prof);
        return rng.next() < straddleChance(v, level, prof.straddle) * (this.style.id === 'garage' ? 1 : 0.4);
      };
    }
    this.heroStraddleNext = false;
    const h = this.session.newHand(straddle ? { straddle } : {});
    this.hand = h;
    this.labels = positionLabels(h.players.length);
    this.botRng = makeRng(this.session.botSeed());
    this.botStates.clear();
    this.voluntary.clear();
    this.handStartedAt = new Date().toISOString();
    this.stateAtDeal = {};
    this.peeks = [];
    this.botPeeks = [];
    this.noLookClaim = null;
    this.peekedThisHand = false;
    // Show-offs sometimes play a hand blind. Its own seed, so nobody else's dice move.
    const blindRng = makeRng(deriveSeed(this.session.botSeed(), 'blind'));
    for (const p of h.players) {
      if (p.playerId === HERO) continue;
      const prof = this.profiles.get(p.playerId)!;
      const rt = this.runtimes.get(p.playerId)!;
      const hs = dealBot(rt, prof, p.hole, this.botRng);
      // Home games only: nobody plays blind at the card room.
      if (blindRng.next() < blindChance(effectiveSliders(rt, prof).swagger) && this.style.id === 'garage') { hs.blind = true; hs.swagger = false; }
      this.botStates.set(p.playerId, hs);
      this.stateAtDeal[p.playerId] = rt.stateId ?? '';
    }
    return h;
  }

  /**
   * Where you sit next hand, if it's a straddle seat: 'straddle' right after the big blind, 'double' the seat after
   * that (you may double only if the straddle seat does). Null in tournaments, heads-up, or any other seat.
   * Asked between hands, before the button moves, so it works out where the button goes.
   */
  straddleSeatNext(): 'straddle' | 'double' | null {
    const s = this.session;
    if (s.rules.tournament) return null;
    const seats = s.seats;
    const n = seats.length;
    // Cash games: anyone broke rebuys, so everyone with chips or a rebuy left is dealt in.
    const sat = (i: number) => {
      const x = seats[i];
      if (!x) return false;
      const live = this.hand?.done ? this.hand.players.find((p) => p.playerId === x.playerId) : undefined;
      return (live ? live.stack : x.stack) > 0 || s.canRebuy(x);
    };
    let btn = s.button;
    if (this.hand?.done) {
      for (let k = 1; k <= n; k++) { const i = (s.button + k) % n; if (sat(i)) { btn = i; break; } }
    }
    const order: string[] = [];
    for (let k = 1; k <= n; k++) { const i = (btn + k) % n; if (sat(i)) order.push(seats[i]!.playerId); }
    if (order.length < 3) return null;
    const k = order.indexOf(HERO);
    if (k === 2) return 'straddle';
    if (k === 3 && order.length >= 4) return 'double';
    return null;
  }

  get heroIdx(): number {
    return this.hand ? this.hand.players.findIndex((p) => p.playerId === HERO) : -1;
  }

  isHeroTurn(): boolean {
    return !!this.hand && !this.hand.done && this.hand.toAct === this.heroIdx;
  }

  private noteVoluntary(idx: number, a: Action) {
    const h = this.hand!;
    if (h.street === 'preflop' && (a.type === 'call' || a.type === 'raise')) this.voluntary.add(h.players[idx].playerId);
  }

  /** Let the bot whose turn it is act. Returns the action taken. */
  botStep(): Action {
    const h = this.hand!;
    const i = h.toAct;
    const id = h.players[i].playerId;
    if (id === HERO) throw new Error("It's your turn");
    const street = h.street;
    const facing = !h.legal().canCheck;
    const { action, dist } = decide(h, i, this.labels, this.profiles.get(id)!, this.runtimes.get(id)!, this.botStates.get(id)!, this.botRng, this.style, this.spotExtras(i));
    this.noteVoluntary(i, action);
    const boardBefore = h.board.length;
    h.act(action);
    this.afterAct(boardBefore);
    this.lastDecision = { seq: ++this.decisionSeq, idx: i, playerId: id, action, bucket: dist.bucket, street, facing };
    return action;
  }

  /** Extra spot information for a bot's decision: its reads on you, and whether it caught you peeking. */
  spotExtras(idx: number) {
    return this.spotExtrasAt(idx, this.hand!.events.length);
  }

  /** The same, as it stood before the action at `eventIndex` (for reading a range back through the hand). */
  spotExtrasAt(idx: number, eventIndex: number) {
    const id = this.hand!.players[idx].playerId;
    const claim = this.noLookClaim && this.noLookClaim.at <= eventIndex ? this.noLookClaim.verdicts.find((x) => x.id === id) : undefined;
    return {
      reads: this.reads.get(id), heroIdx: this.heroIdx, tournament: !!this.session.rules.tournament, peek: peekReadAt(this.peeks, id, eventIndex),
      noLook: claim && !claim.caught ? claim.credence : undefined,
      blind: this.botStates.get(id)?.blind || undefined,
    };
  }

  /**
   * You looked at your cards. Before the flop that's just looking; after it, each bot may catch it (by attention;
   * not while dozing or on the phone) and, after a scary card, read something into it. Rolled from its own seed so
   * the bots' decisions stay the same whether or not you peek.
   */
  heroPeek(): PeekEvent | null {
    const h = this.hand;
    const hi = this.heroIdx;
    if (!h || h.done || hi < 0 || h.players[hi].folded) return null;
    this.peekedThisHand = true;
    // Looks at the deal can be seen too; they mean nothing, but they're what catches a "haven't looked" lie.
    const rng = makeRng(deriveSeed(this.session.botSeed(), `peek${this.peeks.length}`));
    const scare = scareOf(h.board);
    const seen: PeekEvent['seen'] = [];
    for (const p of h.players) {
      if (p.playerId === HERO) continue;
      const prof = this.profiles.get(p.playerId)!;
      const rt = this.runtimes.get(p.playerId)!;
      const roll = rng.next();
      if (this.tellOf(p.playerId) || roll >= noticeChance(effectiveSliders(rt, prof).attention)) continue;
      const reads = this.reads.get(p.playerId)!;
      const belief = reads.peekBelief ?? peekPrior(effectiveSliders(rt, prof).skill);
      seen.push({ id: p.playerId, read: scare ? readFromBelief(belief) : null });
    }
    const ev: PeekEvent = { street: h.street, at: h.events.length, boardLen: h.board.length, scare, seen };
    this.peeks.push(ev);
    return ev;
  }

  /**
   * A new street came (and there's still betting to do): forgetful bots may look at their cards again, mostly when
   * the card might have helped them. From its own seed, so it never touches the bots' decisions.
   */
  private afterAct(boardBefore: number) {
    const h = this.hand!;
    if (h.done || h.board.length <= boardBefore || h.board.length < 3) return;
    const rng = makeRng(deriveSeed(this.session.botSeed(), `botpeek${h.board.length}`));
    for (const p of h.players) {
      const roll = rng.next();
      if (p.playerId === HERO || p.folded || p.allIn || this.botStates.get(p.playerId)?.blind) continue;
      const prof = this.profiles.get(p.playerId)!;
      const rt = this.runtimes.get(p.playerId)!;
      if (this.tellOf(p.playerId) === 'dozing') continue;
      const chance = botPeekChance(memoryOf(prof, effectiveSliders(rt, prof)), relationOf(p.hole, h.board));
      if (roll < chance) this.botPeeks.push({ playerId: p.playerId, street: h.street, at: h.events.length, boardLen: h.board.length });
    }
  }

  /** Did this bot look at its cards again on the street being played? */
  botPeekedNow(id: string): boolean {
    const h = this.hand;
    return !!h && !h.done && this.botPeeks.some((b) => b.playerId === id && b.boardLen === h.board.length);
  }

  /**
   * Did this bot catch you peeking this hand (shown as an eye on its seat)? After the flop, any look; a look at the
   * deal only matters (and only shows) once you've said you haven't looked.
   */
  sawPeek(id: string): boolean {
    return this.peeks.some((p) => (p.street !== 'preflop' || this.noLookClaim) && p.seen.some((s) => s.id === id));
  }

  /** Have you not looked at your cards at all this hand? (Peek mode only.) */
  get heroNeverLooked(): boolean {
    return this.peekMode && !this.peekedThisHand;
  }

  /** Can you say "haven't even looked" now? Once a hand, while you're in it. True or not is up to you. */
  canClaimNoLook(): boolean {
    const h = this.hand;
    const hi = this.heroIdx;
    return this.peekMode && !!h && !h.done && hi >= 0 && !h.players[hi].folded && !this.noLookClaim;
  }

  /**
   * You say you haven't looked. Anyone who saw you look this hand knows better; the rest believe you as much as
   * their skill lets them, and believers play you as any two cards from here on.
   */
  heroClaimNoLook(): NoLookClaim | null {
    if (!this.canClaimNoLook()) return null;
    const h = this.hand!;
    const verdicts = h.players.filter((p) => p.playerId !== HERO).map((p) => {
      const caught = this.peeks.some((pk) => pk.seen.some((s) => s.id === p.playerId));
      const prof = this.profiles.get(p.playerId)!, rt = this.runtimes.get(p.playerId)!;
      return { id: p.playerId, caught, credence: caught ? 0 : noLookCredence(effectiveSliders(rt, prof).skill) };
    });
    this.noLookClaim = { at: h.events.length, honest: !this.peekedThisHand, verdicts };
    return this.noLookClaim;
  }

  /** Bots playing this hand blind. */
  blindBots(): string[] {
    return [...this.botStates].filter(([, s]) => s.blind).map(([id]) => id);
  }

  /** After a showdown, bots that caught a scary-card peek see what you had and (if sharp enough) update, once a hand. */
  private learnFromPeeks() {
    const h = this.hand!;
    const hi = this.heroIdx;
    // Only a bot that sees your cards learns: you showed them at the end.
    if (hi < 0 || !h.events.some((e) => e.kind === 'show' && e.player === hi)) return;
    const hole = h.players[hi].hole;
    // Each bot learns from the last scary-card look it caught.
    const lesson = new Map<string, boolean>();
    for (const pk of this.peeks) {
      if (!pk.scare) continue;
      const had = hadIt(hole, h.board.slice(0, pk.boardLen), pk.scare);
      for (const s of pk.seen) lesson.set(s.id, had);
    }
    for (const [id, had] of lesson) {
      const prof = this.profiles.get(id), rt = this.runtimes.get(id), reads = this.reads.get(id);
      if (!prof || !rt || !reads) continue;
      const v = effectiveSliders(rt, prof);
      const before = reads.peekBelief ?? peekPrior(v.skill);
      reads.peekBelief = learnsPeeks(v.skill, v.attention) ? learnPeek(before, had) : before;
    }
  }

  /** Did you just face a bet with a straight or flush draw? Used for the table's read on you. */
  private noteDrawSpot(a: Action) {
    const h = this.hand!;
    if (h.street !== 'flop' && h.street !== 'turn') return;
    const L = h.legal();
    if (L.canCheck) return;
    const hole = h.players[this.heroIdx].hole;
    if (categoryOf(evaluate([...hole, ...h.board])) >= Cat.Straight) return;
    if (drawOuts(hole, h.board).length < 4) return;
    this.tendencies.drawSpots++;
    if (a.type !== 'fold') this.tendencies.drawChases++;
  }

  heroAct(a: Action) {
    const h = this.hand!;
    if (!this.isHeroTurn()) throw new Error('Not your turn');
    this.noteDrawSpot(a);
    this.noteVoluntary(h.toAct, a);
    const boardBefore = h.board.length;
    h.act(a);
    this.afterAct(boardBefore);
  }

  /** Everyone's equity right now (Open mode). Exact on the flop and later. */
  liveEquity(): number[] | null {
    const h = this.hand;
    if (!h) return null;
    const live = h.live;
    if (live.length < 2) return null;
    const r = computeEquity({
      players: live.map((i) => ({ kind: 'hand' as const, cards: h.players[i].hole })),
      board: h.board,
      iterations: 4000,
      seed: 7,
    });
    const out = new Array(h.players.length).fill(0);
    live.forEach((i, k) => (out[i] = r.equity[k]));
    return out;
  }

  /** Did this player lose at showdown after being at least 70% to win on the turn? */
  private badBeat(idx: number): boolean {
    const h = this.hand!;
    const r = h.result!;
    if (!r.showdown || h.board.length < 5 || h.players[idx].folded) return false;
    if (r.net[idx] >= 0) return false;
    const live = h.live;
    const eq = computeEquity({ players: live.map((i) => ({ kind: 'hand' as const, cards: h.players[i].hole as Card[] })), board: h.board.slice(0, 4) });
    return eq.equity[live.indexOf(idx)] >= 0.7;
  }

  /** Settle the hand, move bot states, and return the record to store. */
  finishHand(): HandRecord {
    const h = this.hand!;
    if (!h.done || !h.result) throw new Error('Hand not finished');
    const bb = h.cfg.bb;
    const changes: StateChange[] = [];
    h.players.forEach((p, i) => {
      if (p.playerId === HERO) return;
      const prof = this.profiles.get(p.playerId)!;
      const rt = this.runtimes.get(p.playerId)!;
      const from = rt.stateId;
      const to = afterHand(rt, prof, { netBB: h.result!.net[i] / bb, voluntary: this.voluntary.has(p.playerId), badBeat: this.badBeat(i) }, this.botRng);
      if (to && to !== from) changes.push({ playerId: p.playerId, from, to });
    });
    this.lastChanges = changes;
    this.prevBounties = h.result.bounties.map((b) => h.players[b.winner].playerId);

    // Session stats and reads on you.
    for (const p of h.players) {
      const st = this.seen.get(p.playerId) ?? { dealt: 0, played: 0, raised: 0 };
      st.dealt++;
      if (this.voluntary.has(p.playerId)) st.played++;
      if (h.events.some((e) => e.kind === 'action' && e.street === 'preflop' && e.action.type === 'raise' && h.players[e.player].playerId === p.playerId)) st.raised++;
      this.seen.set(p.playerId, st);
    }
    const drawReads = [...this.reads].filter(([, r]) => r.drawChaser).map(([id]) => id);
    this.learnFromPeeks();
    this.newReads = [];
    for (const [id, reads] of this.reads) {
      if (updateReads(reads, this.profiles.get(id)!, this.runtimes.get(id)!, this.tendencies)) this.newReads.push(id);
    }

    for (const b of h.result.bounties) {
      const id = h.players[b.winner].playerId;
      this.record.sevenDeuceWins[id] = (this.record.sevenDeuceWins[id] ?? 0) + 1;
    }
    const rec: HandRecord = {
      id: `${this.record.id}_h${this.session.handNo}`,
      sessionId: this.record.id,
      handNo: this.session.handNo,
      startedAt: this.handStartedAt,
      engineVersion: ENGINE_VERSION,
      deckSeed: h.cfg.deckSeed,
      botSeed: this.session.botSeed(),
      button: h.cfg.button,
      players: h.players.map((p, i) => ({ playerId: p.playerId, seat: p.seat, startStack: p.startStack, hole: p.hole, position: this.labels[i] })),
      board: [...h.board],
      events: [...h.events],
      result: h.result,
      heroIdx: this.heroIdx,
      botStates: this.stateAtDeal,
      sb: h.cfg.sb,
      bb: h.cfg.bb,
      ...(this.session.rules.tournament ? { tournament: true } : {}),
      ...(this.session.rules.chipsOnly ? { chips: true } : {}),
      ...(this._peekMode ? { peekMode: true } : {}),
      ...(this.botPeeks.length ? { botPeeks: this.botPeeks.map((b) => ({ ...b })) } : {}),
      ...(this.noLookClaim ? { noLook: { ...this.noLookClaim, verdicts: this.noLookClaim.verdicts.map((v) => ({ ...v })) } } : {}),
      ...(this.blindBots().length ? { blindBots: this.blindBots() } : {}),
      ...(this.peeks.length ? { peeks: this.peeks.map((p) => ({ ...p, seen: p.seen.map((x) => ({ ...x })) })) } : {}),
      ...(drawReads.length ? { drawReads } : {}),
      ...(h.straddles ? { straddles: h.straddles } : {}),
    };
    const rep = this.session.finishHand();
    for (const id of rep.rebuys) this.record.rebuys[id] = (this.record.rebuys[id] ?? 0) + 1;
    this.record.hands = this.session.handNo;
    this.record.net = Object.fromEntries(this.session.seats.flatMap((s) => (s ? [[s.playerId, s.stack - s.invested]] : [])));
    return rec;
  }

  /** Multi-table events: take a player off this table between hands, with everything that travels with them. */
  transferOut(id: string): { profile: Profile; runtime: BotRuntime; stack: number } | null {
    const p = this.profiles.get(id), rt = this.runtimes.get(id);
    const seat = this.session.leave(id);
    if (!p || !rt || !seat) return null;
    this.profiles.delete(id); this.runtimes.delete(id); this.reads.delete(id);
    return { profile: p, runtime: rt, stack: seat.stack };
  }

  /** …and sit them here, in the first empty seat. Returns false if the table is full. */
  transferIn(t: { profile: Profile; runtime: BotRuntime; stack: number }): boolean {
    const seat = this.session.seats.findIndex((s) => !s);
    if (seat < 0) return false;
    this.profiles.set(t.profile.id, t.profile);
    this.runtimes.set(t.profile.id, t.runtime);
    this.reads.set(t.profile.id, { drawChaser: false });
    this.session.seatWithStack(t.profile.id, seat, t.stack);
    return true;
  }

  /**
   * Everything needed to pick this game up later, taken between hands. The deck and the bots' choices come
   * from seeds keyed by the hand number, so a hand that was interrupted is dealt again exactly.
   */
  snapshot(): GameSnapshot {
    return {
      setup: this.setup,
      profiles: [...this.profiles.values()],
      runtimes: [...this.runtimes.entries()].map(([id, rt]) => [id, { ...rt, base: { ...rt.base } }]),
      reads: [...this.reads.entries()].map(([id, r]) => [id, { ...r }]),
      seen: [...this.seen.entries()].map(([id, s]) => [id, { ...s }]),
      tendencies: { ...this.tendencies },
      record: JSON.parse(JSON.stringify(this.record)),
      corrections: this.corrections,
      prevBounties: [...this.prevBounties],
      session: this.session.snapshot(),
    };
  }

  /** Rebuild a game from a snapshot. Call `startHand()` to carry on. */
  static restore(s: GameSnapshot, pool: Profile[] = s.profiles): GameController {
    // Built from everyone it started with (at the casino some have since moved tables), then put back as it was.
    const g = new GameController([...pool, ...s.profiles], s.setup);
    g.profiles.clear(); g.runtimes.clear(); g.reads.clear(); g.seen.clear();
    for (const p of s.profiles) g.profiles.set(p.id, p);
    for (const [id, rt] of s.runtimes) g.runtimes.set(id, { ...rt, base: { ...rt.base } });
    for (const [id, r] of s.reads) g.reads.set(id, { ...r });
    for (const [id, x] of s.seen) g.seen.set(id, { ...x });
    Object.assign(g.tendencies, s.tendencies);
    Object.assign(g.record, JSON.parse(JSON.stringify(s.record)));
    g.corrections = s.corrections;
    g.prevBounties = [...s.prevBounties];
    g.session.restore(s.session);
    return g;
  }

  /** Tourney nights: one player has every chip, or the last level is done. */
  get tournamentOver(): boolean {
    return this.session.tournamentOver;
  }

  /**
   * Is the game over? Tourney nights: see tournamentOver. Cash games end when you're felted with no rebuys left,
   * or nobody is left to play you. Pass a finished hand that hasn't been settled to ask about after it.
   */
  overAfter(h: Hand | null = null): boolean {
    const s = this.session;
    if (s.rules.tournament) return s.tournamentOver;
    const left = (x: SessionSeat) => {
      const p = h?.players.find((q) => q.playerId === x.playerId);
      return (p ? p.stack : x.stack) > 0 || s.canRebuy(x);
    };
    const alive = s.seats.filter((x): x is SessionSeat => !!x && left(x));
    return alive.length < 2 || !alive.some((x) => x.playerId === HERO);
  }

  endSession(): SessionRecord {
    this.record.endedAt = new Date().toISOString();
    if (this.record.season) {
      // A final table always crowns someone: at the level cap the chip leader wins.
      const alive = this.session.seats.filter((s) => s && s.stack > 0).sort((a, b) => b!.stack - a!.stack);
      this.record.season = {
        ...this.record.season,
        endedLevel: this.session.level + 1,
        bustOrder: [...this.session.bustOrder],
        winner: alive.length === 1 || (this.record.season.final && alive.length) ? alive[0]!.playerId : null,
        // Still standing at the end, biggest stack first (for a final table's finishing order).
        standing: alive.map((s) => s!.playerId),
      };
    }
    return this.record;
  }

  /** The bot's real (drifted) sliders and current effective sliders, for the session report. */
  reveal(id: string) {
    const p = this.profiles.get(id)!;
    const rt = this.runtimes.get(id)!;
    return { profile: p, real: rt.base, now: effectiveSliders(rt, p) };
  }
}
