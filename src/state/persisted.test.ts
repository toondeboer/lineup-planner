import { describe, expect, it } from 'vitest';
import { emptyMatch } from '../core';
import { emptySync, MAX_TEAMS, mergePersisted, migratePersisted, MIGRATIONS, PERSIST_VERSION, type TeamLink, type TeamSlot } from './persisted';

const initial = {
  squad: [],
  match: emptyMatch,
  played: [],
  team: null as TeamLink | null,
  sync: emptySync,
  teamKey: 'k0',
  teamLabel: '',
  otherTeams: [] as TeamSlot[],
};
const link: TeamLink = { id: 't1', name: 'JO17-1', inviteCode: 'c'.repeat(32), token: 'secret', memberId: 'm1', version: 4 };

describe('mergePersisted', () => {
  it('opens a save from before multiple teams as the only team', () => {
    const squad = [{ id: 'p1', name: 'Noah', ratings: { CB: 3 as const } }];
    const state = mergePersisted({ squad, match: emptyMatch }, initial);
    expect(state.squad).toEqual(squad);
    expect(state.teamKey).toBe('k0');
    expect(state.teamLabel).toBe('');
    expect(state.otherTeams).toEqual([]);
  });

  it('keeps the other teams, and repairs or drops damaged ones', () => {
    const slot = { key: 'k2', label: '  JO11-2 ', squad: [{ id: 'p1', name: 'Noah', ratings: {} }], match: emptyMatch, played: [], team: link, sync: { ...emptySync, dirtyPlayerIds: ['p1'] } };
    const state = mergePersisted(
      { teamKey: 'k1', teamLabel: 'First', otherTeams: [slot, { key: 'k1' }, { label: 'no key' }, { ...slot, label: 'twice' }, 5] },
      initial,
    );
    expect(state.teamKey).toBe('k1');
    expect(state.teamLabel).toBe('First');
    expect(state.otherTeams).toEqual([{ ...slot, label: 'JO11-2' }]);
  });

  it('keeps at most the most teams', () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ key: `k${i + 10}` }));
    expect(mergePersisted({ teamKey: 'k1', otherTeams: many }, initial).otherTeams).toHaveLength(MAX_TEAMS - 1);
  });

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
    const sync = { ...emptySync, dirtyPlayerIds: ['p1'], deletedPlayerIds: ['p2'], dirtyMatchKeys: ['formationId' as const] };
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
    expect(state.sync).toEqual({ ...emptySync, dirtyMatchKeys: ['formationId'] });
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
