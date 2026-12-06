import { describe, expect, it } from 'vitest';
import { getFormation } from './formations';
import { generatePlan } from './generate';
import { ROLES, type Player, type Rating, type Role } from './types';

/** A goalkeeper and 13 outfield players with mixed ratings: three groups of 4 and one full-match player. */
function squad(seed: number): Player[] {
  let a = seed;
  const rand = () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 2 ** 32;
  };
  const players: Player[] = [{ id: 'gk', name: 'gk', ratings: { GK: 3 } }];
  for (let i = 0; i < 13; i++) {
    const ratings: Partial<Record<Role, Rating>> = {};
    for (const role of ROLES) if (role !== 'GK') ratings[role] = Math.floor(rand() * 4) as Rating;
    players.push({ id: `p${i}`, name: `p${i}`, ratings });
  }
  return players;
}

describe('a 14-player squad', () => {
  const formation = getFormation('433');

  it.each([1, 2, 3])('substitutes at 22, 45 and 67, never at 18 (squad %i)', (seed) => {
    const plan = generatePlan({ formation, players: squad(seed) });
    expect([...new Set(plan.substitutions.map((s) => s.minute))].sort((a, b) => a - b)).toEqual([22, 45, 67]);
    const full = plan.groups.filter((g) => g.memberIds.length === 1);
    expect(full).toHaveLength(1);
    expect(plan.minutes[full[0].memberIds[0]]).toBe(90);
    expect(plan.fullTimeOptions).toContain(full[0].memberIds[0]);
  });

  it.each([1, 2, 3])('plays the chosen player the whole match (squad %i)', (seed) => {
    const players = squad(seed);
    for (const id of ['p0', 'p7', 'p12']) {
      const plan = generatePlan({ formation, players, fullTimeIds: [id] });
      expect(plan.minutes[id]).toBe(90);
      expect(plan.fullTimeOptions).toEqual([id]);
      expect([...new Set(plan.substitutions.map((s) => s.minute))].sort((a, b) => a - b)).toEqual([22, 45, 67]);
    }
  });

  it.each([1, 2, 3])('choosing one of the offered players keeps the plan as good (squad %i)', (seed) => {
    const players = squad(seed);
    const auto = generatePlan({ formation, players });
    for (const id of auto.fullTimeOptions) {
      const plan = generatePlan({ formation, players, fullTimeIds: [id] });
      expect(plan.minutes[id]).toBe(90);
      expect(plan.fit).toEqual(auto.fit);
      expect(plan.optimal).toBe(true);
    }
  });

  it('ignores a choice when nobody plays the whole match, or for the goalkeeper', () => {
    const fifteen = [...squad(1), { id: 'extra', name: 'extra', ratings: { CM: 3 } as Player['ratings'] }];
    const plan = generatePlan({ formation, players: fifteen, fullTimeIds: ['p0'] });
    expect(plan.fullTimeOptions).toEqual([]);
    expect(plan.minutes.p0).toBeLessThan(90);
    expect(() => generatePlan({ formation, players: squad(1), fullTimeIds: ['gk'] })).not.toThrow();
  });
});
