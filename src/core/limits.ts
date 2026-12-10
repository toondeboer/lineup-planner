import { candidateSizings, placesOf, type GroupSizing } from './groups';
import { PERIOD_LIMITS } from './match';

/**
 * A player who can't play the whole match: arrives late, leaves early, or may play only so long (fitness,
 * back from injury). Such a player plays one stretch: they come on once and stay on (arrives late), or start
 * and go off once (leaves early); with only a maximum the planner chooses which. They never play more than a
 * fair share, and the rest of the squad shares the minutes as equally as it can.
 */
export interface PlayerLimit {
  /** Can't play before this minute. */
  arrive?: number;
  /** Can't play after this minute. Not together with `arrive` (that would be a stretch in the middle). */
  leave?: number;
  /** Plays at most this many minutes. */
  max?: number;
}

/** Limits are set in steps of this many minutes. */
export const LIMIT_STEP = 5;

/** The shortest stretch a limited player plays, and the least time between kick-off or the end and a limit. */
export const MIN_LIMITED_MINUTES = 5;

/** The shortest part of the match a free player of a limited player's group sits out. */
const MIN_LIMITED_SEGMENT = 5;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * The limit as it applies to a match of `matchMinutes`, or undefined when nothing of it applies. Every
 * minute is whole and at least `MIN_LIMITED_MINUTES` from kick-off and the end. Arriving late wins over
 * leaving early. Without a match length only the longest match is checked (for saving and syncing).
 */
export function cleanLimit(v: unknown, matchMinutes: number = PERIOD_LIMITS.maxMatchMinutes): PlayerLimit | undefined {
  if (!isObject(v)) return undefined;
  const ok = (x: unknown): x is number =>
    typeof x === 'number' && Number.isInteger(x) && x >= MIN_LIMITED_MINUTES && x <= matchMinutes - MIN_LIMITED_MINUTES;
  const out: PlayerLimit = {};
  if (ok(v.arrive)) out.arrive = v.arrive;
  else if (ok(v.leave)) out.leave = v.leave;
  if (ok(v.max)) out.max = v.max;
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Every player's limit that applies to a match of `matchMinutes`, by player id. */
export function cleanLimits(v: unknown, matchMinutes?: number): Record<string, PlayerLimit> {
  const out: Record<string, PlayerLimit> = {};
  if (!isObject(v)) return out;
  for (const [id, limit] of Object.entries(v)) {
    const clean = cleanLimit(limit, matchMinutes);
    if (clean && id !== '') out[id] = clean;
  }
  return out;
}

/** The most minutes the player can play. */
export function limitCap(limit: PlayerLimit, matchMinutes: number): number {
  return Math.min(limit.max ?? matchMinutes, matchMinutes - (limit.arrive ?? 0), limit.leave ?? matchMinutes);
}

/** Where the player's stretch can be: at the start of the match (they start), or at the end (they come on). */
export function limitSides(limit: PlayerLimit): ('start' | 'end')[] {
  if (limit.arrive !== undefined) return ['end'];
  if (limit.leave !== undefined) return ['start'];
  return ['start', 'end'];
}

/** The minutes the player is there: from arriving to leaving. */
export function limitWindow(limit: PlayerLimit | undefined, matchMinutes: number): [from: number, to: number] {
  return [limit?.arrive ?? 0, limit?.leave ?? matchMinutes];
}

/** A limited player for `limitedSplits`. */
export interface LimitedPlayer {
  cap: number;
  sides: ('start' | 'end')[];
}

/**
 * A rotation group with one or two limited players at fixed places. One member sits out at a time: member m
 * sits out segment m. The player who plays the end of the match is member 0 (on the bench until the first
 * segment ends); the one who plays the start is the last member (off when the last segment starts).
 */
export interface LimitedGroup {
  size: number;
  /** Segment lengths in whole minutes. */
  segments: number[];
  /** Index into the limited players of the one who plays the end of the match. */
  end?: number;
  /** Index into the limited players of the one who plays the start of the match. */
  start?: number;
}

/** A split of the squad with limited players: their groups, then the free players' usual split. */
export interface LimitedSplit {
  groups: LimitedGroup[];
  /** The other places and free players; missing when the limited groups take every place. */
  rest?: GroupSizing;
  /** Minutes per limited player. */
  minutes: number[];
  /** Fairest first: uneven minutes for the free players, then full-match players, then substitutions. */
  key: number[];
}

/** Most ways to group the limited players that are tried. */
const MAX_GROUPINGS = 2000;

/**
 * The ways to split a squad with limited players, fairest first. Each limited player gets their fair share
 * of the match, or their cap when that is less (whole minutes), and sits in a group with free players who
 * share the rest of that group's places. Two limited players can share a place when one plays the start and
 * the other the end. The free players' minutes are as equal as possible. Empty when the squad can't cover
 * the limits (no substitutes, or a limit too short to plan).
 */
export function limitedSplits(
  free: number,
  slots: number,
  limited: LimitedPlayer[],
  options: { maxGroupSize: number; matchMinutes: number },
): LimitedSplit[] {
  const M = options.matchMinutes;
  const L = limited.length;
  if (free < 1 || free + L <= slots) return [];
  // water-filling: those who can't play a fair share play what they can, the others share what's left
  const total = slots * M;
  let ideal = total / (free + L);
  for (let i = 0; i <= L; i++) {
    const next = (total - limited.reduce((a, p) => a + Math.min(p.cap, ideal), 0)) / free;
    if (Math.abs(next - ideal) < 1e-9) break;
    ideal = next;
  }
  const minutes = limited.map((p) => Math.floor(Math.min(p.cap, ideal) + 1e-9));
  if (minutes.some((t) => t < MIN_LIMITED_MINUTES || t >= M)) return [];
  const freeIdeal = (total - minutes.reduce((a, b) => a + b, 0)) / free;

  // the free players' segments of a group: `rest` minutes on the bench in `count` equal whole-minute parts
  const split = (rest: number, count: number) => Array.from({ length: count }, (_, i) => Math.floor(((i + 1) * rest) / count) - Math.floor((i * rest) / count));
  /** The best group sizes for a group of limited players (one or two), nearest to a fair share for the free members. */
  const groupOptions = (end: number | undefined, start: number | undefined): LimitedGroup[] => {
    const out: { group: LimitedGroup; miss: number }[] = [];
    const tEnd = end === undefined ? undefined : minutes[end];
    const tStart = start === undefined ? undefined : minutes[start];
    const fixed = (end === undefined ? 0 : 1) + (start === undefined ? 0 : 1);
    // minutes the free members sit out between them: the group has one player resting all match
    const rest = M - (tEnd === undefined ? 0 : M - tEnd) - (tStart === undefined ? 0 : M - tStart);
    for (let size = Math.max(2, fixed); size <= options.maxGroupSize; size++) {
      const freeMembers = size - fixed;
      if (freeMembers === 0 ? rest !== 0 : rest < freeMembers * MIN_LIMITED_SEGMENT) continue;
      const segments = [
        ...(tEnd === undefined ? [] : [M - tEnd]),
        ...split(rest, freeMembers),
        ...(tStart === undefined ? [] : [M - tStart]),
      ];
      const miss = freeMembers === 0 ? 0 : Math.abs(M - rest / freeMembers - freeIdeal);
      out.push({ group: { size, segments, end, start }, miss });
    }
    return out
      .sort((a, b) => a.miss - b.miss)
      .slice(0, 2)
      .map((o) => o.group);
  };

  const found: LimitedSplit[] = [];
  let groupings = 0;
  const groups: { end?: number; start?: number }[] = [];
  const choose = (chosen: LimitedGroup[], index: number) => {
    if (index === groups.length) {
      addSplit(chosen);
      return;
    }
    for (const option of groupOptions(groups[index].end, groups[index].start)) choose([...chosen, option], index + 1);
  };
  const place = (i: number) => {
    if (groupings >= MAX_GROUPINGS) return;
    if (i === L) {
      groupings++;
      choose([], 0);
      return;
    }
    for (const side of limited[i].sides) {
      // share a place with an earlier limited player who plays the other end of the match
      for (const group of groups) {
        if (group[side] !== undefined) continue;
        const other = side === 'end' ? group.start : group.end;
        if (other === undefined || minutes[i] + minutes[other] < M) continue;
        group[side] = i;
        place(i + 1);
        delete group[side];
      }
      groups.push({ [side]: i });
      place(i + 1);
      groups.pop();
    }
  };
  const addSplit = (chosen: LimitedGroup[]) => {
    const fixedCount = (g: LimitedGroup) => (g.end === undefined ? 0 : 1) + (g.start === undefined ? 0 : 1);
    const freeLeft = free - chosen.reduce((a, g) => a + g.size - fixedCount(g), 0);
    const placesLeft = slots - chosen.reduce((a, g) => a + g.size - 1, 0);
    if (placesLeft < 0 || freeLeft < placesLeft) return;
    let deviation = 0;
    for (const g of chosen) {
      g.segments.forEach((rest, m) => {
        if (m === 0 && g.end !== undefined) return;
        if (m === g.size - 1 && g.start !== undefined) return;
        deviation += Math.abs(M - rest - freeIdeal);
      });
    }
    const substitutions = chosen.reduce((a, g) => a + g.size - 1, 0);
    if (placesLeft === 0) {
      if (freeLeft === 0) found.push({ groups: chosen, minutes, key: [Math.round(deviation * 1e3), 0, substitutions, 0] });
      return;
    }
    let rests: GroupSizing[];
    try {
      rests = candidateSizings(freeLeft, { slots: placesLeft, maxGroupSize: options.maxGroupSize, matchMinutes: M });
    } catch {
      return;
    }
    rests.forEach((rest, order) => {
      let d = deviation + rest.fullTime * Math.abs(M - freeIdeal);
      rest.groupSizes.forEach((g, i) => (d += g * Math.abs((placesOf(rest, i) / g) * M - freeIdeal)));
      const subs = substitutions + rest.groupSizes.reduce((a, g) => a + g - 1, 0);
      found.push({ groups: chosen, rest, minutes, key: [Math.round(d * 1e3), rest.fullTime, subs, order] });
    });
  };
  place(0);
  return found.sort((a, b) => {
    for (let i = 0; i < a.key.length; i++) if (a.key[i] !== b.key[i]) return a.key[i] - b.key[i];
    return 0;
  });
}
