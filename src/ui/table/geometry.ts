/** Seat centers on a 390×520 table, slot 0 = you at the bottom, then clockwise (to your left). */
export const SLOTS: [number, number][] = [
  [195, 476], [68, 404], [40, 284], [60, 164], [130, 64], [260, 64], [330, 164], [350, 284], [322, 404],
];
export const CENTER: [number, number] = [195, 262];
export const pct = ([x, y]: [number, number]) => ({ left: `${(x / 390) * 100}%`, top: `${(y / 520) * 100}%` });
export const toward = ([x, y]: [number, number], t: number): [number, number] => [x + (CENTER[0] - x) * t, y + (CENTER[1] - y) * t];
export const offsetX = ([x, y]: [number, number], dx: number): [number, number] => [x + (x > CENTER[0] ? -dx : dx), y];
/** Where a seat's bet sits on the felt, in front of the player. */
export const betSpot = (xy: [number, number], slot: number) => toward(xy, slot === 0 ? 0.3 : 0.42);
/** The pot pile, under the board. */
export const POT_SPOT: [number, number] = [195, 300];
/** The dealer button: beside the seat, toward the middle; for the two side seats, up and in so it clears the board. */
export function dealerSpot(slot: number): [number, number] {
  const [x, y] = SLOTS[slot];
  if (slot === 2 || slot === 7) return [x + (x < CENTER[0] ? 40 : -40), y - 34];
  return offsetX(toward(SLOTS[slot], 0.22), 34);
}
