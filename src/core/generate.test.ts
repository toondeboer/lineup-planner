import { describe, expect, it } from 'vitest';
import { FORMATIONS, getFormation, SMALL_SIDED_FORMATIONS, teamSize } from './formations';
import { generatePlan, chooseGoalkeepers } from './generate';
import { fairnessCost, planGroupSizes } from './groups';
import { lineupAt } from './plan';
import { ROLES, type Player, type Rating, type Role } from './types';

function player(id: string, preferred: Role[], secondary: Role[] = []): Player {
  const ratings: Partial<Record<Role, Rating>> = {};
  preferred.forEach((r) => (ratings[r] = 3));
  secondary.forEach((r) => (ratings[r] = 2));
  return { id, name: id, ratings };
}

function keeper(id = 'gk'): Player {
  return player(id, ['GK']);
}

function randomSquad(outfield: number, seed: number): Player[] {
  let a = seed;
  const rand = () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 2 ** 32;
  };
  const players: Player[] = [keeper()];
  for (let i = 0; i < outfield; i++) {
    const ratings: Partial<Record<Role, Rating>> = {};
    for (const role of ROLES) if (role !== 'GK') ratings[role] = Math.floor(rand() * 4) as Rating;
    players.push({ id: `p${i}`, name: `p${i}`, ratings });
  }
  return players;
}

describe('generatePlan invariants', () => {
  const cases = Array.from({ length: 11 }, (_, i) => i + 10).flatMap((n) => ['433', '442', '352'].map((f) => [n, f] as const));

  it.each(cases)('%i outfield players, formation %s', (n, formationId) => {
    const formation = getFormation(formationId);
    const players = randomSquad(n, n * 31 + formationId.length);
    const plan = generatePlan({ formation, players });
    const slotIds = formation.slots.map((s) => s.id).sort();

    // 11 distinct players fill every slot at every minute
    for (let minute = 0; minute < plan.matchMinutes; minute++) {
      const lineup = lineupAt(plan, minute);
      expect(Object.keys(lineup).sort()).toEqual(slotIds);
      expect(new Set(Object.values(lineup)).size).toBe(11);
    }

    // minutes add up and match each group's share, within a minute of rounding
    expect(Object.values(plan.minutes).reduce((a, b) => a + b, 0)).toBe(11 * plan.matchMinutes);
    for (const group of plan.groups) {
      const g = group.memberIds.length;
      const expected = g === 1 ? plan.matchMinutes : (plan.matchMinutes * (g - 1)) / g;
      for (const id of group.memberIds) {
        expect(Math.abs(plan.minutes[id] - expected)).toBeLessThan(1);
      }
    }

    // substitutions only happen at the group's windows
    const windows = new Set(plan.groups.flatMap((g) => g.windows));
    for (const sub of plan.substitutions) expect(windows.has(sub.minute)).toBe(true);

    // everyone is accounted for exactly once
    const everyone = [...plan.groups.flatMap((g) => g.memberIds), plan.goalkeepers[0].playerId];
    expect(everyone.sort()).toEqual(players.map((p) => p.id).sort());
    expect(plan.startingBench).toHaveLength(n - 10);
    // one bench place per group, ten places on the pitch, and nobody left over
    const sizes = plan.groups.map((g) => g.memberIds.length);
    expect(sizes.reduce((a, g) => a + (g === 1 ? 1 : g - 1), 0)).toBe(10);
    expect(plan.groups.filter((g) => g.memberIds.length > 1)).toHaveLength(n - 10);
    // the most equal playing time, whatever the ratings are
    const rotating = sizes.filter((g) => g > 1);
    const used = { groupSizes: rotating, fullTime: sizes.length - rotating.length, spread: 0 };
    expect(fairnessCost(used, 90)).toBeCloseTo(fairnessCost(planGroupSizes(n), 90), 6);
  });

  it('is deterministic', () => {
    const players = randomSquad(14, 7);
    const formation = getFormation('433');
    expect(generatePlan({ formation, players })).toEqual(generatePlan({ formation, players }));
  });
});

describe('generatePlan quality', () => {
  it('uses preferred positions when the squad allows it', () => {
    const defence: Role[] = ['LB', 'CB', 'RB'];
    const midfield: Role[] = ['CM', 'DM', 'AM', 'LM', 'RM'];
    const attack: Role[] = ['LW', 'ST', 'RW'];
    const players = [
      keeper(),
      ...Array.from({ length: 6 }, (_, i) => player(`D${i}`, defence)),
      ...Array.from({ length: 4 }, (_, i) => player(`M${i}`, midfield)),
      ...Array.from({ length: 4 }, (_, i) => player(`A${i}`, attack)),
    ];
    const formation = getFormation('433');
    const plan = generatePlan({ formation, players });
    expect(plan.warnings).toEqual([]);
    const roleOf = new Map(formation.slots.map((s) => [s.id, s.role]));
    const lineOf = (id: string) => id[0];
    for (let minute = 0; minute < 90; minute++) {
      for (const [slot, id] of Object.entries(lineupAt(plan, minute))) {
        if (id === 'gk') continue;
        const line = defence.includes(roleOf.get(slot)!) ? 'D' : attack.includes(roleOf.get(slot)!) ? 'A' : 'M';
        expect(lineOf(id)).toBe(line);
      }
    }
  });

  it('shows the direct-swap substitution format for a 14 player squad', () => {
    const players = randomSquad(14, 3);
    const plan = generatePlan({ formation: getFormation('442'), players });
    expect(plan.substitutions.map((s) => s.minute)).toEqual(
      [...plan.substitutions.map((s) => s.minute)].sort((a, b) => a - b),
    );
    for (const minute of plan.substitutions.map((s) => s.minute)) expect([22, 30, 45, 60, 67]).toContain(minute);
  });

  it('warns about unsuited players when nobody fits', () => {
    const players = [keeper(), ...Array.from({ length: 10 }, (_, i) => player(`d${i}`, ['CB']))];
    const plan = generatePlan({ formation: getFormation('433'), players });
    expect(plan.warnings.some((w) => w.type === 'unsuited-position')).toBe(true);
  });
});

describe('goalkeepers', () => {
  it('lets two keepers play a half each', () => {
    const players = [keeper('a'), keeper('b'), ...randomSquad(13, 5).slice(1)];
    const plan = generatePlan({ formation: getFormation('442'), players });
    expect(plan.starting['GK']).toBe('a');
    expect(lineupAt(plan, 44)['GK']).toBe('a');
    expect(lineupAt(plan, 45)['GK']).toBe('b');
    expect(plan.minutes['a']).toBe(45);
    expect(plan.minutes['b']).toBe(45);
    expect(plan.startingBench).toContain('b');
  });

  it('picks the single best-rated keeper when nobody is rated 3', () => {
    const a = { ...player('a', []), ratings: { GK: 1 as Rating } };
    const b = { ...player('b', []), ratings: { GK: 2 as Rating } };
    expect(chooseGoalkeepers([a, b])).toEqual(['b']);
  });

  it('honours explicitly chosen keepers', () => {
    const players = randomSquad(12, 9);
    const plan = generatePlan({ formation: getFormation('442'), players, goalkeeperIds: ['p3'] });
    expect(plan.starting['GK']).toBe('p3');
    expect(plan.minutes['p3']).toBe(90);
  });

  it('rejects unknown keepers and too small squads', () => {
    expect(() => generatePlan({ formation: getFormation('442'), players: randomSquad(12, 1), goalkeeperIds: ['x'] })).toThrow();
    expect(() => generatePlan({ formation: getFormation('442'), players: randomSquad(9, 1) })).toThrow();
  });
});

describe('smaller team sizes', () => {
  // every small formation, from no substitutes up to a full bench (twice the outfield places)
  const cases = SMALL_SIDED_FORMATIONS.flatMap((f) => {
    const slots = teamSize(f) - 1;
    return [0, 1, Math.ceil(slots / 2), slots].map((extra) => [f.id, slots + extra] as const);
  });

  it.each(cases)('%s with %i outfield players, 4 × 15 minutes', (formationId, n) => {
    const formation = getFormation(formationId);
    const slots = teamSize(formation) - 1;
    const players = randomSquad(n, n * 17 + formationId.length);
    const plan = generatePlan({ formation, players, matchMinutes: 60, periods: 4 });
    expect(plan.periods).toBe(4);
    const slotIds = formation.slots.map((s) => s.id).sort();
    for (let minute = 0; minute < 60; minute++) {
      const lineup = lineupAt(plan, minute);
      expect(Object.keys(lineup).sort()).toEqual(slotIds);
      expect(new Set(Object.values(lineup)).size).toBe(slots + 1);
    }
    expect(Object.values(plan.minutes).reduce((a, b) => a + b, 0)).toBe((slots + 1) * 60);
    expect(plan.startingBench).toHaveLength(n - slots);
    // the fairest split for this team size
    const sizes = plan.groups.map((g) => g.memberIds.length);
    expect(sizes.reduce((a, g) => a + (g === 1 ? 1 : g - 1), 0)).toBe(slots);
    const rotating = sizes.filter((g) => g > 1);
    const used = { groupSizes: rotating, fullTime: sizes.length - rotating.length, spread: 0 };
    expect(fairnessCost(used, 60)).toBeCloseTo(fairnessCost(planGroupSizes(n, { slots }), 60), 6);
  });

  it('rejects too few or too many players for the team size', () => {
    const formation = getFormation('6-212');
    expect(() => generatePlan({ formation, players: randomSquad(4, 1) })).toThrow();
    // 2 × 10: at most 4 players per place (a swap every 5 minutes)
    expect(() => generatePlan({ formation, players: randomSquad(21, 1), matchMinutes: 20 })).toThrow();
    expect(() => generatePlan({ formation, players: randomSquad(20, 1), matchMinutes: 20 })).not.toThrow();
  });

  // more than twice as many outfield players as places: groups where several rest at once
  const rolling = [
    ['5-121', 9, 40],
    ['5-121', 10, 40],
    ['5-22', 9, 50],
    ['6-212', 12, 60],
    ['8-331', 16, 60],
    ['8-331', 18, 60],
  ] as const;
  it.each(rolling)('%s with %i outfield players in %i minutes: rolling groups', (formationId, n, minutes) => {
    const formation = getFormation(formationId);
    const slots = teamSize(formation) - 1;
    const players = randomSquad(n, n * 7 + minutes);
    const plan = generatePlan({ formation, players, matchMinutes: minutes });
    expect(plan.optimal).toBe(true);
    const slotIds = formation.slots.map((s) => s.id).sort();
    for (let minute = 0; minute < minutes; minute++) {
      const lineup = lineupAt(plan, minute);
      expect(Object.keys(lineup).sort()).toEqual(slotIds);
      expect(new Set(Object.values(lineup)).size).toBe(slots + 1);
    }
    expect(Object.values(plan.minutes).reduce((a, b) => a + b, 0)).toBe((slots + 1) * minutes);
    expect(plan.startingBench).toHaveLength(n - slots);
    const everyone = [...plan.groups.flatMap((g) => g.memberIds), plan.goalkeepers[0].playerId];
    expect(everyone.sort()).toEqual(players.map((p) => p.id).sort());
    for (const group of plan.groups) {
      const g = group.memberIds.length;
      if (g === 1) continue;
      // equal parts of at least 5 minutes, and each member plays their share of them
      const bounds = [0, ...group.windows, minutes];
      const parts = bounds.slice(1).map((end, i) => end - bounds[i]);
      const places = group.slotIds.length;
      if (places < g - 1) for (const part of parts) expect(part).toBeGreaterThanOrEqual(4);
      for (const id of group.memberIds) expect(Math.abs(plan.minutes[id] - (minutes * places) / g)).toBeLessThan(2);
    }
    // one comes on and one goes off at each substitution, on the group's own minutes
    const windows = new Set(plan.groups.flatMap((g) => g.windows));
    for (const sub of plan.substitutions) expect(windows.has(sub.minute)).toBe(true);
    expect(plan.substitutions).toHaveLength(plan.groups.reduce((a, g) => a + Math.max(0, g.memberIds.length - 1), 0));
    // the most equal split there is for this squad
    const sizes = plan.groups.map((g) => g.memberIds.length);
    const used = { groupSizes: sizes.filter((g) => g > 1), groupPlaces: plan.groups.filter((g) => g.memberIds.length > 1).map((g) => g.slotIds.length), fullTime: sizes.filter((g) => g === 1).length, spread: 0 };
    expect(fairnessCost(used, minutes)).toBeCloseTo(fairnessCost(planGroupSizes(n, { slots, matchMinutes: minutes }), minutes), 6);
  });

  it('keeps a player the coach moved to the bench there in a rolling group, and honours pins', () => {
    const formation = getFormation('5-121');
    const players = randomSquad(9, 5);
    const plan = generatePlan({ formation, players, matchMinutes: 40, benchIds: ['p3'], pinned: { ST: 'p4' } });
    expect(plan.startingBench).toContain('p3');
    expect(plan.starting.ST).toBe('p4');
  });

  it('splits 8 v 8 with 10 outfield players into groups that each play the same share', () => {
    const plan = generatePlan({ formation: getFormation('8-331'), players: randomSquad(10, 3), matchMinutes: 60 });
    // 7 places for 10 players: groups of 4, 3 and 3, so the shares differ by at most 60 × (3/4 − 2/3) = 5 minutes
    const shares = Object.entries(plan.minutes).filter(([id]) => id !== 'gk').map(([, m]) => m);
    expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(5);
  });
});

describe('every formation', () => {
  it.each(FORMATIONS.map((f) => [f.id] as const))('%s produces a plan for 15 players', (id) => {
    const plan = generatePlan({ formation: getFormation(id), players: randomSquad(14, 11) });
    expect(plan.groups.filter((g) => g.memberIds.length > 1)).toHaveLength(4);
  });
});
