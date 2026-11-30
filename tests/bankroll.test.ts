import { describe, it, expect } from 'vitest';
import { applySession, freshBankroll, houseOwed, resetBankroll, GUEST_AT } from '../src/bankroll/bankroll';

describe('lifetime bankroll', () => {
  it('starts with $1,000 in the sock drawer', () => {
    const b = freshBankroll();
    expect(b.sock).toBe(1000);
    expect(b.bank).toBe(100_000);
    expect(b.houseLeft).toBe(650_000);
  });

  it('winnings go in the sock; losses come out of it', () => {
    let { next } = applySession(freshBankroll(), 's1', 188);
    expect(next.sock).toBe(1188);
    ({ next } = applySession(next, 's2', -300));
    expect(next.sock).toBe(888);
    expect(next.lifetime).toBe(-112);
  });

  it('never counts the same session twice', () => {
    const a = applySession(freshBankroll(), 's1', 100).next;
    expect(applySession(a, 's1', 100).next.sock).toBe(1100);
  });

  it('an empty sock sends you to the ATM, then the house, then game over', () => {
    let r = applySession(freshBankroll(), 's1', -1500);
    expect(r.next.sock).toBe(0);
    expect(r.next.bank).toBe(99_500);
    expect(r.events).toContain('sockEmpty');
    r = applySession(r.next, 's2', -100_000);
    expect(r.next.bank).toBe(0);
    expect(houseOwed(r.next)).toBe(500);
    expect(r.events).toContain('bankEmpty');
    r = applySession(r.next, 's3', -700_000);
    expect(r.next.houseLeft).toBe(0);
    expect(r.next.gameOver).toBe(true);
    expect(r.events).toContain('houseEmpty');
    expect(applySession(r.next, 's4', 5000).next.sock).toBe(0); // nothing moves after game over
  });

  it('winnings pay back the house first, then the bank, then the sock', () => {
    let b = applySession(freshBankroll(), 's1', -101_500).next; // owes the house $500
    expect(houseOwed(b)).toBe(500);
    const r = applySession(b, 's2', 2000);
    b = r.next;
    expect(houseOwed(b)).toBe(0);
    expect(b.bank).toBe(1500);
    expect(b.sock).toBe(0);
    expect(r.events).toContain('repaidHouse');
  });

  it('a million up brings the special guest, once', () => {
    const r = applySession(freshBankroll(), 's1', GUEST_AT);
    expect(r.next.guestUnlocked).toBe(true);
    expect(r.events).toEqual(['guest']);
    expect(applySession(r.next, 's2', 10).events).not.toContain('guest');
  });

  it('reset restores the money but keeps what was already counted', () => {
    const over = applySession(freshBankroll(), 's1', -800_000).next;
    const b = resetBankroll(over);
    expect(b.gameOver).toBe(false);
    expect(b.sock).toBe(1000);
    expect(b.settled).toContain('s1');
  });
});
