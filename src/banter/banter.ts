import type { PeekEvent } from '../bots/peek';
import { evaluate, categoryOf, Cat } from '../engine/evaluator';
import type { Hand } from '../engine/hand';
import { onHeroChat } from '../bots/runtime';
import { makeRng } from '../engine/rng';
import { HERO, type GameController } from '../game/controller';
import type { BanterEvent, BanterLine, Bucket, Profile } from '../profiles/types';
import { HERO_BLIND_WIN, HERO_BOUNTY, HERO_LINES, LEAK, MISUSES, PILE_ON, type Misuse, type QuickChat } from './lines';
import { BOARD, MEMORY, STOCK, type MemoryKind, type Tone } from './stock';
import { GUEST_REACTIONS } from '../bankroll/guest';

const GUEST_ID = 'guest_special';
import { rankOf, suitOf, type Card } from '../engine/cards';

/** Did you just win a 7-2 bounty, pay one, or neither? Looks at the hand just finished, else the one before. */
export function bountyContext(game: GameController): { kind: 'won' | 'paid' | 'none'; winners: string[] } {
  const h = game.hand;
  const winners = h?.done && h.result ? h.result.bounties.map((b) => h.players[b.winner].playerId) : game.prevBounties;
  if (winners.includes(HERO)) return { kind: 'won', winners };
  return { kind: winners.length ? 'paid' : 'none', winners };
}

export interface Said {
  id: number;
  playerId: string;
  text: string;
  /** A correction of your rules talk, numbered for the running count. */
  correction?: number;
}

type Rand = () => number;

/**
 * Chooses what players say. Banter never changes the cards or the bots' decisions, so it uses its own
 * random source; but it is still a tell channel: lines depend on state and, for low-skill players, on hand strength.
 */
export class BanterEngine {
  private rand: Rand;
  private nextId = 1;
  /** Last hand number each player spoke in, to keep the table from getting chatty. */
  private spokeAt = new Map<string, number>();
  private lastMisuse = '';

  constructor(rand: Rand = Math.random) {
    this.rand = rand;
  }

  private pickFrom<T>(xs: T[]): T | null {
    return xs.length ? xs[Math.floor(this.rand() * xs.length)] : null;
  }

  /** Lines said recently, oldest first: nobody repeats one of these while there's anything else to say. */
  private recent: string[] = [];

  /** What each player remembers about tonight, for "that's twice tonight". */
  readonly memory = new Map<string, Memory>();

  private mem(id: string): Memory {
    let m = this.memory.get(id);
    if (!m) { m = { won: 0, lostBig: 0, lostToYou: 0, beatYou: 0 }; this.memory.set(id, m); }
    return m;
  }

  /**
   * Updates tonight's tallies from a finished hand and, when something has now happened more than once,
   * picks someone to say so. At most one memory line per hand.
   */
  remember(game: GameController, h: Hand): Said[] {
    const r = h.result!;
    const bb = h.cfg.bb;
    const hi = game.heroIdx;
    const heroNet = hi >= 0 ? r.net[hi] : 0;
    const said: { id: string; kind: MemoryKind; n: number }[] = [];
    h.players.forEach((p, i) => {
      if (p.playerId === HERO || !game.profiles.has(p.playerId)) return;
      const m = this.mem(p.playerId);
      const net = r.net[i];
      if (net >= 6 * bb) { m.won++; if (m.won >= 2) said.push({ id: p.playerId, kind: 'wonAgain', n: m.won }); }
      if (net <= -20 * bb) { m.lostBig++; if (m.lostBig >= 2) said.push({ id: p.playerId, kind: 'lostAgain', n: m.lostBig }); }
      if (heroNet >= 4 * bb && net <= -4 * bb) { m.lostToYou++; if (m.lostToYou >= 2) said.push({ id: p.playerId, kind: 'youAgain', n: m.lostToYou }); }
      if (heroNet <= -4 * bb && net >= 4 * bb) { m.beatYou++; if (m.beatYou >= 2) said.push({ id: p.playerId, kind: 'ownYou', n: m.beatYou }); }
    });
    // Rarer things are more worth saying: the second time is the funniest, then every so often.
    const worth = said.filter((x) => x.n === 2 || x.n % 3 === 0 || this.rand() < 0.15);
    const pick = this.pickWeighted(worth.map((x) => `${x.id}|${x.kind}|${x.n}`), (k) => (k.includes('youAgain') || k.includes('ownYou') ? 0.6 : 0.4) * this.talk(game, k.split('|')[0]));
    if (!pick) return [];
    const [id, kind, n] = pick.split('|');
    const p = game.profiles.get(id)!;
    const tones = this.tones(p, this.stateOf(game, id));
    const terse = tones.has('terse');
    const lines = MEMORY[kind as MemoryKind].filter((l) => (l.tone ? tones.has(l.tone) : !terse || l.text.length <= 30)).map((l) => fillCount(l.text, Number(n)));
    return this.say(id, this.fresh(lines));
  }

  /** Picks a line, skipping anything said lately, and remembers it. */
  private fresh(xs: string[]): string | null {
    if (!xs.length) return null;
    const unused = xs.filter((t) => !this.recent.includes(t));
    const t = this.pickFrom(unused.length ? unused : xs)!;
    this.recent.push(t);
    if (this.recent.length > 80) this.recent.shift();
    return t;
  }

  /** The voices a player's stock lines can come in. */
  private tones(p: Profile, stateId: string | null): Set<Tone> {
    const t = new Set<Tone>();
    const c = p.chattiness ?? 0.4;
    if (c < 0.3) t.add('terse');
    if (c >= 0.6) t.add('loud');
    const state = p.states.find((x) => x.id === stateId);
    if (p.sliders.tilt.value >= 7 || (state && /tilt|steam|mad|angry|grump/i.test(state.name))) t.add('grump');
    if ((p.banter.correctTerm ?? []).length) t.add('nerd');
    if (p.sliders.skill.value <= 3) t.add('green');
    return t;
  }

  /** Stock lines that fit this player's voice. Quiet players only get short lines. */
  private stockFor(p: Profile, event: BanterEvent, stateId: string | null): string[] {
    const tones = this.tones(p, stateId);
    const terse = tones.has('terse');
    return (STOCK[event] ?? [])
      .filter((l) => (l.tone ? tones.has(l.tone) : !terse || l.text.length <= 26))
      .map((l) => l.text);
  }

  /**
   * A line for this event. A state-specific line always wins (that's what makes banter a tell). Otherwise the
   * player's own lines, with stock lines in their voice mixed in, more often when their own list is short.
   */
  line(p: Profile, event: BanterEvent, stateId: string | null, bucket?: Bucket, generic = true): string | null {
    const own = (p.banter[event] ?? []).filter(
      (l: BanterLine) => (!l.state || l.state === stateId) && (!l.buckets || (bucket !== undefined && l.buckets.includes(bucket))),
    );
    const stateLines = own.filter((l) => l.state && l.state === stateId);
    if (stateLines.length) return this.fresh(stateLines.map((l) => l.text));
    const mine = own.map((l) => l.text);
    const stock = generic ? this.stockFor(p, event, stateId) : [];
    if (!mine.length) return this.fresh(stock);
    if (!stock.length) return this.fresh(mine);
    // Prefer their own words; once those have all been said lately, lean on the stock lines.
    const unusedMine = mine.filter((t) => !this.recent.includes(t)).length;
    const ownShare = !unusedMine ? 0.25 : mine.length >= 10 ? 0.85 : mine.length >= 4 ? 0.72 : 0.6;
    return this.fresh(this.rand() < ownShare ? mine : stock);
  }

  private say(playerId: string, text: string | null, extra: Partial<Said> = {}): Said[] {
    return text ? [{ id: this.nextId++, playerId, text, ...extra }] : [];
  }

  private quietEnough(game: GameController, id: string): boolean {
    return this.spokeAt.get(id) !== game.session.handNo;
  }

  private mark(game: GameController, out: Said[]) {
    for (const s of out) if (s.playerId !== HERO) this.spokeAt.set(s.playerId, game.session.handNo);
    return out;
  }

  /** How much more (or less) than an average player this one talks. */
  private talk(game: GameController, id: string): number {
    const c = game.profiles.get(id)?.chattiness ?? 0.4;
    return Math.max(0.1, Math.min(2.5, c / 0.4));
  }

  private stateOf(game: GameController, id: string): string | null {
    return game.runtimes.get(id)?.stateId ?? null;
  }

  /** Right after a bot acts. */
  onBotAction(game: GameController): Said[] {
    const d = game.lastDecision;
    const h = game.hand;
    if (!d || !h) return [];
    const p = game.profiles.get(d.playerId);
    if (!p || !this.quietEnough(game, d.playerId)) return [];
    const state = this.stateOf(game, d.playerId);
    const skill = p.sliders.skill.value;
    const heroIn = game.heroIdx >= 0 && !h.players[game.heroIdx].folded;
    let out: Said[] = [];

    if (d.action.type === 'raise' && d.street !== 'preflop' && d.bucket) {
      // Low-skill players' words give their hand away. Skilled players don't talk about their hand.
      const leakChance = skill <= 4 ? 0.35 : skill <= 6 ? 0.1 : 0;
      if (this.rand() < leakChance) out = this.say(d.playerId, this.line(p, 'betting', state, d.bucket, false) ?? this.fresh(LEAK[d.bucket] ?? []));
      // Needling you, mostly when tilted or when you look like you're drawing.
      else if (heroIn && this.rand() < 0.18 * this.talk(game, d.playerId)) out = this.say(d.playerId, this.line(p, 'needleHero', state));
    } else if (d.action.type === 'fold' && d.facing && d.street !== 'preflop' && this.rand() < 0.3 * this.talk(game, d.playerId)) {
      out = this.say(d.playerId, this.line(p, 'foldedToRaise', state));
    } else if (state && (p.banter.idle ?? []).some((l) => l.state === state) && this.rand() < 0.15) {
      out = this.say(d.playerId, this.line(p, 'idle', state, undefined, false));
    } else if (this.rand() < 0.04 * this.talk(game, d.playerId) ** 1.5) {
      // Random table chatter, mostly from the talkers; sometimes somebody answers.
      out = this.say(d.playerId, this.line(p, 'idle', state));
      out.push(...this.reply(game, d.playerId, out));
    }
    // A big all-in gets a reaction from somebody watching.
    const actor = h.players[d.idx];
    if (actor.allIn && d.action.type !== 'fold' && actor.total >= 20 * h.cfg.bb && this.rand() < 0.45) {
      out.push(...this.spectator(game, (id) => 0.5 * this.talk(game, id), 'allInReact', [d.playerId]));
    }
    return this.mark(game, out);
  }

  /** Someone not in the hand says something. */
  private spectator(game: GameController, chance: (id: string) => number, event: BanterEvent, exclude: string[] = []): Said[] {
    const h = game.hand;
    if (!h) return [];
    const watching = h.players.filter((x) => x.folded && x.playerId !== HERO && !exclude.includes(x.playerId) && this.quietEnough(game, x.playerId)).map((x) => x.playerId);
    const pick = this.pickWeighted(watching, chance);
    return pick ? this.say(pick, this.line(game.profiles.get(pick)!, event, this.stateOf(game, pick))) : [];
  }

  /** Now and then, somebody answers table chatter. */
  private reply(game: GameController, speaker: string, said: Said[]): Said[] {
    if (!said.length || this.rand() > 0.3) return [];
    const others = [...game.profiles.keys()].filter((id) => id !== speaker && game.session.seatOf(id) && this.quietEnough(game, id));
    const pick = this.pickWeighted(others, (id) => 0.35 * this.talk(game, id));
    return pick ? this.say(pick, this.line(game.profiles.get(pick)!, 'chatReply', this.stateOf(game, pick))) : [];
  }

  /** A new street: someone who folded comments on the board. Players in the hand stay quiet (no free tells). */
  onStreet(game: GameController): Said[] {
    const h = game.hand;
    if (!h || h.board.length < 3) return [];
    const texture = boardTexture(h.board);
    const watching = h.players.filter((x) => x.folded && x.playerId !== HERO && this.quietEnough(game, x.playerId)).map((x) => x.playerId);
    const pick = this.pickWeighted(watching, (id) => 0.07 * this.talk(game, id));
    if (!pick) return [];
    const p = game.profiles.get(pick)!;
    const own = this.line(p, 'boardReact', this.stateOf(game, pick), undefined, false);
    const text = own && this.rand() < 0.6 ? own : this.fresh([...BOARD[texture], ...(texture === 'any' ? [] : BOARD.any)]);
    return this.mark(game, this.say(pick, text));
  }

  /** You shoved: the table notices. */
  onHeroAllIn(game: GameController): Said[] {
    if (this.rand() > 0.5) return [];
    return this.mark(game, this.spectator(game, (id) => 0.5 * this.talk(game, id), 'allInReact'));
  }

  /**
   * Someone caught you peeking after a scary card. Only the ones who think it means something say so,
   * and the sharp ones (who read it as a miss) keep it to themselves.
   */
  onHeroPeek(game: GameController, ev: PeekEvent): Said[] {
    if (!ev.scare) return [];
    const talkers = ev.seen.filter((s) => s.read !== 'lacks' && this.quietEnough(game, s.id)).map((s) => s.id);
    const pick = this.pickWeighted(talkers, (id) => 0.3 * this.talk(game, id));
    return pick ? this.mark(game, this.say(pick, this.line(game.profiles.get(pick)!, 'heroPeek', this.stateOf(game, pick)))) : [];
  }

  /** When the hand ends: winners, big losers, 7-2, called bluffs. */
  onHandEnd(game: GameController, h: Hand): Said[] {
    const r = h.result!;
    const out: Said[] = [];
    const bb = h.cfg.bb;
    const name = (i: number) => h.players[i].playerId;
    for (const b of r.bounties) {
      const w = name(b.winner);
      if (w !== HERO) out.push(...this.say(w, this.line(game.profiles.get(w)!, 'sevenDeuceWin', this.stateOf(game, w))));
      // Someone else grumbles about paying.
      const others = h.players.map((_, i) => i).filter((i) => i !== b.winner && name(i) !== HERO);
      const g = this.pickFrom(others);
      if (g !== null) out.push(...this.say(name(g), this.line(game.profiles.get(name(g))!, 'otherSevenDeuce', this.stateOf(game, name(g)))));
    }
    // Won without looking: that gets said before anything else.
    const blind = new Set(game.blindBots());
    for (const [i, n] of r.net.entries()) {
      if (n > 0 && blind.has(name(i))) out.push(...this.say(name(i), this.line(game.profiles.get(name(i))!, 'blindWin', this.stateOf(game, name(i)))));
    }
    const hi = game.heroIdx;
    if (hi >= 0 && r.net[hi] > 0 && game.heroNeverLooked && this.rand() < 0.6) {
      const o = this.pickFrom(h.players.map((p) => p.playerId).filter((id) => id !== HERO));
      if (o) out.push(...this.say(o, this.line(game.profiles.get(o)!, 'noLookReact', this.stateOf(game, o))));
    }
    // What the table remembers from earlier tonight comes first: it beats a generic line.
    if (!r.bounties.length && !out.length) out.push(...this.remember(game, h));
    if (!r.bounties.length) {
      // The biggest winner might crow; a big loser might grumble.
      const net = r.net.map((n, i) => ({ n, i })).filter((x) => name(x.i) !== HERO);
      const top = net.sort((a, b) => b.n - a.n)[0];
      if (top && top.n >= 6 * bb && this.rand() < 0.6 * Math.min(1.5, this.talk(game, name(top.i)))) out.push(...this.say(name(top.i), this.line(game.profiles.get(name(top.i))!, 'wonPot', this.stateOf(game, name(top.i)))));
      // Someone else reacts to the winner: cheering, grumbling, egging on.
      if (top && top.n >= 6 * bb) {
        const others = h.players.map((_, i) => i).filter((i) => i !== top.i && name(i) !== HERO);
        const pick = this.pickWeighted(others.map((i) => name(i)), (id) => 0.12 * this.talk(game, id));
        if (pick) out.push(...this.say(pick, this.line(game.profiles.get(pick)!, 'otherWon', this.stateOf(game, pick))));
      }
      const worst = net.sort((a, b) => a.n - b.n)[0];
      if (worst && worst.n <= -20 * bb && this.rand() < 0.6) out.push(...this.say(name(worst.i), this.line(game.profiles.get(name(worst.i))!, 'lostBigPot', this.stateOf(game, name(worst.i)))));
      // A bot that called your river bet and caught you bluffing.
      const hi = game.heroIdx;
      if (r.showdown && hi >= 0 && !h.players[hi].folded && r.net[hi] < 0 && h.lastAggressor === hi) {
        const heroCat = categoryOf(evaluate([...h.players[hi].hole, ...h.board]));
        const caller = r.pots[0].winners.find((w) => name(w) !== HERO);
        if (heroCat <= Cat.Pair && caller !== undefined) {
          out.push(...this.say(name(caller), this.line(game.profiles.get(name(caller))!, 'beingBluffed', this.stateOf(game, name(caller)))));
        }
      }
      // You took down a big one: somebody has something to say about it.
      if (hi >= 0 && r.net[hi] >= 10 * bb && this.rand() < 0.5) {
        const others = h.players.filter((x) => x.playerId !== HERO).map((x) => x.playerId);
        const pick = this.pickWeighted(others, (id) => 0.3 * this.talk(game, id));
        if (pick) out.push(...this.say(pick, this.line(game.profiles.get(pick)!, 'heroWon', this.stateOf(game, pick))));
      }
    }
    return this.mark(game, dedupe(out));
  }

  /** At the start of a hand: players whose mood changed say so (a yawn, a tilt); otherwise maybe some table chatter. */
  onNewHand(game: GameController): Said[] {
    const out: Said[] = [];
    // Anyone playing blind says so: the table should know (and so should you).
    for (const id of game.blindBots()) {
      const p = game.profiles.get(id);
      if (p) out.push(...this.say(id, this.line(p, 'playBlind', this.stateOf(game, id))));
    }
    if (out.length) return this.mark(game, out);
    // The first hand of the night: the special guest always makes an entrance (and somebody reacts);
    // anyone else with entrance lines might say hello.
    if (game.session.handNo === 0) {
      const seated = [...game.profiles.keys()].filter((id) => game.session.seatOf(id));
      for (const id of seated) {
        const p = game.profiles.get(id)!;
        if (!(p.banter.entrance ?? []).length) continue;
        if (id === GUEST_ID || this.rand() < 0.35 * this.talk(game, id)) out.push(...this.say(id, this.line(p, 'entrance', this.stateOf(game, id), undefined, false)));
      }
      if (seated.includes(GUEST_ID)) {
        const other = this.pickFrom(seated.filter((id) => id !== GUEST_ID));
        if (other) out.push(...this.say(other, this.fresh(GUEST_REACTIONS)));
      }
      if (out.length) return this.mark(game, dedupe(out));
    }
    for (const c of game.lastChanges) {
      const p = game.profiles.get(c.playerId);
      if (p) out.push(...this.say(c.playerId, this.line(p, 'stateEnter', c.to, undefined, false)));
    }
    if (!out.length) {
      const seated = [...game.profiles.keys()].filter((id) => game.session.seatOf(id));
      const pick = this.pickWeighted(seated, (id) => 0.05 * this.talk(game, id) ** 1.5);
      if (pick) {
        out.push(...this.say(pick, this.line(game.profiles.get(pick)!, 'idle', this.stateOf(game, pick))));
        out.push(...this.reply(game, pick, out));
      }
    }
    return this.mark(game, out);
  }

  /** Each candidate speaks with its own chance; at most one does. */
  private pickWeighted(ids: string[], chance: (id: string) => number): string | null {
    const hits = ids.filter((id) => this.rand() < chance(id));
    return this.pickFrom(hits);
  }

  /** You said something. Players react in character; the rules guy corrects you. */
  onHeroChat(game: GameController, chat: QuickChat): { hero: Said[]; replies: Said[] } {
    const h = game.hand;
    const bots = [...game.profiles.keys()].filter((id) => game.session.seatOf(id));
    let heroText: string | null;
    const replies: Said[] = [];

    // Moods can change when you talk (e.g. a needle tilting someone).
    for (const id of bots) onHeroChat(game.runtimes.get(id)!, game.profiles.get(id)!, chat, makeRng(Math.floor(this.rand() * 1e9)));

    if (chat === 'noLook') {
      const claim = game.noLookClaim;
      if (h?.done) {
        // After a hand you won without looking: the brag.
        heroText = this.fresh(HERO_BLIND_WIN);
        const o = this.pickFrom(bots);
        if (o) replies.push(...this.say(o, this.line(game.profiles.get(o)!, 'noLookReact', this.stateOf(game, o))));
      } else {
        heroText = this.fresh(HERO_LINES.noLook);
        // Whoever saw you look says so (one or two of them); otherwise someone may react.
        const caught = (claim?.verdicts ?? []).filter((v) => v.caught).map((v) => v.id).sort(() => this.rand() - 0.5);
        for (const id of caught.slice(0, 2)) replies.push(...this.say(id, this.line(game.profiles.get(id)!, 'callOutLook', this.stateOf(game, id))));
        if (!caught.length && this.rand() < 0.6) {
          const o = this.pickFrom(bots);
          if (o) replies.push(...this.say(o, this.line(game.profiles.get(o)!, 'noLookReact', this.stateOf(game, o))));
        }
      }
    } else if (chat === 'rules') {
      const m = this.pickMisuse(game);
      heroText = m.say;
      const sticklers = bots.filter((id) => (game.profiles.get(id)!.banter.correctTerm ?? []).length > 0);
      for (const id of sticklers) {
        const lines = game.profiles.get(id)!.banter.correctTerm!;
        const fit = lines.filter((l) => m.topic.test(l.text));
        const text = (this.pickFrom(fit.length ? fit : lines) ?? lines[0]).text;
        game.corrections++;
        replies.push(...this.say(id, text, { correction: game.corrections }));
      }
      if (sticklers.length && this.rand() < 0.6) {
        const others = bots.filter((id) => !sticklers.includes(id));
        const o = this.pickFrom(others);
        if (o) replies.push(...this.say(o, this.fresh(PILE_ON)));
      }
      if (!sticklers.length) {
        const o = this.pickFrom(bots);
        if (o) replies.push(...this.say(o, 'Uh, sure.'));
      }
    } else if (chat === 'brag' && bountyContext(game).kind !== 'none') {
      const ctx = bountyContext(game);
      if (ctx.kind === 'won') {
        // You collect; they grumble about paying.
        heroText = this.fresh(HERO_BOUNTY.won);
        for (const id of [...bots].sort(() => this.rand() - 0.5).slice(0, this.rand() < 0.5 ? 1 : 2)) {
          replies.push(...this.say(id, this.line(game.profiles.get(id)!, 'otherSevenDeuce', this.stateOf(game, id))));
        }
      } else {
        // You pay up with a groan; the winner rubs it in, and maybe someone else who paid commiserates.
        heroText = this.fresh(HERO_BOUNTY.paid);
        const winner = ctx.winners.find((id) => id !== HERO && game.profiles.has(id));
        if (winner) replies.push(...this.say(winner, this.line(game.profiles.get(winner)!, 'collectBounty', this.stateOf(game, winner))));
        const other = this.pickFrom(bots.filter((id) => !ctx.winners.includes(id)));
        if (other && this.rand() < 0.5) replies.push(...this.say(other, this.line(game.profiles.get(other)!, 'otherSevenDeuce', this.stateOf(game, other))));
      }
    } else {
      heroText = this.fresh(HERO_LINES[chat]);
      const event: BanterEvent = chat === 'needle' ? 'reactNeedle' : chat === 'compliment' ? 'reactCompliment' : chat === 'groan' ? 'reactGroan' : 'reactBrag';
      // Whoever you're most likely talking to: the last bettor, else someone still in the hand.
      const target = h && h.lastAggressor >= 0 && h.players[h.lastAggressor].playerId !== HERO ? h.players[h.lastAggressor].playerId : this.pickFrom(bots);
      if (target) replies.push(...this.say(target, this.line(game.profiles.get(target)!, event, this.stateOf(game, target))));
      if (this.rand() < 0.25) {
        const o = this.pickFrom(bots.filter((id) => id !== target));
        if (o) replies.push(...this.say(o, this.line(game.profiles.get(o)!, event, this.stateOf(game, o))));
      }
    }
    return { hero: this.say(HERO, heroText), replies: dedupe(replies) };
  }

  /** A rules misuse that fits what just happened at the table. */
  pickMisuse(game: GameController): Misuse {
    const h = game.hand;
    const ok = new Set<string>();
    if (h) {
      const thisStreet = h.events.filter((e) => e.kind === 'action' && e.street === h.street);
      if (thisStreet.some((e) => e.kind === 'action' && e.action.type === 'raise')) { ok.add('checkraise'); ok.add('string'); }
      if (thisStreet.some((e) => e.kind === 'action' && e.action.type === 'call')) ok.add('minraise');
      const me = h.players[game.heroIdx];
      if (me && me.total > 0 && me.total <= Math.max(6, (me.stack + me.total) * 0.1)) ok.add('committed');
      if (h.street === 'turn') ok.add('flopturn');
    }
    let options = MISUSES.filter((m) => ok.has(m.id) && m.id !== this.lastMisuse);
    if (!options.length) options = MISUSES.filter((m) => m.id !== this.lastMisuse);
    const m = this.pickFrom(options)!;
    this.lastMisuse = m.id;
    return m;
  }
}

function dedupe(xs: Said[]): Said[] {
  const seen = new Set<string>();
  return xs.filter((s) => (seen.has(s.playerId) ? false : (seen.add(s.playerId), true)));
}

export interface Memory { won: number; lostBig: number; lostToYou: number; beatYou: number }

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Fills {n} "three", {N} "Three", {times} "three times" ("twice" for two), {Times} "Three times". */
export function fillCount(t: string, n: number): string {
  const word = WORDS[n] ?? String(n);
  const times = n === 2 ? 'twice' : `${word} times`;
  return t.replace(/\{n\}/g, word).replace(/\{N\}/g, cap(word)).replace(/\{times\}/g, times).replace(/\{Times\}/g, cap(times));
}

/** What a board looks like, for the players watching. */
export function boardTexture(board: Card[]): keyof typeof BOARD {
  const suits = board.map(suitOf);
  const ranks = board.map(rankOf);
  const top = rankOf(board[board.length - 1]);
  if (board.length === 3 && suits.every((x) => x === suits[0])) return 'monotone';
  // On the flop, all three cards are new; after that, just the last one.
  const fresh = board.length === 3 ? ranks : [top];
  if (fresh.some((x) => ranks.filter((r) => r === x).length > 1)) return 'paired';
  if (fresh.includes(12)) return 'ace';
  if (board.length === 3 && ranks.every((r) => r <= 5)) return 'low';
  if (board.length === 3 && ranks.every((r) => r >= 8)) return 'broadway';
  return 'any';
}
