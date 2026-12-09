import { describe, expect, it } from 'vitest';
import { emptyMatch, type PlayedMatch, type Player, type TeamView } from '../core';
import { emptySync } from '../state/persisted';
import { applyRemote, diffState, hasChanges, markDirty } from './diff';

const noah: Player = { id: 'p1', name: 'Noah', ratings: { CB: 3 } };
const sam: Player = { id: 'p2', name: 'Sam', ratings: { GK: 3 } };
const bram: Player = { id: 'p3', name: 'Bram', ratings: { ST: 3 } };
const noPlayed = { upsertPlayedIds: [], deletedPlayedIds: [] };

describe('diffState', () => {
  it('finds added, changed and removed players and changed match fields', () => {
    const prev = { squad: [noah, sam], match: emptyMatch, played: [] };
    const next = {
      squad: [{ ...noah, ratings: { CB: 2 as const } }, bram],
      match: { ...emptyMatch, formationId: '442', availableIds: ['p1'] },
      played: [],
    };
    expect(diffState(prev, next)).toEqual({
      upsertPlayerIds: ['p1', 'p3'],
      deletedPlayerIds: ['p2'],
      matchKeys: ['availableIds', 'formationId'],
      upsertPlayedIds: [],
      deletedPlayedIds: [],
    });
  });

  it('ignores copies that are equal', () => {
    const c = diffState({ squad: [noah], match: emptyMatch, played: [] }, { squad: [{ ...noah }], match: { ...emptyMatch }, played: [] });
    expect(hasChanges(c)).toBe(false);
  });
});

describe('markDirty', () => {
  it('collects changes until they are saved', () => {
    const once = markDirty(emptySync, { upsertPlayerIds: ['p1'], deletedPlayerIds: [], matchKeys: ['seed'], ...noPlayed });
    const twice = markDirty(once, { upsertPlayerIds: ['p1', 'p3'], deletedPlayerIds: [], matchKeys: ['pinned'], ...noPlayed });
    expect(twice).toEqual({ ...emptySync, dirtyPlayerIds: ['p1', 'p3'], dirtyMatchKeys: ['seed', 'pinned'] });
  });

  it('lets a delete cancel an upsert, and a re-add cancel a delete', () => {
    const added = markDirty(emptySync, { upsertPlayerIds: ['p1'], deletedPlayerIds: [], matchKeys: [], ...noPlayed });
    const deleted = markDirty(added, { upsertPlayerIds: [], deletedPlayerIds: ['p1'], matchKeys: [], ...noPlayed });
    expect(deleted).toMatchObject({ dirtyPlayerIds: [], deletedPlayerIds: ['p1'] });
    const back = markDirty(deleted, { upsertPlayerIds: ['p1'], deletedPlayerIds: [], matchKeys: [], ...noPlayed });
    expect(back).toMatchObject({ dirtyPlayerIds: ['p1'], deletedPlayerIds: [] });
  });
});

describe('applyRemote', () => {
  const remote = (players: Player[], match = emptyMatch, played?: PlayedMatch[]): TeamView => ({
    id: 't1',
    name: 'JO17-1',
    inviteCode: 'c',
    version: 5,
    you: 'm1',
    members: [],
    players,
    match,
    played,
  });

  it("takes the team's squad and match when nothing is unsaved", () => {
    const local = { squad: [noah], match: emptyMatch, played: [], sync: emptySync };
    expect(applyRemote(local, remote([sam, bram], { ...emptyMatch, formationId: '442' }))).toEqual({
      squad: [sam, bram],
      match: { ...emptyMatch, formationId: '442' },
      played: [],
    });
  });

  it('keeps unsaved local changes on top of the team', () => {
    const renamed = { ...noah, name: 'Noah B' };
    const newcomer: Player = { id: 'p9', name: 'Luuk', ratings: {} };
    const local = {
      squad: [renamed, newcomer],
      match: { ...emptyMatch, formationId: '352', seed: 3 },
      played: [],
      sync: { ...emptySync, dirtyPlayerIds: ['p1', 'p9'], deletedPlayerIds: ['p2'], dirtyMatchKeys: ['formationId' as const] },
    };
    const result = applyRemote(local, remote([noah, sam, bram], { ...emptyMatch, formationId: '442', seed: 7 }));
    expect(result.squad).toEqual([renamed, bram, newcomer]);
    expect(result.match).toMatchObject({ formationId: '352', seed: 7 });
  });

  it('merges played matches: the team\'s, with unsaved local ones on top', () => {
    const m = (id: string, date: string, played = 90): PlayedMatch => ({ id, date, matchMinutes: 90, players: { p1: { played, bench: 90 - played, benchStart: false } } });
    const local = {
      squad: [noah],
      match: emptyMatch,
      played: [m('a', '2026-09-01', 45), m('new', '2026-09-20'), m('gone', '2026-09-08')],
      sync: { ...emptySync, dirtyPlayedIds: ['a', 'new'], deletedPlayedIds: ['gone'] },
    };
    const result = applyRemote(local, remote([noah], emptyMatch, [m('a', '2026-09-01'), m('gone', '2026-09-08'), m('b', '2026-09-15')]));
    expect(result.played.map((x) => x.id)).toEqual(['a', 'b', 'new']);
    expect(result.played[0].players.p1.played).toBe(45);
    // an older server without played matches keeps the local ones
    expect(applyRemote(local, remote([noah])).played).toBe(local.played);
  });
});
