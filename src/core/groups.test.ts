import { describe, expect, it } from 'vitest';
import { OUTFIELD_SLOTS, candidateSizings, planGroupSizes } from './groups';

describe('planGroupSizes', () => {
  it.each([
    [14, [4, 4, 3, 3], 0],
    [15, [3, 3, 3, 3, 3], 0],
    [16, [3, 3, 3, 3, 2, 2], 0],
    [17, [3, 3, 3, 2, 2, 2, 2], 0],
    [18, [3, 3, 2, 2, 2, 2, 2, 2], 0],
    [20, Array(10).fill(2), 0],
  ])('%i outfield players -> groups %j with %i full-time', (n, sizes, fullTime) => {
    const result = planGroupSizes(n);
    expect(result.groupSizes).toEqual(sizes);
    expect(result.fullTime).toBe(fullTime);
  });

  it('uses larger groups for small squads', () => {
    expect(planGroupSizes(12).groupSizes).toEqual([6, 6]);
  });

  it("never uses a group of 5 (substitutions at 18'), but groups of 4 and a full-match player", () => {
    expect(planGroupSizes(13)).toMatchObject({ groupSizes: [4, 4, 4], fullTime: 1 });
    for (let n = 10; n <= 20; n++) {
      for (const sizing of candidateSizings(n)) expect(sizing.groupSizes).not.toContain(5);
    }
  });

  it('keeps everyone full-time with exactly 10 outfield players', () => {
    expect(planGroupSizes(10)).toMatchObject({ groupSizes: [], fullTime: 10, spread: 0 });
  });

  it('falls back to full-time players when the cap prevents a fair split', () => {
    const r = planGroupSizes(11);
    expect(r.groupSizes).toEqual([6]);
    expect(r.fullTime).toBe(5);
    expect(planGroupSizes(11, { maxGroupSize: 11 }).groupSizes).toEqual([11]);
  });

  it.each(Array.from({ length: 11 }, (_, i) => i + 10))('is consistent for %i outfield players', (n) => {
    const { groupSizes, fullTime } = planGroupSizes(n);
    expect(groupSizes).toHaveLength(n - OUTFIELD_SLOTS);
    // every player is in exactly one group or is full-time
    expect(groupSizes.reduce((a, b) => a + b, 0) + fullTime).toBe(n);
    // exactly 10 are on the pitch at any moment
    expect(groupSizes.reduce((a, g) => a + g - 1, 0) + fullTime).toBe(OUTFIELD_SLOTS);
  });

  it('rejects impossible squad sizes', () => {
    expect(() => planGroupSizes(9)).toThrow();
    expect(() => planGroupSizes(21)).toThrow();
  });
});

describe('smaller team sizes', () => {
  it.each([
    // 5 v 5: 4 outfield places
    [4, 5, [4], 1],
    [4, 6, [3, 3], 0],
    [4, 8, [2, 2, 2, 2], 0],
    // 6 v 6: 5 places
    [5, 6, [6], 0],
    [5, 7, [4, 3], 0],
    // 8 v 8: 7 places
    [7, 9, [4, 4], 1],
    [7, 10, [4, 3, 3], 0],
  ])('%i places, %i outfield players -> groups %j with %i full-time', (slots, n, sizes, fullTime) => {
    expect(planGroupSizes(n, { slots })).toMatchObject({ groupSizes: sizes, fullTime });
  });

  it.each([4, 5, 6, 7, 8, 9])('is consistent with %i outfield places, from no bench to a full one', (slots) => {
    for (let n = slots; n <= 2 * slots; n++) {
      const { groupSizes, fullTime } = planGroupSizes(n, { slots });
      expect(groupSizes).toHaveLength(n - slots);
      expect(groupSizes.reduce((a, b) => a + b, 0) + fullTime).toBe(n);
      expect(groupSizes.reduce((a, g) => a + g - 1, 0) + fullTime).toBe(slots);
      expect(groupSizes).not.toContain(5);
    }
    expect(() => planGroupSizes(slots - 1, { slots })).toThrow();
    expect(() => planGroupSizes(2 * slots + 1, { slots })).toThrow();
  });
});
