import { describe, expect, it } from 'vitest';
import { emptyMatch } from './match';
import { cleanIds, cleanMatch, cleanPlayers } from './sanitize';

describe('cleanPlayers', () => {
  it('keeps good players as they are', () => {
    const squad = [
      { id: 'a', name: 'Noah', ratings: { CB: 3, GK: 0 } },
      { id: 'g', name: 'Guest', ratings: {}, isGuest: true },
      { id: 'd', name: 'Demo', ratings: { ST: 2 }, isDemo: true },
    ];
    expect(cleanPlayers(squad)).toEqual(squad);
  });

  it('drops entries without an id, repeated ids, unknown fields and bad ratings', () => {
    const squad = [
      { id: 'a', name: 'Noah', ratings: { CB: 3, XX: 3, ST: 5, LB: null }, extra: 1, isGuest: 'yes' },
      { name: 'No id' },
      { id: '', name: 'Empty id' },
      { id: 'a', name: 'Again' },
      null,
      { id: 'b', ratings: 'none' },
    ];
    expect(cleanPlayers(squad)).toEqual([
      { id: 'a', name: 'Noah', ratings: { CB: 3 } },
      { id: 'b', name: '', ratings: {} },
    ]);
  });

  it('returns an empty squad for anything that is not a list', () => {
    expect(cleanPlayers(undefined)).toEqual([]);
    expect(cleanPlayers({ a: 1 })).toEqual([]);
  });
});

describe('cleanIds', () => {
  it('keeps strings once, in order', () => {
    expect(cleanIds(['a', 'b', 'a', 3, '', null, 'c'])).toEqual(['a', 'b', 'c']);
    expect(cleanIds('a')).toEqual([]);
  });
});

describe('cleanMatch', () => {
  it('keeps a good match as it is', () => {
    const match = {
      ...emptyMatch,
      availableIds: ['a', 'b'],
      formationId: '442',
      goalkeeperIds: ['a'],
      pinned: { ST: 'b' },
      seed: 3,
      strictSwaps: true,
      tempRatings: { b: { GK: 1 as const } },
      fullTimeIds: ['b'],
    };
    expect(cleanMatch(match)).toEqual(match);
  });

  it('gives damaged fields their defaults', () => {
    const damaged = {
      availableIds: 'a',
      guests: [{ id: 'g', name: 'G', ratings: {} }, 5],
      formationId: 'no-such-formation',
      goalkeeperIds: ['a', 'b', 'c'],
      pinned: { ST: 4, CB: 'p' },
      seed: -1,
      strictSwaps: 'yes',
      rotation: 'random',
      tempRatings: { a: { CB: 9 }, b: { ST: 2 } },
      fullTimeIds: null,
      fromTheFuture: true,
    };
    expect(cleanMatch(damaged)).toEqual({
      ...emptyMatch,
      guests: [{ id: 'g', name: 'G', ratings: {} }],
      goalkeeperIds: ['a', 'b'],
      pinned: { CB: 'p' },
      tempRatings: { b: { ST: 2 } },
    });
  });

  it('fills a missing match', () => {
    expect(cleanMatch(undefined)).toEqual(emptyMatch);
  });
});
