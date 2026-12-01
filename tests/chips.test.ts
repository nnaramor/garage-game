import { describe, it, expect } from 'vitest';
import { chipStacks, stacksValue } from '../src/ui/table/chipMath';

describe('chip piles', () => {
  it('uses the fewest chips, biggest color first', () => {
    expect(chipStacks(137).map((s) => [s.denom, s.count])).toEqual([[100, 1], [25, 1], [5, 2], [1, 2]]);
    expect(stacksValue(chipStacks(137))).toBe(137);
  });

  it('caps how tall a stack is drawn and how many stacks show', () => {
    const s = chipStacks(1999, 3, 6);
    expect(s).toHaveLength(3);
    expect(s[0]).toEqual({ denom: 500, count: 3, shown: 3 });
    expect(chipStacks(4, 4, 2)[0]).toEqual({ denom: 1, count: 4, shown: 2 });
  });

  it('draws nothing for nothing', () => {
    expect(chipStacks(0)).toEqual([]);
    expect(chipStacks(-5)).toEqual([]);
  });
});
