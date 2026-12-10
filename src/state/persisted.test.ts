import { describe, expect, it } from 'vitest';
import { emptyMatch } from '../core';
import { emptySync, mergePersisted, migratePersisted, MIGRATIONS, PERSIST_VERSION, type TeamLink } from './persisted';

const initial = { squad: [], match: emptyMatch, team: null as TeamLink | null, sync: emptySync };
const link: TeamLink = { id: 't1', name: 'JO17-1', inviteCode: 'c'.repeat(32), token: 'secret', memberId: 'm1', version: 4 };

describe('mergePersisted', () => {
  it('loads a save from before shared teams: same squad and match, not in a team', () => {
    const squad = [{ id: 'p1', name: 'Noah', ratings: { CB: 3 as const } }];
    const saved = { squad, match: { ...emptyMatch, availableIds: ['p1'], formationId: '442' } };
    const state = mergePersisted(saved, initial);
    expect(state.squad).toEqual(squad);
    expect(state.match).toMatchObject({ availableIds: ['p1'], formationId: '442' });
    expect(state.team).toBeNull();
    expect(state.sync).toEqual(emptySync);
  });

  it('fills match settings that older saves lack', () => {
    const state = mergePersisted({ squad: [], match: { availableIds: [], guests: [], formationId: '433', goalkeeperIds: [], pinned: {} } }, initial);
    expect(state.match).toMatchObject({ seed: 0, strictSwaps: false, tempRatings: {} });
  });

  it('keeps a team membership and unsaved changes', () => {
    const sync = { dirtyPlayerIds: ['p1'], deletedPlayerIds: ['p2'], dirtyMatchKeys: ['formationId' as const] };
    const state = mergePersisted({ squad: [], match: emptyMatch, team: link, sync }, initial);
    expect(state.team).toEqual(link);
    expect(state.sync).toEqual(sync);
  });

  it('drops a damaged membership or sync state instead of crashing', () => {
    const state = mergePersisted(
      { team: { id: 't1', token: '' }, sync: { dirtyPlayerIds: 'p1', dirtyMatchKeys: ['formationId', 'nope', 3] } },
      initial,
    );
    expect(state.team).toBeNull();
    expect(state.sync).toEqual({ dirtyPlayerIds: [], deletedPlayerIds: [], dirtyMatchKeys: ['formationId'] });
  });

  it('repairs a damaged squad and match instead of crashing', () => {
    const saved = {
      squad: [{ id: 'p1', name: 'Noah', ratings: { CB: 3, XX: 1 } }, { name: 'no id' }],
      match: { availableIds: ['p1', 'p1'], formationId: 'gone', seed: 'x', unknownField: 1 },
    };
    const state = mergePersisted(saved, initial);
    expect(state.squad).toEqual([{ id: 'p1', name: 'Noah', ratings: { CB: 3 } }]);
    expect(state.match).toEqual({ ...emptyMatch, availableIds: ['p1'] });
  });

  it('starts fresh when there is no save', () => {
    expect(mergePersisted(undefined, initial)).toEqual(initial);
    expect(mergePersisted(null, initial)).toEqual(initial);
  });
});

describe('migratePersisted', () => {
  it('keeps a save from a newer version of the app, so going back to an older build keeps the squad', () => {
    const squad = [{ id: 'p1', name: 'Noah', ratings: { CB: 3 as const } }];
    const save = { squad, match: emptyMatch, somethingNew: { a: 1 } };
    const state = mergePersisted(migratePersisted(save, PERSIST_VERSION + 1), initial);
    expect(state.squad).toEqual(squad);
  });

  it("runs every step from the save's version up to the current one", () => {
    const steps = { ...MIGRATIONS };
    try {
      // pretend the current version has a step from the one before it
      MIGRATIONS[PERSIST_VERSION - 1] = (s) => ({ ...s, trail: [...((s.trail as string[]) ?? []), 'a'] });
      expect(migratePersisted({}, PERSIST_VERSION - 1)).toEqual({ trail: ['a'] });
      expect(migratePersisted({ x: 1 }, PERSIST_VERSION)).toEqual({ x: 1 });
    } finally {
      for (const k of Object.keys(MIGRATIONS)) delete MIGRATIONS[Number(k)];
      Object.assign(MIGRATIONS, steps);
    }
  });
});
