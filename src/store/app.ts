import { create } from 'zustand';
import { feedbackLog } from '../coach/instant';
import { db } from '../db/db';
import { initStorage, daysSinceBackup } from '../db/backup';
import type { SessionRecord } from '../db/records';
import { DEFAULT_RULES, type SessionRules } from '../engine/session';
import { GameController, type SessionSetup } from '../game/controller';
import type { Profile } from '../profiles/types';
import type { AnswerRecord } from '../training/skills';
import { applySession, freshBankroll, resetBankroll, type Bankroll, type BankEvent } from '../bankroll/bankroll';
import { guestIsCurrent, guestProfile } from '../bankroll/guest';
import { HERO } from '../game/controller';

export type Screen = 'home' | 'roster' | 'table' | 'results' | 'players' | 'data' | 'progress' | 'hero' | 'broke' | 'editor' | 'logHand' | 'luck' | 'drills' | 'history' | 'leaks';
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
  /** A one-line verdict right after each of your actions (Read-check and Open modes). */
  instantFeedback: boolean;
  /** A short buzz when it's your turn and when you make a mistake. */
  haptics: boolean;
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

  async init() {
    const { persisted } = await initStorage();
    const row = await db.settings.get('settings');
    const settings = { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
    set({ persisted, settings, backupDays: await daysSinceBackup(), handsStored: await db.hands.count(), answers: await db.answers.orderBy('id').toArray() });
    // Lifetime money, including any session the app was closed in before it was ended.
    let bank = ((await db.settings.get('bankroll'))?.value as Bankroll | undefined) ?? freshBankroll();
    for (const s of await db.sessions.orderBy('startedAt').toArray()) {
      if (s.hands > 0 && !bank.settled.includes(s.id)) bank = applySession(bank, s.id, s.net[HERO] ?? 0, s.endedAt ?? s.startedAt).next;
    }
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
    set({ bankroll: bank, screen: bank.gameOver ? 'broke' : 'home' });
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
    game.startHand();
    set({ tick: get().tick + 1 });
    await db.hands.put(rec);
    await db.sessions.put(game.record);
  },

  async endSession() {
    const game = get().game;
    if (!game) return;
    if (game.hand?.done) {
      const rec = game.finishHand();
      await db.hands.put(rec);
    }
    const record = game.endSession();
    await db.sessions.put(record);
    const before = get().bankroll;
    const { next, events } = applySession(before, record.id, record.net[HERO] ?? 0);
    await db.settings.put({ key: 'bankroll', value: next });
    if (events.includes('guest')) { await db.profiles.put(guestProfile()); await get().reloadProfiles(); }
    set({ bankroll: next, bankNote: { before, after: next, events } });
    set({ results: { record, game }, game: null, screen: 'results', handsStored: await db.hands.count() });
  },
}));
