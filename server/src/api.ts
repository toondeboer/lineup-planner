import { withoutPlayer, type MatchState } from '../../src/core/match';
import type { PlayedMatch } from '../../src/core/season';
import { adminIds, canClaimAdmin, type TeamView } from '../../src/core/sharing';
import { bearerToken, hashToken, isInviteCode, newId, newInviteCode, newToken } from './auth';
import { TeamGoneError, type Member, type Repo, type TeamData } from './model';
import * as v from './validate';

export interface ApiRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  /** Header names in lower case. */
  headers: Record<string, string | undefined>;
  body?: string;
}

export interface ApiResponse {
  status: number;
  body: unknown;
}

export interface Deps {
  repo: Repo;
  now: () => Date;
}

class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
  ) {
    super(code);
  }
}

/** A member's last-seen time is written at most this often. */
const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

interface Caller {
  teamId: string;
  memberId: string;
  tokenHash: string;
  lastSeenAt: string;
}

interface Ctx {
  req: ApiRequest;
  deps: Deps;
  params: string[];
  body: () => Record<string, unknown>;
  /** The authenticated member; only set on routes that need a token. */
  caller: Caller;
}

type Handler = (ctx: Ctx) => Promise<ApiResponse>;

const ok = (body: unknown, status = 200): ApiResponse => ({ status, body });

const PUBLIC = false;
const MEMBERS = true;

const routes: [method: string, path: RegExp, needsToken: boolean, handler: Handler][] = [
  ['POST', /^\/teams$/, PUBLIC, createTeam],
  ['GET', /^\/invites\/([^/]+)$/, PUBLIC, previewInvite],
  ['POST', /^\/invites\/([^/]+)\/join$/, PUBLIC, joinTeam],
  ['GET', /^\/team$/, MEMBERS, getTeam],
  ['PATCH', /^\/team$/, MEMBERS, renameTeam],
  ['DELETE', /^\/team$/, MEMBERS, deleteTeam],
  ['POST', /^\/team\/invite$/, MEMBERS, resetInvite],
  ['PUT', /^\/players\/([^/]+)$/, MEMBERS, putPlayer],
  ['DELETE', /^\/players\/([^/]+)$/, MEMBERS, deletePlayer],
  ['PATCH', /^\/match$/, MEMBERS, patchMatch],
  ['PUT', /^\/played\/([^/]+)$/, MEMBERS, putPlayed],
  ['DELETE', /^\/played\/([^/]+)$/, MEMBERS, deletePlayed],
  ['GET', /^\/played\/([^/]+)\/versions$/, MEMBERS, playedVersions],
  ['GET', /^\/deleted-played$/, MEMBERS, deletedPlayed],
  ['POST', /^\/members\/me\/admin$/, MEMBERS, claimAdmin],
  ['PATCH', /^\/members\/([^/]+)$/, MEMBERS, setAdmin],
  ['DELETE', /^\/members\/([^/]+)$/, MEMBERS, removeMember],
];

/** Handles one API request. Never throws: errors become `{ error: <code> }` responses. */
export async function handle(req: ApiRequest, deps: Deps): Promise<ApiResponse> {
  try {
    if (req.method === 'OPTIONS') return ok(null, 204);
    const route = findRoute(req);
    // authenticate before looking at the body, so strangers learn nothing about the request format
    const caller = route.needsToken ? await authenticate(req, deps.repo) : NO_CALLER;
    let parsed: Record<string, unknown> | undefined;
    return await route.handler({
      req,
      deps,
      params: route.params,
      body: () => (parsed ??= parseBody(req.body)),
      caller,
    });
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: e.code } };
    if (e instanceof v.InvalidError) return { status: 400, body: { error: e.message } };
    if (e instanceof TeamGoneError) return { status: 404, body: { error: 'team_not_found' } };
    // log the kind of failure only: messages could contain request data
    console.error('unexpected error', e instanceof Error ? e.name : typeof e);
    return { status: 500, body: { error: 'internal' } };
  }
}

const NO_CALLER: Caller = { teamId: '', memberId: '', tokenHash: '', lastSeenAt: '' };

function findRoute(req: ApiRequest): { handler: Handler; needsToken: boolean; params: string[] } {
  let pathMatched = false;
  for (const [method, pattern, needsToken, handler] of routes) {
    const m = req.path.match(pattern);
    if (!m) continue;
    pathMatched = true;
    if (method === req.method) return { handler, needsToken, params: m.slice(1).map(decodeParam) };
  }
  throw pathMatched ? new HttpError(405, 'method_not_allowed') : new HttpError(404, 'not_found');
}

function decodeParam(param: string): string {
  try {
    return decodeURIComponent(param);
  } catch {
    throw new HttpError(404, 'not_found');
  }
}

function parseBody(body: string | undefined): Record<string, unknown> {
  if (!body) return {};
  if (Buffer.byteLength(body) > v.LIMITS.bodyBytes) throw new HttpError(413, 'body_too_large');
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new HttpError(400, 'invalid_json');
  }
  return v.object(json);
}

/** The caller's team comes from their token only, never from the request. */
async function authenticate(req: ApiRequest, repo: Repo): Promise<Caller> {
  const token = bearerToken(req.headers.authorization);
  if (!token) throw new HttpError(401, 'unauthorized');
  const tokenHash = hashToken(token);
  const record = await repo.token(tokenHash);
  if (!record) throw new HttpError(401, 'unauthorized');
  return { ...record, tokenHash };
}

function newMember(displayName: string, at: string): { member: Member; token: string } {
  const token = newToken();
  return {
    token,
    member: { id: newId(), displayName, joinedAt: at, lastSeenAt: at, tokenHash: hashToken(token) },
  };
}

async function loadTeam(repo: Repo, teamId: string): Promise<TeamData> {
  const team = await repo.team(teamId);
  if (!team) throw new TeamGoneError();
  return team;
}

/** Admin-only actions: deleting history, starting a season, removing coaches, deleting the team. */
function requireAdmin(team: TeamData, caller: Caller) {
  if (!adminIds(team.members).has(caller.memberId)) throw new HttpError(403, 'admin_only');
}

function view(team: TeamData, you: string): TeamView {
  const admins = adminIds(team.members);
  return {
    id: team.meta.id,
    name: team.meta.name,
    inviteCode: team.meta.inviteCode,
    version: team.meta.version,
    you,
    members: team.members.map(({ id, displayName, joinedAt, lastSeenAt }) => ({
      id,
      displayName,
      joinedAt,
      lastSeenAt,
      admin: admins.has(id),
    })),
    players: team.players,
    match: team.match,
    played: team.played,
  };
}

async function inviteTeamId(repo: Repo, code: string): Promise<string> {
  const teamId = isInviteCode(code) ? await repo.teamIdForInvite(code) : undefined;
  if (!teamId) throw new HttpError(404, 'invite_not_found');
  return teamId;
}

// --- routes ---

async function createTeam({ body, deps }: Ctx) {
  const b = body();
  const name = v.text(b.name, 'name', v.LIMITS.teamName);
  const displayName = v.text(b.displayName, 'displayName', v.LIMITS.displayName);
  const players = b.squad === undefined ? [] : v.squad(b.squad);
  const match = v.match(b.match);
  const at = deps.now().toISOString();
  const { member, token } = newMember(displayName, at);
  // whoever shares the team first is its admin
  member.admin = true;
  const team: TeamData = {
    meta: { id: newId(), name, inviteCode: newInviteCode(), version: 1, createdAt: at },
    members: [member],
    players,
    match,
    // played matches follow one by one, like edits (they could be too many for one request)
    played: [],
  };
  await deps.repo.createTeam(team);
  return ok({ team: view(team, member.id), token }, 201);
}

async function previewInvite({ deps, params: [code] }: Ctx) {
  const team = await loadTeam(deps.repo, await inviteTeamId(deps.repo, code));
  return ok({ teamName: team.meta.name, playerCount: team.players.length, memberCount: team.members.length });
}

async function joinTeam({ body, deps, params: [code] }: Ctx) {
  const displayName = v.text(body().displayName, 'displayName', v.LIMITS.displayName);
  const teamId = await inviteTeamId(deps.repo, code);
  const { member, token } = newMember(displayName, deps.now().toISOString());
  await deps.repo.addMember(teamId, member);
  return ok({ team: view(await loadTeam(deps.repo, teamId), member.id), token }, 201);
}

async function getTeam({ req, deps, caller }: Ctx) {
  const c = caller;
  const now = deps.now();
  if (now.getTime() - Date.parse(c.lastSeenAt) >= TOUCH_INTERVAL_MS) {
    await deps.repo.touch(c.teamId, { id: c.memberId, tokenHash: c.tokenHash }, now.toISOString());
  }
  const since = Number(req.query.since);
  const meta = await deps.repo.meta(c.teamId);
  if (!meta) throw new TeamGoneError();
  if (meta.version === since) return ok({ unchanged: true, version: meta.version });
  return ok({ team: view(await loadTeam(deps.repo, c.teamId), c.memberId) });
}

async function renameTeam({ body, deps, caller }: Ctx) {
  const name = v.text(body().name, 'name', v.LIMITS.teamName);
  return ok({ version: await deps.repo.rename(caller.teamId, name) });
}

async function deleteTeam({ body, deps, caller }: Ctx) {
  const confirmName = v.text(body().confirmName, 'confirmName', v.LIMITS.teamName);
  const team = await loadTeam(deps.repo, caller.teamId);
  requireAdmin(team, caller);
  if (confirmName.toLocaleLowerCase() !== team.meta.name.toLocaleLowerCase()) {
    throw new HttpError(400, 'confirm_name_mismatch');
  }
  await deps.repo.deleteTeam(team);
  return ok({ deleted: true });
}

async function resetInvite({ deps, caller }: Ctx) {
  const { teamId } = caller;
  const meta = await deps.repo.meta(teamId);
  if (!meta) throw new TeamGoneError();
  const inviteCode = newInviteCode();
  const version = await deps.repo.resetInvite(teamId, meta.inviteCode, inviteCode);
  return ok({ inviteCode, version });
}

async function putPlayer({ body, deps, caller, params: [playerId] }: Ctx) {
  const p = v.player({ ...body(), id: v.id(playerId) });
  return ok({ version: await deps.repo.putPlayer(caller.teamId, p) });
}

async function deletePlayer({ deps, caller, params: [playerId] }: Ctx) {
  const id = v.id(playerId);
  const { teamId } = caller;
  const { match } = await loadTeam(deps.repo, teamId);
  const after = withoutPlayer(match, id);
  const changed = Object.fromEntries(
    (['availableIds', 'guests', 'goalkeeperIds', 'pinned', 'tempRatings', 'fullTimeIds', 'benchIds'] as const)
      .filter((k) => JSON.stringify(after[k]) !== JSON.stringify(match[k]))
      .map((k) => [k, after[k]]),
  ) as Partial<MatchState>;
  return ok({ version: await deps.repo.deletePlayer(teamId, id, changed) });
}

async function patchMatch({ body, deps, caller }: Ctx) {
  const fields = v.matchFields(body());
  // which matches count for the season is the admins' call
  if ('seasonStart' in fields) requireAdmin(await loadTeam(deps.repo, caller.teamId), caller);
  return ok({ version: await deps.repo.patchMatch(caller.teamId, fields) });
}

/** JSON with object keys sorted: DynamoDB doesn't keep the order of keys in a stored object. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    return `{${entries
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/** A played match without who saved it when, to tell whether anything really changed. */
const content = ({ changedBy: _by, changedAt: _at, ...rest }: PlayedMatch) => stableJson(rest);

const nameOf = (team: TeamData, memberId: string) => team.members.find((m) => m.id === memberId)?.displayName ?? '';

/** Saves a played match (anyone may), keeping the version it replaces so it can be restored. */
async function putPlayed({ body, deps, caller, params: [matchId] }: Ctx) {
  const played = v.playedMatch({ ...body(), id: v.id(matchId) });
  const team = await loadTeam(deps.repo, caller.teamId);
  const now = deps.now().toISOString();
  const current = team.played.find((m) => m.id === played.id);
  if (current && content(current) === content(played)) return ok({ version: team.meta.version });
  const saved: PlayedMatch = { ...played, changedBy: nameOf(team, caller.memberId), changedAt: now };
  const previous = current ? { match: current, replacedAt: now } : undefined;
  return ok({ version: await deps.repo.putPlayed(caller.teamId, saved, previous) });
}

/** Deletes a played match (admins only). It stays restorable for a while. */
async function deletePlayed({ deps, caller, params: [matchId] }: Ctx) {
  const id = v.id(matchId);
  const team = await loadTeam(deps.repo, caller.teamId);
  requireAdmin(team, caller);
  const current = team.played.find((m) => m.id === id);
  const deleted = current && { match: current, deletedAt: deps.now().toISOString(), deletedBy: nameOf(team, caller.memberId) };
  return ok({ version: await deps.repo.deletePlayed(caller.teamId, id, deleted) });
}

async function playedVersions({ deps, caller, params: [matchId] }: Ctx) {
  return ok({ versions: await deps.repo.playedVersions(caller.teamId, v.id(matchId)) });
}

async function deletedPlayed({ deps, caller }: Ctx) {
  return ok({ deleted: await deps.repo.deletedPlayed(caller.teamId, deps.now()) });
}

/** Makes a coach admin or not (admins only); the last admin stays. */
async function setAdmin({ body, deps, caller, params: [memberId] }: Ctx) {
  const admin = body().admin;
  if (typeof admin !== 'boolean') throw new v.InvalidError('admin');
  const team = await loadTeam(deps.repo, caller.teamId);
  requireAdmin(team, caller);
  const member = team.members.find((m) => m.id === memberId);
  if (!member) throw new HttpError(404, 'member_not_found');
  const admins = adminIds(team.members);
  if (!admin && admins.has(member.id) && admins.size === 1) throw new HttpError(400, 'last_admin');
  // a team that never had an admin marked: mark the one it has now, so taking it away is explicit
  if (team.members.every((m) => !m.admin)) for (const id of admins) await deps.repo.setAdmin(caller.teamId, id, true);
  return ok({ version: await deps.repo.setAdmin(caller.teamId, member.id, admin) });
}

/** A coach becomes admin when no admin has used the app for a while (a lost or replaced phone). */
async function claimAdmin({ deps, caller }: Ctx) {
  const team = await loadTeam(deps.repo, caller.teamId);
  if (adminIds(team.members).has(caller.memberId)) return ok({ version: team.meta.version });
  if (!canClaimAdmin(view(team, caller.memberId).members, deps.now())) throw new HttpError(403, 'admin_active');
  return ok({ version: await deps.repo.setAdmin(caller.teamId, caller.memberId, true) });
}

async function removeMember({ deps, caller, params: [memberId] }: Ctx) {
  const team = await loadTeam(deps.repo, caller.teamId);
  const member = team.members.find((m) => m.id === memberId);
  if (!member) throw new HttpError(404, 'member_not_found');
  // anyone may leave; removing someone else is for admins
  if (member.id !== caller.memberId) requireAdmin(team, caller);
  if (team.members.length === 1) {
    // the last member leaving deletes the team and everything in it
    await deps.repo.deleteTeam(team);
    return ok({ deleted: true });
  }
  return ok({ version: await deps.repo.removeMember(team.meta.id, member) });
}
