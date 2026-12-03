import { makeRng, shuffle } from '../engine/rng';
import type { SessionRules, TournamentRules } from '../engine/session';
import type { SessionRecord } from '../db/records';

/**
 * Season mode ("tourney nights"): 12 monthly nights. Each night is you, six regulars on a rotation and two
 * strangers, playing a $200 single-table freezeout with a $10 rake. Your net for a night is what you cash
 * out minus $210. The rake pool is the prize: half to the season winner, half to the final-table winner
 * (all of it if one player wins both). The casino event the prize pays for comes later.
 */

/** Blinds every 12 hands; the night ends after level 20 if nobody has every chip. */
export const TOURNEY_LEVELS: [number, number][] = [
  [1, 2], [1, 3], [2, 4], [2, 5], [3, 6],
  [4, 8], [5, 10], [6, 12], [8, 16], [10, 20],
  [12, 25], [15, 30], [20, 40], [25, 50], [30, 60],
  [40, 80], [50, 100], [60, 120], [80, 160], [100, 200],
];
export const TOURNEY: TournamentRules = { levels: TOURNEY_LEVELS, handsPerLevel: 12 };
export const TOURNEY_BUY_IN = 200;
export const TOURNEY_RAKE = 10;
export const NIGHTS = 12;
export const REGULARS_PER_NIGHT = 6;
export const STRANGERS_PER_NIGHT = 2;
export const FINAL_TABLE = 8;

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Rules for a tourney night. */
export const tourneyRules = (bounty = 1): SessionRules => ({
  sb: TOURNEY_LEVELS[0][0], bb: TOURNEY_LEVELS[0][1], buyIn: TOURNEY_BUY_IN, rebuyAmount: 0, rebuyBelow: 0,
  sevenDeuceBounty: bounty, rake: TOURNEY_RAKE, tournament: TOURNEY,
});

export interface SeasonNight {
  month: string;
  /** The six regulars due this night. */
  lineup: string[];
  sessionId?: string;
  playedAt?: string;
  /** Net per player who played: what they cashed out minus buy-in and rake. Regulars and you only. */
  net?: Record<string, number>;
  /** Everyone at the table paid the rake, strangers included. */
  rake?: number;
  winner?: string | null;
  endedLevel?: number;
  /** Who went out first, second, … (regulars and you). */
  bustOrder?: string[];
}

export interface Season {
  id: string;
  name: string;
  startedAt: string;
  seed: number;
  /** The regulars this season rotates through. */
  regulars: string[];
  nights: SeasonNight[];
  finalTable?: FinalTable;
  prize?: Prize;
  /** Your casino event, once played with your share of the prize. */
  casino?: { event: string; name: string; field: number; entry: number; place: number; payout: number; playedAt: string };
}

/**
 * Who plays which night: each night takes the regulars who've been scheduled least so far (ties broken by
 * the season's seed), so everyone gets about the same number of nights and attendance doesn't decide the race.
 */
export function rotation(regulars: string[], seed: number, nights = NIGHTS, perNight = REGULARS_PER_NIGHT): string[][] {
  const rng = makeRng(seed);
  const count = new Map(regulars.map((id) => [id, 0]));
  const k = Math.min(perNight, regulars.length);
  const out: string[][] = [];
  let last: string[] = [];
  for (let n = 0; n < nights; n++) {
    const order = shuffle([...regulars], rng).sort((a, b) => count.get(a)! - count.get(b)! || Number(last.includes(a)) - Number(last.includes(b)));
    const pick = order.slice(0, k);
    for (const id of pick) count.set(id, count.get(id)! + 1);
    out.push(pick);
    last = pick;
  }
  return out;
}

export function newSeason(regulars: string[], seed: number, startedAt = new Date().toISOString()): Season {
  const year = new Date(startedAt).getFullYear();
  return {
    id: `season_${seed.toString(36)}_${Date.parse(startedAt).toString(36)}`,
    name: `${year} season`,
    startedAt,
    seed,
    regulars,
    nights: rotation(regulars, seed).map((lineup, i) => ({ month: MONTHS[i], lineup })),
  };
}

/** The next night to play, or -1 when all 12 are done. */
export const nextNight = (s: Season) => s.nights.findIndex((n) => !n.sessionId);
export const seasonDone = (s: Season) => nextNight(s) < 0;
export const rakePool = (s: Season) => s.nights.reduce((t, n) => t + (n.rake ?? 0), 0);

/** Record a finished tourney night from its session record. Strangers aren't on the standings. */
export function recordNight(s: Season, night: number, rec: SessionRecord): Season {
  const ids = [...s.nights[night].lineup, 'hero'];
  const seated = rec.seats.filter((x): x is string => !!x).length;
  const net = Object.fromEntries(ids.filter((id) => id in rec.net).map((id) => [id, rec.net[id]]));
  const nights = s.nights.map((n, i) => (i === night ? {
    ...n,
    sessionId: rec.id,
    playedAt: rec.endedAt ?? rec.startedAt,
    net,
    rake: seated * (rec.rules.rake ?? 0),
    winner: rec.season?.winner ?? null,
    endedLevel: rec.season?.endedLevel ?? 0,
    bustOrder: (rec.season?.bustOrder ?? []).filter((id) => ids.includes(id)),
  } : n));
  return { ...s, nights };
}

export interface Standing { id: string; net: number; nights: number; wins: number; best: number }

/** Season standings: total net, then net per night, then outright wins. Everyone scheduled appears, you included. */
export function standings(s: Season): Standing[] {
  const ids = [...s.regulars, 'hero'];
  const rows = ids.map((id) => {
    const played = s.nights.filter((n) => n.net && id in n.net);
    const nets = played.map((n) => n.net![id]);
    return {
      id,
      net: nets.reduce((a, b) => a + b, 0),
      nights: played.length,
      wins: played.filter((n) => n.winner === id).length,
      best: nets.length ? Math.max(...nets) : 0,
    };
  });
  return rows.sort((a, b) => b.net - a.net || b.net / Math.max(1, b.nights) - a.net / Math.max(1, a.nights) || b.wins - a.wins || a.id.localeCompare(b.id));
}

// ───────────────────────── The final table ─────────────────────────

/**
 * After 12 nights the top 8 on the standings play a final table: same structure as a tourney night, but for
 * the trip only (no buy-in, no rake, no 7-2 bounty; chips aren't dollars). Nothing carries over from the
 * season. If it reaches the level cap, the chip leader wins.
 */
export const finalRules = (): SessionRules => ({ ...tourneyRules(0), rake: 0 });

export interface FinalTable {
  sessionId: string;
  playedAt: string;
  /** Finishing order: winner first. */
  order: string[];
  winner: string;
  endedLevel: number;
  /** You weren't in it; it played out without you. */
  simulated: boolean;
}

export interface Prize {
  pool: number;
  seasonWinner: string;
  finalWinner: string;
  /** Who gets what: half each, or everything to one player who won both. */
  shares: Record<string, number>;
}

/** Who plays the final table: the top 8 (fewer if the season had fewer players). */
export const qualifiers = (s: Season) => standings(s).slice(0, FINAL_TABLE).map((r) => r.id);

export function splitPrize(pool: number, seasonWinner: string, finalWinner: string): Prize {
  const half = Math.floor(pool / 2);
  const shares: Record<string, number> = seasonWinner === finalWinner ? { [seasonWinner]: pool } : { [seasonWinner]: pool - half, [finalWinner]: half };
  return { pool, seasonWinner, finalWinner, shares };
}

/** Finishing order from a final-table session: still standing by stack, then busted players, last out first. */
export function finishOrder(rec: SessionRecord): string[] {
  const s = rec.season!;
  const standing = s.standing ?? (s.winner ? [s.winner] : []);
  return [...standing, ...[...s.bustOrder].reverse().filter((id) => !standing.includes(id))];
}

export function recordFinal(s: Season, rec: SessionRecord): Season {
  // Players still standing are ordered by chips; equal stacks go to the higher season standing.
  const rank = new Map(standings(s).map((r, i) => [r.id, i]));
  const raw = finishOrder(rec);
  const standingIds = rec.season?.standing ?? [];
  const standingSorted = [...standingIds].sort((a, b) => (rec.net[b] ?? 0) - (rec.net[a] ?? 0) || (rank.get(a) ?? 99) - (rank.get(b) ?? 99));
  const order = [...standingSorted, ...raw.filter((id) => !standingIds.includes(id))];
  const winner = order[0];
  const finalTable: FinalTable = {
    sessionId: rec.id, playedAt: rec.endedAt ?? rec.startedAt, order, winner,
    endedLevel: rec.season?.endedLevel ?? 0, simulated: !rec.seats.includes('hero'),
  };
  return { ...s, finalTable, prize: splitPrize(rakePool(s), standings(s)[0].id, winner) };
}

/** Where the season is: still playing nights, final table due, or all done. */
export const seasonStage = (s: Season): 'nights' | 'final' | 'done' => (!seasonDone(s) ? 'nights' : s.finalTable ? 'done' : 'final');
