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
};

/** Removes a player from the match (availability, guests, keeper choice, pins and temporary ratings). */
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
  };
}

/** The player with this match's temporary ratings applied. */
export function withTempRatings(player: Player, match: Pick<MatchState, 'tempRatings'>): Player {
  const temp = match.tempRatings?.[player.id];
  return temp ? { ...player, ratings: { ...player.ratings, ...temp } } : player;
}
