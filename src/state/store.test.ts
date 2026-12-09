import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyMatch, type Player } from '../core';
import { availablePlayers, useStore } from './store';

// the store saves to AsyncStorage; keep that in memory here (vi.mock runs before the imports)
vi.mock('@react-native-async-storage/async-storage', () => {
  const data = new Map<string, string>();
  return {
    default: {
      getItem: async (key: string) => data.get(key) ?? null,
      setItem: async (key: string, value: string) => void data.set(key, value),
      removeItem: async (key: string) => void data.delete(key),
    },
  };
});

const player = (id: string, extra: Partial<Player> = {}): Player => ({ id, name: id, ratings: { CB: 3 }, ...extra });

beforeEach(() => {
  useStore.setState({ squad: [], match: { ...emptyMatch } });
});

describe('guests', () => {
  it('keeps saved guests apart from "Everyone"', () => {
    useStore.setState({
      squad: [player('a'), player('b'), player('g1', { isGuest: true }), player('g2', { isGuest: true })],
      match: { ...emptyMatch, availableIds: ['g2'] },
    });
    useStore.getState().setAllAvailable(true);
    // every regular player, and the guest who was already picked; the other guest stays out
    expect(useStore.getState().match.availableIds).toEqual(['a', 'b', 'g2']);
    useStore.getState().toggleAvailable('g2');
    expect(useStore.getState().match.availableIds).toEqual(['a', 'b']);
    useStore.getState().setAllAvailable(false);
    expect(useStore.getState().match.availableIds).toEqual([]);
  });

  it('turns guests of older app versions into saved, available guests', () => {
    useStore.setState({ squad: [player('a')], match: { ...emptyMatch, availableIds: ['a'], guests: [player('old', { ratings: { ST: 3 } })] } });
    useStore.getState().adoptMatchGuests();
    const { squad, match } = useStore.getState();
    expect(squad.find((p) => p.id === 'old')).toEqual({ id: 'old', name: 'old', ratings: { ST: 3 }, isGuest: true });
    expect(match.guests).toEqual([]);
    expect(match.availableIds).toEqual(['a', 'old']);
    const before = useStore.getState();
    useStore.getState().adoptMatchGuests();
    expect(useStore.getState()).toBe(before); // nothing left to do
  });
});

describe('temporary ratings', () => {
  it('apply to the match only, and can be removed', () => {
    useStore.setState({ squad: [player('a', { ratings: { CB: 3, RB: 0 } })], match: { ...emptyMatch, availableIds: ['a'] } });
    const { setTempRating } = useStore.getState();
    setTempRating('a', 'RB', 1);
    let state = useStore.getState();
    expect(availablePlayers(state.squad, state.match)[0].ratings).toEqual({ CB: 3, RB: 1 });
    expect(state.squad[0].ratings.RB).toBe(0);

    setTempRating('a', 'RB', undefined);
    state = useStore.getState();
    expect(state.match.tempRatings).toEqual({});
    expect(availablePlayers(state.squad, state.match)[0].ratings.RB).toBe(0);
  });

  it('go when the player is no longer available, or all at once', () => {
    useStore.setState({ squad: [player('a'), player('b')], match: { ...emptyMatch, availableIds: ['a', 'b'] } });
    const s = useStore.getState();
    s.setTempRating('a', 'ST', 2);
    s.setTempRating('b', 'LB', 1);
    useStore.getState().toggleAvailable('a');
    expect(useStore.getState().match.tempRatings).toEqual({ b: { LB: 1 } });
    useStore.getState().clearTempRatings();
    expect(useStore.getState().match.tempRatings).toEqual({});
  });
});

describe('restoreBackup', () => {
  it('adds new players as available and updates the rest, keeping everyone', () => {
    useStore.setState({ squad: [player('a'), player('keep')], match: { ...emptyMatch, availableIds: ['keep'] } });
    const result = useStore.getState().restoreBackup([player('a', { ratings: { GK: 3 } }), player('new')]);
    expect(result).toEqual({ added: 1, updated: 1 });
    const { squad, match } = useStore.getState();
    expect(squad.map((p) => p.id)).toEqual(['a', 'keep', 'new']);
    expect(squad[0].ratings).toEqual({ GK: 3 });
    expect(match.availableIds).toEqual(['keep', 'new']);
  });

  it('changes nothing when the squad already matches', () => {
    useStore.setState({ squad: [player('a')], match: { ...emptyMatch } });
    const before = useStore.getState();
    expect(useStore.getState().restoreBackup([player('a')])).toEqual({ added: 0, updated: 0 });
    expect(useStore.getState()).toBe(before);
  });
});
