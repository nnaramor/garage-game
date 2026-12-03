export const SKILLS = ['outs', 'potodds', 'equity', 'range', 'player', 'decision', 'nuts', 'opening', 'combos', 'rangefilter'] as const;
export type Skill = (typeof SKILLS)[number];

/** Skills you answer in a checkpoint. "decision" is graded from the action you take. */
export const ASKABLE: Skill[] = ['outs', 'potodds', 'equity', 'range', 'player'];

export const SKILL_NAMES: Record<Skill, string> = {
  outs: 'Counting outs',
  potodds: 'Pot odds',
  equity: 'Equity estimate',
  range: 'Range read',
  player: 'Player read',
  decision: 'Decisions',
  nuts: 'Reading the board (drill)',
  opening: 'Opening ranges (drill)',
  combos: 'Combo counting (drill)',
  rangefilter: 'Range filtering (drill)',
};

/** Tolerance by level for numeric skills: level 0 is the default, then it tightens as you improve. */
export const TOLERANCE: Partial<Record<Skill, number[]>> = {
  outs: [1, 1, 0],
  potodds: [5, 3, 2],
  equity: [5, 3, 2],
  range: [0.3, 0.22, 0.15], // total variation distance between distributions
  rangefilter: [0.15, 0.11, 0.075], // mean absolute error per group, averaged over the steps (half the range drill's TV)
};

/** Starting target times in seconds; they shrink once you're accurate. */
export const BASE_TARGET_S: Record<Skill, number> = {
  outs: 10, potodds: 10, equity: 12, range: 15, player: 6, decision: 0, nuts: 12, opening: 5, combos: 30, rangefilter: 120,
};

export interface AnswerRecord {
  id?: number;
  date: string;
  sessionId: string;
  handId: string;
  street: string;
  villainId: string;
  skill: Skill;
  answer: unknown;
  truth: unknown;
  correct: boolean;
  /** Signed error for numeric skills (answer − truth). */
  error: number | null;
  ms: number;
  level: number;
  /** Extra tags for the leak report, e.g. "two-tone". */
  tags?: string[];
}

export interface SkillStat {
  skill: Skill;
  answered: number;
  /** Accuracy over the last 20 answers (0–1), or null if none. */
  recent: number | null;
  allTime: number | null;
  level: number;
  /** Target time in seconds for this skill right now. */
  targetS: number;
  /** Speed only counts once you're accurate. */
  speedCounts: boolean;
  /** Full worked coaching while learning; short once reliable. */
  coaching: 'full' | 'short';
  medianS: number | null;
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** Work out where you stand on each skill from your answer history (oldest first). */
export function skillStats(history: AnswerRecord[]): Record<Skill, SkillStat> {
  const out = {} as Record<Skill, SkillStat>;
  for (const skill of SKILLS) {
    const rs = history.filter((r) => r.skill === skill);
    const last20 = rs.slice(-20);
    const last10 = rs.slice(-10);
    const acc = (xs: AnswerRecord[]) => (xs.length ? xs.filter((r) => r.correct).length / xs.length : null);
    // Level: climb when the last 20 at the current level were ≥85% right; drop when the last 10 fall under 60%.
    let level = 0;
    for (let i = 0; i < rs.length; i++) {
      const window = rs.slice(Math.max(0, i - 19), i + 1).filter((r) => r.level === level);
      if (window.length >= 20 && window.filter((r) => r.correct).length / window.length >= 0.85) level = Math.min(2, level + 1);
      const recent10 = rs.slice(Math.max(0, i - 9), i + 1);
      if (level > 0 && recent10.length >= 10 && recent10.filter((r) => r.correct).length / 10 < 0.6) level--;
    }
    const recent = acc(last20);
    const speedCounts = last10.length >= 10 && (acc(last10) ?? 0) >= 0.8;
    const correctTimes = last10.filter((r) => r.correct).map((r) => r.ms / 1000);
    const med = median(correctTimes);
    const targetS = speedCounts && med ? Math.max(3, Math.min(BASE_TARGET_S[skill], med * 0.9)) : BASE_TARGET_S[skill];
    out[skill] = {
      skill,
      answered: rs.length,
      recent,
      allTime: acc(rs),
      level,
      targetS: Math.round(targetS * 10) / 10,
      speedCounts,
      coaching: (acc(last10) ?? 0) >= 0.8 && last10.length >= 5 ? 'short' : 'full',
      medianS: med,
    };
  }
  return out;
}

/**
 * Pick 1–3 questions, weighted toward your weakest skills, never repeating the previous set exactly.
 * `rand` is a uniform [0,1) source.
 */
export function pickQuestions(eligible: Skill[], stats: Record<Skill, SkillStat>, lastSet: Skill[], rand: () => number): Skill[] {
  if (!eligible.length) return [];
  const r = rand();
  const want = Math.min(eligible.length, r < 0.3 ? 1 : r < 0.75 ? 2 : 3);
  const sameAsLast = (set: Skill[]) => set.length === lastSet.length && set.every((s) => lastSet.includes(s));
  for (let attempt = 0; attempt < 8; attempt++) {
    const pool = [...eligible];
    const picked: Skill[] = [];
    while (picked.length < want && pool.length) {
      const weights = pool.map((s) => {
        const st = stats[s];
        const weakness = st.recent === null ? 0.6 : 1 - st.recent;
        return 0.4 + 2 * weakness + (lastSet.includes(s) ? -0.2 : 0.2);
      });
      const total = weights.reduce((a, b) => a + b, 0);
      let x = rand() * total;
      let k = 0;
      while (k < pool.length - 1 && x > weights[k]) { x -= weights[k]; k++; }
      picked.push(pool.splice(k, 1)[0]);
    }
    if (!sameAsLast(picked) || eligible.length === picked.length) return picked;
  }
  return eligible.slice(0, want);
}
