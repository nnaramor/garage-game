import { describe, it, expect } from 'vitest';
import { Session, DEFAULT_RULES } from '../src/engine/session';
import { parseCards } from '../src/engine/cards';
import { risingSchedule, withBlinds, withRise, describeGame } from '../src/engine/stakes';
import { GameController, HERO } from '../src/game/controller';
import { placeholderProfiles } from '../src/profiles/placeholders';

const roster = (ids: string[]) => ids.map((playerId, i) => ({ playerId, seat: i }));

/** a (button) shoves aces into b's kings: b is felted. */
function feltB(s: Session) {
  s.button = 0;
  const h = s.newHand({ preset: { hole: { a: parseCards('AhAd'), b: parseCards('KhKd') }, board: parseCards('2c3d8h9sJc') } });
  h.act({ type: 'raise', to: s.seatOf('a')!.stack });
  h.act({ type: 'call' });
  return s.finishHand();
}

describe('game size options', () => {
  it('a rebuy limit: rebuys until it runs out, then the player is out', () => {
    const s = new Session({ ...DEFAULT_RULES, sevenDeuceBounty: 0, maxRebuys: 1 }, roster(['a', 'b']), 3);
    expect(feltB(s).rebuys).toEqual(['b']);
    expect(s.seatOf('b')!.stack).toBe(50);
    expect(feltB(s).rebuys).toEqual([]);
    expect(s.seatOf('b')!.stack).toBe(0);
    expect(s.occupied()).toEqual([0]);
    expect(s.bustOrder).toEqual(['b']);
  });

  it('no rebuys at all', () => {
    const s = new Session({ ...DEFAULT_RULES, sevenDeuceBounty: 0, maxRebuys: 0 }, roster(['a', 'b']), 3);
    expect(feltB(s).rebuys).toEqual([]);
    expect(s.seatOf('b')!.stack).toBe(0);
  });

  it('no limit set: rebuys forever, as before', () => {
    const s = new Session({ ...DEFAULT_RULES, sevenDeuceBounty: 0 }, roster(['a', 'b']), 3);
    for (let k = 0; k < 4; k++) expect(feltB(s).rebuys).toEqual(['b']);
  });

  it('rising blinds go up on schedule and stop at the top level', () => {
    const r = withRise(DEFAULT_RULES, 2);
    const s = new Session(r, roster(['a', 'b', 'c']), 1);
    const seen: string[] = [];
    for (let k = 0; k < 6; k++) {
      seen.push(s.blinds.join('/'));
      const h = s.newHand();
      while (!h.done) h.act({ type: 'fold' });
      s.finishHand();
    }
    expect(seen).toEqual(['1/2', '1/2', '2/4', '2/4', '3/6', '3/6']);
    expect(s.tournamentOver).toBe(false);
    s.handNo = 1000;
    expect(s.blinds).toEqual(r.rising!.levels.at(-1));
    expect(s.handsToNextLevel).toBe(0);
  });

  it('rising blinds keep rebuys (it is still a cash game)', () => {
    const s = new Session({ ...withRise(DEFAULT_RULES, 10), sevenDeuceBounty: 0 }, roster(['a', 'b']), 3);
    expect(feltB(s).rebuys).toEqual(['b']);
  });

  it('changing the blinds keeps the stacks just as deep', () => {
    const r = withBlinds(withRise({ ...DEFAULT_RULES, rebuyBelow: 20 }, 15), [5, 10]);
    expect([r.sb, r.bb, r.buyIn, r.rebuyAmount, r.rebuyBelow]).toEqual([5, 10, 500, 250, 100]);
    expect(r.rising).toEqual(risingSchedule(5, 10, 15));
    expect(withRise(r, 0).rising).toBeUndefined();
  });

  it('describes the game in a line', () => {
    expect(describeGame({ ...DEFAULT_RULES, maxRebuys: 2 })).toBe('$1/$2 · $100 buy-in · $50 rebuys, up to 2');
    expect(describeGame({ ...withRise(DEFAULT_RULES, 20), maxRebuys: 0 })).toBe('$1/$2 · $100 buy-in · no rebuys · blinds up every 20 hands');
  });

  it('a cash game with no rebuys ends when you bust or everyone else does', () => {
    const ps = placeholderProfiles();
    const c = new GameController(ps, { roster: ['ph_alex', 'ph_sam', 'ph_jordan'], neighbors: 0, mode: 'blind', rules: { ...DEFAULT_RULES, maxRebuys: 0 }, seed: 11 });
    let guard = 0;
    while (!c.overAfter() && guard++ < 3000) {
      const h = c.startHand();
      while (!h.done) {
        // You shove every hand: the game ends fast one way or the other.
        if (c.isHeroTurn()) { const L = h.legal(); c.heroAct(L.canRaise ? { type: 'raise', to: L.maxRaiseTo } : L.canCheck ? { type: 'check' } : { type: 'call' }); }
        else c.botStep();
      }
      const before = c.overAfter(h);
      c.finishHand();
      expect(c.overAfter()).toBe(before);
    }
    expect(c.overAfter()).toBe(true);
    const alive = c.session.seats.filter((s) => s && s.stack > 0).map((s) => s!.playerId);
    expect(alive.length === 1 || !alive.includes(HERO)).toBe(true);
  });

  it('a cash game with unlimited rebuys never ends on its own', () => {
    const ps = placeholderProfiles();
    const c = new GameController(ps, { roster: ['ph_alex', 'ph_sam'], neighbors: 0, mode: 'blind', rules: DEFAULT_RULES, seed: 4 });
    for (let n = 0; n < 40; n++) {
      const h = c.startHand();
      while (!h.done) {
        if (c.isHeroTurn()) { const L = h.legal(); c.heroAct(L.canRaise ? { type: 'raise', to: L.maxRaiseTo } : L.canCheck ? { type: 'check' } : { type: 'call' }); }
        else c.botStep();
      }
      c.finishHand();
      expect(c.overAfter()).toBe(false);
    }
  });
});
