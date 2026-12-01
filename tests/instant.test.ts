import { describe, it, expect } from 'vitest';
import { DEFAULT_RULES } from '../src/engine/session';
import { GameController, HERO } from '../src/game/controller';
import { parseCards } from '../src/engine/cards';
import { positionLabels } from '../src/bots/positions';
import { makeProfile, sliders } from '../src/profiles/build';
import { judgeAction } from '../src/coach/instant';
import type { Hand } from '../src/engine/hand';

const solid = makeProfile({ id: 'solid', name: 'Solid', sliders: sliders([4, 5, 7, 4, 3, 3, 8, 2]) });
const station = makeProfile({ id: 'stn', name: 'Station', sliders: sliders([8, 2, 2, 9, 2, 4, 5, 4]) });

/** A hand with fixed cards, played by hand: everyone else checks or calls until it's your turn on `street`. */
function spot(hero: string, board: string, street: 'preflop' | 'flop' | 'turn', opp = solid, oppBets = 0, preRaise = 0) {
  const g = new GameController([opp], { roster: [opp.id], neighbors: 0, mode: 'readcheck', rules: DEFAULT_RULES, seed: 4 });
  const h: Hand = g.session.newHand({ preset: { hole: { [HERO]: parseCards(hero) }, board: board ? parseCards(board) : [] } });
  g.hand = h;
  g.labels = positionLabels(h.players.length);
  const target = { preflop: 0, flop: 3, turn: 4 }[street];
  for (let n = 0; n < 40 && !h.done; n++) {
    const me = h.players[h.toAct].playerId === HERO;
    if (h.board.length === target && (me ? !oppBets || h.currentBet > h.players[h.toAct].committed : false)) {
      if (me) break;
    }
    if (me) { h.act(h.legal().canCheck ? { type: 'check' } : { type: 'call' }); continue; }
    if (h.board.length === target && oppBets && h.legal().canCheck) { h.act({ type: 'raise', to: oppBets }); continue; }
    if (preRaise && h.street === 'preflop' && h.currentBet === h.cfg.bb) { h.act({ type: 'raise', to: preRaise }); continue; }
    h.act(h.legal().canCheck ? { type: 'check' } : { type: 'call' });
  }
  expect(g.isHeroTurn()).toBe(true);
  return g;
}

describe('instant feedback', () => {
  it('before the flop: folding aces is a mistake, folding seven-deuce is good', () => {
    expect(judgeAction(spot('AsAh', '', 'preflop'), { type: 'fold' })!.tone).toBe('bad');
    const f = judgeAction(spot('7c2d', '', 'preflop'), { type: 'fold' })!;
    expect(f.tone).toBe('good');
    expect(f.detail).toMatch(/72o/);
  });

  it('after the flop, facing a bet: folding the nuts is a bad fold; calling it is right', () => {
    const g = spot('AhKh', 'QhJhTh', 'flop', solid, 6);
    expect(judgeAction(g, { type: 'fold' })!.label).toBe('Bad fold');
    expect(judgeAction(g, { type: 'call' })!.tone).toBe('good');
  });

  it('a tiny value bet with a monster is too small', () => {
    const g = spot('AhAd', 'As7c2d', 'flop', solid, 0, 12);
    const pot = g.hand!.pot;
    const f = judgeAction(g, { type: 'raise', to: Math.max(2, Math.floor(pot * 0.2)) })!;
    expect(f.label).toBe('Bet too small');
    expect(judgeAction(g, { type: 'raise', to: Math.round(pot * 0.66) })!.tone).toBe('good');
  });

  it('bluffing a calling station gets called out by name', () => {
    const g = spot('3c4d', 'AsKhQd', 'flop', station);
    const f = judgeAction(g, { type: 'raise', to: Math.round(g.hand!.pot * 0.75) })!;
    expect(f.label).toBe('Bluffing a station');
    expect(f.detail).toMatch(/Station/);
  });
});

describe('saved spots for the replay drill', () => {
  it('judges every standard choice, so a different answer can be graded later', async () => {
    const { storedFeedback, isBadSpot } = await import('../src/coach/instant');
    const g = spot('AhKh', 'QhJhTh', 'flop', solid, 6);
    const fold = { type: 'fold' } as const;
    const f = storedFeedback(g, fold, judgeAction(g, fold)!);
    expect(f.chosen).toBe('Fold');
    expect(f.options.map((o) => o.action.type)).toEqual(['fold', 'call', 'raise']);
    expect(f.options.find((o) => o.action.type === 'call')!.tone).toBe('good');
    expect(f.situation).toMatch(/bet \$6/);
    expect(isBadSpot(f)).toBe(true);
  });
});
