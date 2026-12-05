import { describe, it, expect } from 'vitest';
import { parseCards } from '../src/engine/cards';
import { DEFAULT_RULES } from '../src/engine/session';
import { GameController } from '../src/game/controller';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { makeProfile, sliders } from '../src/profiles/build';
import { policy } from '../src/bots/policy';
import { positionLabels } from '../src/bots/positions';
import { inferRange } from '../src/bots/inverse';
import { botPeekChance, hadIt, learnPeek, memoryOf, noticeChance, peekPrior, peekReadAt, readFromBelief, relationOf, scareOf, type PeekEvent } from '../src/bots/peek';
import { peekTells } from '../src/coach/tells';
import type { Profile } from '../src/profiles/types';
import { peekHabits, peekLeaks } from '../src/training/peeks';
import type { HandRecord } from '../src/db/records';
import { mkHand, idx, checkDown } from './helpers';

const ps = placeholderProfiles();

describe('peek: scary cards and what you held', () => {
  it('finds the card that changed the board', () => {
    expect(scareOf(parseCards('Kh8h3h'))).toBe('flush');
    expect(scareOf(parseCards('Kh8h3c2h'))).toBe('flush');
    expect(scareOf(parseCards('Kh8h3c2h7s'))).toBeNull(); // the flush card came on the turn, not now
    expect(scareOf(parseCards('Kh8d3c3s'))).toBe('pair');
    expect(scareOf(parseCards('Kh2d7c'))).toBeNull();
    expect(scareOf(parseCards('Kh2d7c9s'))).toBeNull(); // 7-9 and K-9 don't make three in five
    expect(scareOf(parseCards('Kh2d7c9s6d'))).toBe('straight');
    expect(scareOf(parseCards('Kh8d'))).toBeNull();
  });

  it('knows whether you held the hand the card was about', () => {
    expect(hadIt(parseCards('Ah5h'), parseCards('Kh8h3c2h'), 'flush')).toBe(true);
    expect(hadIt(parseCards('Ah5d'), parseCards('Kh8h3c2h'), 'flush')).toBe(false);
    expect(hadIt(parseCards('Ah5d'), parseCards('Kh8h3h2h'), 'flush')).toBe(true);
    expect(hadIt(parseCards('3d4d'), parseCards('Kh8d3c3s'), 'pair')).toBe(true);
    expect(hadIt(parseCards('KdQd'), parseCards('Kh8d3c3s'), 'pair')).toBe(false);
    expect(hadIt(parseCards('9d6d'), parseCards('Kh7c8s5h'), 'straight')).toBe(true);
  });

  it('attentive players catch more peeks; beginners believe them, sharp players read the opposite', () => {
    expect(noticeChance(10)).toBeGreaterThan(noticeChance(5));
    expect(noticeChance(5)).toBeGreaterThan(noticeChance(1));
    expect(readFromBelief(peekPrior(2))).toBe('has');
    expect(readFromBelief(peekPrior(9))).toBe('lacks');
    expect(readFromBelief(peekPrior(5))).toBeNull();
    // Two showdowns where you had it turn a sharp player around.
    expect(readFromBelief(learnPeek(learnPeek(peekPrior(9), true), true))).toBe('has');
  });

  it('a read applies only from the peek on', () => {
    const peeks: PeekEvent[] = [{ street: 'turn', at: 10, boardLen: 4, scare: 'flush', seen: [{ id: 'a', read: 'lacks' }, { id: 'b', read: null }] }];
    expect(peekReadAt(peeks, 'a', 9)).toBeUndefined();
    expect(peekReadAt(peeks, 'a', 10)).toBe('lacks');
    expect(peekReadAt(peeks, 'b', 12)).toBeUndefined();
  });
});

describe('peek: how a bot plays after catching one', () => {
  const bot = makeProfile({ id: 'bot', name: 'Bot', sliders: sliders([5, 5, 6, 5, 5, 3, 8, 3], 'high') });
  const v = { loose: 5, aggro: 5, skill: 6, sticky: 5, bluff: 5, tilt: 3, attention: 8, swagger: 1 };

  /** Turn brings the third heart; you bet into the bot's top pair. */
  function facingYourTurnBet() {
    const h = mkHand([['bot', 200], ['hero', 200]], { hole: { bot: 'KsQd', hero: 'Ah5c' }, board: 'Kh8h3c2h7s', seed: 3 });
    h.act({ type: 'call' }); h.act({ type: 'check' });
    h.act({ type: 'check' }); h.act({ type: 'check' });
    h.act({ type: 'raise', to: 8 });
    return { hand: h, idx: idx(h, 'bot'), legal: h.legal(), labels: positionLabels(2), bb: 2, heroIdx: idx(h, 'hero') };
  }

  it('"has it" folds more to your bet; "doesn\'t have it" folds less', () => {
    const spot = facingYourTurnBet();
    const hole = parseCards('KsQd');
    const plain = policy(bot, v, spot, hole, false);
    const has = policy(bot, v, { ...spot, peek: 'has' }, hole, false);
    const lacks = policy(bot, v, { ...spot, peek: 'lacks' }, hole, false);
    expect(has.fold).toBeGreaterThan(plain.fold);
    expect(lacks.fold).toBeLessThan(plain.fold);
  });

  it('reading a range back uses the peek from the moment it happened', () => {
    const h = facingYourTurnBet().hand;
    h.act({ type: 'call' });
    const ctx = { profile: bot, sliders: v, labels: positionLabels(2), dead: [...parseCards('Ah5c'), ...h.board], spotExtras: { heroIdx: idx(h, 'hero') } };
    const plain = inferRange(h, idx(h, 'bot'), ctx);
    const turnBet = h.events.findIndex((e) => e.kind === 'action' && e.street === 'turn');
    const peeked = inferRange(h, idx(h, 'bot'), { ...ctx, extrasAt: (k) => (k >= turnBet ? { peek: 'has' } : {}) });
    const after = inferRange(h, idx(h, 'bot'), { ...ctx, extrasAt: (k) => (k > turnBet + 1 ? { peek: 'has' } : {}) });
    expect(peeked.combos).not.toBeCloseTo(plain.combos, 3);
    expect(after.combos).toBeCloseTo(plain.combos, 6); // a peek after its last action changes nothing
  });
});

describe('peek: at the table', () => {
  /** Play hands calling down; look at your cards on each of your turns when `when` says so. */
  function session(when: 'never' | 'always' | 'calm', hands = 120) {
    const c = new GameController(ps, { roster: ['ph_alex', 'ph_sam', 'ph_jordan', 'ph_casey'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 31 });
    c.peekMode = true;
    const recs: HandRecord[] = [];
    for (let n = 0; n < hands; n++) {
      const h = c.startHand();
      while (!h.done) {
        if (c.isHeroTurn()) {
          if (when === 'always' || (when === 'calm' && !scareOf(h.board))) c.heroPeek();
          const L = h.legal();
          c.heroAct(L.canCheck ? { type: 'check' } : { type: 'call' });
        } else c.botStep();
      }
      recs.push(c.finishHand());
    }
    return { c, recs };
  }

  it('peeking never moves the dice: looks that tell nobody anything change nothing', () => {
    const a = session('never').recs, b = session('calm').recs;
    for (let i = 0; i < a.length; i++) expect(b[i].events).toEqual(a[i].events);
    const all = b.flatMap((r) => r.peeks ?? []);
    expect(all.length).toBeGreaterThan(50);
    expect(all.some((p) => p.seen.length > 0)).toBe(true);
    expect(all.every((p) => p.seen.every((s) => s.read === null))).toBe(true);
  });

  it('looking after scary cards changes how the table plays you', () => {
    const a = session('never').recs, b = session('always').recs;
    expect(b.some((r) => (r.peeks ?? []).some((p) => p.seen.some((s) => s.read)))).toBe(true);
    expect(b.some((r, i) => JSON.stringify(r.events) !== JSON.stringify(a[i].events))).toBe(true);
    expect(b.every((r) => r.peekMode)).toBe(true);
  });

  it('a sharp player who keeps seeing your cards learns what your peeks mean', () => {
    const { c } = session('always');
    // You call everything down, so mostly you didn't have it: the sharp player (Sam) settles on "missed".
    expect(readFromBelief(c.reads.get('ph_sam')!.peekBelief!)).toBe('lacks');
    // A beginner never revises: still sure a second look means you made it.
    expect(readFromBelief(c.reads.get('ph_jordan')!.peekBelief ?? peekPrior(2))).toBe('has');
  });

  it('peeks and who caught them are the same for the same seed', () => {
    const x = session('always', 40).recs.map((r) => r.peeks);
    const y = session('always', 40).recs.map((r) => r.peeks);
    expect(x).toEqual(y);
  });

  it('a look at the deal can be seen, but it tells nobody anything', () => {
    const c = new GameController(ps, { roster: ['ph_alex', 'ph_sam', 'ph_jordan', 'ph_casey'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 4 });
    c.peekMode = true;
    const h = c.startHand();
    while (!c.isHeroTurn()) c.botStep();
    expect(h.street).toBe('preflop');
    let seen = 0;
    for (let k = 0; k < 6; k++) {
      const ev = c.heroPeek()!;
      expect(ev.scare).toBeNull();
      expect(ev.seen.every((s) => s.read === null)).toBe(true);
      seen += ev.seen.length;
    }
    expect(seen).toBeGreaterThan(0);
    // Before any claim, a deal look doesn't put an eye on anyone.
    for (const p of h.players) if (p.playerId !== 'hero') expect(c.sawPeek(p.playerId)).toBe(false);
  });

  it('only bots that saw a peek get the read, and only after it', () => {
    const { c } = session('always', 1);
    for (let n = 0; n < 80; n++) {
      const h = c.startHand();
      while (!h.done) {
        if (c.isHeroTurn()) {
          const ev = c.heroPeek();
          if (ev) for (let i = 0; i < h.players.length; i++) {
            const id = h.players[i].playerId;
            if (id === 'hero') continue;
            const s = ev.seen.find((x) => x.id === id);
            if (s?.read) expect(c.spotExtras(i).peek).toBe(s.read);
            if (!c.sawPeek(id)) expect(c.spotExtras(i).peek).toBeUndefined();
          }
          const L = h.legal();
          c.heroAct(L.canCheck ? { type: 'check' } : { type: 'call' });
        } else c.botStep();
      }
      c.finishHand();
    }
  });
});

describe('peek: your habits', () => {
  /** A hand record where the turn brings the third heart and you either hold a heart pair or not. */
  function rec(hasFlush: boolean, peeked: boolean): HandRecord {
    const board = parseCards('Kh8h3c2h7s');
    return {
      id: 'x', sessionId: 's', handNo: 1, startedAt: '', engineVersion: 1, deckSeed: 1, botSeed: 1, button: 0,
      players: [{ playerId: 'a', seat: 0, startStack: 200, hole: parseCards('QdJd'), position: 'BTN' }, { playerId: 'hero', seat: 1, startStack: 200, hole: parseCards(hasFlush ? 'Ah5h' : 'Ac5d'), position: 'BB' }],
      board,
      events: [
        { kind: 'street', street: 'flop', cards: board.slice(0, 3) },
        { kind: 'street', street: 'turn', cards: board.slice(3, 4) },
        { kind: 'street', street: 'river', cards: board.slice(4, 5) },
      ],
      result: { net: [0, 0], showdown: true, bounties: [] } as unknown as HandRecord['result'],
      heroIdx: 1, botStates: {}, peekMode: true,
      peeks: peeked ? [{ street: 'turn', at: 2, boardLen: 4, scare: 'flush', seen: [] }] : [],
    };
  }

  it('counts looks after scary cards, split by whether you had it', () => {
    const h = peekHabits([rec(true, false), rec(false, true), rec(false, false)]);
    // Only the turn's third heart is scary on this board.
    expect(h.spots).toBe(3);
    expect(h.had).toBe(1);
    expect(h.lackedPeeks).toBe(1);
  });

  it('flags a tell when you look again mostly when you missed', () => {
    const hands = [...Array(6)].map(() => rec(false, true)).concat([...Array(5)].map(() => rec(true, false)));
    const leaks = peekLeaks(hands);
    expect(leaks).toHaveLength(1);
    expect(leaks[0].text).toMatch(/when you don't have/);
    // Looking every time is no tell.
    expect(peekLeaks([...Array(6)].map(() => rec(false, true)).concat([...Array(5)].map(() => rec(true, true))))).toHaveLength(0);
  });
});

describe('bots that peek', () => {
  it('a card that might have helped is what makes a forgetful player look', () => {
    expect(relationOf(parseCards('Qh9d'), parseCards('Kh8h3c2h'))).toBe('piece'); // one heart
    expect(relationOf(parseCards('Qc9d'), parseCards('Kh8h3c2h'))).toBe('scaryMiss');
    expect(relationOf(parseCards('8c9d'), parseCards('Kh8d3c3s'))).toBe('scaryMiss');
    expect(relationOf(parseCards('3h9d'), parseCards('Kh8d3c3s'))).toBe('piece');
    expect(relationOf(parseCards('TcJd'), parseCards('Kh2d7c9s6d'))).toBe('piece'); // ten fits 6-7-9
    expect(relationOf(parseCards('AcKd'), parseCards('Kh2d7c9s6d'))).toBe('scaryMiss');
    expect(relationOf(parseCards('AcKd'), parseCards('Kh2d7c9s'))).toBe('calm');
    expect(botPeekChance(10, 'piece')).toBe(0);
    expect(botPeekChance(3, 'piece')).toBeGreaterThan(botPeekChance(7, 'piece'));
    expect(botPeekChance(5, 'piece')).toBeGreaterThan(5 * botPeekChance(5, 'scaryMiss'));
  });

  it('memory comes from the profile, or from attention and skill', () => {
    const v = { loose: 5, aggro: 5, skill: 2, sticky: 5, bluff: 5, tilt: 3, attention: 3, swagger: 1 };
    expect(memoryOf({ memory: 9 } as Profile, v)).toBe(9);
    expect(memoryOf({} as Profile, v)).toBeLessThan(memoryOf({} as Profile, { ...v, skill: 9, attention: 9 }));
  });

  function play(memory: number, hands = 150) {
    const c = new GameController(ps.map((p) => ({ ...p, memory })), { roster: ['ph_alex', 'ph_sam', 'ph_jordan', 'ph_casey', 'ph_riley'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 12 });
    const recs: HandRecord[] = [];
    for (let n = 0; n < hands; n++) {
      const h = c.startHand();
      while (!h.done) {
        if (c.isHeroTurn()) { const L = h.legal(); c.heroAct(L.canCheck ? { type: 'check' } : { type: 'call' }); } else c.botStep();
      }
      recs.push(c.finishHand());
    }
    return recs;
  }

  it('looking is only a tell: it never changes how anyone plays', () => {
    const sharp = play(10), forgetful = play(2);
    expect(sharp.every((r) => !r.botPeeks)).toBe(true);
    const looks = forgetful.flatMap((r) => r.botPeeks ?? []);
    expect(looks.length).toBeGreaterThan(30);
    for (let i = 0; i < sharp.length; i++) expect(forgetful[i].events).toEqual(sharp[i].events);
  });

  it('most second looks come from a hand the card connected with', () => {
    const recs = play(3, 400);
    let piece = 0, all = 0;
    for (const r of recs) for (const b of r.botPeeks ?? []) {
      const p = r.players.find((x) => x.playerId === b.playerId)!;
      all++;
      if (relationOf(p.hole, r.board.slice(0, b.boardLen)) === 'piece') piece++;
    }
    expect(all).toBeGreaterThan(50);
    expect(piece / all).toBeGreaterThan(0.6);
  });

  it('after a showdown, says what the player who looked was holding', () => {
    const h = mkHand([['bot', 200], ['hero', 200]], { hole: { bot: 'QhQd', hero: 'Ac5d' }, board: 'Kh8h3c2h7s', seed: 3 });
    checkDown(h);
    const turn = h.events.findIndex((e) => e.kind === 'street' && e.street === 'turn') + 1;
    const lines = peekTells(h, [{ playerId: 'bot', street: 'turn', at: turn, boardLen: 4 }], () => ({ name: 'Sam', gender: 'f' }));
    expect(lines).toEqual(['Sam looked again when the turn brought a third heart. She held Q♥ Q♦: one heart.']);
  });
});
