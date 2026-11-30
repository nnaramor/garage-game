// Simulates bots against each other and prints how each profile actually plays.
// Usage: npx vite-node scripts/profile-report.ts [hands]
import { Hand } from '../src/engine/hand';
import { makeRng } from '../src/engine/rng';
import { placeholderProfiles } from '../src/profiles/placeholders';
import { newRuntime, afterHand } from '../src/bots/runtime';
import { dealBot, decide } from '../src/bots/bot';
import { positionLabels } from '../src/bots/positions';

const HANDS = Number(process.argv[2] ?? 3000);
const ps = placeholderProfiles();
const rng = makeRng(11);
const byId = (id: string) => ps.find((p) => p.id === id)!;
const rts = new Map(ps.map((p) => [p.id, newRuntime(p, rng)]));
const st = new Map(ps.map((p) => [p.id, { dealt: 0, vpip: 0, pfr: 0, bets: 0, calls: 0, showdowns: 0, net: 0 }]));

for (let n = 0; n < HANDS; n++) {
  const h = new Hand({ sb: 1, bb: 2, seats: ps.map((p) => ({ playerId: p.id, stack: 200 })), button: n % ps.length, deckSeed: rng.int(1e9) });
  const labels = positionLabels(h.players.length);
  const hs = new Map(h.players.map((pl) => [pl.playerId, dealBot(rts.get(pl.playerId)!, byId(pl.playerId), pl.hole, rng)]));
  const vol = new Set<string>();
  const pfr = new Set<string>();
  while (!h.done) {
    const i = h.toAct;
    const id = h.players[i].playerId;
    const { action } = decide(h, i, labels, byId(id), rts.get(id)!, hs.get(id)!, rng);
    const s = st.get(id)!;
    if (h.street === 'preflop') {
      if (action.type === 'call' || action.type === 'raise') vol.add(id);
      if (action.type === 'raise') pfr.add(id);
    } else {
      if (action.type === 'raise') s.bets++;
      if (action.type === 'call') s.calls++;
    }
    h.act(action);
  }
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
console.log('Name     VPIP  PFR  bet:call  showdown  $/100 hands');
for (const p of ps) {
  const s = st.get(p.id)!;
  console.log(
    `${p.name.padEnd(8)} ${pct(s.vpip, s.dealt)} ${pct(s.pfr, s.dealt)}  ${(s.bets / Math.max(1, s.calls)).toFixed(2).padStart(6)}    ${pct(s.showdowns, s.dealt)}    ${((100 * s.net) / s.dealt).toFixed(0).padStart(5)}`,
  );
}
