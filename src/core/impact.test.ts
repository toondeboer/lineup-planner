import { describe, expect, it } from 'vitest';
import { getFormation } from './formations';
import { generatePlan } from './generate';
import { compareWithBest, overridesMatch, planCost } from './impact';
import type { Player, Rating, Role } from './types';

const formation = getFormation('433');
const outfield: Role[] = ['LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'CM', 'LW', 'ST', 'RW'];

/** A keeper and one specialist per outfield slot: preferred at their own position, OK or worse elsewhere. */
function squad(elsewhere: Rating): Player[] {
  return [
    { id: 'gk', name: 'gk', ratings: { GK: 3 } },
    ...outfield.map((role, i) => {
      const ratings: Partial<Record<Role, Rating>> = { LB: elsewhere, CB: elsewhere, RB: elsewhere, CM: elsewhere, LW: elsewhere, ST: elsewhere, RW: elsewhere };
      ratings[role] = 3;
      return { id: `p${i}`, name: `p${i}`, ratings };
    }),
  ];
}

const slotOf = (role: Role, nth = 0) => formation.slots.filter((s) => s.role === role)[nth].id;

describe('compareWithBest', () => {
  it('finds nothing when the lineup is the best one', () => {
    const players = squad(2);
    const best = generatePlan({ formation, players });
    expect(compareWithBest(best, best, formation, players)).toEqual({ worse: false, moved: {} });
  });

  it('marks two swapped players as moved without a cost when they fit as well', () => {
    const players = squad(2);
    const best = generatePlan({ formation, players });
    const [cb1, cb2] = [slotOf('CB', 0), slotOf('CB', 1)];
    const pinned = { [cb1]: best.starting[cb2], [cb2]: best.starting[cb1] };
    const plan = generatePlan({ formation, players, pinned });
    const c = compareWithBest(plan, best, formation, players);
    expect(c.worse).toBe(false);
    expect(c.moved).toEqual({ [best.starting[cb1]]: 'same', [best.starting[cb2]]: 'same' });
    expect(overridesMatch({ pinned }, best)).toBe(false);
    expect(overridesMatch({ pinned: { [cb1]: best.starting[cb1] } }, best)).toBe(true);
  });

  it.each([
    [2 as Rating, 'small'],
    [1 as Rating, 'big'],
    [0 as Rating, 'severe'],
  ])('rates a move to a position rated %i as %s', (elsewhere, impact) => {
    const players = squad(elsewhere);
    const best = generatePlan({ formation, players });
    const st = slotOf('ST');
    const lb = slotOf('LB');
    const plan = generatePlan({ formation, players, pinned: { [st]: best.starting[lb], [lb]: best.starting[st] } });
    const c = compareWithBest(plan, best, formation, players);
    expect(c.worse).toBe(true);
    expect(planCost(plan, formation, players)).toBeGreaterThan(planCost(best, formation, players));
    expect(c.moved[best.starting[lb]]).toBe(impact);
    expect(c.moved[best.starting[st]]).toBe(impact);
  });
});
