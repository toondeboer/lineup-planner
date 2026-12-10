import { describe, expect, it } from 'vitest';
import { describeRotation } from './summary';

describe('describeRotation', () => {
  it('describes mixed groups', () => {
    expect(describeRotation(15)).toBe('4 rotation groups: 2 × 4 (¾), 2 × 3 (⅔).');
  });
  it('describes full-time players for small squads', () => {
    expect(describeRotation(13)).toBe('2 rotation groups: 2 × 6 (⅚).');
    expect(describeRotation(12)).toBe('1 rotation group: 1 × 6 (⅚), 5 full match.');
  });
  it('handles no substitutes and bad sizes', () => {
    expect(describeRotation(11)).toMatch(/groups|No substitutes/);
    expect(describeRotation(5)).toMatch(/at least 11/);
    expect(describeRotation(200)).toMatch(/Too many/);
  });
  it('counts the places of smaller team sizes', () => {
    // 6 v 6: 5 outfield places
    expect(describeRotation(5, 1, undefined, 5)).toBe('Need at least 6 players (have 5).');
    expect(describeRotation(8, 1, undefined, 5)).toBe('2 rotation groups: 1 × 4 (¾), 1 × 3 (⅔).');
    // 12 players for 5 places in 90 minutes: a group of 11 on 5 places, a swap every 8 minutes
    expect(describeRotation(12, 1, undefined, 5)).toBe('1 rotation group: 1 × 11 (5/11).');
    expect(describeRotation(10, 1, undefined, 4, 40)).toBe('2 rotation groups: 1 × 7 (3/7), 1 × 2 (½).');
    // 2 × 10: at most 4 per place
    expect(describeRotation(22, 1, undefined, 5, 20)).toBe('Too many players: at most 21 can rotate.');
  });
});
