import type { Plan } from './plan';

/** Why a player plays one of the longer shares. */
export type LongerReason =
  /** The coach chose them to play the whole match. */
  | { type: 'chosen' }
  /** Every equally good plan gives them a long share: the lineup needs them in their position. */
  | { type: 'position' }
  /** The plans are equally good either way, and they are owed the most minutes this season. */
  | { type: 'season'; owed: number }
  /** The plans are equally good either way. */
  | { type: 'either' };

export interface MinutesExplanation {
  /** Outfield players, limited ones included. */
  outfield: number;
  places: number;
  /** The shares of the players without a limit, longest first: minutes from..to (rounding) and how many. */
  shares: { from: number; to: number; count: number }[];
  /** Players in a share longer than the shortest, longest first. */
  longer: { id: string; minutes: number; reason: LongerReason }[];
  /** Players in the shortest share (when there are longer ones). */
  shortest: { id: string; minutes: number }[];
  /** Players with a limit and their minutes. */
  limited: { id: string; minutes: number }[];
}

/** Minutes this close count as the same share: substitution minutes are rounded down (67 and 68 in a group of 4). */
const SAME_SHARE = 2;

/**
 * Why some outfield players play longer than others, or null when everyone plays about as long. The shares
 * come from the squad not dividing evenly over the places; who gets a longer share is the coach's choice,
 * the lineup (every equally good plan gives them that), the season (owed most), or nothing in particular.
 */
export function explainMinutes(
  plan: Plan,
  context: { places: number; fullTimeIds?: string[]; owed?: Record<string, number> },
): MinutesExplanation | null {
  const keepers = new Set(plan.goalkeepers.map((g) => g.playerId));
  const outfield = Object.keys(plan.minutes).filter((id) => !keepers.has(id));
  const limited = outfield.filter((id) => plan.limits?.[id]).map((id) => ({ id, minutes: plan.minutes[id] }));
  const free = outfield.filter((id) => !plan.limits?.[id]).sort((a, b) => plan.minutes[b] - plan.minutes[a] || (a < b ? -1 : 1));

  const shares: MinutesExplanation['shares'] = [];
  for (const id of free) {
    const m = plan.minutes[id];
    const share = shares[shares.length - 1];
    if (share && share.to - m <= SAME_SHARE) {
      share.from = m;
      share.count++;
    } else {
      shares.push({ from: m, to: m, count: 1 });
    }
  }
  if (shares.length <= 1 && limited.length === 0) return null;

  const shortest = shares[shares.length - 1];
  const longer: MinutesExplanation['longer'] = [];
  for (const id of free) {
    const minutes = plan.minutes[id];
    if (!shortest || minutes <= shortest.to) continue;
    const owed = Math.round(context.owed?.[id] ?? 0);
    const reason: LongerReason =
      minutes === plan.matchMinutes && (context.fullTimeIds ?? []).includes(id)
        ? { type: 'chosen' }
        : plan.shortOptions && !plan.shortOptions.includes(id)
          ? { type: 'position' }
          : owed > 0
            ? { type: 'season', owed }
            : { type: 'either' };
    longer.push({ id, minutes, reason });
  }
  const shortestPlayers = longer.length === 0 ? [] : free.filter((id) => plan.minutes[id] <= shortest.to).map((id) => ({ id, minutes: plan.minutes[id] }));
  return { outfield: outfield.length, places: context.places, shares, longer, shortest: shortestPlayers, limited };
}
