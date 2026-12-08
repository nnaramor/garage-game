import { SLIDER_KEYS, type HouseRules, type Profile, type Sliders, type TablePack } from './types';
import { MIRROR_ID } from '../hero/mirror';
import type { SessionRules } from '../engine/session';

/**
 * Sharing a group. One member describes the table and sends the pack to everyone in it, so the shared copy is
 * read by the people it describes. Each player sheet has a shared part and a private part: notes, sharper
 * numbers and anything marked private stay on your phone. See SHARING_GUIDE for how to choose.
 */

/** Players that belong to your group: not stand-ins, random neighbors, the special guest or the mirror seat. */
export const isGroupMember = (p: Profile) =>
  !p.id.startsWith('ph_') && !p.neighbor && p.id !== 'guest_special' && p.id !== MIRROR_ID;

/** What the group sees of a player: private items removed, sharper numbers swapped for the shared ones, no notes. */
export function groupCopy(p: Profile): Profile {
  const sliders = Object.fromEntries(
    SLIDER_KEYS.map((k) => [k, { value: p.sliders[k].shared ?? p.sliders[k].value, confidence: p.sliders[k].confidence }]),
  ) as Sliders;

  const gone = new Set(p.states.filter((s) => s.private).map((s) => s.id));
  const states = p.states
    .filter((s) => !gone.has(s.id))
    .map((s) => {
      const out = { ...s, exits: s.exits.filter((e) => !gone.has(e.to)) };
      if (out.duration && gone.has(out.duration.then)) delete out.duration;
      delete out.private;
      return out;
    });
  // With one mood or none left, moods do nothing; keep what's left anyway, it's harmless.
  const initialState = p.initialState && !gone.has(p.initialState) ? p.initialState : states[0]?.id;

  const banter: Profile['banter'] = {};
  for (const [ev, ls] of Object.entries(p.banter) as [keyof Profile['banter'], Profile['banter'][keyof Profile['banter']]][]) {
    const keep = (ls ?? []).filter((l) => !l.private && !(l.state && gone.has(l.state))).map((l) => {
      const c = { ...l };
      delete c.private;
      return c;
    });
    if (keep.length) banter[ev] = keep;
  }

  // "Adapts only in a mood" that isn't shared: the group copy doesn't adapt.
  const adapts = p.adapts.requiresState && gone.has(p.adapts.requiresState) ? { enabled: false } : p.adapts;

  const out: Profile = {
    ...p,
    sliders,
    states,
    banter,
    adapts,
    quirks: p.quirks.filter((q) => !q.private).map((q) => {
      const c = { ...q };
      delete c.private;
      return c;
    }),
    notes: [],
    retired: false,
  };
  if (initialState) out.initialState = initialState;
  else delete out.initialState;
  return out;
}

/** What stays on your phone when you share this player, in plain words. Empty if nothing. */
export function privateParts(p: Profile): string[] {
  const out: string[] = [];
  const nums = SLIDER_KEYS.filter((k) => p.sliders[k].shared !== undefined && p.sliders[k].shared !== p.sliders[k].value).length;
  if (nums) out.push(`${nums} number${nums === 1 ? '' : 's'}`);
  const q = p.quirks.filter((x) => x.private).length;
  if (q) out.push(`${q} quirk${q === 1 ? '' : 's'}`);
  const st = p.states.filter((x) => x.private).length;
  if (st) out.push(`${st} mood${st === 1 ? '' : 's'}`);
  const lines = Object.values(p.banter).reduce((n, ls) => n + (ls ?? []).filter((l) => l.private).length, 0);
  if (lines) out.push(`${lines} line${lines === 1 ? '' : 's'}`);
  if (p.notes.length) out.push(`${p.notes.length} note${p.notes.length === 1 ? '' : 's'}`);
  return out;
}

/** Cash-game rules only: nothing from a tourney night or the casino. */
export function houseRulesOf(rules: SessionRules, tableStyle?: 'garage' | 'cardroom'): HouseRules {
  const r = { ...rules };
  delete r.tournament;
  delete r.rake;
  delete r.chipsOnly;
  return { rules: r, ...(tableStyle ? { tableStyle } : {}) };
}

/** The file you send to your group. */
export function buildPack(name: string, players: Profile[], house?: HouseRules): TablePack {
  return { kind: 'garage-game/table-pack', version: 2, name: name.trim() || 'Our game', ...(house ? { house } : {}), profiles: players.map(groupCopy) };
}

/**
 * How to choose what to share, with examples. Shown when you share and in the player editor.
 * Each entry: a heading, then examples.
 */
export const SHARING_GUIDE = {
  intro:
    'Everyone in the group gets this copy, including the players it describes. Share the player everyone at the table can see. Keep what you figured out yourself.',
  share: {
    title: 'Share: what the whole table already knows',
    examples: [
      'Type and looseness: "Rock, only plays good hands." Everyone has watched him fold for an hour. It isn\'t an insult; it\'s how he plays.',
      'How much they talk, and their real catchphrases.',
      'Moods the whole table has seen, like getting quiet and tight after a big loss.',
    ],
  },
  keep: {
    title: 'Keep private: your edge, and anything that would sting',
    examples: [
      '"Never folds aces, even when the board is scary." That one wins you money. Shared, everyone uses it, he hears about it, and he stops doing it.',
      'Tells: looks at his chips when he hits, bets fast when he\'s bluffing.',
      'Harsh numbers. If you rate her tilt a 9, give the group a 6 and keep the 9.',
    ],
  },
  rule: 'Rule of thumb: if you\'d say it at the table, share it. If you\'d only say it on the drive home, or it wins you money, keep it.',
  dont:
    'Don\'t sand it all down. If everyone in the shared copy is a 5, the bots play like nobody you know, and the group copy is no use to anyone. Softer is fine; flat isn\'t.',
  receiving:
    'This is the sender\'s shared read of the group. Change anything: your edits and private notes stay on your phone, and an updated pack from the sender won\'t overwrite them.',
};
