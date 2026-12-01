/** Position names for a hand, indexed like Hand.players (left of the button first, button last). */
export function positionLabels(n: number): string[] {
  if (n === 2) return ['BB', 'BTN'];
  const middle = n - 3; // seats between the big blind and the button
  const full = ['UTG+1', 'MP', 'LJ', 'HJ', 'CO'];
  const mid = middle <= 0 ? [] : ['UTG', ...full.slice(full.length - (middle - 1))];
  return ['SB', 'BB', ...mid, 'BTN'];
}

export type PositionGroup = 'early' | 'mid' | 'late' | 'blind';
export function positionGroup(label: string): PositionGroup {
  if (label === 'SB' || label === 'BB') return 'blind';
  if (label === 'UTG' || label === 'UTG+1') return 'early';
  if (label === 'CO' || label === 'BTN') return 'late';
  return 'mid';
}

/** How much wider than their baseline a solid player opens from each seat. */
export const OPEN_FACTOR: Record<string, number> = {
  UTG: 0.55, 'UTG+1': 0.6, MP: 0.7, LJ: 0.8, HJ: 0.95, CO: 1.2, BTN: 1.6, SB: 1.0, BB: 1.0,
};

export const POSITION_NAMES: Record<string, string> = {
  UTG: 'Under the gun', 'UTG+1': 'Under the gun +1', MP: 'Middle position', LJ: 'Lojack', HJ: 'Hijack',
  CO: 'Cutoff', BTN: 'Button', SB: 'Small blind', BB: 'Big blind',
};

/** A solid player's opening range: about 22% of hands on average, wider in late position. */
export const SOLID_OPEN = (pos: string) => 0.22 * (OPEN_FACTOR[pos] ?? 1);
