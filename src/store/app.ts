import { create } from 'zustand';
import { feedbackLog } from '../coach/instant';
import { db } from '../db/db';
import { initStorage, daysSinceBackup } from '../db/backup';
import type { SessionRecord } from '../db/records';
import { DEFAULT_RULES, type SessionRules } from '../engine/session';
import { GameController, type GameSnapshot, type SessionSetup } from '../game/controller';
import type { Profile } from '../profiles/types';
import type { AnswerRecord } from '../training/skills';
import { applySession, freshBankroll, resetBankroll, type Bankroll, type BankEvent } from '../bankroll/bankroll';
import { guestIsCurrent, guestProfile } from '../bankroll/guest';
import { HERO } from '../game/controller';
import { NIGHTS, finalRules, newSeason, nextNight, qualifiers, recordFinal, recordNight, tourneyRules, type Season } from '../season/season';
import type { InfoMode } from '../db/records';
import { CasinoRun, eventFor, payoutFor, type CasinoNews, type CasinoSnapshot } from '../casino/casino';

export type Screen = 'home' | 'season' | 'casino' | 'roster' | 'table' | 'results' | 'players' | 'data' | 'progress' | 'hero' | 'broke' | 'editor' | 'logHand' | 'luck' | 'drills' | 'history' | 'leaks' | 'describe';
export type CheckpointFreq = 'every' | 'big' | 'random' | 'off';
export type Speed = 'slow' | 'normal' | 'fast';

export interface Settings {
  speed: Speed;
  fourColor: boolean;
  rules: SessionRules;
  lastRoster: string[];
  lastNeighbors: number;
  autoNext: boolean;
  tableStyle: 'garage' | 'cardroom';
  checkpointFreq: CheckpointFreq;
  banter: boolean;
  /** A one-line verdict right after each of your actions, in every mode and whatever the checkpoint setting. */
  instantFeedback: boolean;
  /** A short buzz when it's your turn and when you make a mistake. */
  haptics: boolean;
  /** Your cards stay face down: hold them to look, and the table can see you do it. */
  peekMode: boolean;
  /** You've set peek mode yourself (until then it's switched on for you, as the default changed to on). */
  peekModeChosen?: boolean;
  /** The straddle toggle has explained what a straddle is once. */
  straddleExplained?: boolean;
  /** Your own player sheet in an imported group: you play as yourself, so it never gets a seat. */
  selfId?: string;
  /** The group's name, from the pack you imported or the last one you shared. */
  groupName?: string;
  /** Your own read of your game, filled in once, to compare with what the app measures. */
  heroSelf: Record<string, number> | null;
}

export const DEFAULT_SETTINGS: Settings = {
  speed: 'normal',
  fourColor: true,
  rules: DEFAULT_RULES,
  lastRoster: [],
  lastNeighbors: 0,
  autoNext: false,
  tableStyle: 'garage',
  checkpointFreq: 'random',
  banter: true,
  instantFeedback: true,
  haptics: true,
  peekMode: true,
  heroSelf: null,
};

export const SPEED_MS: Record<Speed, number> = { slow: 1200, normal: 650, fast: 250 };

interface AppState {
  ready: boolean;
  /** Set when a new version of the app is downloaded; calling it reloads into the new version. */
  updateReady: (() => void) | null;
  persisted: boolean;
  backupDays: number | null;
  handsStored: number;
  screen: Screen;
  profiles: Profile[];
  settings: Settings;
  game: GameController | null;
  /** Bumped whenever the game changes, so components re-render. */
  tick: number;
  results: { record: SessionRecord; game: GameController } | null;
  /** Your checkpoint answers, oldest first. */
  answers: AnswerRecord[];
  bankroll: Bankroll;
  /** Profile open in the editor (null = new player). */
  editingId: string | null;
  /** Player preselected in the real-hand log. */
  logFor: string | null;
  /** Include retired players in lists. */
  showRetired: boolean;
  allProfiles: Profile[];
  /** What happened to your money at the end of the last session. */
  bankNote: { before: Bankroll; after: Bankroll; events: BankEvent[] } | null;
  resetMoney(): Promise<void>;
  saveAnswers(rs: AnswerRecord[]): Promise<void>;
  init(): Promise<void>;
  go(s: Screen): void;
  reloadProfiles(): Promise<void>;
  setSettings(p: Partial<Settings>): Promise<void>;
  startSession(setup: SessionSetup, extra?: Profile[]): void;
  bump(): void;
  saveHand(): Promise<void>;
  endSession(): Promise<void>;
  /** The season in progress (tourney nights), if any. */
  season: Season | null;
  startSeason(): Promise<void>;
  /** Sit down for the season's next night. */
  playSeasonNight(mode: InfoMode): void;
  /** You're out (or done watching): the bots play the night to the end, then the results. */
  playOutNight(): Promise<void>;
  /** After 12 nights: sit down at the final table (if you made the top 8). */
  playFinalTable(mode: InfoMode): void;
  /** You didn't make it: the final table plays out without you. */
  simulateFinalTable(): Promise<void>;
  /** The casino event your share of the prize buys, while you're playing it. */
  casino: CasinoRun | null;
  /** The latest table breaks, bubbles and bust-outs, for the table screen. */
  casinoNews: CasinoNews[];
  startCasino(mode: InfoMode): void;
  /** A game saved between hands that can be picked up (the app was closed or cleared from memory). */
  resumeInfo: { kind: ResumePoint['kind']; label: string } | null;
  resume(): void;
  /** Don't pick it up: settle it as it stands (the casino and final table play out without you). */
  abandonResume(): Promise<void>;
  /** You're out (or want it over): the rest of the event plays without you, then the payout. */
  finishCasino(): Promise<void>;
}

/** A game saved after every hand, so closing the app (or iOS clearing it) never costs you a session. */
export interface ResumePoint {
  kind: 'fun' | 'tourney' | 'final' | 'casino';
  label: string;
  savedAt: string;
  sessionId: string;
  game?: GameSnapshot;
  casino?: CasinoSnapshot;
}

function resumeLabel(game: GameController, run: CasinoRun | null, season: Season | null): { kind: ResumePoint['kind']; label: string } {
  if (run) return { kind: 'casino', label: `${run.event.name}: ${run.alive} left` };
  const lvl = `level ${game.session.level + 1}`;
  if (game.record.season?.final) return { kind: 'final', label: `The final table, ${lvl}` };
  if (game.record.season) return { kind: 'tourney', label: `${season?.nights[game.record.season.night]?.month ?? 'Tourney'} tourney night, ${lvl}` };
  return { kind: 'fun', label: `Your session, hand ${game.session.handNo + 1}` };
}

/** Save the game in progress. Call between hands (before the next one is dealt). */
async function saveResume(game: GameController, run: CasinoRun | null, season: Season | null) {
  const info = resumeLabel(game, run, season);
  const point: ResumePoint = {
    ...info, savedAt: new Date().toISOString(), sessionId: game.record.id,
    ...(run ? { casino: run.snapshot() } : { game: game.snapshot() }),
  };
  await db.settings.put({ key: 'resume', value: JSON.parse(JSON.stringify(point)) });
}

const clearResume = () => db.settings.delete('resume');

/** The regulars a season rotates through: your real players (no stand-ins, strangers or special guests). */
export function seasonRegulars(ps: Profile[]): string[] {
  const ok = ps.filter((p) => !p.retired && !p.neighbor && p.id !== 'guest_special');
  const real = ok.filter((p) => !p.id.startsWith('ph_'));
  return (real.length >= 6 ? real : ok).map((p) => p.id);
}

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  updateReady: null,
  persisted: false,
  backupDays: null,
  handsStored: 0,
  screen: 'home',
  profiles: [],
  settings: DEFAULT_SETTINGS,
  game: null,
  tick: 0,
  results: null,
  answers: [],
  bankroll: freshBankroll(),
  editingId: null,
  logFor: null,
  showRetired: false,
  allProfiles: [],
  bankNote: null,
  season: null,
  resumeInfo: null,
  casino: null,
  casinoNews: [],

  async init() {
    const { persisted } = await initStorage();
    const row = await db.settings.get('settings');
    const settings = { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
    // Peek mode became the default after some phones had already saved it off: switch it on once, unless you chose.
    if (!settings.peekModeChosen) settings.peekMode = true;
    set({ persisted, settings, backupDays: await daysSinceBackup(), handsStored: await db.hands.count(), answers: await db.answers.orderBy('id').toArray() });
    // Lifetime money, including any session the app was closed in before it was ended.
    let bank = ((await db.settings.get('bankroll'))?.value as Bankroll | undefined) ?? freshBankroll();
    const resumePoint = ((await db.settings.get('resume'))?.value as ResumePoint | undefined) ?? null;
    let seasonNow = ((await db.settings.get('season'))?.value as Season | undefined) ?? null;
    for (const s of await db.sessions.orderBy('startedAt').toArray()) {
      // The game you can pick up again is settled when it ends, not now.
      if (resumePoint && s.id === resumePoint.sessionId) continue;
      // A tourney night that was never ended (from before resuming existed): record it as it stood.
      if (s.season && !s.season.final && seasonNow && s.season.seasonId === seasonNow.id && !seasonNow.nights[s.season.night]?.sessionId && s.hands > 0) {
        seasonNow = recordNight(seasonNow, s.season.night, s);
        await db.settings.put({ key: 'season', value: seasonNow });
      }
      // Final tables are played for the trip, not money: they never touch your lifetime total.
      if (s.hands > 0 && !s.season?.final && !s.casino && !bank.settled.includes(s.id)) bank = applySession(bank, s.id, s.net[HERO] ?? 0, s.endedAt ?? s.startedAt).next;
    }
    set({ resumeInfo: resumePoint ? { kind: resumePoint.kind, label: resumePoint.label } : null });
    await db.settings.put({ key: 'bankroll', value: bank });
    if (bank.guestUnlocked) {
      // Add her, or give an earlier version of her the current lines (keeping anything else you changed).
      const had = (await db.profiles.get('guest_special')) as Profile | undefined;
      if (!had) await db.profiles.put(guestProfile());
      else if (!guestIsCurrent(had)) {
        const g = guestProfile();
        await db.profiles.put({ ...had, banter: g.banter, chattiness: g.chattiness, label: g.label, guestVersion: g.guestVersion });
      }
    }
    const season = ((await db.settings.get('season'))?.value as Season | undefined) ?? null;
    set({ bankroll: bank, season, screen: bank.gameOver ? 'broke' : 'home' });
    await get().reloadProfiles();
    set({ ready: true });
  },

  go(screen) {
    set({ screen });
    window.scrollTo(0, 0);
  },

  async reloadProfiles() {
    const all = (await db.profiles.toArray()).sort((a, b) => a.name.localeCompare(b.name));
    const profiles = all.filter((p) => !p.retired);
    set({ profiles, allProfiles: all, backupDays: await daysSinceBackup(), handsStored: await db.hands.count() });
  },

  async setSettings(p) {
    const settings = { ...get().settings, ...p };
    set({ settings });
    await db.settings.put({ key: 'settings', value: settings });
  },

  startSession(setup, extra = []) {
    const game = new GameController([...get().profiles, ...extra], { style: get().settings.tableStyle, ...setup });
    void get().setSettings({ lastRoster: setup.roster, lastNeighbors: setup.neighbors, rules: setup.rules });
    void saveResume(game, null, get().season);
    void saveResume(game, null, get().season);
    game.startHand();
    set({ game, screen: 'table', tick: get().tick + 1 });
  },

  async resetMoney() {
    const b = resetBankroll(get().bankroll);
    await db.settings.put({ key: 'bankroll', value: b });
    set({ bankroll: b, screen: 'home' });
  },

  async saveAnswers(rs) {
    set({ answers: [...get().answers, ...rs] });
    await db.answers.bulkAdd(rs);
  },

  bump() {
    set({ tick: get().tick + 1 });
  },

  /** Settle the finished hand, store it, and deal the next one. */
  async saveHand() {
    const game = get().game;
    if (!game?.hand?.done) return;
    const fb = feedbackLog.get(game.hand);
    const rec = game.finishHand();
    if (fb?.length) rec.feedback = fb;
    const run = get().casino;
    if (run && run.heroGame === game) {
      // The other tables play their hand, then busts and table moves.
      await db.hands.put(rec);
      const news = run.afterHand();
      if (!run.heroAlive || run.finished || game.tournamentOver || game.session.occupied().length < 2) {
        game.hand = null;
        await get().finishCasino();
        return;
      }
      await saveResume(game, run, get().season);
      game.startHand();
      set({ tick: get().tick + 1, casinoNews: news.length ? news : get().casinoNews });
      return;
    }
    // A finished tourney night, or a cash game you're out of (or that's out of players), goes straight to the results.
    if (game.overAfter()) {
      await db.hands.put(rec);
      game.hand = null;
      await get().endSession();
      return;
    }
    await saveResume(game, null, get().season);
    game.startHand();
    set({ tick: get().tick + 1 });
    await db.hands.put(rec);
    await db.sessions.put(game.record);
  },

  async startSeason() {
    const old = get().season;
    if (old) {
      // Keep finished (or abandoned) seasons for the record.
      const history = ((await db.settings.get('seasonHistory'))?.value as Season[] | undefined) ?? [];
      await db.settings.put({ key: 'seasonHistory', value: [...history, old] });
    }
    const s = newSeason(seasonRegulars(get().profiles.filter((p) => p.id !== get().settings.selfId)), Date.now() % 2 ** 31);
    await db.settings.put({ key: 'season', value: s });
    set({ season: s });
  },

  playSeasonNight(mode) {
    const s = get().season;
    if (!s) return;
    const night = nextNight(s);
    if (night < 0) return;
    const have = new Set(get().profiles.map((p) => p.id));
    const roster = s.nights[night].lineup.filter((id) => have.has(id));
    const game = new GameController(get().profiles, {
      roster, neighbors: 2, mode, style: 'garage', rules: tourneyRules(get().settings.rules.sevenDeuceBounty), season: { seasonId: s.id, night },
    });
    void saveResume(game, null, get().season);
    game.startHand();
    set({ game, screen: 'table', tick: get().tick + 1 });
  },

  playFinalTable(mode) {
    const s = get().season;
    if (!s || nextNight(s) >= 0 || s.finalTable) return;
    const q = qualifiers(s);
    if (!q.includes(HERO)) return;
    const game = new GameController(get().profiles, {
      roster: q.filter((id) => id !== HERO), neighbors: 0, mode, style: 'garage', rules: finalRules(), season: { seasonId: s.id, night: NIGHTS, final: true },
    });
    void saveResume(game, null, get().season);
    game.startHand();
    set({ game, screen: 'table', tick: get().tick + 1 });
  },

  async simulateFinalTable() {
    const s = get().season;
    if (!s || nextNight(s) >= 0 || s.finalTable || get().game) return;
    const q = qualifiers(s);
    const game = new GameController(get().profiles, {
      roster: q.filter((id) => id !== HERO), neighbors: 0, mode: 'blind', style: 'garage', rules: finalRules(), season: { seasonId: s.id, night: NIGHTS, final: true }, noHero: !q.includes(HERO),
    });
    set({ game });
    await get().playOutNight();
  },

  startCasino(mode) {
    const s = get().season;
    const ticket = s?.prize?.shares[HERO] ?? 0;
    if (!s || !ticket || s.casino || get().game) return;
    const ev = eventFor(ticket);
    // Special guests you've unlocked might be in the field too.
    const extras = get().profiles.filter((p) => p.id === 'guest_special');
    const run = new CasinoRun(ev, Date.now() % 2 ** 30, mode, extras);
    void saveResume(run.heroGame, run, s);
    run.heroGame.startHand();
    set({ casino: run, casinoNews: [{ text: `${ev.name}: ${ev.field} players, ${run.paidPlaces} paid. You're at table ${run.heroTableNo}.`, you: true }], game: run.heroGame, screen: 'table', tick: get().tick + 1 });
  },

  async finishCasino() {
    const run = get().casino;
    const s = get().season;
    if (!run || !s) return;
    await clearResume();
    set({ resumeInfo: null });
    const g = run.heroGame;
    // A hand still on the table hasn't been settled yet (saveHand clears it once it has): finish it first,
    // folding if you're leaving in the middle of it.
    if (g.hand) {
      while (!g.hand.done) { if (g.isHeroTurn()) g.heroAct({ type: 'fold' }); else g.botStep(); }
      const rec = g.finishHand();
      await db.hands.put(rec);
      run.afterHand();
    }
    g.hand = null;
    if (!run.finished) run.playOut();
    if (run.heroPlace === null) run.settleByStacks();
    const place = run.heroPlace ?? run.event.field;
    const payout = payoutFor(run.event, place);
    const record = g.endSession();
    record.casino = { event: run.event.id, name: run.event.name, field: run.event.field, entry: run.event.entry, place, payout,
      top: [...run.places.entries()].sort((a, b) => a[1] - b[1]).slice(0, Math.max(run.paidPlaces, 9)).map(([id, pl]) => ({ name: run.names.get(id) ?? id, place: pl, payout: payoutFor(run.event, pl), you: id === HERO })) };
    await db.sessions.put(record);
    const next = { ...s, casino: { event: run.event.id, name: run.event.name, field: run.event.field, entry: run.event.entry, place, payout, playedAt: new Date().toISOString() } };
    await db.settings.put({ key: 'season', value: next });
    // The ticket came from the prize; whatever you cash is new money.
    const before = get().bankroll;
    const { next: bank, events } = applySession(before, record.id, payout);
    await db.settings.put({ key: 'bankroll', value: bank });
    set({ season: next, bankroll: bank, bankNote: { before, after: bank, events }, casino: null, casinoNews: [], results: { record, game: g }, game: null, screen: 'results', handsStored: await db.hands.count() });
  },

  resume() {
    void (async () => {
      const p = (await db.settings.get('resume'))?.value as ResumePoint | undefined;
      if (!p || get().game) return;
      if (p.casino) {
        const run = CasinoRun.restore(p.casino);
        run.heroGame.startHand();
        set({ casino: run, casinoNews: [{ text: `Back at table ${run.heroTableNo}. ${run.alive} left, ${run.paidPlaces} paid.`, you: true }], game: run.heroGame, screen: 'table', tick: get().tick + 1 });
      } else if (p.game) {
        const game = GameController.restore(p.game);
        game.startHand();
        set({ game, screen: 'table', tick: get().tick + 1 });
      }
    })();
  },

  async abandonResume() {
    const p = (await db.settings.get('resume'))?.value as ResumePoint | undefined;
    if (!p || get().game) return;
    if (p.casino) {
      set({ casino: CasinoRun.restore(p.casino), game: null });
      set({ game: get().casino!.heroGame });
      await get().finishCasino();
    } else if (p.game) {
      set({ game: GameController.restore(p.game) });
      await get().endSession();
    }
  },

  async playOutNight() {
    const game = get().game;
    if (!game) return;
    if (game.hand?.done) { const rec = game.finishHand(); if (rec.heroIdx >= 0) await db.hands.put(rec); }
    // Bots play on; you fold anything that comes to you (you'd only still be seated if you chose to skip).
    let guard = 0;
    while (!game.tournamentOver && guard++ < 2000) {
      const h = game.startHand();
      while (!h.done) {
        if (game.isHeroTurn()) game.heroAct(h.legal().canCheck ? { type: 'check' } : { type: 'fold' });
        else game.botStep();
      }
      game.finishHand();
    }
    game.hand = null;
    await get().endSession();
  },

  async endSession() {
    const game = get().game;
    if (!game) return;
    await clearResume();
    set({ resumeInfo: null });
    if (game.hand?.done) {
      const rec = game.finishHand();
      await db.hands.put(rec);
    }
    const record = game.endSession();
    await db.sessions.put(record);
    const s = get().season;
    if (record.season && s && s.id === record.season.seasonId) {
      const next = record.season.final ? recordFinal(s, record) : recordNight(s, record.season.night, record);
      await db.settings.put({ key: 'season', value: next });
      set({ season: next });
    }
    if (record.season?.final) {
      // Played for the trip, not money.
      set({ results: { record, game }, game: null, screen: 'results', handsStored: await db.hands.count() });
      return;
    }
    const before = get().bankroll;
    const { next, events } = applySession(before, record.id, record.net[HERO] ?? 0);
    await db.settings.put({ key: 'bankroll', value: next });
    if (events.includes('guest')) { await db.profiles.put(guestProfile()); await get().reloadProfiles(); }
    set({ bankroll: next, bankNote: { before, after: next, events } });
    set({ results: { record, game }, game: null, screen: 'results', handsStored: await db.hands.count() });
  },
}));
