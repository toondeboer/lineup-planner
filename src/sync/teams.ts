import { Platform } from 'react-native';
import type { DeletedPlayed, MemberView, PlayedVersion } from '../core';
import { getStrings } from '../i18n';
import { emptySync } from '../state/persisted';
import { allTeams, MAX_TEAMS, useStore } from '../state/store';
import { api, ApiError, inviteUrl } from './api';
import { toLink } from './helpers';

/** Team actions: each calls the API and updates the store. Errors are thrown as `ApiError`. */

/** Shares this device's squad and match as a new team. */
export async function createTeam(name: string, displayName: string) {
  const { squad, match, played, connectTeam } = useStore.getState();
  const result = await api.createTeam({ name, displayName, squad, match });
  // the played matches go up one by one afterwards, as unsaved changes
  connectTeam(toLink(result), result.team.players, result.team.match, played, {
    ...emptySync,
    dirtyPlayedIds: played.map((m) => m.id),
  });
}

/** The phone already has `MAX_TEAMS`: joining would need another one. */
export class TooManyTeamsError extends Error {
  constructor() {
    super('too_many_teams');
  }
}

/**
 * Whether joining a team keeps the open team: it does unless that team is still empty (no players of the
 * coach's own, no played matches, not shared), which the joined team then fills.
 */
export function joinKeepsOpenTeam(): boolean {
  const s = useStore.getState();
  return s.team !== null || s.squad.some((p) => !p.isDemo) || s.played.length > 0;
}

/** Joins a team, as a new team on this phone (the open one stays as it is, unless it's still empty). */
export async function joinTeam(code: string, displayName: string) {
  const keep = joinKeepsOpenTeam();
  if (keep && useStore.getState().otherTeams.length + 1 >= MAX_TEAMS) throw new TooManyTeamsError();
  const result = await api.joinTeam(code, displayName);
  // already in this team on this phone: open it, and undo the extra membership the join just made
  const known = allTeams(useStore.getState()).find((t) => t.team?.id === result.team.id);
  if (known) {
    await api.removeMember(result.token, result.team.you).catch(() => undefined);
    if (!known.open) useStore.getState().switchTeam(known.key);
    return;
  }
  if (keep) useStore.getState().addTeam('');
  useStore.getState().connectTeam(toLink(result), result.team.players, result.team.match, result.team.played ?? []);
}

/** The team's members, newest data from the server. */
export async function loadMembers(): Promise<MemberView[]> {
  const { team } = useStore.getState();
  if (!team) return [];
  const result = await withAccessCheck(() => api.getTeam(team.token, 0));
  return 'team' in result ? result.team.members : [];
}

/** Earlier versions of a played match, newest first. */
export async function loadVersions(matchId: string): Promise<PlayedVersion[]> {
  const team = requireTeam();
  return (await withAccessCheck(() => api.playedVersions(team.token, matchId))).versions;
}

/** Played matches deleted recently, which can still be restored. */
export async function loadDeleted(): Promise<DeletedPlayed[]> {
  const team = requireTeam();
  return (await withAccessCheck(() => api.deletedPlayed(team.token))).deleted;
}

export async function setAdmin(memberId: string, admin: boolean) {
  const team = requireTeam();
  await withAccessCheck(() => api.setAdmin(team.token, memberId, admin));
  if (memberId === team.memberId) useStore.getState().updateTeam({ admin });
}

export async function claimAdmin() {
  const team = requireTeam();
  await withAccessCheck(() => api.claimAdmin(team.token));
  useStore.getState().updateTeam({ admin: true });
}

export async function resetInvite() {
  const team = requireTeam();
  const { inviteCode } = await withAccessCheck(() => api.resetInvite(team.token));
  useStore.getState().updateTeam({ inviteCode });
}

export async function removeMember(memberId: string) {
  const team = requireTeam();
  await withAccessCheck(() => api.removeMember(team.token, memberId));
}

/** Leaves the team. The squad and match stay on this device as a local copy. */
export async function leaveTeam() {
  const team = requireTeam();
  try {
    await api.removeMember(team.token, team.memberId);
  } catch (e) {
    // already out of the team: leaving locally is all that's left to do
    if (!(e instanceof ApiError && e.lostAccess)) throw e;
  }
  useStore.getState().disconnectTeam();
}

export async function deleteTeamForEveryone(confirmName: string) {
  const team = requireTeam();
  await withAccessCheck(() => api.deleteTeam(team.token, confirmName));
  useStore.getState().disconnectTeam();
}

/** The link to share, for the current build: this site on the web, the configured site in the apps. */
export function currentInviteUrl(code: string) {
  const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : process.env.EXPO_PUBLIC_WEB_URL;
  return inviteUrl(code, origin);
}

/** A readable message for a failed team action. */
export function errorMessage(e: unknown): string {
  const t = getStrings().errors;
  if (e instanceof TooManyTeamsError) return t.tooManyTeams(MAX_TEAMS);
  if (!(e instanceof ApiError)) return t.generic;
  if (e.status === 0) return t.offline;
  if (e.lostAccess) return t.lostAccess;
  switch (e.code) {
    case 'invite_not_found':
      return t.inviteNotFound;
    case 'confirm_name_mismatch':
      return t.nameMismatch;
    case 'member_not_found':
      return t.memberNotFound;
    case 'admin_only':
      return t.adminOnly;
    case 'admin_active':
      return t.adminActive;
    case 'last_admin':
      return t.lastAdmin;
    default:
      return e.status >= 500 ? t.server : t.code(e.code);
  }
}

function requireTeam() {
  const { team } = useStore.getState();
  if (!team) throw new ApiError(401, 'unauthorized');
  return team;
}

/** Runs a call; if this device turns out to be out of the team, goes back to local-only. */
async function withAccessCheck<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (e) {
    if (e instanceof ApiError && e.lostAccess) useStore.getState().disconnectTeam();
    throw e;
  }
}
