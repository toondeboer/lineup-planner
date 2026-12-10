import type { SeasonTotals } from './season';

/** The columns of the season table, in the order shown. */
export const STAT_KEYS = [
  'matches',
  'played',
  'bench',
  'owed',
  'share',
  'perMatch',
  'benchStarts',
  'keeper',
  'goals',
  'assists',
  'goalsPerMatch',
  'assistsPerMatch',
  'involvement',
  'goalsPerFull',
  'assistsPerFull',
  'involvementPerFull',
] as const;

/**
 * Per full match on the pitch: what a player adds in a whole match's worth of their minutes (per 90 minutes
 * in 2 × 45, per 60 in 2 × 30), so it works for every match length.
 */
const perFull = (n: number, t: SeasonTotals) => (t.fullMatches > 0 ? n / t.fullMatches : 0);
const perMatch = (n: number, t: SeasonTotals) => (t.matches > 0 ? n / t.matches : 0);

export type StatKey = (typeof STAT_KEYS)[number];

/** A column's value for a player; ratios are 0 for a player without matches. */
export function statValue(key: StatKey, t: SeasonTotals): number {
  switch (key) {
    case 'matches':
      return t.matches;
    case 'played':
      return t.played;
    case 'bench':
      return t.bench;
    case 'share':
      return t.played + t.bench > 0 ? (100 * t.played) / (t.played + t.bench) : 0;
    case 'perMatch':
      return t.matches > 0 ? t.played / t.matches : 0;
    case 'owed':
      return t.owed;
    case 'benchStarts':
      return t.benchStarts;
    case 'keeper':
      return t.keeperMinutes;
    case 'goals':
      return t.goals;
    case 'assists':
      return t.assists;
    case 'goalsPerMatch':
      return perMatch(t.goals, t);
    case 'assistsPerMatch':
      return perMatch(t.assists, t);
    case 'involvement':
      return perMatch(t.goals + t.assists, t);
    case 'goalsPerFull':
      return perFull(t.goals, t);
    case 'assistsPerFull':
      return perFull(t.assists, t);
    case 'involvementPerFull':
      return perFull(t.goals + t.assists, t);
  }
}

/** Columns with fractions: goals and assists per match or per full match. */
const RATIOS: readonly StatKey[] = ['goalsPerMatch', 'assistsPerMatch', 'involvement', 'goalsPerFull', 'assistsPerFull', 'involvementPerFull'];

/** A column's value as shown: whole numbers, a sign for minutes owed, two decimals for goal ratios. */
export function formatStat(key: StatKey, value: number): string {
  if (RATIOS.includes(key)) return value.toFixed(2);
  const n = Math.round(value);
  if (key === 'owed') return n > 0 ? `+${n}` : String(n);
  return String(n);
}

export type StatSort = { key: StatKey | 'name'; descending: boolean };

/** Sorts rows by a column; ties go by name, so the order never jumps around. */
export function sortStats<T extends { name: string; totals: SeasonTotals }>(rows: T[], sort: StatSort, locale?: string): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, locale);
  return [...rows].sort((a, b) => {
    if (sort.key === 'name') return sort.descending ? byName(b, a) : byName(a, b);
    const d = statValue(sort.key, a.totals) - statValue(sort.key, b.totals);
    return (sort.descending ? -d : d) || byName(a, b);
  });
}
