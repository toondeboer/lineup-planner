import { ALL_FORMATIONS } from './formations';
import { cleanLimits } from './limits';
import { emptyMatch, validFormat, type MatchState } from './match';
import type { Goal, PlayedMatch, PlayedMinutes } from './season';
import { ROLES, type Player, type Rating, type Role } from './types';

/*
 * Repairs data read from storage or from a backup file, which may be damaged or written by another
 * version of the app. Unlike the server's checks, nothing here throws: a bad field gets its default and
 * a bad entry is left out, so one broken player never costs the rest of the squad.
 */

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The strings in a list, each once, in their first order. */
export function cleanIds(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === 'string' && x !== ''))];
}

const isRating = (v: unknown): v is Rating => v === 0 || v === 1 || v === 2 || v === 3;

export function cleanRatings(v: unknown): Partial<Record<Role, Rating>> {
  if (!isObject(v)) return {};
  const out: Partial<Record<Role, Rating>> = {};
  for (const role of ROLES) if (isRating(v[role])) out[role] = v[role];
  return out;
}

/** A player, or null when it has no usable id. Unknown fields are dropped. */
export function cleanPlayer(v: unknown): Player | null {
  if (!isObject(v) || typeof v.id !== 'string' || v.id === '') return null;
  const player: Player = {
    id: v.id,
    name: typeof v.name === 'string' ? v.name : '',
    ratings: cleanRatings(v.ratings),
  };
  if (v.isGuest === true) player.isGuest = true;
  if (v.isDemo === true) player.isDemo = true;
  return player;
}

/** The usable players in a list; a repeated id keeps its first player. */
export function cleanPlayers(v: unknown): Player[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: Player[] = [];
  for (const item of v) {
    const player = cleanPlayer(item);
    if (!player || seen.has(player.id)) continue;
    seen.add(player.id);
    out.push(player);
  }
  return out;
}

/**
 * A complete match setup. Missing or damaged fields get their defaults; fields this version doesn't
 * know are dropped, so they are never sent to the shared team (which would reject the change).
 */
export function cleanMatch(v: unknown): MatchState {
  const m = isObject(v) ? v : {};
  const formationId =
    typeof m.formationId === 'string' && ALL_FORMATIONS.some((f) => f.id === m.formationId) ? m.formationId : emptyMatch.formationId;
  const pinned: Record<string, string> = {};
  if (isObject(m.pinned)) {
    for (const [slot, id] of Object.entries(m.pinned)) if (typeof id === 'string' && id !== '') pinned[slot] = id;
  }
  const tempRatings: MatchState['tempRatings'] = {};
  if (isObject(m.tempRatings)) {
    for (const [id, ratings] of Object.entries(m.tempRatings)) {
      const clean = cleanRatings(ratings);
      if (Object.keys(clean).length > 0) tempRatings[id] = clean;
    }
  }
  return {
    availableIds: cleanIds(m.availableIds),
    guests: cleanPlayers(m.guests),
    formationId,
    goalkeeperIds: cleanIds(m.goalkeeperIds).slice(0, 2),
    pinned,
    seed: typeof m.seed === 'number' && Number.isInteger(m.seed) && m.seed >= 0 ? m.seed : 0,
    strictSwaps: m.strictSwaps === true,
    rotation: m.rotation === 'lines' ? 'lines' : 'equal',
    tempRatings,
    fullTimeIds: cleanIds(m.fullTimeIds),
    seasonStart: typeof m.seasonStart === 'string' && DATE.test(m.seasonStart) ? m.seasonStart : '',
    benchIds: cleanIds(m.benchIds),
    limits: cleanLimits(m.limits),
    startIds: cleanIds(m.startIds),
    ...(validFormat(m.periods, m.periodMinutes)
      ? { periods: m.periods as number, periodMinutes: m.periodMinutes as number }
      : { periods: emptyMatch.periods, periodMinutes: emptyMatch.periodMinutes }),
  };
}

/** Most goals one side can have in a match, as far as the app is concerned. */
export const MAX_GOALS = 50;

/** A day, YYYY-MM-DD. */
export const DATE = /^\d{4}-\d{2}-\d{2}$/;

const minutes = (v: unknown, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;

/** A played match, or null when it can't be used. Players with impossible minutes are left out. */
export function cleanPlayedMatch(v: unknown): PlayedMatch | null {
  if (!isObject(v) || typeof v.id !== 'string' || v.id === '' || typeof v.date !== 'string' || !DATE.test(v.date)) return null;
  const matchMinutes = v.matchMinutes;
  if (typeof matchMinutes !== 'number' || !Number.isInteger(matchMinutes) || matchMinutes < 1 || matchMinutes > 200) return null;
  const players: Record<string, PlayedMinutes> = {};
  if (isObject(v.players)) {
    for (const [id, m] of Object.entries(v.players)) {
      if (!isObject(m) || !minutes(m.played, matchMinutes) || !minutes(m.bench, matchMinutes)) continue;
      if ((m.played as number) + (m.bench as number) > matchMinutes) continue;
      players[id] = { played: m.played as number, bench: m.bench as number, benchStart: m.benchStart === true };
      if (m.keeper === true) players[id].keeper = true;
      if (m.limited === true) players[id].limited = true;
    }
  }
  const match: PlayedMatch = { id: v.id, date: v.date, matchMinutes, players };
  if (typeof v.changedBy === 'string') match.changedBy = v.changedBy;
  if (typeof v.changedAt === 'string') match.changedAt = v.changedAt;
  const goalCount = (x: unknown) => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= MAX_GOALS;
  if (isObject(v.score) && goalCount(v.score.for) && goalCount(v.score.against)) {
    match.score = { for: v.score.for as number, against: v.score.against as number };
  }
  if (Array.isArray(v.goals)) {
    const optionalId = (x: unknown) => (typeof x === 'string' && x !== '' ? x : null);
    match.goals = v.goals.filter(isObject).slice(0, MAX_GOALS).map((g): Goal => {
      const goal: Goal = { scorerId: optionalId(g.scorerId), assistId: optionalId(g.assistId) };
      if (g.ownGoal === true) goal.ownGoal = true;
      return goal;
    });
  }
  return match;
}

/** The usable played matches, each id once, oldest first. */
export function cleanPlayed(v: unknown): PlayedMatch[] {
  if (!Array.isArray(v)) return [];
  const byId = new Map<string, PlayedMatch>();
  for (const item of v) {
    const match = cleanPlayedMatch(item);
    if (match && !byId.has(match.id)) byId.set(match.id, match);
  }
  return sortPlayed([...byId.values()]);
}

export const sortPlayed = (played: PlayedMatch[]) =>
  [...played].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
