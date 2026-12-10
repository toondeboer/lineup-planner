import { planGroupSizes, OUTFIELD_SLOTS } from './groups';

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

export function shareLabel(groupSize: number, text: RotationText = ENGLISH_ROTATION_TEXT): string {
  if (groupSize === 1) return text.wholeMatch;
  return SHARES[groupSize] ?? `${groupSize - 1}/${groupSize}`;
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
): string {
  const outfield = players - keepers;
  if (outfield < slots) return text.needAtLeast(slots + keepers, players);
  if (outfield > 2 * slots) return text.tooMany(2 * slots + keepers);
  const { groupSizes, fullTime } = planGroupSizes(outfield, { slots });
  if (groupSizes.length === 0) return text.noSubstitutes;
  const parts: string[] = [];
  for (const size of [...new Set(groupSizes)]) {
    const count = groupSizes.filter((g) => g === size).length;
    parts.push(`${count} × ${size} (${shareLabel(size, text)})`);
  }
  if (fullTime > 0) parts.push(text.fullMatch(fullTime));
  return text.groups(groupSizes.length, parts.join(', '));
}
