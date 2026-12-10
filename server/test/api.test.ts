import { describe, expect, it } from 'vitest';
import type { Player } from '../../src/core/types';
import type { TeamView } from '../../src/core/sharing';
import { handle } from '../src/api';
import { hashToken } from '../src/auth';
import { newRepo } from './repo';

const START = Date.parse('2026-11-25T12:00:00Z');

async function setup() {
  const repo = await newRepo();
  let time = START;
  const deps = { repo, now: () => new Date(time) };
  const call = (
    method: string,
    path: string,
    opts: { token?: string; body?: unknown; rawBody?: string; query?: Record<string, string> } = {},
  ) =>
    handle(
      {
        method,
        path,
        query: opts.query ?? {},
        headers: opts.token ? { authorization: `Bearer ${opts.token}` } : {},
        body: opts.rawBody ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
      },
      deps,
    );
  return { repo, call, advance: (ms: number) => (time += ms) };
}

const squad: Player[] = [
  { id: 'p1', name: 'Noah', ratings: { CB: 3, LB: 1 } },
  { id: 'p2', name: 'Sam', ratings: { GK: 3 } },
  { id: 'p3', name: 'Bram', ratings: { ST: 3 }, isDemo: true },
];

type Created = { team: TeamView; token: string };

type T = Awaited<ReturnType<typeof setup>>;

async function createTeam(t: T, name = 'JO17-1') {
  const res = await t.call('POST', '/teams', {
    body: { name, displayName: 'Coach A', squad, match: { availableIds: ['p1', 'p2', 'p3'], pinned: { ST: 'p3' } } },
  });
  expect(res.status).toBe(201);
  return res.body as Created;
}

async function join(t: T, code: string, displayName = 'Coach B') {
  t.advance(1000);
  const res = await t.call('POST', `/invites/${code}/join`, { body: { displayName } });
  expect(res.status).toBe(201);
  return res.body as Created;
}

const teamOf = async (t: T, token: string) =>
  ((await t.call('GET', '/team', { token })).body as { team: TeamView }).team;

describe('creating a team', () => {
  it('stores the squad and match and returns the team with a token and an invite code', async () => {
    const t = await setup();
    const { team, token } = await createTeam(t);
    expect(team.name).toBe('JO17-1');
    expect(team.version).toBe(1);
    expect(team.inviteCode).toMatch(/^[0-9a-f]{32}$/);
    expect(team.players).toEqual(squad);
    expect(team.match).toMatchObject({ availableIds: ['p1', 'p2', 'p3'], pinned: { ST: 'p3' }, formationId: '433' });
    expect(team.members).toEqual([
      { id: team.you, displayName: 'Coach A', joinedAt: '2026-11-25T12:00:00.000Z', lastSeenAt: '2026-11-25T12:00:00.000Z', admin: true },
    ]);
    expect(token.length).toBeGreaterThanOrEqual(40);
  });

  it('stores only a hash of the token', async () => {
    const t = await setup();
    const { team, token } = await createTeam(t);
    const stored = JSON.stringify(await t.repo.team(team.id));
    expect(stored).not.toContain(token);
    expect(stored).toContain(hashToken(token));
  });

  it('works without a squad or match', async () => {
    const t = await setup();
    const res = await t.call('POST', '/teams', { body: { name: 'Veterans', displayName: 'Kim' } });
    expect(res.status).toBe(201);
    expect((res.body as Created).team).toMatchObject({ players: [], match: { availableIds: [], tempRatings: {} } });
  });

  it.each([
    [{ displayName: 'A' }, 'invalid_name'],
    [{ name: '   ', displayName: 'A' }, 'invalid_name'],
    [{ name: 'x'.repeat(61), displayName: 'A' }, 'invalid_name'],
    [{ name: 'Team' }, 'invalid_displayName'],
    [{ name: 'Team', displayName: 'A', squad: [{ id: 'p1', name: 'N', ratings: { CB: 4 } }] }, 'invalid_squad'],
    [{ name: 'Team', displayName: 'A', squad: [{ id: 'p1', name: 'N', ratings: { XX: 1 } }] }, 'invalid_squad'],
    [{ name: 'Team', displayName: 'A', squad: [squad[0], squad[0]] }, 'invalid_squad'],
    [{ name: 'Team', displayName: 'A', squad: [{ ...squad[0], id: 'a b' }] }, 'invalid_squad'],
    [{ name: 'Team', displayName: 'A', match: { rotation: 'random' } }, 'invalid_rotation'],
    [{ name: 'Team', displayName: 'A', match: { hacked: true } }, 'invalid_match'],
    [{ name: 'Team', displayName: 'A', match: { tempRatings: { p1: { ST: 5 } } } }, 'invalid_tempRatings'],
    [{ name: 'Team', displayName: 'A', match: { tempRatings: { 'a b': { ST: 1 } } } }, 'invalid_tempRatings'],
    [{ name: 'Team', displayName: 'A', match: { tempRatings: [] } }, 'invalid_tempRatings'],
  ])('rejects %j with %s', async (body, error) => {
    const res = await (await setup()).call('POST', '/teams', { body });
    expect(res).toEqual({ status: 400, body: { error } });
  });

  it('rejects bodies that are not JSON objects or are too large', async () => {
    const t = await setup();
    expect((await t.call('POST', '/teams', { rawBody: '{nope' })).body).toEqual({ error: 'invalid_json' });
    expect((await t.call('POST', '/teams', { rawBody: '[1]' })).body).toEqual({ error: 'invalid_body' });
    expect((await t.call('POST', '/teams', { rawBody: 'x'.repeat(70_000) })).status).toBe(413);
  });
});

describe('invites', () => {
  it('shows a preview for a valid code', async () => {
    const t = await setup();
    const { team } = await createTeam(t);
    const res = await t.call('GET', `/invites/${team.inviteCode}`);
    expect(res).toEqual({ status: 200, body: { teamName: 'JO17-1', playerCount: 3, memberCount: 1 } });
  });

  it('gives 404 for unknown and malformed codes', async () => {
    const t = await setup();
    await createTeam(t);
    for (const code of ['0'.repeat(32), 'abc', '../team']) {
      expect((await t.call('GET', `/invites/${encodeURIComponent(code)}`)).status).toBe(404);
      expect((await t.call('POST', `/invites/${encodeURIComponent(code)}/join`, { body: { displayName: 'X' } })).status).toBe(404);
    }
  });

  it('lets a new member join and edit the team', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const b = await join(t, a.team.inviteCode);
    expect(b.team.id).toBe(a.team.id);
    expect(b.team.members.map((m) => m.displayName)).toEqual(['Coach A', 'Coach B']);
    expect(b.team.version).toBe(2);
    const put = await t.call('PUT', '/players/p9', { token: b.token, body: { name: 'Luuk', ratings: { CM: 3 } } });
    expect(put).toEqual({ status: 200, body: { version: 3 } });
    expect((await teamOf(t, a.token)).players.map((p) => p.name)).toContain('Luuk');
  });

  it('resetting the link stops the old code but keeps existing members', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const b = await join(t, a.team.inviteCode);
    const res = await t.call('POST', '/team/invite', { token: b.token });
    const { inviteCode } = res.body as { inviteCode: string };
    expect(inviteCode).not.toBe(a.team.inviteCode);
    expect((await t.call('GET', `/invites/${a.team.inviteCode}`)).status).toBe(404);
    expect((await t.call('GET', `/invites/${inviteCode}`)).status).toBe(200);
    expect((await t.call('GET', '/team', { token: a.token })).status).toBe(200);
    expect((await teamOf(t, a.token)).inviteCode).toBe(inviteCode);
  });
});

describe('authentication', () => {
  it.each([
    ['no header', {}],
    ['an unknown token', { authorization: `Bearer ${'x'.repeat(43)}` }],
    ['a malformed header', { authorization: 'Basic abc' }],
  ])('refuses %s', async (_, headers) => {
    const t = await setup();
    await createTeam(t);
    for (const [method, path] of [
      ['GET', '/team'],
      ['PATCH', '/match'],
      ['PUT', '/players/p1'],
      ['DELETE', '/team'],
    ]) {
      const res = await handle({ method, path, query: {}, headers, body: '{}' }, { repo: t.repo, now: () => new Date() });
      expect(res).toEqual({ status: 401, body: { error: 'unauthorized' } });
    }
  });

  it("never lets one team see or change another team's data", async () => {
    const t = await setup();
    const a = await createTeam(t, 'Team A');
    const b = await createTeam(t, 'Team B');

    expect((await teamOf(t, a.token)).name).toBe('Team A');
    // a member id of team B is unknown to team A
    expect((await t.call('DELETE', `/members/${b.team.you}`, { token: a.token })).status).toBe(404);
    // writes with A's token land in team A, whatever ids they use
    await t.call('PUT', '/players/p1', { token: a.token, body: { name: 'Renamed', ratings: {} } });
    await t.call('DELETE', '/players/p2', { token: a.token });
    await t.call('PATCH', '/match', { token: a.token, body: { formationId: '442' } });
    const teamB = await teamOf(t, b.token);
    expect(teamB.players).toEqual(squad);
    expect(teamB.match.formationId).toBe('433');
    expect(teamB.version).toBe(1);
    // deleting needs the caller's own team name
    expect((await t.call('DELETE', '/team', { token: a.token, body: { confirmName: 'Team B' } })).status).toBe(400);
    expect((await t.call('GET', '/team', { token: b.token })).status).toBe(200);
  });
});

describe('polling', () => {
  it('answers "unchanged" while the version is the same, and the full team once it changes', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const b = await join(t, a.team.inviteCode);
    const poll = (since: number) => t.call('GET', '/team', { token: a.token, query: { since: String(since) } });
    expect((await poll(2)).body).toEqual({ unchanged: true, version: 2 });
    await t.call('PATCH', '/match', { token: b.token, body: { formationId: '442' } });
    const changed = (await poll(2)).body as { team: TeamView };
    expect(changed.team.version).toBe(3);
    expect(changed.team.match.formationId).toBe('442');
    expect(changed.team.you).toBe(a.team.you);
  });

  it('records when a member was last seen, at most once an hour, without bumping the version', async () => {
    const t = await setup();
    const a = await createTeam(t);
    t.advance(30 * 60 * 1000);
    expect((await teamOf(t, a.token)).members[0].lastSeenAt).toBe('2026-11-25T12:00:00.000Z');
    t.advance(31 * 60 * 1000);
    const team = await teamOf(t, a.token);
    expect(team.members[0].lastSeenAt).toBe('2026-11-25T13:01:00.000Z');
    expect(team.version).toBe(1);
  });
});

describe('players and match', () => {
  it('uses the id from the path and drops unknown fields', async () => {
    const t = await setup();
    const a = await createTeam(t);
    await t.call('PUT', '/players/p1', { token: a.token, body: { id: 'other', name: ' Noah B ', ratings: { CB: 2 }, admin: true } });
    const p1 = (await teamOf(t, a.token)).players.find((p) => p.id === 'p1');
    expect(p1).toEqual({ id: 'p1', name: 'Noah B', ratings: { CB: 2 } });
    expect((await teamOf(t, a.token)).players.some((p) => p.id === 'other')).toBe(false);
  });

  it('removes a deleted player from the match as well', async () => {
    const t = await setup();
    const a = await createTeam(t);
    await t.call('PATCH', '/match', { token: a.token, body: { goalkeeperIds: ['p2'], tempRatings: { p3: { RB: 1 }, p1: { ST: 2 } } } });
    await t.call('DELETE', '/players/p3', { token: a.token });
    const team = await teamOf(t, a.token);
    expect(team.players.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(team.match).toMatchObject({ availableIds: ['p1', 'p2'], pinned: {}, goalkeeperIds: ['p2'], tempRatings: { p1: { ST: 2 } } });
  });

  it('stores temporary ratings for the match', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const res = await t.call('PATCH', '/match', { token: a.token, body: { tempRatings: { p1: { RB: 1, LB: 2 } } } });
    expect(res.status).toBe(200);
    expect((await teamOf(t, a.token)).match.tempRatings).toEqual({ p1: { RB: 1, LB: 2 } });
  });

  it('changes only the match fields that are sent', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const b = await join(t, a.team.inviteCode);
    await t.call('PATCH', '/match', { token: a.token, body: { formationId: '442' } });
    await t.call('PATCH', '/match', { token: b.token, body: { strictSwaps: true } });
    expect((await teamOf(t, a.token)).match).toMatchObject({ formationId: '442', strictSwaps: true, pinned: { ST: 'p3' } });
  });

  it('keeps every change and gives each its own version when coaches save at the same moment', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const names = ['Anna', 'Ben', 'Cas', 'Dirk', 'Eva'];
    const results = await Promise.all(
      names.map((name, i) => t.call('PUT', `/players/n${i}`, { token: a.token, body: { name, ratings: {} } })),
    );
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(results.map((r) => (r.body as { version: number }).version).sort()).toEqual([2, 3, 4, 5, 6]);
    const team = await teamOf(t, a.token);
    expect(team.version).toBe(6);
    expect(team.players.map((p) => p.name)).toEqual(expect.arrayContaining(names));
    // new players come after the original squad
    expect(team.players.slice(0, 3)).toEqual(squad);
  });

  it('rejects unknown or empty match changes', async () => {
    const t = await setup();
    const a = await createTeam(t);
    expect((await t.call('PATCH', '/match', { token: a.token, body: {} })).body).toEqual({ error: 'invalid_match' });
    expect((await t.call('PATCH', '/match', { token: a.token, body: { seed: -1 } })).body).toEqual({ error: 'invalid_seed' });
    expect((await t.call('PATCH', '/match', { token: a.token, body: { goalkeeperIds: ['a', 'b', 'c'] } })).status).toBe(400);
  });

  it('renames the team', async () => {
    const t = await setup();
    const a = await createTeam(t);
    expect((await t.call('PATCH', '/team', { token: a.token, body: { name: 'JO17-2' } })).body).toEqual({ version: 2 });
    expect((await teamOf(t, a.token)).name).toBe('JO17-2');
  });
});

describe('played matches', () => {
  const played = (date: string, p1 = 90) => ({
    date,
    matchMinutes: 90,
    players: { p1: { played: p1, bench: 90 - p1, benchStart: p1 < 90 }, p3: { played: 45, bench: 45, benchStart: true } },
  });

  it('stores played matches oldest first, replaces and deletes them, and bumps the version', async () => {
    const t = await setup();
    const a = await createTeam(t);
    expect((await teamOf(t, a.token)).played).toEqual([]);
    expect((await t.call('PUT', '/played/m2', { token: a.token, body: played('2026-09-13') })).body).toEqual({ version: 2 });
    expect((await t.call('PUT', '/played/m1', { token: a.token, body: { ...played('2026-09-06'), extra: 1 } })).status).toBe(200);
    expect((await t.call('PUT', '/played/m1', { token: a.token, body: played('2026-09-06', 60) })).status).toBe(200);
    let team = await teamOf(t, a.token);
    expect(team.played?.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(team.played?.[0]).toEqual({ id: 'm1', ...played('2026-09-06', 60), changedBy: 'Coach A', changedAt: '2026-11-25T12:00:00.000Z' });
    expect((await t.call('DELETE', '/played/m1', { token: a.token })).body).toEqual({ version: 5 });
    team = await teamOf(t, a.token);
    expect(team.played?.map((m) => m.id)).toEqual(['m2']);
  });

  it('keeps the season start with the match', async () => {
    const t = await setup();
    const a = await createTeam(t);
    expect((await t.call('PATCH', '/match', { token: a.token, body: { seasonStart: '2026-08-01' } })).status).toBe(200);
    expect((await teamOf(t, a.token)).match.seasonStart).toBe('2026-08-01');
    expect((await t.call('PATCH', '/match', { token: a.token, body: { seasonStart: '' } })).status).toBe(200);
  });

  it('keeps the match format, and refuses formats the app does not plan for', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const patch = (body: object) => t.call('PATCH', '/match', { token: a.token, body });
    expect((await patch({ formationId: '8-331', periods: 4, periodMinutes: 15 })).status).toBe(200);
    expect((await teamOf(t, a.token)).match).toMatchObject({ formationId: '8-331', periods: 4, periodMinutes: 15 });
    expect(await patch({ periods: 3 })).toEqual({ status: 400, body: { error: 'invalid_periods' } });
    expect(await patch({ periodMinutes: 4 })).toEqual({ status: 400, body: { error: 'invalid_periodMinutes' } });
    expect(await patch({ periodMinutes: 61 })).toEqual({ status: 400, body: { error: 'invalid_periodMinutes' } });
    expect(await patch({ periods: 4, periodMinutes: 31 })).toEqual({ status: 400, body: { error: 'invalid_periodMinutes' } });
    expect((await patch({ periods: 2, periodMinutes: 60 })).status).toBe(200);
  });

  it('keeps player limits and starters, and refuses limits it does not know', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const patch = (body: object) => t.call('PATCH', '/match', { token: a.token, body });
    const limits = { p1: { arrive: 30 }, p2: { leave: 60, max: 40 } };
    expect((await patch({ limits, startIds: ['p3'] })).status).toBe(200);
    expect((await teamOf(t, a.token)).match).toMatchObject({ limits, startIds: ['p3'] });
    for (const bad of [{ p1: { arrive: 30, leave: 60 } }, { p1: { max: 2 } }, { p1: { max: 30, later: 1 } }, { p1: 30 }, []]) {
      expect(await patch({ limits: bad })).toEqual({ status: 400, body: { error: 'invalid_limits' } });
    }
    expect(await patch({ startIds: 'p3' })).toEqual({ status: 400, body: { error: 'invalid_startIds' } });
    // a played match remembers who had a limit
    const res = await t.call('PUT', '/played/m9', {
      token: a.token,
      body: { id: 'm9', date: '2026-09-06', matchMinutes: 90, players: { p1: { played: 45, bench: 15, benchStart: false, limited: true } } },
    });
    expect(res.status).toBe(200);
    expect((await teamOf(t, a.token)).played?.find((m: { id: string }) => m.id === 'm9')?.players.p1.limited).toBe(true);
  });

  it.each([
    [{ ...played('2026-09-06'), date: '6 Sept' }],
    [{ ...played('2026-09-06'), matchMinutes: 0 }],
    [{ ...played('2026-09-06'), players: { p1: { played: 80, bench: 20 } } }],
    [{ ...played('2026-09-06'), players: { p1: { played: -1, bench: 0 } } }],
    [{ ...played('2026-09-06'), players: { 'a b': { played: 1, bench: 0 } } }],
    [{ ...played('2026-09-06'), players: [] }],
  ])('rejects %j', async (body) => {
    const t = await setup();
    const a = await createTeam(t);
    expect(await t.call('PUT', '/played/m1', { token: a.token, body })).toEqual({ status: 400, body: { error: 'invalid_played' } });
  });

  it('goes when the team is deleted', async () => {
    const t = await setup();
    const a = await createTeam(t);
    await t.call('PUT', '/played/m1', { token: a.token, body: played('2026-09-06') });
    await t.call('DELETE', '/team', { token: a.token, body: { confirmName: 'JO17-1' } });
    expect(await t.repo.team(a.team.id)).toBeUndefined();
  });
});

describe('admins and history', () => {
  const played = (p1 = 90) => ({ date: '2026-09-06', matchMinutes: 90, players: { p1: { played: p1, bench: 90 - p1, benchStart: false } } });

  it('keeps earlier versions of a played match, newest first, with who saved them', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const b = await join(t, a.team.inviteCode);
    await t.call('PUT', '/played/m1', { token: a.token, body: played(90) });
    t.advance(60_000);
    await t.call('PUT', '/played/m1', { token: b.token, body: played(60) });
    // saving the same again is not a new version, whatever the order of its fields
    const same = played(60);
    await t.call('PUT', '/played/m1', { token: b.token, body: { players: same.players, matchMinutes: 90, date: same.date } });
    const team = await teamOf(t, a.token);
    expect(team.played?.[0]).toMatchObject({ changedBy: 'Coach B' });
    const res = await t.call('GET', '/played/m1/versions', { token: b.token });
    const versions = (res.body as { versions: { match: { changedBy: string; players: { p1: { played: number } } } }[] }).versions;
    expect(versions).toHaveLength(1);
    expect(versions[0].match).toMatchObject({ changedBy: 'Coach A', players: { p1: { played: 90 } } });
  });

  it('lets only admins delete history, which can then be restored by anyone', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const b = await join(t, a.team.inviteCode);
    await t.call('PUT', '/played/m1', { token: a.token, body: played() });
    expect(await t.call('DELETE', '/played/m1', { token: b.token })).toEqual({ status: 403, body: { error: 'admin_only' } });
    expect((await t.call('PATCH', '/match', { token: b.token, body: { seasonStart: '2026-08-01' } })).status).toBe(403);
    expect((await t.call('DELETE', '/played/m1', { token: a.token })).status).toBe(200);
    const deleted = (await t.call('GET', '/deleted-played', { token: b.token })).body as { deleted: { match: { id: string }; deletedBy: string }[] };
    expect(deleted.deleted).toMatchObject([{ match: { id: 'm1' }, deletedBy: 'Coach A' }]);
    // restoring is saving it again
    await t.call('PUT', '/played/m1', { token: b.token, body: played() });
    expect((await teamOf(t, b.token)).played?.map((m) => m.id)).toEqual(['m1']);
    expect(((await t.call('GET', '/deleted-played', { token: b.token })).body as { deleted: unknown[] }).deleted).toEqual([]);
    // after 60 days a deleted match is gone for good
    await t.call('DELETE', '/played/m1', { token: a.token });
    t.advance(61 * 86_400_000);
    expect(((await t.call('GET', '/deleted-played', { token: b.token })).body as { deleted: unknown[] }).deleted).toEqual([]);
  });

  it('lets admins make others admin, never removes the last admin, and only admins remove coaches', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const b = await join(t, a.team.inviteCode);
    const c = await join(t, a.team.inviteCode, 'Coach C');
    expect((await t.call('DELETE', `/members/${c.team.you}`, { token: b.token })).body).toEqual({ error: 'admin_only' });
    expect((await t.call('PATCH', `/members/${b.team.you}`, { token: b.token, body: { admin: true } })).status).toBe(403);
    expect((await t.call('PATCH', `/members/${a.team.you}`, { token: a.token, body: { admin: false } })).body).toEqual({ error: 'last_admin' });
    expect((await t.call('PATCH', `/members/${b.team.you}`, { token: a.token, body: { admin: true } })).status).toBe(200);
    expect((await teamOf(t, c.token)).members.map((m) => m.admin)).toEqual([true, true, false]);
    expect((await t.call('PATCH', `/members/${a.team.you}`, { token: b.token, body: { admin: false } })).status).toBe(200);
    expect((await t.call('DELETE', `/members/${c.team.you}`, { token: b.token })).status).toBe(200);
    // anyone may leave
    expect((await t.call('DELETE', `/members/${a.team.you}`, { token: a.token })).status).toBe(200);
  });

  it('lets a coach become admin when no admin has used the app for 30 days', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const b = await join(t, a.team.inviteCode);
    expect((await t.call('POST', '/members/me/admin', { token: b.token })).body).toEqual({ error: 'admin_active' });
    t.advance(31 * 86_400_000);
    expect((await t.call('POST', '/members/me/admin', { token: b.token })).status).toBe(200);
    expect((await teamOf(t, b.token)).members.find((m) => m.id === b.team.you)?.admin).toBe(true);
  });

  it('treats the first coach of a team from before admins as its admin', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const b = await join(t, a.team.inviteCode);
    await t.repo.setAdmin(a.team.id, a.team.you, false);
    expect((await teamOf(t, b.token)).members.map((m) => m.admin)).toEqual([true, false]);
    expect((await t.call('DELETE', '/played/none', { token: a.token })).status).toBe(200);
  });
});

describe('leaving and deleting', () => {
  it('a removed member loses access right away', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const b = await join(t, a.team.inviteCode);
    expect((await t.call('DELETE', `/members/${b.team.you}`, { token: a.token })).status).toBe(200);
    expect((await t.call('GET', '/team', { token: b.token })).status).toBe(401);
    expect((await teamOf(t, a.token)).members.map((m) => m.displayName)).toEqual(['Coach A']);
  });

  it('the last member leaving deletes the team', async () => {
    const t = await setup();
    const a = await createTeam(t);
    expect((await t.call('DELETE', `/members/${a.team.you}`, { token: a.token })).body).toEqual({ deleted: true });
    expect(await t.repo.team(a.team.id)).toBeUndefined();
    expect((await t.call('GET', `/invites/${a.team.inviteCode}`)).status).toBe(404);
  });

  it('deleting the team needs its name and removes everything', async () => {
    const t = await setup();
    const a = await createTeam(t);
    const b = await join(t, a.team.inviteCode);
    // only an admin (A made the team) may delete it
    expect((await t.call('DELETE', '/team', { token: b.token, body: { confirmName: 'jo17-1' } })).body).toEqual({ error: 'admin_only' });
    expect((await t.call('DELETE', '/team', { token: a.token, body: { confirmName: 'wrong' } })).body).toEqual({
      error: 'confirm_name_mismatch',
    });
    expect((await t.call('DELETE', '/team', { token: a.token, body: { confirmName: 'jo17-1' } })).body).toEqual({ deleted: true });
    expect((await t.call('GET', '/team', { token: a.token })).status).toBe(401);
    expect((await t.call('GET', '/team', { token: b.token })).status).toBe(401);
    expect((await t.call('GET', `/invites/${a.team.inviteCode}`)).status).toBe(404);
  });
});

describe('routing', () => {
  it('answers unknown paths, wrong methods and preflight requests', async () => {
    const t = await setup();
    expect((await t.call('GET', '/nope')).status).toBe(404);
    expect((await t.call('GET', '/teams')).status).toBe(405);
    expect((await t.call('GET', '/invites/%E0%A4%A')).status).toBe(404);
    expect(await t.call('OPTIONS', '/teams')).toEqual({ status: 204, body: null });
  });
});
