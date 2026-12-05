import { describe, expect, it } from 'vitest';
import { getFormation } from './formations';
import { generatePlan } from './generate';
import { SHIFT_COST } from './groupSolver';
import { lineupAt, type Plan } from './plan';
import { solveLineup } from './solver';
import { ROLES, type Player, type Rating, type Role } from './types';

function random(seed: number) {
  let a = seed;
  return () => (a = (a * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

/** One preferred position each, random OK / emergency ratings elsewhere, and a keeper. */
function squad(outfield: number, seed: number): Player[] {
  const rand = random(seed);
  const usual: Role[] = ['LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'CM', 'LW', 'ST', 'RW', 'CB', 'CM', 'ST', 'RB', 'LW', 'DM', 'AM', 'RW', 'CB', 'CM'];
  const players: Player[] = [{ id: 'gk', name: 'gk', ratings: { GK: 3 } }];
  for (let i = 0; i < outfield; i++) {
    const ratings: Partial<Record<Role, Rating>> = {};
    for (const role of ROLES) {
      if (role === 'GK') continue;
      const x = rand();
      ratings[role] = x < 0.25 ? 2 : x < 0.45 ? 1 : 0;
    }
    ratings[usual[i]] = 3;
    players.push({ id: `p${String(i).padStart(2, '0')}`, name: `p${i}`, ratings });
  }
  return players;
}

/** The planner's objective, recomputed from the finished plan. */
function score(plan: Plan): number {
  const shifts = plan.substitutions.reduce((a, s) => a + s.moves.length, 0);
  return plan.fit.unsuited * 1e9 + plan.fit.emergency * 1e5 + plan.fit.ok + SHIFT_COST * shifts;
}

/** The same plan with two players' whole schedules swapped. */
function swapped(plan: Plan, a: string, b: string): Plan {
  const swap = (id: string) => (id === a ? b : id === b ? a : id);
  const copy: Plan = JSON.parse(JSON.stringify(plan));
  for (const slot of Object.keys(copy.starting)) copy.starting[slot] = swap(copy.starting[slot]);
  copy.startingBench = copy.startingBench.map(swap);
  for (const sub of copy.substitutions) {
    sub.onId = swap(sub.onId);
    sub.offId = swap(sub.offId);
    for (const move of sub.moves) move.playerId = swap(move.playerId);
  }
  return copy;
}

/** Fit of a plan for the given players, recomputed after editing it (see `swapped`). */
function rescore(plan: Plan, players: Player[], formationId: string): number {
  const regenerated = { ...plan };
  const byId = new Map(players.map((p) => [p.id, p]));
  const roleOf = new Map(getFormation(formationId).slots.map((s) => [s.id, s.role]));
  const bounds = [...new Set([0, ...plan.substitutions.map((s) => s.minute), plan.matchMinutes])].sort((x, y) => x - y);
  const fit = { preferred: 0, ok: 0, emergency: 0, unsuited: 0 };
  const names = ['unsuited', 'emergency', 'ok', 'preferred'] as const;
  for (let i = 0; i < bounds.length - 1; i++) {
    const lineup = { ...plan.starting };
    for (const sub of plan.substitutions) {
      if (sub.minute > bounds[i]) continue;
      delete lineup[sub.slotId];
      for (const move of sub.moves) delete lineup[move.fromSlotId];
      lineup[sub.onSlotId] = sub.onId;
      for (const move of sub.moves) lineup[move.toSlotId] = move.playerId;
    }
    for (const [slot, id] of Object.entries(lineup)) {
      fit[names[byId.get(id)!.ratings[roleOf.get(slot)!] ?? 0]] += bounds[i + 1] - bounds[i];
    }
  }
  regenerated.fit = fit;
  return score(regenerated);
}

describe('exact search', () => {
  const outfieldOf = (formationId: string) => getFormation(formationId).slots.filter((s) => s.role !== 'GK');

  it.each([
    ['433', 11, true],
    ['433', 14, true],
    ['352', 16, true],
    ['4231', 20, true],
    ['433', 18, false],
    ['442', 20, false],
  ] as const)('%s with %i outfield players (like-for-like: %s) finds the same optimum as trying everything', { timeout: 60_000 }, (formationId, outfield, strict) => {
    for (let seed = 1; seed <= 2; seed++) {
      const players = squad(outfield, seed * 13 + outfield).slice(1);
      const input = { players, slots: outfieldOf(formationId), matchMinutes: 90, maxGroupSize: 6, pinned: {}, strict, timeLimitMs: 60_000 };
      const pruned = solveLineup(input);
      const everything = solveLineup({ ...input, exhaustive: true });
      expect(pruned.optimal).toBe(true);
      expect(pruned.cost).toBe(everything.cost);
    }
  });

  it.each([
    ['433', 14, true],
    ['433', 12, true],
    ['4231', 18, false],
  ] as const)('%s with %i outfield players and pinned starters (like-for-like: %s) matches trying everything', { timeout: 60_000 }, (formationId, outfield, strict) => {
    for (let seed = 1; seed <= 2; seed++) {
      const players = squad(outfield, seed * 17 + outfield).slice(1);
      const slots = outfieldOf(formationId);
      // pin players to slots they are not rated for, so the pins really cost something
      const pinned = { [slots[0].id]: players[3].id, [slots[5].id]: players[0].id, [slots[8].id]: players[outfield - 1].id };
      const input = { players, slots, matchMinutes: 90, maxGroupSize: 6, pinned, strict, timeLimitMs: 60_000 };
      const pruned = solveLineup(input);
      expect(pruned.optimal).toBe(true);
      expect(pruned.cost).toBe(solveLineup({ ...input, exhaustive: true }).cost);
      for (const [slot, id] of Object.entries(pinned)) {
        const group = pruned.groups.find((g) => g.solution.assignments[0][id]);
        expect(group?.solution.assignments[0][id].id).toBe(slot);
      }
    }
  });

  it('leaves no two players whose schedules could be swapped for a better plan', () => {
    for (const formationId of ['433', '4231']) {
      for (let seed = 1; seed <= 6; seed++) {
        const players = squad(12 + (seed % 4), seed * 7);
        const plan = generatePlan({ formation: getFormation(formationId), players });
        const base = rescore(plan, players, formationId);
        expect(base).toBe(score(plan));
        const ids = players.map((p) => p.id).filter((id) => id !== 'gk');
        for (let i = 0; i < ids.length; i++) {
          for (let j = i + 1; j < ids.length; j++) {
            expect(rescore(swapped(plan, ids[i], ids[j]), players, formationId)).toBeGreaterThanOrEqual(base);
          }
        }
      }
    }
  });

  it('gives the same plan whatever the order of the squad', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const players = squad(14, seed * 3);
      const formation = getFormation('433');
      const shuffled = [...players].sort(() => random(seed)() - 0.5).reverse();
      expect(generatePlan({ formation, players: shuffled })).toEqual(generatePlan({ formation, players }));
    }
  });

  it('never needs more than like-for-like costs, and like-for-like never shifts anyone', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const players = squad(13 + (seed % 3), seed * 19);
      const formation = getFormation('442');
      const flexible = generatePlan({ formation, players });
      const strict = generatePlan({ formation, players, strictSwaps: true });
      expect(score(flexible)).toBeLessThanOrEqual(score(strict));
      for (const sub of strict.substitutions) expect(sub.moves).toEqual([]);
    }
  });

  it('keeps specialists in place with one utility player when that beats like-for-like', () => {
    // LW, ST and RW specialists are only OK elsewhere; one utility player is OK everywhere up front.
    // Defence and midfield can be played by anyone there, so only the front matters.
    const front = (id: string, role: Role): Player => ({ id, name: id, ratings: { LW: 2, ST: 2, RW: 2, [role]: 3 } });
    const back: Partial<Record<Role, Rating>> = { LB: 3, CB: 3, RB: 3, CM: 3 };
    const players: Player[] = [
      { id: 'gk', name: 'gk', ratings: { GK: 3 } },
      ...Array.from({ length: 10 }, (_, i): Player => ({ id: `b${i}`, name: `b${i}`, ratings: back })),
      front('lw', 'LW'),
      front('st', 'ST'),
      front('rw', 'RW'),
      { id: 'utility', name: 'utility', ratings: { LW: 2, ST: 2, RW: 2 } },
    ];
    const formation = getFormation('433');
    const plan = generatePlan({ formation, players });
    const strict = generatePlan({ formation, players, strictSwaps: true });
    expect(score(plan)).toBeLessThan(score(strict));
    // whenever they are on the pitch, the specialists play their own position; only the utility player shifts
    for (let minute = 0; minute < plan.matchMinutes; minute++) {
      for (const [slot, id] of Object.entries(lineupAt(plan, minute))) {
        if (['lw', 'st', 'rw'].includes(id)) expect(slot).toBe(id.toUpperCase());
      }
    }
    for (const sub of plan.substitutions) for (const move of sub.moves) expect(move.playerId).toBe('utility');
  });

  it('offers equally good alternatives, and recalculating never makes the plan worse', () => {
    const formation = getFormation('433');
    let varied = false;
    for (let seed = 1; seed <= 4; seed++) {
      const players = squad(14, seed * 41);
      const base = generatePlan({ formation, players });
      expect(base.optimal).toBe(true);
      for (let s = 1; s <= 5; s++) {
        const other = generatePlan({ formation, players, seed: s });
        expect(score(other)).toBe(score(base));
        expect(other.alternatives).toBe(base.alternatives);
        if (JSON.stringify(other.substitutions) !== JSON.stringify(base.substitutions)) varied = true;
      }
    }
    expect(varied).toBe(true);
  });

  it('returns the best plan found when the time runs out', () => {
    const players = squad(13, 5);
    const plan = generatePlan({ formation: getFormation('4141'), players, timeLimitMs: 0 });
    expect(plan.optimal).toBe(false);
    expect(Object.keys(plan.starting)).toHaveLength(11);
  });
});
