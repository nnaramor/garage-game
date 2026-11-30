// Simulates bots against each other and prints how each profile plays, plus table-wide preflop habits.
// Usage: npx vite-node scripts/profile-report.ts [hands] [garage|cardroom] [path/to/table-pack.json]
import { readFileSync } from 'node:fs';
import { Hand } from '../src/engine/hand';
import { makeRng } from '../src/engine/rng';
import { placeholderProfiles } from '../src/profiles/placeholders';
import type { Profile } from '../src/profiles/types';
import { newRuntime, afterHand } from '../src/bots/runtime';
import { dealBot, decide } from '../src/bots/bot';
import { positionLabels } from '../src/bots/positions';
import { TABLE_STYLES } from '../src/bots/style';

const HANDS = Number(process.argv[2] ?? 3000);
const style = TABLE_STYLES[(process.argv[3] as 'garage' | 'cardroom') ?? 'garage'];
const packPath = process.argv[4];
const ps: Profile[] = packPath ? JSON.parse(readFileSync(packPath, 'utf8')).profiles.slice(0, 9) : placeholderProfiles();
const rng = makeRng(11);
const byId = (id: string) => ps.find((p) => p.id === id)!;
const rts = new Map(ps.map((p) => [p.id, newRuntime(p, rng)]));
const st = new Map(ps.map((p) => [p.id, { dealt: 0, vpip: 0, pfr: 0, limp: 0, bets: 0, calls: 0, showdowns: 0, net: 0 }]));
const table = { limped: 0, raised: 0, reraised: 0, openSizes: [] as number[], maxBB: [] as number[], flopPlayers: [] as number[] };

for (let n = 0; n < HANDS; n++) {
  const h = new Hand({ sb: 1, bb: 2, seats: ps.map((p) => ({ playerId: p.id, stack: 200 })), button: n % ps.length, deckSeed: rng.int(1e9) });
  const labels = positionLabels(h.players.length);
  const hs = new Map(h.players.map((pl) => [pl.playerId, dealBot(rts.get(pl.playerId)!, byId(pl.playerId), pl.hole, rng)]));
  const vol = new Set<string>();
  const pfr = new Set<string>();
  let raises = 0, limps = 0, sawFlop = false;
  while (!h.done) {
    const i = h.toAct;
    const id = h.players[i].playerId;
    const { action } = decide(h, i, labels, byId(id), rts.get(id)!, hs.get(id)!, rng, style);
    const s = st.get(id)!;
    if (h.street === 'preflop') {
      if (action.type === 'call' || action.type === 'raise') vol.add(id);
      if (action.type === 'raise') {
        pfr.add(id);
        if (raises === 0) table.openSizes.push(action.to / 2);
        raises++;
      }
      if (action.type === 'call' && raises === 0) { limps++; s.limp++; }
    } else {
      if (!sawFlop) { sawFlop = true; table.flopPlayers.push(h.live.length); }
      if (action.type === 'raise') s.bets++;
      if (action.type === 'call') s.calls++;
    }
    h.act(action);
  }
  if (limps) table.limped++;
  if (raises) table.raised++;
  if (raises > 1) table.reraised++;
  table.maxBB.push(Math.max(...h.events.filter((e) => e.kind === 'action' && e.street === 'preflop' && e.action.type === 'raise').map((e) => (e.kind === 'action' && e.action.type === 'raise' ? e.action.to / 2 : 0)), 1));
  h.players.forEach((pl, i) => {
    const s = st.get(pl.playerId)!;
    s.dealt++;
    if (vol.has(pl.playerId)) s.vpip++;
    if (pfr.has(pl.playerId)) s.pfr++;
    if (h.result!.showdown && !pl.folded) s.showdowns++;
    s.net += h.result!.net[i];
    afterHand(rts.get(pl.playerId)!, byId(pl.playerId), { netBB: h.result!.net[i] / 2, voluntary: vol.has(pl.playerId), badBeat: false }, rng);
  });
}

const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(0)}%`.padStart(4);
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
console.log(`Style: ${style.name}, ${HANDS} hands, ${ps.length} players\n`);
console.log('Name     VPIP  PFR limp-hands  bet:call  showdown  $/100 hands');
for (const p of ps) {
  const s = st.get(p.id)!;
  console.log(
    `${p.name.padEnd(8)} ${pct(s.vpip, s.dealt)} ${pct(s.pfr, s.dealt)}       ${pct(s.limp, s.dealt)}    ${(s.bets / Math.max(1, s.calls)).toFixed(2).padStart(5)}     ${pct(s.showdowns, s.dealt)}    ${((100 * s.net) / s.dealt).toFixed(0).padStart(5)}`,
  );
}
const big = table.maxBB.filter((x) => x >= 10).length;
console.log(`
Preflop, whole table:
  hands with at least one limper   ${pct(table.limped, HANDS)}
  hands with a raise               ${pct(table.raised, HANDS)}
  hands with a re-raise            ${pct(table.reraised, HANDS)}
  average first raise              ${avg(table.openSizes).toFixed(1)}× the big blind
  hands with a preflop bet ≥ 10×   ${pct(big, HANDS)}
  average players seeing the flop  ${avg(table.flopPlayers).toFixed(1)}`);
