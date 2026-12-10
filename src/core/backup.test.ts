import { describe, expect, it } from 'vitest';
import { backupFileName, backupJson, makeBackup, MAX_BACKUP_PLAYERS, readBackup, restoreSquad } from './backup';
import type { Player } from './types';

const p = (id: string, name = id, extra: Partial<Player> = {}): Player => ({ id, name, ratings: { CB: 3 }, ...extra });

describe('backup file', () => {
  it('reads back what it wrote', () => {
    const squad = [p('a1', 'Noah', { ratings: { GK: 3, CB: 1 } }), p('g1', 'Guest', { isGuest: true })];
    const read = readBackup(backupJson(squad));
    expect(read).toEqual({ ok: true, players: squad, skipped: 0 });
  });

  it('names the file after the day', () => {
    expect(backupFileName(new Date('2026-12-09T20:00:00Z'))).toBe('bench-logistics-squad-2026-12-09.json');
  });

  it('never contains a shared-team membership', () => {
    expect(Object.keys(makeBackup([p('a')]))).toEqual(['app', 'kind', 'version', 'savedAt', 'squad']);
  });

  it('refuses files that are not a backup', () => {
    for (const text of ['', 'hello', '[]', '{"squad": []}', JSON.stringify({ app: 'other', kind: 'squad', version: 1, squad: [] })]) {
      expect(readBackup(text)).toEqual({ ok: false, error: 'not-backup' });
    }
  });

  it('refuses a backup from a newer version', () => {
    const text = JSON.stringify({ ...makeBackup([p('a')]), version: 99 });
    expect(readBackup(text)).toEqual({ ok: false, error: 'newer' });
  });

  it('leaves out players it cannot use, and counts them', () => {
    const squad = [p('ok', ' Noah '), p('bad id!', 'Bram'), p('empty', '   '), { id: 'x' }, 'nonsense', p('ok', 'Twice')];
    const read = readBackup(JSON.stringify({ ...makeBackup([]), squad }));
    expect(read).toMatchObject({ ok: true, players: [{ id: 'ok', name: 'Noah' }], skipped: 5 });
  });

  it('cleans ratings', () => {
    const squad = [{ id: 'a', name: 'A', ratings: { CB: 3, XX: 2, ST: 7, LB: '2' } }];
    const read = readBackup(JSON.stringify({ ...makeBackup([]), squad }));
    expect(read).toMatchObject({ ok: true, players: [{ ratings: { CB: 3 } }] });
  });

  it('refuses empty and oversized backups', () => {
    expect(readBackup(backupJson([]))).toEqual({ ok: false, error: 'empty' });
    const many = Array.from({ length: MAX_BACKUP_PLAYERS + 1 }, (_, i) => p(`p${i}`));
    expect(readBackup(backupJson(many))).toEqual({ ok: false, error: 'too-many' });
  });
});

describe('restoreSquad', () => {
  it('fills an empty squad', () => {
    const backup = [p('a'), p('b')];
    expect(restoreSquad([], backup)).toEqual({ squad: backup, added: ['a', 'b'], updated: [] });
  });

  it('updates players with the same id and adds the rest, removing nobody', () => {
    const squad = [p('a', 'Anna'), p('keep', 'Kees')];
    const backup = [p('a', 'Anna', { ratings: { ST: 3 } }), p('new', 'Nina')];
    const r = restoreSquad(squad, backup);
    expect(r.squad.map((x) => x.id)).toEqual(['a', 'keep', 'new']);
    expect(r.squad[0].ratings).toEqual({ ST: 3 });
    expect(r).toMatchObject({ added: ['new'], updated: ['a'] });
  });

  it('matches a squad typed in again by name, keeping the local id', () => {
    const squad = [p('local1', 'noah ')];
    const r = restoreSquad(squad, [p('old1', 'Noah', { ratings: { GK: 3 } })]);
    expect(r.squad).toEqual([{ id: 'local1', name: 'Noah', ratings: { GK: 3 } }]);
    expect(r).toMatchObject({ added: [], updated: ['local1'] });
  });

  it('prefers an id match over a name match', () => {
    const squad = [p('a', 'Sam'), p('b', 'Sam')];
    const r = restoreSquad(squad, [p('x', 'Sam', { ratings: { ST: 2 } }), p('a', 'Sam', { ratings: { GK: 1 } })]);
    expect(r.squad).toEqual([p('a', 'Sam', { ratings: { GK: 1 } }), p('b', 'Sam', { ratings: { ST: 2 } })]);
    expect(r.added).toEqual([]);
  });

  it('reports nothing when the squad already matches', () => {
    const squad = [p('a'), p('b')];
    const r = restoreSquad(squad, [p('a'), p('b')]);
    expect(r).toEqual({ squad, added: [], updated: [] });
    expect(r.squad[0]).toBe(squad[0]);
  });
});
