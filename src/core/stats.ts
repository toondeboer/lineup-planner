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
  'involvement',
] as const;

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
    case 'involvement':
      return t.matches > 0 ? (t.goals + t.assists) / t.matches : 0;
  }
}

/** A column's value as shown: whole numbers, a sign for minutes owed, one decimal for per-match ratios. */
export function formatStat(key: StatKey, value: number): string {
  if (key === 'involvement') return value.toFixed(1);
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
