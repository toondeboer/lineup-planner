import { cleanMatch, cleanPlayed, cleanPlayers, emptyMatch, type MatchState, type PlayedMatch, type Player } from '../core';

/** This device's membership of a shared team. */
export interface TeamLink {
  id: string;
  name: string;
  inviteCode: string;
  /** Secret that proves this device is a member. Never shown or logged. */
  token: string;
  /** This device's member id. */
  memberId: string;
  /** The team version the local squad and match are based on. */
  version: number;
  /** This device's coach is an admin (unknown for memberships saved before admins existed). */
  admin?: boolean;
}

/** Local changes not yet saved to the shared team. They survive restarts, so offline edits aren't lost. */
export interface SyncState {
  dirtyPlayerIds: string[];
  deletedPlayerIds: string[];
  dirtyMatchKeys: (keyof MatchState)[];
  /** Played matches added or changed here. Older saves lack these. */
  dirtyPlayedIds: string[];
  deletedPlayedIds: string[];
}

export const emptySync: SyncState = { dirtyPlayerIds: [], deletedPlayerIds: [], dirtyMatchKeys: [], dirtyPlayedIds: [], deletedPlayedIds: [] };

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function teamLink(v: unknown): TeamLink | null {
  if (typeof v !== 'object' || v === null) return null;
  const t = v as Record<string, unknown>;
  const text = ['id', 'name', 'inviteCode', 'token', 'memberId'] as const;
  if (!text.every((k) => typeof t[k] === 'string' && t[k] !== '')) return null;
  return {
    id: t.id as string,
    name: t.name as string,
    inviteCode: t.inviteCode as string,
    token: t.token as string,
    memberId: t.memberId as string,
    version: typeof t.version === 'number' ? t.version : 0,
    ...(typeof t.admin === 'boolean' ? { admin: t.admin } : {}),
  };
}

function syncState(v: unknown): SyncState {
  if (typeof v !== 'object' || v === null) return { ...emptySync };
  const s = v as Record<string, unknown>;
  return {
    dirtyPlayerIds: strings(s.dirtyPlayerIds),
    deletedPlayerIds: strings(s.deletedPlayerIds),
    dirtyMatchKeys: strings(s.dirtyMatchKeys).filter((k): k is keyof MatchState => k in emptyMatch),
    dirtyPlayedIds: strings(s.dirtyPlayedIds),
    deletedPlayedIds: strings(s.deletedPlayedIds),
  };
}

/**
 * The version of the saved state. Raise it when the shape changes in a way `mergePersisted` can't fill
 * in by itself (a field renamed, moved or split), and add a step to `MIGRATIONS` that turns a save of the
 * previous version into the new shape.
 */
export const PERSIST_VERSION = 1;

type Save = Record<string, unknown>;

/**
 * `MIGRATIONS[n]` turns a save of version n into version n + 1. Steps must be safe to run on a save that
 * is already in the new shape: an older build that opens a newer save keeps it, but stores it under
 * its own (older) version number, so the step runs again after the next update.
 */
export const MIGRATIONS: Record<number, (save: Save) => Save> = {};

/**
 * Brings a save of another version up to `PERSIST_VERSION`. A save from a newer version of the app (after
 * going back to an older build) is kept as it is; `mergePersisted` drops what this version can't use,
 * so the squad survives. Without this function zustand would throw any save of another version away.
 */
export function migratePersisted(saved: unknown, version: number): Save {
  let save: Save = typeof saved === 'object' && saved !== null ? (saved as Save) : {};
  for (let v = version; v < PERSIST_VERSION; v++) save = MIGRATIONS[v]?.(save) ?? save;
  return save;
}

/**
 * Combines a save from storage with the initial state, and repairs it: fields added in later versions
 * (match settings, `team`, `sync`) get their defaults, and damaged players or fields are dropped or
 * reset instead of crashing the app or being sent to the shared team.
 */
export function mergePersisted<
  T extends { squad: Player[]; match: MatchState; played: PlayedMatch[]; team: TeamLink | null; sync: SyncState },
>(
  saved: unknown,
  current: T,
): T {
  const persisted = (typeof saved === 'object' && saved !== null ? saved : {}) as Partial<T>;
  return {
    ...current,
    ...persisted,
    squad: 'squad' in persisted ? cleanPlayers(persisted.squad) : current.squad,
    match: 'match' in persisted ? cleanMatch(persisted.match) : current.match,
    played: 'played' in persisted ? cleanPlayed(persisted.played) : current.played,
    team: teamLink(persisted.team),
    sync: syncState(persisted.sync),
  };
}
