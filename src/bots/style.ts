/**
 * Table culture: how a whole table tends to play preflop, layered on top of each player's sliders.
 * The same "aggressive" player raises smaller and less often at a home game than in a card room.
 */
export interface TableStyle {
  id: 'garage' | 'cardroom';
  name: string;
  description: string;
  /** Scales how often a player raises first in instead of limping. */
  raiseFirstIn: number;
  /** Open-raise sizes in big blinds, with weights. */
  openSizes: [number, number][];
  /** Extra big blinds added per limper when raising. */
  perLimper: number;
  /** Scales how often players re-raise (3-bet). */
  threeBet: number;
  /** A re-raise is this many times the raise. */
  threeBetSize: number;
  /** Calling range multiplier against a small raise (3 big blinds or less). */
  cheapCallBoost: number;
  /** Widens everyone's starting hands by the same proportion: how much this table likes to play. */
  participation: number;
}

export const TABLE_STYLES: Record<TableStyle['id'], TableStyle> = {
  garage: {
    id: 'garage',
    name: 'Home game',
    description: 'Lots of limping, small raises (2–3× the big blind), re-raises are rare',
    raiseFirstIn: 0.2,
    openSizes: [[2, 0.5], [3, 0.4], [4, 0.1]],
    perLimper: 0,
    threeBet: 0.3,
    threeBetSize: 2.2,
    cheapCallBoost: 2.2,
    participation: 1.5,
  },
  cardroom: {
    id: 'cardroom',
    name: 'Card room',
    description: 'Raise or fold, 3× opens plus one per limper, regular re-raises',
    raiseFirstIn: 1,
    openSizes: [[3, 0.7], [4, 0.25], [5, 0.05]],
    perLimper: 1,
    threeBet: 1,
    threeBetSize: 3,
    cheapCallBoost: 1.15,
    participation: 1,
  },
};

export const DEFAULT_STYLE = TABLE_STYLES.garage;

/** Pick an open size from the style's weighted list using a number in [0, 1). */
export function pickOpenSize(style: TableStyle, u: number): number {
  let acc = 0;
  for (const [bb, w] of style.openSizes) {
    acc += w;
    if (u < acc) return bb;
  }
  return style.openSizes[style.openSizes.length - 1][0];
}
