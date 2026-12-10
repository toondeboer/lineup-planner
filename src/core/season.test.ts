import { describe, expect, it } from 'vitest';
import { getFormation } from './formations';
import { generatePlan } from './generate';
import type { Plan } from './plan';
import { addDays, playedMinutes, seasonInput, seasonRecord, seasonTotals, withPlayed, type PlayedMatch } from './season';
import { formatStat, sortStats, statValue } from './stats';
import { ROLES, type Player, type Rating, type Role } from './types';

const formation = getFormation('433');

/** A goalkeeper and 13 outfield players: three groups of 4 and one full-match player. */
function squad(seed: number | 'equal'): Player[] {
  let a = seed === 'equal' ? 1 : seed;
  const rand = () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 2 ** 32;
  };
  const players: Player[] = [{ id: 'gk', name: 'gk', ratings: { GK: 3 } }];
  for (let i = 0; i < 13; i++) {
    const ratings: Partial<Record<Role, Rating>> = {};
    for (const role of ROLES) if (role !== 'GK') ratings[role] = seed === 'equal' ? 2 : (Math.floor(rand() * 4) as Rating);
    players.push({ id: `p${i}`, name: `p${i}`, ratings });
  }
  return players;
}

const sum = (m: Record<string, { played: number }>) => Object.values(m).reduce((a, x) => a + x.played, 0);
const shifts = (plan: Plan) => plan.substitutions.reduce((a, s) => a + s.moves.length + (s.onSlotId !== s.slotId ? 1 : 0), 0);
const fullTimer = (plan: Plan) => plan.groups.find((g) => g.memberIds.length === 1)?.memberIds[0];

describe('playedMinutes', () => {
  const plan = generatePlan({ formation, players: squad(1) });

  it('follows the plan when nothing changed', () => {
    const m = playedMinutes(plan);
    expect(Object.keys(m)).toHaveLength(14);
    expect(sum(m)).toBe(11 * 90);
    expect(m.gk.keeper).toBe(true);
    expect(m.p0.keeper).toBeUndefined();
    for (const [id, x] of Object.entries(m)) {
      expect(x.played).toBe(plan.minutes[id]);
      expect(x.played + x.bench).toBe(90);
      expect(x.benchStart).toBe(plan.startingBench.includes(id));
    }
  });

  it('moves minutes when a substitution came later, earlier or never', () => {
    const index = plan.substitutions.findIndex((s) => s.minute === 22);
    const { offId, onId } = plan.substitutions[index];
    const base = playedMinutes(plan);
    const later = playedMinutes(plan, [{ type: 'sub', index, minute: 30 }]);
    expect(later[offId].played).toBe(base[offId].played + 8);
    expect(later[onId].played).toBe(base[onId].played - 8);
    const earlier = playedMinutes(plan, [{ type: 'sub', index, minute: 15 }]);
    expect(earlier[offId].played).toBe(base[offId].played - 7);
    expect(earlier[onId].played).toBe(base[onId].played + 7);
    const never = playedMinutes(plan, [{ type: 'sub', index, minute: null }]);
    expect(never[offId].played).toBeGreaterThan(base[offId].played);
    expect(never[onId].played).toBe(base[onId].played - (never[offId].played - base[offId].played));
    expect(sum(never)).toBe(11 * 90);
  });

  it('stops counting a player who left injured, and counts their replacement', () => {
    const starter = plan.starting[Object.keys(plan.starting).find((slot) => plan.starting[slot] !== 'gk')!];
    const benchPlayer = plan.startingBench[0];
    const base = playedMinutes(plan);
    const m = playedMinutes(plan, [{ type: 'left', playerId: starter, minute: 10, replacedBy: benchPlayer }]);
    expect(m[starter].played).toBe(10);
    // on the pitch until then, and not counted after: no bench minutes
    expect(m[starter].bench).toBe(0);
    expect(m[benchPlayer].played).toBeGreaterThan(base[benchPlayer].played);
    const red = playedMinutes(plan, [{ type: 'left', playerId: starter, minute: 60, replacedBy: null }]);
    expect(sum(red)).toBeLessThan(11 * 90);
  });

  it('leaves out a player who did not come, and gives their minutes to the replacement', () => {
    const missing = fullTimer(plan)!;
    const benchPlayer = plan.startingBench.find((id) => id !== 'gk')!;
    const m = playedMinutes(plan, [{ type: 'absent', playerId: missing, replacedBy: benchPlayer }]);
    expect(m[missing]).toBeUndefined();
    expect(m[benchPlayer].played).toBe(90);
    expect(m[benchPlayer].benchStart).toBe(false);
  });

  it('lets the coach correct a player', () => {
    expect(withPlayed({ played: 60, bench: 30, benchStart: false }, 75)).toEqual({ played: 75, bench: 15, benchStart: false });
    expect(withPlayed({ played: 60, bench: 30, benchStart: false }, 120)).toEqual({ played: 90, bench: 0, benchStart: false });
    expect(withPlayed({ played: 60, bench: 30, benchStart: false }, -5)).toEqual({ played: 0, bench: 90, benchStart: false });
  });
});

describe('seasonTotals', () => {
  const match = (date: string, players: PlayedMatch['players']): PlayedMatch => ({ id: date, date, matchMinutes: 90, players });

  it('gives everyone a fair share of the minutes they were there', () => {
    // 14 there: 11 × 90 = 990 minutes over 14 × 90 available, a fair share of 70.7 each
    const players: PlayedMatch['players'] = { gk: { played: 90, bench: 0, benchStart: false }, full: { played: 90, bench: 0, benchStart: false } };
    for (let i = 0; i < 12; i++) players[`p${i}`] = { played: 67.5, bench: 22.5, benchStart: i % 4 === 0 };
    const t = seasonTotals([match('2026-12-06', players)]);
    expect(t.full.owed).toBeCloseTo(990 / 14 - 90);
    expect(t.p0.owed).toBeCloseTo(990 / 14 - 67.5);
    expect(t.p0.benchStarts).toBe(1);
    expect(t.p1.benchStarts).toBe(0);
    expect(Object.values(t).reduce((a, x) => a + x.owed, 0)).toBeCloseTo(0);
  });

  it('adds up matches, counts only those since the season start, and is fair to late arrivals', () => {
    const history = [
      match('2026-08-30', { a: { played: 0, bench: 90, benchStart: true }, b: { played: 90, bench: 0, benchStart: false } }),
      match('2026-09-06', { a: { played: 45, bench: 45, benchStart: true }, b: { played: 90, bench: 0, benchStart: false } }),
      // c only there for the second half: a smaller fair share
      match('2026-09-13', { a: { played: 90, bench: 0, benchStart: false }, b: { played: 45, bench: 45, benchStart: true }, c: { played: 0, bench: 45, benchStart: false } }),
    ];
    const all = seasonTotals(history);
    expect(all.a).toMatchObject({ matches: 3, played: 135, bench: 135, benchStarts: 2 });
    expect(all.a.owed).toBeGreaterThan(0);
    expect(all.b.owed).toBeLessThan(0);
    expect(all.c.owed).toBeCloseTo((45 * 135) / 225);
    expect(seasonTotals(history, '2026-09-06').a.matches).toBe(2);
    expect(seasonInput({})).toBeUndefined();
  });

  it('leaves goalkeepers out of minutes owed and bench starts', () => {
    const players: PlayedMatch['players'] = {
      gk: { played: 45, bench: 45, benchStart: false, keeper: true },
      gk2: { played: 45, bench: 45, benchStart: true, keeper: true },
      a: { played: 90, bench: 0, benchStart: false },
      b: { played: 45, bench: 45, benchStart: true },
    };
    const t = seasonTotals([match('2026-09-06', players)]);
    expect(t.gk).toMatchObject({ owed: 0, keeperMinutes: 45, benchStarts: 0 });
    expect(t.gk2).toMatchObject({ owed: 0, keeperMinutes: 45, benchStarts: 0, bench: 45 });
    // outfield: 135 minutes over 180 available, 67.5 each
    expect(t.a.owed).toBeCloseTo(-22.5);
    expect(t.b.owed).toBeCloseTo(22.5);
    expect(t.b.benchStarts).toBe(1);
  });

  it('counts goals, assists and results', () => {
    const players: PlayedMatch['players'] = { a: { played: 90, bench: 0, benchStart: false }, b: { played: 90, bench: 0, benchStart: false } };
    const history: PlayedMatch[] = [
      {
        ...match('2026-09-06', players),
        score: { for: 3, against: 1 },
        goals: [
          { scorerId: 'a', assistId: 'b' },
          { scorerId: 'a', assistId: null },
          { scorerId: null, assistId: null, ownGoal: true },
        ],
      },
      { ...match('2026-09-13', players), score: { for: 0, against: 0 } },
      { ...match('2026-09-20', players), score: { for: 1, against: 2 }, goals: [{ scorerId: 'b', assistId: 'a' }] },
      match('2026-09-27', players),
    ];
    const t = seasonTotals(history);
    expect(t.a).toMatchObject({ goals: 2, assists: 1 });
    expect(t.b).toMatchObject({ goals: 1, assists: 1 });
    expect(seasonRecord(history)).toEqual({ played: 3, won: 1, drawn: 1, lost: 1, goalsFor: 4, goalsAgainst: 3 });
    expect(seasonRecord(history, '2026-09-10').played).toBe(2);
    // a: 2 goals and 1 assist in 4 matches of 90 minutes
    expect(statValue('goalsPerMatch', t.a)).toBe(0.5);
    expect(statValue('assistsPerMatch', t.a)).toBe(0.25);
    expect(statValue('involvement', t.a)).toBe(0.75);
    expect(statValue('goalsPerFull', t.a)).toBe(0.5);
    expect(statValue('involvementPerFull', t.a)).toBe(0.75);
    expect(formatStat('goalsPerFull', statValue('goalsPerFull', t.b))).toBe('0.25');
    expect(statValue('goalsPerFull', { ...t.a, fullMatches: 0 })).toBe(0);
    // per full match also works for shorter matches: 1 goal in 30 of 60 minutes is 2 per full match
    const short = seasonTotals([{ id: 's', date: '2026-10-01', matchMinutes: 60, players: { a: { played: 30, bench: 30, benchStart: true } }, goals: [{ scorerId: 'a', assistId: null }] }]);
    expect(statValue('goalsPerFull', short.a)).toBe(2);
  });

  it('sorts the table by any column, ties by name', () => {
    const t = seasonTotals([
      match('2026-09-06', {
        cas: { played: 90, bench: 0, benchStart: false },
        bo: { played: 45, bench: 45, benchStart: true },
        anna: { played: 45, bench: 45, benchStart: true },
      }),
    ]);
    const rows = Object.entries(t).map(([id, totals]) => ({ id, name: id, totals }));
    expect(sortStats(rows, { key: 'played', descending: true }).map((r) => r.id)).toEqual(['cas', 'anna', 'bo']);
    expect(sortStats(rows, { key: 'owed', descending: true }).map((r) => r.id)).toEqual(['anna', 'bo', 'cas']);
    expect(sortStats(rows, { key: 'name', descending: true }).map((r) => r.id)).toEqual(['cas', 'bo', 'anna']);
    expect(statValue('share', t.bo)).toBe(50);
    expect(formatStat('owed', statValue('owed', t.bo))).toBe('+15');
    expect(formatStat('involvement', 0)).toBe('0.00');
  });

  it('moves dates by days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('season fairness in the planner', () => {
  it('gives the whole-match place to whoever is owed most, when that is as good', () => {
    const players = squad('equal');
    for (const favourite of ['p3', 'p9', 'p12']) {
      const plan = generatePlan({ formation, players, season: { owed: { [favourite]: 40, p0: -20 }, benchStarts: {} } });
      expect(fullTimer(plan)).toBe(favourite);
    }
  });

  it('starts those who were on the bench at kick-off least often on the bench', () => {
    const players = squad('equal');
    const often = ['p0', 'p1', 'p2', 'p4', 'p5'];
    const plan = generatePlan({ formation, players, season: { owed: {}, benchStarts: Object.fromEntries(often.map((id) => [id, 5])) } });
    expect(plan.startingBench.filter((id) => often.includes(id))).toEqual([]);
  });

  it('never makes the plan worse on the pitch', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const players = squad(seed);
      const auto = generatePlan({ formation, players });
      const owed = Object.fromEntries(players.map((p, i) => [p.id, ((i * 37 + seed * 11) % 61) - 30]));
      const benchStarts = Object.fromEntries(players.map((p, i) => [p.id, (i * 7 + seed) % 5]));
      const plan = generatePlan({ formation, players, season: { owed, benchStarts } });
      expect(plan.fit).toEqual(auto.fit);
      expect(shifts(plan)).toBe(shifts(auto));
      expect(plan.optimal).toBe(true);
      // the most owed of the players who could play the whole match does
      const options = auto.fullTimeOptions;
      const best = Math.max(...options.map((id) => Math.round(owed[id])));
      expect(Math.round(owed[fullTimer(plan)!])).toBeGreaterThanOrEqual(best);
    }
  });

  it('starts a player the coach moved to the bench on the bench, keeping the rest as good as possible', () => {
    for (const seed of [1, 2, 3]) {
      const players = squad(seed);
      const auto = generatePlan({ formation, players });
      const starter = Object.values(auto.starting).find((id) => id !== 'gk')!;
      const plan = generatePlan({ formation, players, benchIds: [starter] });
      expect(plan.startingBench).toContain(starter);
      expect(plan.optimal).toBe(true);
    }
  });

  it("follows the coach's whole-match choice over the season", () => {
    const players = squad('equal');
    const plan = generatePlan({ formation, players, fullTimeIds: ['p7'], season: { owed: { p3: 50 }, benchStarts: {} } });
    expect(fullTimer(plan)).toBe('p7');
  });
});
