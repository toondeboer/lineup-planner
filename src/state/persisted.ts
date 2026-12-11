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

/** Most teams on one phone. */
export const MAX_TEAMS = 10;

/** Longest name of a team on this phone. */
export const MAX_TEAM_LABEL = 60;

/**
 * A team on this phone that is not open: everything that belongs to it. The open team lives at the top of
 * the store (`squad`, `match`, `played`, `team`, `sync`), so every screen and the sync engine only ever
 * see one team; switching swaps a slot in and the open team out.
 */
export interface TeamSlot {
  /** Identifies the team on this phone (also for a team that isn't shared). */
  key: string;
  /** The coach's name for the team on this phone; empty: the shared team's name, or a default. */
  label: string;
  squad: Player[];
  match: MatchState;
  played: PlayedMatch[];
  team: TeamLink | null;
  sync: SyncState;
}

const label = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, MAX_TEAM_LABEL) : '');

function teamSlot(v: unknown): TeamSlot | null {
  if (typeof v !== 'object' || v === null) return null;
  const t = v as Record<string, unknown>;
  if (typeof t.key !== 'string' || t.key === '') return null;
  return {
    key: t.key,
    label: label(t.label),
    squad: cleanPlayers(t.squad),
    match: cleanMatch(t.match),
    played: cleanPlayed(t.played),
    team: teamLink(t.team),
    sync: syncState(t.sync),
  };
}

/** The other teams of a save, each key once and not the open team's, at most `MAX_TEAMS - 1`. */
function otherTeams(v: unknown, openKey: string): TeamSlot[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set([openKey]);
  const out: TeamSlot[] = [];
  for (const item of v) {
    const slot = teamSlot(item);
    if (!slot || seen.has(slot.key)) continue;
    seen.add(slot.key);
    out.push(slot);
  }
  return out.slice(0, MAX_TEAMS - 1);
}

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
  T extends {
    squad: Player[];
    match: MatchState;
    played: PlayedMatch[];
    team: TeamLink | null;
    sync: SyncState;
    teamKey: string;
    teamLabel: string;
    otherTeams: TeamSlot[];
  },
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
    // saves from before multiple teams have one team: the open one
    teamKey: typeof persisted.teamKey === 'string' && persisted.teamKey !== '' ? persisted.teamKey : current.teamKey,
    teamLabel: label(persisted.teamLabel),
    otherTeams: otherTeams(persisted.otherTeams, typeof persisted.teamKey === 'string' ? persisted.teamKey : current.teamKey),
  };
}
