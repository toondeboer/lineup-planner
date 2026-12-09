import type { MatchState } from './match';
import type { PlayedMatch } from './season';
import type { Player } from './types';

/** The shared-teams API contract, used by the app (src/sync) and the server (server/src). */

/** What members see of each other. */
export interface MemberView {
  id: string;
  displayName: string;
  joinedAt: string;
  lastSeenAt: string;
  /** Can delete saved matches, start a new season, remove coaches and delete the team. */
  admin?: boolean;
}

/** After this many days without an admin using the app, any coach may become admin. */
export const ADMIN_AWAY_DAYS = 30;

/**
 * The team's admins: members marked admin. A team without any (made before admins existed, or whose
 * admins all left) has its longest-standing coach as admin, so a team always has one.
 */
export function adminIds(members: { id: string; joinedAt: string; admin?: boolean }[]): Set<string> {
  const marked = members.filter((m) => m.admin).map((m) => m.id);
  if (marked.length > 0 || members.length === 0) return new Set(marked);
  const first = [...members].sort((a, b) => a.joinedAt.localeCompare(b.joinedAt) || a.id.localeCompare(b.id))[0];
  return new Set([first.id]);
}

/** Whether a coach may make themselves admin: no admin has used the app for `ADMIN_AWAY_DAYS`. */
export function canClaimAdmin(members: MemberView[], now = new Date()): boolean {
  const admins = adminIds(members);
  const cutoff = now.getTime() - ADMIN_AWAY_DAYS * 86_400_000;
  return members.filter((m) => admins.has(m.id)).every((m) => Date.parse(m.lastSeenAt) < cutoff);
}

export interface TeamView {
  id: string;
  name: string;
  /** Secret code in the invite link. */
  inviteCode: string;
  /** Bumped on every change to the team. */
  version: number;
  /** The caller's member id. */
  you: string;
  members: MemberView[];
  players: Player[];
  match: MatchState;
  /** Played matches, oldest first. Missing from servers older than season fairness. */
  played?: PlayedMatch[];
}

/** An earlier version of a played match, kept when a coach changed it. */
export interface PlayedVersion {
  match: PlayedMatch;
  /** When a newer version replaced it. */
  replacedAt: string;
}

/** A played match a coach deleted, kept for a while so it can be restored. */
export interface DeletedPlayed {
  match: PlayedMatch;
  deletedAt: string;
  /** The coach's name. */
  deletedBy: string;
}

/** Deleted matches can be restored for this many days. */
export const DELETED_KEEP_DAYS = 60;
/** Earlier versions kept per played match. */
export const MAX_VERSIONS = 20;

/** Answer to creating or joining a team: the team and this device's member token. */
export interface TeamWithToken {
  team: TeamView;
  token: string;
}

/** Answer to a poll: unchanged since the version the app has, or the whole team. */
export type PollResult = { unchanged: true; version: number } | { team: TeamView };

export interface InvitePreview {
  teamName: string;
  playerCount: number;
  memberCount: number;
}
