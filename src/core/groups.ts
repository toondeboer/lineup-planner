/** Outfield places on the pitch in 11-a-side: 11 players minus the goalkeeper. The default for `slots`. */
export const OUTFIELD_SLOTS = 10;

export const DEFAULT_MAX_GROUP_SIZE = 6;

/**
 * Group sizes never used. A group of 5 swaps at 18', 36', 54' and 72' in a 90-minute match; coaches
 * want their substitutions at 22', 45' and 67' (groups of 4), with someone playing the whole match
 * instead. With 13 outfield players that gives 3 groups of 4 and one full-match player rather than
 * 5 + 4 + 4. This holds for every team size and match length (the coach's choice, 2026-12-06).
 */
export const AVOIDED_GROUP_SIZES: readonly number[] = [5];

/**
 * Shortest part of the match in a rolling group (one where several members rest at once): a substitution
 * in such a group at most every 5 minutes.
 */
export const MIN_ROLLING_SEGMENT = 5;

export interface GroupSizing {
  /**
   * Rotation group sizes, largest first. A group of size g has g - 1 players
   * on the pitch and 1 on the bench at any time, so each member plays (g - 1) / g.
   */
  groupSizes: number[];
  /**
   * Places each group covers, by group. Missing (or a group's g - 1): one member rests at a time. Fewer
   * places: a rolling group, where g - p members rest at a time and each plays p / g. Only for squads with
   * more than twice as many outfield players as places.
   */
  groupPlaces?: number[];
  /** Players who stay on the pitch for the whole match. */
  fullTime: number;
  /** Share of the match each player plays, by group size (full-time players play 1). */
  spread: number;
}

export interface GroupSizingOptions {
  /** Largest allowed group, i.e. the smallest playing share is (g - 1) / g. Defaults to 6. */
  maxGroupSize?: number;
  /** Outfield places on the pitch (the team size minus the goalkeeper). Defaults to 10 (11-a-side). */
  slots?: number;
  /** The match length, for the shortest part of a rolling group. Defaults to 90. */
  matchMinutes?: number;
}

/** Places the group at `index` covers: its size minus one unless it is a rolling group. */
export function placesOf(sizing: GroupSizing, index: number): number {
  return sizing.groupPlaces?.[index] ?? sizing.groupSizes[index] - 1;
}

/** Most outfield players a team with `slots` places can rotate in a match of `matchMinutes`. */
export function maxOutfieldPlayers(slots: number, matchMinutes: number): number {
  return slots * Math.max(2, Math.floor(matchMinutes / MIN_ROLLING_SEGMENT));
}

/**
 * Splits the outfield squad into rotation groups.
 *
 * With N outfield players and S outfield slots (10 in 11-a-side) there are N - S bench places, so there
 * are exactly N - S groups (each group always keeps one player on the bench). Each group covers p of the S slots and has
 * p + 1 members. Any slots not covered by a group are filled by full-time players.
 *
 * Groups of `AVOIDED_GROUP_SIZES` are never used. Among all valid splits we pick the fairest one: smallest gap between the most and least
 * playing time, then the fewest full-time players, then the fewest different group sizes,
 * then the smallest groups (which swap most often and are easiest to follow).
 */
export function planGroupSizes(outfieldPlayers: number, options: GroupSizingOptions = {}): GroupSizing {
  return candidateSizings(outfieldPlayers, options)[0];
}

/** How much a player's share of the match may differ from the ideal S / N before it costs anything extra. */
const FAIRNESS_PER_MINUTE = 6;

/** Cost of an uneven split of playing time, in the same units as the rating penalties. */
export function fairnessCost(sizing: GroupSizing, matchMinutes: number): number {
  const players = sizing.groupSizes.reduce((a, b) => a + b, 0) + sizing.fullTime;
  const places = sizing.groupSizes.reduce((a, _, i) => a + placesOf(sizing, i), 0) + sizing.fullTime;
  const ideal = places / players;
  let deviation = 0;
  sizing.groupSizes.forEach((g, i) => (deviation += g * Math.abs(placesOf(sizing, i) / g - ideal)));
  deviation += sizing.fullTime * Math.abs(1 - ideal);
  return FAIRNESS_PER_MINUTE * matchMinutes * deviation;
}

/**
 * Every valid way to split the squad into rotation groups, fairest first (see `planGroupSizes`
 * for the ordering). The planner can try several of these when a fair split would force someone
 * to play out of position.
 */
export function candidateSizings(outfieldPlayers: number, options: GroupSizingOptions = {}): GroupSizing[] {
  const maxGroupSize = options.maxGroupSize ?? DEFAULT_MAX_GROUP_SIZE;
  const slots = options.slots ?? OUTFIELD_SLOTS;
  if (maxGroupSize < 2) throw new Error('maxGroupSize must be at least 2');
  if (!Number.isInteger(slots) || slots < 1) throw new Error(`Need at least one outfield slot, got ${slots}`);
  if (!Number.isInteger(outfieldPlayers) || outfieldPlayers < slots) {
    throw new Error(`Need at least ${slots} outfield players, got ${outfieldPlayers}`);
  }
  const groupCount = outfieldPlayers - slots;
  if (groupCount > slots) return rollingSizings(outfieldPlayers, slots, options.matchMinutes ?? 90, maxGroupSize);

  const found: { sizing: GroupSizing; key: number[] }[] = [];

  // Enumerate non-increasing lists of on-pitch counts p (1..maxGroupSize-1), one per group.
  const visit = (parts: number[], remaining: number, max: number) => {
    if (parts.length === groupCount) {
      const fullTime = remaining;
      const groupSizes = parts.map((p) => p + 1);
      const shares = groupSizes.map((g) => (g - 1) / g);
      if (fullTime > 0) shares.push(1);
      const spread = shares.length ? Math.max(...shares) - Math.min(...shares) : 0;
      const sizing = { groupSizes, fullTime, spread };
      const key = [
        Math.round(fairnessCost(sizing, 90) * 1e3),
        fullTime,
        new Set(groupSizes).size,
        Math.max(0, ...groupSizes),
      ];
      found.push({ sizing, key });
      return;
    }
    const slotsLeftForGroups = groupCount - parts.length;
    for (let p = Math.min(max, remaining - (slotsLeftForGroups - 1)); p >= 1; p--) {
      if (AVOIDED_GROUP_SIZES.includes(p + 1)) continue;
      visit([...parts, p], remaining - p, p);
    }
  };
  visit([], slots, maxGroupSize - 1);

  if (found.length === 0) throw new Error(`No valid grouping for ${outfieldPlayers} outfield players`);
  found.sort((a, b) => compareKeys(a.key, b.key));
  return found.map((f) => f.sizing);
}

/**
 * Splits for a squad with more than twice as many outfield players as places: then some groups must rest
 * several members at once. Each group of g members covers p places, and every part of a rolling group
 * lasts at least `MIN_ROLLING_SEGMENT` minutes. Fairest first, then the fewest full-match players, the
 * fewest substitutions and the fewest different kinds of group.
 */
function rollingSizings(players: number, slots: number, matchMinutes: number, maxGroupSize: number): GroupSizing[] {
  const largest = Math.floor(matchMinutes / MIN_ROLLING_SEGMENT);
  if (players > maxOutfieldPlayers(slots, matchMinutes)) {
    throw new Error(`At most ${maxOutfieldPlayers(slots, matchMinutes)} outfield players can rotate in ${matchMinutes} minutes, got ${players}`);
  }
  const found: { sizing: GroupSizing; key: number[] }[] = [];
  const groups: [members: number, places: number][] = [];
  // groups in non-increasing order of (places, members), so every split is listed once
  const visit = (placesLeft: number, membersLeft: number, maxPlaces: number, maxMembers: number) => {
    if (membersLeft === placesLeft) {
      // the places left go to full-match players
      const groupSizes = groups.map(([g]) => g);
      const groupPlaces = groups.map(([, p]) => p);
      const shares = groups.map(([g, p]) => p / g);
      if (placesLeft > 0) shares.push(1);
      const sizing: GroupSizing = { groupSizes, groupPlaces, fullTime: placesLeft, spread: Math.max(...shares) - Math.min(...shares) };
      const substitutions = groupSizes.reduce((a, g) => a + g - 1, 0);
      const kinds = new Set(groups.map(([g, p]) => `${g}/${p}`)).size;
      found.push({ sizing, key: [Math.round(fairnessCost(sizing, 90) * 1e3), placesLeft, substitutions, kinds] });
    }
    for (let p = Math.min(maxPlaces, placesLeft); p >= 1; p--) {
      // every place left after this group needs a member of its own
      const most = Math.min(p === maxPlaces ? maxMembers : Infinity, membersLeft - (placesLeft - p));
      for (let g = most; g >= p + 1; g--) {
        const rolling = g > p + 1;
        if (rolling ? g > largest : g > maxGroupSize || AVOIDED_GROUP_SIZES.includes(g)) continue;
        groups.push([g, p]);
        visit(placesLeft - p, membersLeft - g, p, g);
        groups.pop();
      }
    }
  };
  visit(slots, players, slots, Infinity);
  if (found.length === 0) throw new Error(`No valid grouping for ${players} outfield players`);
  found.sort((a, b) => compareKeys(a.key, b.key));
  return found.map((f) => f.sizing);
}

/** Lexicographic comparison of sort keys. */
export function compareKeys(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}
