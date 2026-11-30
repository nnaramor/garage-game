import { SLIDER_KEYS, type Confidence, type Profile, type Sliders, type SliderValues } from './types';

const now = () => new Date().toISOString();

/** Sliders from a compact list in SLIDER_KEYS order: loose, aggro, skill, sticky, bluff, tilt, attention, swagger. */
export function sliders(values: number[], confidence: Confidence | Confidence[] = 'med'): Sliders {
  const out = {} as Sliders;
  SLIDER_KEYS.forEach((k, i) => {
    out[k] = { value: values[i] ?? 5, confidence: Array.isArray(confidence) ? confidence[i] ?? 'low' : confidence };
  });
  return out;
}

export function sliderValues(s: Sliders): SliderValues {
  const out = {} as SliderValues;
  for (const k of SLIDER_KEYS) out[k] = s[k].value;
  return out;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export function makeProfile(p: Partial<Profile> & { id: string; name: string }): Profile {
  return {
    initials: initialsOf(p.name),
    retired: false,
    sliders: sliders([5, 5, 5, 5, 5, 5, 5, 3], 'low'),
    archetype: 'unknown',
    quirks: [],
    states: [],
    banter: {},
    adapts: { enabled: false },
    notes: [],
    drift: true,
    createdAt: now(),
    updatedAt: now(),
    ...p,
  };
}

let counter = 0;
export const newId = (prefix = 'p') => `${prefix}_${Date.now().toString(36)}_${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
