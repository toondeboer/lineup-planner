import { cleanPlayers } from './sanitize';
import type { Player } from './types';

/*
 * A squad backup: a JSON file the coach keeps (Files, a chat with themselves, e-mail) and loads again on
 * a new phone or after clearing the browser. Only the squad is in it — no match setup, and never the
 * shared-team membership, whose token would give anyone with the file access to the team.
 */

const APP = 'bench-logistics';
const KIND = 'squad';
/** Raise when the file's shape changes in a way older versions can't read. */
export const BACKUP_VERSION = 1;
/** Same as the shared team's limit, so a restored squad can still be shared. */
export const MAX_BACKUP_PLAYERS = 60;
const MAX_NAME = 60;
/** The ids the shared-team server accepts. */
const ID = /^[A-Za-z0-9_-]{1,40}$/;

export interface Backup {
  app: typeof APP;
  kind: typeof KIND;
  version: number;
  savedAt: string;
  squad: Player[];
}

export function makeBackup(squad: Player[], now = new Date()): Backup {
  return { app: APP, kind: KIND, version: BACKUP_VERSION, savedAt: now.toISOString(), squad };
}

export const backupJson = (squad: Player[], now = new Date()) => JSON.stringify(makeBackup(squad, now), null, 2);

/** e.g. "bench-logistics-squad-2026-12-09.json" */
export const backupFileName = (now = new Date()) => `${APP}-${KIND}-${now.toISOString().slice(0, 10)}.json`;

export type BackupError =
  /** Not a backup from this app (or not JSON at all). */
  | 'not-backup'
  /** Made by a newer version of the app. */
  | 'newer'
  /** A backup without any usable player. */
  | 'empty'
  | 'too-many';

export type ReadBackup = { ok: true; players: Player[]; skipped: number } | { ok: false; error: BackupError };

/** Reads a backup file's text. Players that can't be used are left out and counted in `skipped`. */
export function readBackup(text: string): ReadBackup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'not-backup' };
  }
  if (typeof data !== 'object' || data === null) return { ok: false, error: 'not-backup' };
  const b = data as Partial<Record<keyof Backup, unknown>>;
  if (b.app !== APP || b.kind !== KIND || !Array.isArray(b.squad)) return { ok: false, error: 'not-backup' };
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) return { ok: false, error: 'newer' };
  const players = cleanPlayers(b.squad)
    .filter((p) => ID.test(p.id))
    .map((p) => ({ ...p, name: p.name.trim().slice(0, MAX_NAME) }))
    .filter((p) => p.name !== '');
  if (players.length === 0) return { ok: false, error: 'empty' };
  if (players.length > MAX_BACKUP_PLAYERS) return { ok: false, error: 'too-many' };
  return { ok: true, players, skipped: b.squad.length - players.length };
}

const nameKey = (name: string) => name.trim().toLocaleLowerCase();
const same = (a: Player, b: Player) => JSON.stringify(a) === JSON.stringify(b);

export interface Restored {
  squad: Player[];
  /** Ids of players that were not in the squad yet. */
  added: string[];
  /** Ids of squad players whose name, ratings or guest status the backup changed. */
  updated: string[];
}

/**
 * Puts a backup's players into the squad without removing anyone. A backup player replaces the squad
 * player with the same id or, failing that, the same name (so a squad typed in again on a new phone
 * doesn't end up with every player twice; that player keeps its id here). The rest are added.
 */
export function restoreSquad(squad: Player[], players: Player[]): Restored {
  const byId = new Map(squad.map((p) => [p.id, p]));
  const claimed = new Set<string>();
  const replace = new Map<string, Player>();
  const added: Player[] = [];
  // ids first, so a name match never takes a player another backup entry matches by id
  const unmatched: Player[] = [];
  for (const p of players) {
    if (byId.has(p.id)) {
      claimed.add(p.id);
      replace.set(p.id, p);
    } else unmatched.push(p);
  }
  for (const p of unmatched) {
    const match = squad.find((q) => !claimed.has(q.id) && nameKey(q.name) === nameKey(p.name));
    if (match) {
      claimed.add(match.id);
      replace.set(match.id, { ...p, id: match.id });
    } else added.push(p);
  }
  const updated: string[] = [];
  const next = squad.map((p) => {
    const r = replace.get(p.id);
    if (!r || same(p, r)) return p;
    updated.push(p.id);
    return r;
  });
  return { squad: [...next, ...added], added: added.map((p) => p.id), updated };
}
