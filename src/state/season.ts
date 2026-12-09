import { useMemo } from 'react';
import { seasonTotals, type SeasonTotals } from '../core';
import { useStore } from './store';

/** Each player's season so far (from the season start), by player id. */
export function useSeasonTotals(): Record<string, SeasonTotals> {
  const played = useStore((s) => s.played);
  const since = useStore((s) => s.match.seasonStart ?? '');
  return useMemo(() => seasonTotals(played, since), [played, since]);
}
