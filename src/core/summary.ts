import { maxOutfieldPlayers, OUTFIELD_SLOTS, placesOf, planGroupSizes } from './groups';

const SHARES: Record<number, string> = { 2: '½', 3: '⅔', 4: '¾', 5: '⅘', 6: '⅚' };

/** The words in the rotation summary, so the app can show it in the coach's language. */
export interface RotationText {
  wholeMatch: string;
  needAtLeast: (min: number, have: number) => string;
  tooMany: (max: number) => string;
  noSubstitutes: string;
  fullMatch: (count: number) => string;
  groups: (count: number, parts: string) => string;
}

export const ENGLISH_ROTATION_TEXT: RotationText = {
  wholeMatch: 'whole match',
  needAtLeast: (min, have) => `Need at least ${min} players (have ${have}).`,
  tooMany: (max) => `Too many players: at most ${max} can rotate.`,
  noSubstitutes: 'No substitutes: everyone plays the whole match.',
  fullMatch: (count) => `${count} full match`,
  groups: (count, parts) => `${count} rotation group${count === 1 ? '' : 's'}: ${parts}.`,
};

/** The share of the match a group's members play: "¾", or "3/7" for 7 players on 3 places. */
export function shareLabel(groupSize: number, text: RotationText = ENGLISH_ROTATION_TEXT, places = groupSize - 1): string {
  if (groupSize === 1) return text.wholeMatch;
  return (places === groupSize - 1 ? SHARES[groupSize] : undefined) ?? `${places}/${groupSize}`;
}

/**
 * Human-readable description of how a squad of `players` (goalkeepers included) will rotate, with `slots`
 * outfield places on the pitch (10 in 11-a-side).
 */
export function describeRotation(
  players: number,
  keepers = 1,
  text: RotationText = ENGLISH_ROTATION_TEXT,
  slots = OUTFIELD_SLOTS,
  matchMinutes = 90,
): string {
  const outfield = players - keepers;
  if (outfield < slots) return text.needAtLeast(slots + keepers, players);
  const most = maxOutfieldPlayers(slots, matchMinutes);
  if (outfield > most) return text.tooMany(most + keepers);
  const sizing = planGroupSizes(outfield, { slots, matchMinutes });
  const { groupSizes, fullTime } = sizing;
  if (groupSizes.length === 0) return text.noSubstitutes;
  const parts: string[] = [];
  const kinds = groupSizes.map((g, i) => [g, placesOf(sizing, i)] as const);
  for (const kind of new Set(kinds.map(([g, p]) => `${g}/${p}`))) {
    const [size, places] = kind.split('/').map(Number);
    const count = kinds.filter(([g, p]) => g === size && p === places).length;
    parts.push(`${count} × ${size} (${shareLabel(size, text, places)})`);
  }
  if (fullTime > 0) parts.push(text.fullMatch(fullTime));
  return text.groups(groupSizes.length, parts.join(', '));
}
