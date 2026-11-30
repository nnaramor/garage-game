/**
 * Lifetime money: a sock drawer, then the bank, then a loan from the house. Lose it all and it's game over;
 * get a million up and the table gets a new guest.
 */
export interface Bankroll {
  sock: number;
  bank: number;
  /** What the house will still lend you. */
  houseLeft: number;
  /** Lifetime net across all sessions. */
  lifetime: number;
  /** Sessions already counted, so none is counted twice. */
  settled: string[];
  gameOver: boolean;
  guestUnlocked: boolean;
  history: { date: string; sessionId: string; net: number }[];
}

export const START = { sock: 1000, bank: 100_000, house: 650_000 } as const;
export const GUEST_AT = 1_000_000;

export const freshBankroll = (): Bankroll => ({
  sock: START.sock, bank: START.bank, houseLeft: START.house, lifetime: 0, settled: [], gameOver: false, guestUnlocked: false, history: [],
});

export type BankEvent = 'sockEmpty' | 'bankEmpty' | 'houseEmpty' | 'repaidHouse' | 'repaidBank' | 'guest';

export const EVENT_TEXT: Record<BankEvent, string> = {
  sockEmpty: "The sock drawer's empty. Off to the ATM.",
  bankEmpty: "The bank account's tapped out. Time to borrow from the house.",
  houseEmpty: 'The house is done lending. Empty pockets.',
  repaidHouse: "You've paid the house back. They're almost disappointed.",
  repaidBank: 'The bank account is whole again.',
  guest: 'A million up. A special guest has joined the game.',
};

/** Owed to the house right now. */
export const houseOwed = (b: Bankroll) => START.house - b.houseLeft;

/**
 * Apply one session's net. Losses come out of the sock, then the bank, then the house.
 * Winnings pay back the house first, then the bank, then go in the sock.
 */
export function applySession(b: Bankroll, sessionId: string, net: number, date = new Date().toISOString()): { next: Bankroll; events: BankEvent[] } {
  if (b.settled.includes(sessionId) || b.gameOver) return { next: b, events: [] };
  const n: Bankroll = { ...b, settled: [...b.settled, sessionId], history: [...b.history, { date, sessionId, net }], lifetime: b.lifetime + net };
  const events: BankEvent[] = [];
  if (net < 0) {
    let loss = -net;
    const fromSock = Math.min(loss, n.sock);
    n.sock -= fromSock; loss -= fromSock;
    if (loss > 0 || (n.sock === 0 && b.sock > 0)) {
      if (b.sock > 0 && n.sock === 0) events.push('sockEmpty');
      const fromBank = Math.min(loss, n.bank);
      n.bank -= fromBank; loss -= fromBank;
      if (b.bank > 0 && n.bank === 0 && (loss > 0 || fromBank > 0)) events.push('bankEmpty');
      const fromHouse = Math.min(loss, n.houseLeft);
      n.houseLeft -= fromHouse; loss -= fromHouse;
      if (n.houseLeft === 0 && (loss > 0 || fromHouse > 0)) { events.push('houseEmpty'); n.gameOver = true; }
    }
  } else if (net > 0) {
    let win = net;
    const owedHouse = houseOwed(n);
    const toHouse = Math.min(win, owedHouse);
    n.houseLeft += toHouse; win -= toHouse;
    if (owedHouse > 0 && houseOwed(n) === 0) events.push('repaidHouse');
    const owedBank = START.bank - n.bank;
    const toBank = Math.min(win, owedBank);
    n.bank += toBank; win -= toBank;
    if (owedBank > 0 && n.bank === START.bank) events.push('repaidBank');
    n.sock += win;
  }
  if (!n.guestUnlocked && n.lifetime >= GUEST_AT) { n.guestUnlocked = true; events.push('guest'); }
  return { next: n, events };
}

/** Start over: fresh money, same hand history. */
export const resetBankroll = (b: Bankroll): Bankroll => ({ ...freshBankroll(), settled: b.settled, guestUnlocked: b.guestUnlocked });

export const dollars = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
