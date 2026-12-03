/**
 * Amounts on the table: dollars in the garage, chips at the casino (no dollar sign, thousands separated).
 * The table screen sets the mode for whatever game it's showing.
 */
let chips = false;

export function setChipsMode(v: boolean) {
  chips = v;
}

export const amt = (n: number) => (chips ? Math.round(n).toLocaleString('en-US') : `$${n}`);
export const signedAmt = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${amt(Math.abs(n))}`;

/** Text built elsewhere with dollar amounts in it ("wins the pot ($1200)"): drop the dollar signs for chips. */
export const amtText = (s: string) => (chips ? s.replace(/\$(\d+)/g, (_, d: string) => Number(d).toLocaleString('en-US')) : s);
