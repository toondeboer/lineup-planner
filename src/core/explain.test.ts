import { describe, expect, it } from 'vitest';
import { explainMinutes } from './explain';
import { getFormation } from './formations';
import { generatePlan } from './generate';
import type { Plan } from './plan';
import type { Player } from './types';

/** Only what `explainMinutes` reads. */
function plan(minutes: Record<string, number>, extra: Partial<Plan> = {}): Plan {
  return { matchMinutes: 90, goalkeepers: [{ playerId: 'gk', from: 0, to: 90 }], minutes: { gk: 90, ...minutes }, ...extra } as Plan;
}

describe('explainMinutes', () => {
  it('is null when everyone plays about as long', () => {
    expect(explainMinutes(plan({ a: 67, b: 68, c: 68 }), { places: 2 })).toBeNull();
  });

  it('groups the shares and gives a reason for each longer one', () => {
    const why = explainMinutes(
      plan(
        { full: 90, pos: 68, owed: 67, any: 68, s1: 60, s2: 60 },
        { shortOptions: ['owed', 'any', 's1', 's2'] },
      ),
      { places: 5, fullTimeIds: ['full'], owed: { owed: 24.4, any: -3 } },
    )!;
    expect(why.shares).toEqual([
      { from: 90, to: 90, count: 1 },
      { from: 67, to: 68, count: 3 },
      { from: 60, to: 60, count: 2 },
    ]);
    expect(why.longer).toEqual([
      { id: 'full', minutes: 90, reason: { type: 'chosen' } },
      { id: 'any', minutes: 68, reason: { type: 'either' } },
      { id: 'pos', minutes: 68, reason: { type: 'position' } },
      { id: 'owed', minutes: 67, reason: { type: 'season', owed: 24 } },
    ]);
    expect(why.shortest).toEqual([
      { id: 's1', minutes: 60 },
      { id: 's2', minutes: 60 },
    ]);
    expect(why.outfield).toBe(6);
  });

  it('lists limited players apart from the shares', () => {
    const why = explainMinutes(plan({ a: 60, b: 60, late: 45 }, { limits: { late: { arrive: 45 } } }), { places: 2 })!;
    expect(why.shares).toEqual([{ from: 60, to: 60, count: 2 }]);
    expect(why.longer).toEqual([]);
    expect(why.limited).toEqual([{ id: 'late', minutes: 45 }]);
  });

  it('names the season when equally good plans differ only in who plays longer', () => {
    // everyone fits everywhere equally well, so any split is equally good: the most owed get the long shares
    const players: Player[] = [
      { id: 'gk', name: 'gk', ratings: { GK: 3 } },
      ...Array.from({ length: 14 }, (_, i) => ({ id: `p${String(i).padStart(2, '0')}`, name: `p${i}`, ratings: { LB: 3, CB: 3, RB: 3, CM: 3, LW: 3, ST: 3, RW: 3 } as Player['ratings'] })),
    ];
    const owed = { p13: 30, p12: 25 };
    const result = generatePlan({ formation: getFormation('433'), players, season: { owed, benchStarts: {} } });
    const why = explainMinutes(result, { places: 10, owed })!;
    for (const id of ['p13', 'p12']) expect(why.longer.find((p) => p.id === id)?.reason).toEqual({ type: 'season', owed: owed[id as 'p13'] });
    expect(why.longer.filter((p) => p.reason.type === 'position')).toEqual([]);
  });

  it('names the position when the lineup needs a player on a longer share', () => {
    // 13 outfield players: three groups of 4 and one whole-match player; only p00 can play up front
    const players: Player[] = [
      { id: 'gk', name: 'gk', ratings: { GK: 3 } },
      { id: 'p00', name: 'p0', ratings: { ST: 3 } },
      ...Array.from({ length: 12 }, (_, i) => ({ id: `p${String(i + 1).padStart(2, '0')}`, name: `p${i + 1}`, ratings: { LB: 3, CB: 3, RB: 3, CM: 3, LW: 3, RW: 3 } as Player['ratings'] })),
    ];
    const result = generatePlan({ formation: getFormation('433'), players });
    expect(result.minutes.p00).toBe(90);
    const why = explainMinutes(result, { places: 10 })!;
    expect(why.longer.find((p) => p.id === 'p00')?.reason).toEqual({ type: 'position' });
    expect(why.longer.filter((p) => p.reason.type === 'position').map((p) => p.id)).toEqual(['p00']);
  });
});
