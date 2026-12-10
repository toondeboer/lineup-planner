import { useMemo } from 'react';
import { seasonTotals, type SeasonTotals } from '../core';
import { useStore } from './store';

/** Each player's season so far (from the season start), by player id. */
export function useSeasonTotals(): Record<string, SeasonTotals> {
  const played = useStore((s) => s.played);
  const since = useStore((s) => s.match.seasonStart ?? '');
  return useMemo(() => seasonTotals(played, since), [played, since]);
}

/**
 * Whether this device may delete history, change the season and manage the team: always on its own,
 * in a shared team only as admin (unknown counts as yes; the server has the last word).
 */
export function useCanManage(): boolean {
  return useStore((s) => !s.team || s.team.admin !== false);
}
