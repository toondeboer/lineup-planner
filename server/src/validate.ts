import { cleanLimit, type PlayerLimit } from '../../src/core/limits';
import { emptyMatch, PERIOD_COUNTS, PERIOD_LIMITS, type MatchState } from '../../src/core/match';
import { MAX_GOALS } from '../../src/core/sanitize';
import type { Goal, PlayedMatch, PlayedMinutes } from '../../src/core/season';
import { ROLES, type Player, type Rating, type Role } from '../../src/core/types';

export const LIMITS = {
  bodyBytes: 64 * 1024,
  teamName: 60,
  displayName: 40,
  playerName: 60,
  squad: 60,
  guests: 30,
  availableIds: 100,
  goalkeepers: 2,
  pins: 11,
  /** Players with temporary ratings for the match. */
  tempRatings: 40,
  /** Players chosen to play the whole match (at most every outfield place). */
  fullTimeIds: 10,
  /** Players moved to the bench at kick-off. */
  benchIds: 30,
  /** Players with a limit (arrive late, leave early, at most so long). */
  limits: 30,
  /** Players who must start (at most every outfield place). */
  startIds: 10,
  /** Players in one played match (squad members and guests who were there). */
  playedPlayers: 60,
  /** Longest match, in minutes. */
  matchMinutes: 200,
} as const;

const DATE = /^\d{4}-\d{2}-(0[1-9]|[12]\d|3[01])$/;

/** A request body or field that is not valid. Becomes a 400 with `error: <code>`. */
export class InvalidError extends Error {
  constructor(public readonly field: string) {
    super(`invalid_${field}`);
  }
}

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const CONTROL = /[\u0000-\u001f\u007f]/;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function object(v: unknown, field = 'body'): Record<string, unknown> {
  if (!isObject(v)) throw new InvalidError(field);
  return v;
}

/** Trimmed text of 1..max characters without control characters. */
export function text(v: unknown, field: string, max: number): string {
  if (typeof v !== 'string') throw new InvalidError(field);
  const t = v.trim();
  if (t.length === 0 || t.length > max || CONTROL.test(t)) throw new InvalidError(field);
  return t;
}

export function id(v: unknown, field = 'id'): string {
  if (typeof v !== 'string' || !ID.test(v)) throw new InvalidError(field);
  return v;
}

function ids(v: unknown, field: string, max: number): string[] {
  if (!Array.isArray(v) || v.length > max) throw new InvalidError(field);
  const out = v.map((x) => id(x, field));
  if (new Set(out).size !== out.length) throw new InvalidError(field);
  return out;
}

function ratings(v: unknown, field: string): Partial<Record<Role, Rating>> {
  const obj = object(v, field);
  const out: Partial<Record<Role, Rating>> = {};
  for (const [role, rating] of Object.entries(obj)) {
    if (!(ROLES as readonly string[]).includes(role)) throw new InvalidError(field);
    if (rating !== 0 && rating !== 1 && rating !== 2 && rating !== 3) throw new InvalidError(field);
    out[role as Role] = rating;
  }
  return out;
}

/** A squad player or guest. Unknown fields are dropped. */
export function player(v: unknown, field = 'player'): Player {
  const obj = object(v, field);
  const out: Player = {
    id: id(obj.id, field),
    name: text(obj.name, field, LIMITS.playerName),
    ratings: ratings(obj.ratings, field),
  };
  for (const flag of ['isGuest', 'isDemo'] as const) {
    if (obj[flag] === undefined) continue;
    if (typeof obj[flag] !== 'boolean') throw new InvalidError(field);
    if (obj[flag]) out[flag] = true;
  }
  return out;
}

function players(v: unknown, field: string, max: number): Player[] {
  if (!Array.isArray(v) || v.length > max) throw new InvalidError(field);
  const out = v.map((p) => player(p, field));
  if (new Set(out.map((p) => p.id)).size !== out.length) throw new InvalidError(field);
  return out;
}

export const squad = (v: unknown) => players(v, 'squad', LIMITS.squad);

const MATCH_FIELDS: { [K in keyof MatchState]: (v: unknown) => MatchState[K] } = {
  availableIds: (v) => ids(v, 'availableIds', LIMITS.availableIds),
  guests: (v) => players(v, 'guests', LIMITS.guests),
  formationId: (v) => id(v, 'formationId'),
  goalkeeperIds: (v) => ids(v, 'goalkeeperIds', LIMITS.goalkeepers),
  pinned: (v) => {
    const obj = object(v, 'pinned');
    const entries = Object.entries(obj);
    if (entries.length > LIMITS.pins) throw new InvalidError('pinned');
    return Object.fromEntries(entries.map(([slot, p]) => [id(slot, 'pinned'), id(p, 'pinned')]));
  },
  seed: (v) => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 1e9) throw new InvalidError('seed');
    return v;
  },
  strictSwaps: (v) => {
    if (typeof v !== 'boolean') throw new InvalidError('strictSwaps');
    return v;
  },
  rotation: (v) => {
    if (v !== 'lines' && v !== 'equal') throw new InvalidError('rotation');
    return v;
  },
  fullTimeIds: (v) => ids(v, 'fullTimeIds', LIMITS.fullTimeIds),
  benchIds: (v) => ids(v, 'benchIds', LIMITS.benchIds),
  startIds: (v) => ids(v, 'startIds', LIMITS.startIds),
  limits: (v) => {
    const entries = Object.entries(object(v, 'limits'));
    if (entries.length > LIMITS.limits) throw new InvalidError('limits');
    return Object.fromEntries(
      entries.map(([playerId, limit]) => {
        // only known fields, whole minutes within the longest match, and not both arriving and leaving
        const obj = object(limit, 'limits');
        const clean = cleanLimit(obj);
        if (!clean || Object.keys(obj).length !== Object.keys(clean).length) throw new InvalidError('limits');
        return [id(playerId, 'limits'), clean satisfies PlayerLimit];
      }),
    );
  },
  seasonStart: (v) => {
    if (v !== '' && (typeof v !== 'string' || !DATE.test(v))) throw new InvalidError('seasonStart');
    return v;
  },
  periods: (v) => {
    if (!PERIOD_COUNTS.includes(v as 2 | 4)) throw new InvalidError('periods');
    return v as number;
  },
  periodMinutes: (v) => {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < PERIOD_LIMITS.minMinutes || v > PERIOD_LIMITS.maxMatchMinutes / 2) {
      throw new InvalidError('periodMinutes');
    }
    return v;
  },
  tempRatings: (v) => {
    const entries = Object.entries(object(v, 'tempRatings'));
    if (entries.length > LIMITS.tempRatings) throw new InvalidError('tempRatings');
    return Object.fromEntries(entries.map(([playerId, r]) => [id(playerId, 'tempRatings'), ratings(r, 'tempRatings')]));
  },
};

/** Some fields of the match; at least one. Unknown fields are rejected. */
export function matchFields(v: unknown): Partial<MatchState> {
  const obj = object(v, 'match');
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    const check = MATCH_FIELDS[key as keyof MatchState];
    if (!check) throw new InvalidError('match');
    out[key] = check(value);
  }
  if (Object.keys(out).length === 0) throw new InvalidError('match');
  if (typeof out.periods === 'number' && typeof out.periodMinutes === 'number' && out.periods * out.periodMinutes > PERIOD_LIMITS.maxMatchMinutes) {
    throw new InvalidError('periodMinutes');
  }
  return out as Partial<MatchState>;
}

/** A whole match; missing fields get their defaults. */
export function match(v: unknown): MatchState {
  if (v === undefined) return { ...emptyMatch };
  const obj = object(v, 'match');
  return Object.keys(obj).length === 0 ? { ...emptyMatch } : { ...emptyMatch, ...matchFields(obj) };
}

/** A played match: who was there, minutes on the pitch and on the bench. Unknown fields are dropped. */
export function playedMatch(v: unknown): PlayedMatch {
  const field = 'played';
  const obj = object(v, field);
  if (typeof obj.date !== 'string' || !DATE.test(obj.date)) throw new InvalidError(field);
  const matchMinutes = obj.matchMinutes;
  if (typeof matchMinutes !== 'number' || !Number.isInteger(matchMinutes) || matchMinutes < 1 || matchMinutes > LIMITS.matchMinutes) {
    throw new InvalidError(field);
  }
  const entries = Object.entries(object(obj.players, field));
  if (entries.length > LIMITS.playedPlayers) throw new InvalidError(field);
  const minutes = (x: unknown) => {
    if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > matchMinutes) throw new InvalidError(field);
    return x;
  };
  const players: Record<string, PlayedMinutes> = {};
  for (const [playerId, m] of entries) {
    const row = object(m, field);
    const played = minutes(row.played);
    const bench = minutes(row.bench);
    if (played + bench > matchMinutes) throw new InvalidError(field);
    for (const flag of ['benchStart', 'keeper', 'limited'] as const) {
      if (row[flag] !== undefined && typeof row[flag] !== 'boolean') throw new InvalidError(field);
    }
    players[id(playerId, field)] = { played, bench, benchStart: row.benchStart === true };
    if (row.keeper === true) players[playerId].keeper = true;
    if (row.limited === true) players[playerId].limited = true;
  }
  const match: PlayedMatch = { id: id(obj.id, field), date: obj.date, matchMinutes, players };
  const count = (x: unknown) => {
    if (typeof x !== 'number' || !Number.isInteger(x) || x < 0 || x > MAX_GOALS) throw new InvalidError(field);
    return x;
  };
  if (obj.score !== undefined) {
    const score = object(obj.score, field);
    match.score = { for: count(score.for), against: count(score.against) };
  }
  if (obj.goals !== undefined) {
    if (!Array.isArray(obj.goals) || obj.goals.length > MAX_GOALS) throw new InvalidError(field);
    const optionalId = (x: unknown) => (x === null ? null : id(x, field));
    match.goals = obj.goals.map((g): Goal => {
      const goal = object(g, field);
      if (goal.ownGoal !== undefined && typeof goal.ownGoal !== 'boolean') throw new InvalidError(field);
      const out: Goal = { scorerId: optionalId(goal.scorerId), assistId: optionalId(goal.assistId) };
      if (goal.ownGoal === true) out.ownGoal = true;
      return out;
    });
  }
  return match;
}
