import { useMemo, useRef, useState } from 'react';
import { type Card, parseCards, rankOf, suitOf, RANKS, SUIT_SYMBOLS, cardToString } from '../engine/cards';
import { Hand, type HandEvent } from '../engine/hand';
import { describe as describeValue } from '../engine/evaluator';
import { makeRng } from '../engine/rng';
import { parseRange } from '../equity/combos';
import { EquityClient } from '../equity/client';
import type { Holding } from '../equity/equity';
import { countOuts, hitChance, ruleOf2and4 } from '../equity/outs';

// Four-color deck: hearts red, diamonds blue, clubs green, spades black.
const SUIT_COLORS = ['text-[#23804a]', 'text-[#2b66cf]', 'text-[#d4313a]', 'text-[#1b1b1b]'];

export function CardView({ c, big }: { c: Card; big?: boolean }) {
  return (
    <span
      className={`inline-flex flex-col items-center justify-center rounded-md bg-[#fbfaf6] font-display font-bold shadow ${SUIT_COLORS[suitOf(c)]} ${
        big ? 'h-[72px] w-[52px] text-2xl' : 'h-[54px] w-[38px] text-lg'
      }`}
      aria-label={cardToString(c)}
    >
      <span className="leading-none">{RANKS[rankOf(c)]}</span>
      <span className="leading-none">{SUIT_SYMBOLS[suitOf(c)]}</span>
    </span>
  );
}

const Cards = ({ cs }: { cs: Card[] }) => (
  <span className="inline-flex gap-1">{cs.map((c) => <CardView key={c} c={c} />)}</span>
);

export function EngineLab() {
  const [tab, setTab] = useState<'equity' | 'hands'>('equity');
  return (
    <div className="mx-auto max-w-[480px] px-4 pb-12 pt-[max(16px,env(safe-area-inset-top))]">
      <p className="font-display text-xs tracking-[.1em] text-gold">PHASE 1 · ENGINE CHECK</p>
      <h1 className="mt-1 font-display text-3xl font-bold">Garage Game</h1>
      <p className="mt-1 text-sm text-muted">The rules engine and the equity calculator, before there's a table to play at.</p>
      <div className="mt-4 grid grid-cols-2 gap-2" role="tablist">
        {(['equity', 'hands'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`h-11 rounded-xl font-display font-semibold ${tab === t ? 'bg-gold text-[#1a1208]' : 'border border-line bg-raised'}`}
          >
            {t === 'equity' ? 'Equity' : 'Deal hands'}
          </button>
        ))}
      </div>
      <div className="mt-5">{tab === 'equity' ? <EquityPanel /> : <HandsPanel />}</div>
    </div>
  );
}

function Field({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <label className="block">
      <span className="text-xs text-muted">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 h-11 w-full rounded-xl border border-line bg-raised px-3 font-display text-base outline-none focus:border-gold"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
      />
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

function EquityPanel() {
  const client = useRef<EquityClient | null>(null);
  const [hero, setHero] = useState('Ah7h');
  const [villains, setVillains] = useState(['KcTd', '']);
  const [board, setBoard] = useState('Kh9h4c2s');
  const [out, setOut] = useState<{ lines: string[]; error?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    try {
      client.current ??= new EquityClient();
      setBusy(true);
      const heroCards = parseCards(hero);
      const boardCards = board.trim() ? parseCards(board) : [];
      const vs = villains.map((v) => v.trim()).filter(Boolean);
      const holdings: Holding[] = vs.map((v) =>
        /^([2-9TJQKA][cdhs]){2}$/i.test(v.replace(/\s/g, '')) ? { kind: 'hand', cards: parseCards(v) } : { kind: 'range', weights: parseRange(v) },
      );
      const r = await client.current.run({ players: [{ kind: 'hand', cards: heroCards }, ...holdings], board: boardCards, iterations: 20000, seed: Date.now() % 1e9 });
      const lines = [
        `You: ${(r.equity[0] * 100).toFixed(1)}%`,
        ...vs.map((v, i) => `${v}: ${(r.equity[i + 1] * 100).toFixed(1)}%`),
        `${r.exact ? `Exact (${r.samples} runouts)` : `${r.samples.toLocaleString()} random runouts`} · ${r.ms.toFixed(0)} ms`,
      ];
      const known = holdings.every((h) => h.kind === 'hand');
      if (known && (boardCards.length === 3 || boardCards.length === 4)) {
        const o = countOuts(heroCards, holdings.map((h) => (h as { cards: Card[] }).cards), boardCards);
        if (o.behind) {
          const toCome = boardCards.length === 3 ? 2 : 1;
          const unseen = 52 - heroCards.length - boardCards.length - holdings.length * 2;
          lines.push(
            `Outs: ${o.outs.length} (${o.outs.map(cardToString).join(' ')})`,
            `Rule of ${toCome === 2 ? 4 : 2}: ${ruleOf2and4(o.outs.length, toCome)}% · exact chance to hit ${toCome === 2 ? 'by the river' : 'on the river'}: ${(
              hitChance(o.outs.length, unseen, toCome) * 100
            ).toFixed(1)}%`,
          );
        }
      }
      setOut({ lines });
    } catch (e) {
      setOut({ lines: [], error: String((e as Error).message ?? e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Field label="Your hand" value={hero} onChange={setHero} />
      {villains.map((v, i) => (
        <Field
          key={i}
          label={`Opponent ${i + 1}`}
          value={v}
          onChange={(x) => setVillains(villains.map((y, j) => (j === i ? x : y)))}
          hint={i === 0 ? 'A hand like KcTd, or a range like TT+, AQs+, KQo' : undefined}
        />
      ))}
      <Field label="Board" value={board} onChange={setBoard} hint="0, 3, 4 or 5 cards" />
      <button onClick={run} disabled={busy} className="h-14 rounded-xl bg-gold font-display text-base font-semibold text-[#1a1208] disabled:opacity-60">
        {busy ? 'Running…' : 'Run equity'}
      </button>
      {out && (
        <div className="rounded-xl bg-raised p-4 font-display text-sm leading-6">
          {out.error ? <p className="text-[#ff9d90]">{out.error}</p> : out.lines.map((l) => <p key={l}>{l}</p>)}
        </div>
      )}
    </div>
  );
}

const NAMES = ['You', 'Alex', 'Sam', 'Jordan', 'Casey', 'Riley', 'Morgan', 'Taylor', 'Jamie'];

type Scenario = 'random' | 'sidepots' | 'sevendeuce';

function dealScenario(kind: Scenario, seed: number): Hand {
  const rng = makeRng(seed);
  const seats = new Array(9).fill(null);
  if (kind === 'random') {
    const n = 3 + rng.int(7);
    for (let i = 0; i < n; i++) seats[i] = { playerId: NAMES[i], stack: 40 + rng.int(200) };
    const h = new Hand({ sb: 1, bb: 2, seats, button: rng.int(n), deckSeed: rng.int(1e9) });
    autoplay(h, rng.next.bind(rng));
    return h;
  }
  if (kind === 'sidepots') {
    const stacks = [180, 25, 60, 120];
    stacks.forEach((s, i) => (seats[i] = { playerId: NAMES[i + 1], stack: s }));
    const h = new Hand({ sb: 1, bb: 2, seats, button: 0, deckSeed: rng.int(1e9) });
    while (!h.done) {
      const L = h.legal();
      if (L.canRaise) h.act({ type: 'raise', to: L.maxRaiseTo });
      else h.act(L.canCheck ? { type: 'check' } : { type: 'call' });
    }
    return h;
  }
  for (let i = 0; i < 6; i++) seats[i] = { playerId: NAMES[i], stack: 100 };
  const h = new Hand({ sb: 1, bb: 2, seats, button: 0, deckSeed: rng.int(1e9), preset: { hole: { Alex: parseCards('7c2d') } } });
  while (!h.done) {
    const p = h.players[h.toAct];
    if (p.playerId === 'Alex') h.act({ type: 'raise', to: h.legal().minRaiseTo * 2 });
    else h.act(h.legal().canCheck ? { type: 'check' } : { type: 'fold' });
  }
  return h;
}

/** Random but sane-ish play, just to exercise the engine. */
function autoplay(h: Hand, rnd: () => number) {
  while (!h.done) {
    const L = h.legal();
    const r = rnd();
    if (!L.canCheck && r < 0.35) h.act({ type: 'fold' });
    else if (L.canRaise && r > 0.8) h.act({ type: 'raise', to: Math.min(L.maxRaiseTo, Math.max(L.minRaiseTo, Math.round(h.pot * 0.66) + h.currentBet)) });
    else h.act(L.canCheck ? { type: 'check' } : { type: 'call' });
  }
}

function narrate(h: Hand): string[] {
  const name = (i: number) => h.players[i].playerId;
  const pos = (i: number) => (i === h.btnIdx ? ' (button)' : i === h.sbIdx ? ' (small blind)' : i === h.bbIdx ? ' (big blind)' : '');
  const lines: string[] = [h.players.map((p, i) => `${p.playerId}${pos(i)} $${p.startStack}`).join(' · ')];
  let betMade = true; // preflop: the blinds count as the bet
  for (const e of h.events as HandEvent[]) {
    switch (e.kind) {
      case 'post': lines.push(`${name(e.player)} posts the ${e.blind === 'sb' ? 'small' : 'big'} blind $${e.amount}`); break;
      case 'street': betMade = false; lines.push(`— ${e.street.toUpperCase()}: ${e.cards.map(cardToString).join(' ')}`); break;
      case 'action': {
        const a = e.action;
        const ai = e.allIn ? ' (all-in)' : '';
        if (a.type === 'raise') {
          lines.push(`${name(e.player)} ${betMade ? 'raises to' : 'bets'} $${a.to}${ai}`);
          betMade = true;
        }
        else if (a.type === 'call') lines.push(`${name(e.player)} calls $${e.amount}${ai}`);
        else lines.push(`${name(e.player)} ${a.type}s`);
        break;
      }
      case 'uncalled': lines.push(`$${e.amount} uncalled, returned to ${name(e.player)}`); break;
      case 'show': lines.push(`${name(e.player)} shows ${e.cards.map(cardToString).join(' ')}${e.value >= 0 ? ` — ${describeValue(e.value)}` : ' (claiming the 7-2)'}`); break;
      case 'muck': lines.push(`${name(e.player)} mucks`); break;
      case 'award': lines.push(`${name(e.player)} wins $${e.amount} from ${e.pot === 0 ? 'the main pot' : `side pot ${e.pot}`}`); break;
      case 'bounty': lines.push(`7-2 bounty: ${name(e.payer)} pays ${name(e.winner)} $${e.paid}${e.owed ? ` (owes $${e.owed} from rebuy)` : ''}`); break;
    }
  }
  const r = h.result!;
  if (r.pots.length > 1) lines.push(`Pots: ${r.pots.map((p, k) => `${k === 0 ? 'main' : `side ${k}`} $${p.amount}`).join(', ')}`);
  lines.push(`Net: ${h.players.map((p, i) => `${p.playerId} ${r.net[i] >= 0 ? '+' : ''}${r.net[i]}`).join(' · ')}`);
  return lines;
}

function HandsPanel() {
  const [seed, setSeed] = useState(1);
  const [kind, setKind] = useState<Scenario>('random');
  const hand = useMemo(() => dealScenario(kind, seed), [kind, seed]);
  const lines = useMemo(() => narrate(hand), [hand]);
  const deal = (k: Scenario) => { setKind(k); setSeed((s) => s + 1); };
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        <button onClick={() => deal('random')} className="h-12 rounded-xl border border-line bg-raised font-display text-sm font-semibold">Random</button>
        <button onClick={() => deal('sidepots')} className="h-12 rounded-xl border border-line bg-raised font-display text-sm font-semibold">Side pots</button>
        <button onClick={() => deal('sevendeuce')} className="h-12 rounded-xl border border-line bg-raised font-display text-sm font-semibold">7-2 steal</button>
      </div>
      <div className="flex items-center gap-2"><span className="text-xs text-muted">Board</span><Cards cs={hand.board} /></div>
      <div className="flex flex-wrap gap-3">
        {hand.players.map((p) => (
          <div key={p.playerId} className="flex items-center gap-1.5"><span className="text-xs text-muted">{p.playerId}</span><Cards cs={p.hole} /></div>
        ))}
      </div>
      <ol className="rounded-xl bg-raised p-4 text-sm leading-6">
        {lines.map((l, i) => <li key={i} className={l.startsWith('—') ? 'mt-2 font-display font-semibold text-gold' : l.startsWith('7-2') ? 'text-[#f5b25e]' : ''}>{l}</li>)}
      </ol>
    </div>
  );
}
