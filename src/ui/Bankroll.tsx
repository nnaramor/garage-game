import { useApp } from '../store/app';
import { EVENT_TEXT, GUEST_AT, START, dollars, houseOwed, type Bankroll } from '../bankroll/bankroll';
import { Btn } from './bits';

const where = (b: Bankroll) =>
  houseOwed(b) > 0 ? `You owe the house ${dollars(houseOwed(b))}` : b.bank < START.bank ? `Bank account at ${dollars(b.bank)}` : null;

/** Home screen: the lifetime tally and where the money is. */
export function BankCard() {
  const b = useApp((s) => s.bankroll);
  const tone = b.lifetime > 0 ? 'text-[#7fe0a8]' : b.lifetime < 0 ? 'text-[#ff9d90]' : '';
  const toGuest = GUEST_AT - b.lifetime;
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between">
        <span className="font-display text-xs tracking-[.1em] text-gold">LIFETIME</span>
        <span className={`font-display text-2xl font-bold ${tone}`}>{b.lifetime > 0 ? '+' : ''}{dollars(b.lifetime)}</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        <Pile label="Sock drawer" value={b.sock} />
        <Pile label="Bank" value={b.bank} />
        <Pile label="House loan" value={houseOwed(b)} owed />
      </div>
      {where(b) && <p className="mt-2 text-xs text-muted">{where(b)}.</p>}
      {!b.guestUnlocked && b.lifetime > 0 && <p className="mt-1 text-xs text-[#8fa198]">{dollars(toGuest)} to go until someone special joins the game.</p>}
    </section>
  );
}

function Pile({ label, value, owed }: { label: string; value: number; owed?: boolean }) {
  return (
    <div className="rounded-lg bg-raised py-2">
      <div className={`font-display text-sm font-semibold ${owed && value > 0 ? 'text-[#ff9d90]' : ''}`}>{dollars(value)}</div>
      <div className="text-[11px] text-muted">{label}</div>
    </div>
  );
}

/** Session results: where tonight's money went. */
export function BankNote() {
  const note = useApp((s) => s.bankNote);
  if (!note) return null;
  const { before, after, events } = note;
  const moved: string[] = [];
  if (before.sock !== after.sock) moved.push(`Sock drawer ${dollars(before.sock)} → ${dollars(after.sock)}`);
  if (before.bank !== after.bank) moved.push(`Bank ${dollars(before.bank)} → ${dollars(after.bank)}`);
  if (houseOwed(before) !== houseOwed(after)) moved.push(`Owed to the house ${dollars(houseOwed(before))} → ${dollars(houseOwed(after))}`);
  return (
    <section className="rounded-xl border border-line bg-surface p-3 text-sm">
      {moved.map((m) => <p key={m}>{m}</p>)}
      <p className="mt-1 text-muted">Lifetime {after.lifetime >= 0 ? '+' : ''}{dollars(after.lifetime)}</p>
      {events.map((e) => <p key={e} className="mt-2 font-display font-semibold text-gold">{EVENT_TEXT[e]}</p>)}
    </section>
  );
}

/** Game over: the sock, the bank and the house are all tapped. */
export function Broke() {
  const { bankroll: b, resetMoney } = useApp();
  return (
    <div className="mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center gap-6 px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(24px,env(safe-area-inset-top))] text-center">
      <p className="font-display text-xs tracking-[.14em] text-[#ff9d90]">GAME OVER</p>
      <h1 className="font-display text-5xl font-bold">Empty pockets.</h1>
      <p className="text-[15px] leading-6 text-muted">
        The sock drawer's bare, the bank account's at zero, and the house has stopped taking your calls.
        Lifetime: {dollars(b.lifetime)} over {b.history.length} sessions.
      </p>
      <Btn
        kind="primary"
        className="h-14 text-lg"
        onClick={() => { if (window.confirm('Start over with $1,000 in the sock drawer? Your hand history and progress stay.')) void resetMoney(); }}
      >
        Start over
      </Btn>
    </div>
  );
}
