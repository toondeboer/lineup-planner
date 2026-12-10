import { describe, expect, it } from 'vitest';
import { ALL_FORMATIONS, FORMATIONS, formationsFor, getFormation, matchFormation, SMALL_SIDED_FORMATIONS, TEAM_SIZES, teamSize } from './formations';

describe('formations', () => {
  it.each(FORMATIONS.map((f) => [f.id, f] as const))('%s has 11 slots with one goalkeeper', (_id, f) => {
    expect(f.slots).toHaveLength(11);
    expect(f.slots.filter((s) => s.role === 'GK')).toHaveLength(1);
    expect(new Set(f.slots.map((s) => s.id)).size).toBe(11);
  });

  it('names formation ids after their numbers', () => {
    for (const f of FORMATIONS) {
      expect(f.name.replace(/-| diamond/g, '').startsWith(f.id.replace('d', ''))).toBe(true);
    }
  });

  it('numbers duplicate roles and keeps unique roles bare', () => {
    expect(getFormation('433').slots.map((s) => s.id)).toEqual([
      'LW', 'ST', 'RW', 'CM1', 'CM2', 'CM3', 'LB', 'CB1', 'CB2', 'RB', 'GK',
    ]);
  });

  it('places the goalkeeper nearest own goal', () => {
    for (const f of FORMATIONS) {
      const gk = f.slots.find((s) => s.role === 'GK')!;
      expect(Math.max(...f.slots.map((s) => s.y))).toBe(gk.y);
    }
  });

  it.each(SMALL_SIDED_FORMATIONS.map((f) => [f.id, f] as const))('%s has its team size in the id, one goalkeeper and unique slots', (id, f) => {
    const size = Number(id.split('-')[0]);
    expect(teamSize(f)).toBe(size);
    expect(f.slots.filter((s) => s.role === 'GK')).toHaveLength(1);
    expect(new Set(f.slots.map((s) => s.id)).size).toBe(size);
    // the name counts the outfield players from defence to attack
    expect(f.name.split('-').reduce((a, n) => a + Number(n), 0)).toBe(size - 1);
    expect(id.split('-')[1]).toBe(f.name.replace(/-/g, ''));
  });

  it('has formations for every team size from 5 v 5 to 11 v 11, with unique ids', () => {
    expect([...TEAM_SIZES]).toEqual([5, 6, 7, 8, 9, 10, 11]);
    for (const size of TEAM_SIZES) expect(formationsFor(size).length).toBeGreaterThanOrEqual(3);
    expect(formationsFor(11)[0].id).toBe('433');
    expect(new Set(ALL_FORMATIONS.map((f) => f.id)).size).toBe(ALL_FORMATIONS.length);
    for (const f of ALL_FORMATIONS) {
      const gk = f.slots.find((s) => s.role === 'GK')!;
      expect(Math.max(...f.slots.map((s) => s.y))).toBe(gk.y);
    }
  });

  it('throws for unknown formations', () => {
    expect(() => getFormation('999')).toThrow();
  });

  it('falls back to 4-3-3 for a match formation from a newer version', () => {
    expect(matchFormation('8-331').id).toBe('8-331');
    expect(matchFormation('12-9').id).toBe('433');
  });
});
