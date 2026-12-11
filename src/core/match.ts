import type { PlayerLimit } from './limits';
import type { Player, Rating, Role } from './types';

/** The setup of the upcoming match. Shared between the app and the team server. */
export interface MatchState {
  /** Ids of squad members who are available for this match. */
  availableIds: string[];
  /** Guests for this match only (saved guests live in the squad). */
  guests: Player[];
  formationId: string;
  /** Explicit goalkeepers; empty means choose automatically. */
  goalkeeperIds: string[];
  /** Manual starting-lineup overrides: slot id -> player id. */
  pinned: Record<string, string>;
  /** Bumped by "Recalculate" to get a different but equally good plan; 0 means the default plan. */
  seed: number;
  /** Only like-for-like swaps: nobody changes position at a substitution. */
  strictSwaps: boolean;
  /**
   * @deprecated Ignored: rotation groups always give the most equal playing time. Kept so teams shared
   * with older versions of the app (which still send it) keep syncing.
   */
  rotation: 'lines' | 'equal';
  /** Ratings for this match only, on top of the player's own: player id -> role -> rating. */
  tempRatings: Record<string, Partial<Record<Role, Rating>>>;
  /**
   * Players the coach chose to play the whole match, when the squad size leaves room for that. Empty
   * means the planner chooses. Older saves and teams may lack it.
   */
  fullTimeIds: string[];
  /**
   * The first day of the season (YYYY-MM-DD): played matches before it don't count for season fairness.
   * Empty: every played match counts. Older saves and teams may lack it.
   */
  seasonStart: string;
  /** Players the coach moved to the bench at kick-off. Older saves and teams may lack it. */
  benchIds: string[];
  /** 2 halves or 4 quarters. Older saves and teams may lack it (then 2). */
  periods: number;
  /** Minutes per half or quarter. Older saves and teams may lack it (then 45). */
  periodMinutes: number;
  /**
   * Players who arrive late, leave early or play at most so long, by id (see `PlayerLimit`). Only for this
   * match. Older saves and teams may lack it.
   */
  limits: Record<string, PlayerLimit>;
  /** Players who must not be on the bench at kick-off. Only for this match. Older saves and teams may lack it. */
  startIds: string[];
}

/** A match is played in halves or in quarters. */
export const PERIOD_COUNTS = [2, 4] as const;

/** Shortest half or quarter, and the longest match, in minutes. */
export const PERIOD_LIMITS = { minMinutes: 5, maxMatchMinutes: 120 } as const;

/** Whether this is a match format the app plans for. */
export function validFormat(periods: unknown, periodMinutes: unknown): boolean {
  return (
    PERIOD_COUNTS.includes(periods as 2 | 4) &&
    typeof periodMinutes === 'number' &&
    Number.isInteger(periodMinutes) &&
    periodMinutes >= PERIOD_LIMITS.minMinutes &&
    (periods as number) * periodMinutes <= PERIOD_LIMITS.maxMatchMinutes
  );
}

/** Halves or quarters and their length; 2 × 45 for older saves and teams without a format. */
export function matchFormat(match: Partial<Pick<MatchState, 'periods' | 'periodMinutes'>>): { periods: number; periodMinutes: number } {
  return validFormat(match.periods, match.periodMinutes)
    ? { periods: match.periods!, periodMinutes: match.periodMinutes! }
    : { periods: emptyMatch.periods, periodMinutes: emptyMatch.periodMinutes };
}

/** The whole match, in minutes. */
export function matchLength(match: Partial<Pick<MatchState, 'periods' | 'periodMinutes'>>): number {
  const { periods, periodMinutes } = matchFormat(match);
  return periods * periodMinutes;
}

export const emptyMatch: MatchState = {
  availableIds: [],
  guests: [],
  formationId: '433',
  goalkeeperIds: [],
  pinned: {},
  seed: 0,
  strictSwaps: false,
  rotation: 'equal',
  tempRatings: {},
  fullTimeIds: [],
  seasonStart: '',
  benchIds: [],
  periods: 2,
  periodMinutes: 45,
  limits: {},
  startIds: [],
};

/** Removes a player from the match (availability, guests, keeper choice, pins, temporary ratings and limits). */
export function withoutPlayer(match: MatchState, id: string): MatchState {
  return {
    ...match,
    availableIds: match.availableIds.filter((p) => p !== id),
    guests: match.guests.filter((p) => p.id !== id),
    goalkeeperIds: match.goalkeeperIds.filter((p) => p !== id),
    pinned: Object.fromEntries(Object.entries(match.pinned).filter(([, p]) => p !== id)),
    tempRatings: Object.fromEntries(Object.entries(match.tempRatings ?? {}).filter(([p]) => p !== id)),
    fullTimeIds: (match.fullTimeIds ?? []).filter((p) => p !== id),
    benchIds: (match.benchIds ?? []).filter((p) => p !== id),
    limits: Object.fromEntries(Object.entries(match.limits ?? {}).filter(([p]) => p !== id)),
    startIds: (match.startIds ?? []).filter((p) => p !== id),
  };
}

/** The player with this match's temporary ratings applied. */
export function withTempRatings(player: Player, match: Pick<MatchState, 'tempRatings'>): Player {
  const temp = match.tempRatings?.[player.id];
  return temp ? { ...player, ratings: { ...player.ratings, ...temp } } : player;
}
