import { describe, expect, it } from 'vitest';
import { getFormation, matchFormation } from './formations';
import { generatePlan } from './generate';
import { cleanLimit, cleanLimits, limitCap, limitedSplits, limitSides, limitWindow, type PlayerLimit } from './limits';
import { lineupAt, type Plan } from './plan';
import { playedMinutes, seasonTotals } from './season';
import { ROLES, type Player, type Rating, type Role } from './types';

function randomSquad(outfield: number, seed: number): Player[] {
  let a = seed;
  const rand = () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 2 ** 32;
  };
  const players: Player[] = [{ id: 'gk', name: 'gk', ratings: { GK: 3 } }];
  for (let i = 0; i < outfield; i++) {
    const ratings: Partial<Record<Role, Rating>> = {};
    for (const role of ROLES) if (role !== 'GK') ratings[role] = Math.floor(rand() * 4) as Rating;
    players.push({ id: `p${String(i).padStart(2, '0')}`, name: `p${i}`, ratings });
  }
  return players;
}

/** The minutes a player is on the pitch, as [from, to) stretches. */
function stretches(plan: Plan, id: string): [number, number][] {
  const bounds = [...new Set([0, ...plan.substitutions.map((s) => s.minute), plan.matchMinutes])].sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    if (!Object.values(lineupAt(plan, bounds[i])).includes(id)) continue;
    const last = out[out.length - 1];
    if (last && last[1] === bounds[i]) last[1] = bounds[i + 1];
    else out.push([bounds[i], bounds[i + 1]]);
  }
  return out;
}

describe('cleanLimit', () => {
  it('keeps whole minutes away from kick-off and the end', () => {
    expect(cleanLimit({ arrive: 30 }, 90)).toEqual({ arrive: 30 });
    expect(cleanLimit({ leave: 60, max: 40 }, 90)).toEqual({ leave: 60, max: 40 });
    expect(cleanLimit({ arrive: 3 }, 90)).toBeUndefined();
    expect(cleanLimit({ arrive: 88 }, 90)).toBeUndefined();
    expect(cleanLimit({ max: 12.5 }, 90)).toBeUndefined();
    expect(cleanLimit({ arrive: 60 }, 40)).toBeUndefined();
    expect(cleanLimit('soon', 90)).toBeUndefined();
  });
  it('lets arriving late win over leaving early', () => {
    expect(cleanLimit({ arrive: 30, leave: 60 }, 90)).toEqual({ arrive: 30 });
  });
  it('cleans a whole map and drops what does not apply', () => {
    expect(cleanLimits({ a: { arrive: 30 }, b: { max: 1 }, c: null }, 90)).toEqual({ a: { arrive: 30 } });
    expect(cleanLimits([], 90)).toEqual({});
  });
  it('knows the cap, the sides and the window', () => {
    expect(limitCap({ arrive: 30 }, 90)).toBe(60);
    expect(limitCap({ arrive: 30, max: 40 }, 90)).toBe(40);
    expect(limitCap({ leave: 20 }, 90)).toBe(20);
    expect(limitSides({ arrive: 30 })).toEqual(['end']);
    expect(limitSides({ leave: 30 })).toEqual(['start']);
    expect(limitSides({ max: 30 })).toEqual(['start', 'end']);
    expect(limitWindow({ arrive: 30 }, 90)).toEqual([30, 90]);
    expect(limitWindow({ leave: 30, max: 10 }, 90)).toEqual([0, 30]);
    expect(limitWindow(undefined, 90)).toEqual([0, 90]);
  });
});

describe('limitedSplits', () => {
  it('lets one who leaves at half-time and one who arrives then share a place', () => {
    const [best] = limitedSplits(13, 10, [{ cap: 45, sides: ['start'] }, { cap: 45, sides: ['end'] }], { maxGroupSize: 6, matchMinutes: 90 });
    expect(best.minutes).toEqual([45, 45]);
    expect(best.groups).toEqual([{ size: 2, segments: [45, 45], start: 0, end: 1 }]);
  });
  it('pairs a limited player with a substitute who plays the rest', () => {
    // 13 free outfield players and one who may play 30': fairest is a pair (30' + 60') and three groups of 4
    const [best] = limitedSplits(13, 10, [{ cap: 30, sides: ['start', 'end'] }], { maxGroupSize: 6, matchMinutes: 90 });
    expect(best.groups[0].size).toBe(2);
    expect(best.rest?.groupSizes).toEqual([4, 4, 4]);
  });
  it('gives a limited player no more than a fair share', () => {
    // 16 players on 10 places: 56 minutes each; arriving at 10' still means coming on later
    const [best] = limitedSplits(15, 10, [{ cap: 80, sides: ['end'] }], { maxGroupSize: 6, matchMinutes: 90 });
    expect(best.minutes[0]).toBe(56);
  });
  it('is empty without substitutes', () => {
    expect(limitedSplits(9, 10, [{ cap: 60, sides: ['end'] }], { maxGroupSize: 6, matchMinutes: 90 })).toEqual([]);
  });
});

describe('plans with limits', () => {
  const cases: { label: string; outfield: number; formation: string; M: number; limits: Record<string, PlayerLimit> }[] = [
    { label: 'arrives at half-time', outfield: 15, formation: '433', M: 90, limits: { p03: { arrive: 45 } } },
    { label: 'arrives early', outfield: 15, formation: '433', M: 90, limits: { p03: { arrive: 10 } } },
    { label: 'leaves at 60', outfield: 14, formation: '442', M: 90, limits: { p05: { leave: 60 } } },
    { label: 'at most 30', outfield: 13, formation: '433', M: 90, limits: { p07: { max: 30 } } },
    { label: 'three limits', outfield: 15, formation: '433', M: 90, limits: { p01: { arrive: 30 }, p02: { leave: 60 }, p03: { max: 20 } } },
    { label: 'leaves and arrives at half-time', outfield: 15, formation: '433', M: 90, limits: { p01: { leave: 45 }, p02: { arrive: 45 } } },
    { label: '8 v 8 in quarters', outfield: 11, formation: '8-331', M: 60, limits: { p00: { arrive: 15 }, p04: { max: 25, leave: 40 } } },
    { label: '5 v 5 with a big squad', outfield: 9, formation: '5-121', M: 40, limits: { p02: { arrive: 20 } } },
  ];
  for (const { label, outfield, formation: id, M, limits } of cases) {
    it(`keeps to the limits: ${label}`, () => {
      const formation = id.includes('-') ? matchFormation(id) : getFormation(id);
      const players = randomSquad(outfield, outfield * 7 + M);
      const plan = generatePlan({ formation, players, matchMinutes: M, limits });
      expect(plan.limitsIgnored).toBeFalsy();
      expect(plan.limits).toEqual(limits);
      const places = formation.slots.length - 1;
      const fair = (places * M) / outfield;
      for (const [playerId, limit] of Object.entries(limits)) {
        const [from, to] = limitWindow(limit, M);
        const parts = stretches(plan, playerId);
        // one stretch, inside the window, never longer than allowed or a fair share
        expect(parts).toHaveLength(1);
        expect(parts[0][0]).toBeGreaterThanOrEqual(from);
        expect(parts[0][1]).toBeLessThanOrEqual(to);
        expect(parts[0][0] === 0 || parts[0][1] === M).toBe(true);
        expect(plan.minutes[playerId]).toBeLessThanOrEqual(Math.min(limitCap(limit, M), Math.ceil(fair)));
      }
      // every place is filled all match, and everyone plays
      const outfieldMinutes = players.filter((p) => p.id !== 'gk').reduce((a, p) => a + plan.minutes[p.id], 0);
      expect(outfieldMinutes).toBe(places * M);
      for (const p of players) expect(plan.minutes[p.id]).toBeGreaterThan(0);
    });
  }

  it('shares the rest fairly', () => {
    const players = randomSquad(15, 3);
    const plan = generatePlan({ formation: getFormation('433'), players, limits: { p03: { arrive: 45 } } });
    const free = players.filter((p) => p.id !== 'gk' && p.id !== 'p03').map((p) => plan.minutes[p.id]);
    expect(Math.max(...free) - Math.min(...free)).toBeLessThanOrEqual(10);
  });

  it('ignores limits without substitutes', () => {
    const plan = generatePlan({ formation: getFormation('433'), players: randomSquad(10, 1), limits: { p03: { arrive: 45 } } });
    expect(plan.limitsIgnored).toBe(true);
    expect(plan.limits).toBeUndefined();
    expect(plan.minutes.p03).toBe(90);
  });

  it('drops the pin, start and bench choices that clash with a limit', () => {
    const players = randomSquad(14, 5);
    const formation = getFormation('433');
    const slot = formation.slots.find((s) => s.role !== 'GK')!.id;
    const plan = generatePlan({
      formation,
      players,
      pinned: { [slot]: 'p01' },
      startIds: ['p01'],
      benchIds: ['p02'],
      limits: { p01: { arrive: 30 }, p02: { leave: 50 } },
    });
    expect(plan.startingBench).toContain('p01');
    expect(plan.starting[slot]).not.toBe('p01');
    expect(Object.values(plan.starting)).toContain('p02');
  });

  it('starts whoever must start, and plays a limited starter first', () => {
    const players = randomSquad(14, 9);
    const plan = generatePlan({ formation: getFormation('433'), players, startIds: ['p00', 'p01', 'p02', 'p03', 'p04'], limits: { p04: { max: 30 } } });
    for (const id of ['p00', 'p01', 'p02', 'p03', 'p04']) expect(Object.values(plan.starting)).toContain(id);
    expect(stretches(plan, 'p04')).toEqual([[0, 30]]);
  });

  it('records limited players and leaves them out of minutes owed', () => {
    const players = randomSquad(15, 11);
    const plan = generatePlan({ formation: getFormation('433'), players, limits: { p03: { arrive: 45 } } });
    const minutes = playedMinutes(plan);
    // not there before 45': no bench time then, and not on the bench at kick-off
    expect(minutes.p03).toEqual({ played: plan.minutes.p03, bench: 45 - plan.minutes.p03, benchStart: false, limited: true });
    const totals = seasonTotals([{ id: 'm1', date: '2026-09-01', matchMinutes: 90, players: minutes }]);
    expect(totals.p03.owed).toBe(0);
    // the others share the minutes everyone but the keeper and p03 played
    const others = Object.entries(minutes).filter(([id]) => id !== 'gk' && id !== 'p03');
    expect(others.reduce((a, [id]) => a + totals[id].owed, 0)).toBeCloseTo(0, 6);
  });
});
