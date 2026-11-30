export type Gender = 'm' | 'f';

export interface Pronouns {
  he: string;
  him: string;
  his: string;
  He: string;
  His: string;
  /** "he'd" / "she'd" */
  hed: string;
}

const M: Pronouns = { he: 'he', him: 'him', his: 'his', He: 'He', His: 'His', hed: "he'd" };
const F: Pronouns = { he: 'she', him: 'her', his: 'her', He: 'She', His: 'Her', hed: "she'd" };

/** Pronouns for a player. Players without a gender set read as "he". */
export const pro = (p?: { gender?: Gender } | Gender | null): Pronouns => {
  const g = typeof p === 'string' ? p : p?.gender;
  return g === 'f' ? F : M;
};
