import { create } from 'zustand';
import { db } from '../db/db';
import { initStorage, daysSinceBackup } from '../db/backup';
import type { SessionRecord } from '../db/records';
import { DEFAULT_RULES, type SessionRules } from '../engine/session';
import { GameController, type SessionSetup } from '../game/controller';
import type { Profile } from '../profiles/types';
import type { AnswerRecord } from '../training/skills';

export type Screen = 'home' | 'roster' | 'table' | 'results' | 'players' | 'data' | 'progress' | 'hero';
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
  saveAnswers(rs: AnswerRecord[]): Promise<void>;
  init(): Promise<void>;
  go(s: Screen): void;
  reloadProfiles(): Promise<void>;
  setSettings(p: Partial<Settings>): Promise<void>;
  startSession(setup: SessionSetup): void;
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

  async init() {
    const { persisted } = await initStorage();
    const row = await db.settings.get('settings');
    const settings = { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
    set({ persisted, settings, backupDays: await daysSinceBackup(), handsStored: await db.hands.count(), answers: await db.answers.orderBy('id').toArray() });
    await get().reloadProfiles();
    set({ ready: true });
  },

  go(screen) {
    set({ screen });
    window.scrollTo(0, 0);
  },

  async reloadProfiles() {
    const profiles = (await db.profiles.toArray()).filter((p) => !p.retired).sort((a, b) => a.name.localeCompare(b.name));
    set({ profiles, backupDays: await daysSinceBackup(), handsStored: await db.hands.count() });
  },

  async setSettings(p) {
    const settings = { ...get().settings, ...p };
    set({ settings });
    await db.settings.put({ key: 'settings', value: settings });
  },

  startSession(setup) {
    const game = new GameController(get().profiles, { style: get().settings.tableStyle, ...setup });
    void get().setSettings({ lastRoster: setup.roster, lastNeighbors: setup.neighbors, rules: setup.rules });
    game.startHand();
    set({ game, screen: 'table', tick: get().tick + 1 });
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
    const rec = game.finishHand();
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
    set({ results: { record, game }, game: null, screen: 'results', handsStored: await db.hands.count() });
  },
}));
