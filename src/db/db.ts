import Dexie, { type Table } from 'dexie';
import type { Profile } from '../profiles/types';
import type { HandRecord, SessionRecord } from './records';
import type { AnswerRecord } from '../training/skills';
import type { RealHand } from '../profiles/realHands';

export interface ProfileHistoryRow {
  id?: number;
  profileId: string;
  date: string;
  /** What changed, e.g. { "sliders.loose.value": [4, 5] }. */
  changes: Record<string, [unknown, unknown]>;
  reason?: string;
}

export interface SettingRow {
  key: string;
  value: unknown;
}

export class GarageDB extends Dexie {
  profiles!: Table<Profile, string>;
  profileHistory!: Table<ProfileHistoryRow, number>;
  sessions!: Table<SessionRecord, string>;
  hands!: Table<HandRecord, string>;
  settings!: Table<SettingRow, string>;
  answers!: Table<AnswerRecord, number>;
  realHands!: Table<RealHand, number>;

  constructor(name = 'garage-game') {
    super(name);
    this.version(1).stores({
      profiles: 'id, name, retired',
      profileHistory: '++id, profileId, date',
      sessions: 'id, startedAt',
      hands: 'id, sessionId, startedAt',
      settings: 'key',
    });
    this.version(2).stores({
      answers: '++id, skill, date, sessionId, villainId',
    });
    this.version(3).stores({
      realHands: '++id, profileId, date',
    });
  }
}

export const db = new GarageDB();
