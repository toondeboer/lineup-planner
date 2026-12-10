import { FORMATIONS } from './formations';
import { emptyMatch, type MatchState } from './match';
import { ROLES, type Player, type Rating, type Role } from './types';

/*
 * Repairs data read from storage or from a backup file, which may be damaged or written by another
 * version of the app. Unlike the server's checks, nothing here throws: a bad field gets its default and
 * a bad entry is left out, so one broken player never costs the rest of the squad.
 */

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The strings in a list, each once, in their first order. */
export function cleanIds(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === 'string' && x !== ''))];
}

const isRating = (v: unknown): v is Rating => v === 0 || v === 1 || v === 2 || v === 3;

export function cleanRatings(v: unknown): Partial<Record<Role, Rating>> {
  if (!isObject(v)) return {};
  const out: Partial<Record<Role, Rating>> = {};
  for (const role of ROLES) if (isRating(v[role])) out[role] = v[role];
  return out;
}

/** A player, or null when it has no usable id. Unknown fields are dropped. */
export function cleanPlayer(v: unknown): Player | null {
  if (!isObject(v) || typeof v.id !== 'string' || v.id === '') return null;
  const player: Player = {
    id: v.id,
    name: typeof v.name === 'string' ? v.name : '',
    ratings: cleanRatings(v.ratings),
  };
  if (v.isGuest === true) player.isGuest = true;
  if (v.isDemo === true) player.isDemo = true;
  return player;
}

/** The usable players in a list; a repeated id keeps its first player. */
export function cleanPlayers(v: unknown): Player[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: Player[] = [];
  for (const item of v) {
    const player = cleanPlayer(item);
    if (!player || seen.has(player.id)) continue;
    seen.add(player.id);
    out.push(player);
  }
  return out;
}

/**
 * A complete match setup. Missing or damaged fields get their defaults; fields this version doesn't
 * know are dropped, so they are never sent to the shared team (which would reject the change).
 */
export function cleanMatch(v: unknown): MatchState {
  const m = isObject(v) ? v : {};
  const formationId =
    typeof m.formationId === 'string' && FORMATIONS.some((f) => f.id === m.formationId) ? m.formationId : emptyMatch.formationId;
  const pinned: Record<string, string> = {};
  if (isObject(m.pinned)) {
    for (const [slot, id] of Object.entries(m.pinned)) if (typeof id === 'string' && id !== '') pinned[slot] = id;
  }
  const tempRatings: MatchState['tempRatings'] = {};
  if (isObject(m.tempRatings)) {
    for (const [id, ratings] of Object.entries(m.tempRatings)) {
      const clean = cleanRatings(ratings);
      if (Object.keys(clean).length > 0) tempRatings[id] = clean;
    }
  }
  return {
    availableIds: cleanIds(m.availableIds),
    guests: cleanPlayers(m.guests),
    formationId,
    goalkeeperIds: cleanIds(m.goalkeeperIds).slice(0, 2),
    pinned,
    seed: typeof m.seed === 'number' && Number.isInteger(m.seed) && m.seed >= 0 ? m.seed : 0,
    strictSwaps: m.strictSwaps === true,
    rotation: m.rotation === 'lines' ? 'lines' : 'equal',
    tempRatings,
    fullTimeIds: cleanIds(m.fullTimeIds),
  };
}
