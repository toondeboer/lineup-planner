import type { Formation, Role, Slot } from './types';

/**
 * Builds a formation from rows of roles, listed from attack to defence
 * (the goalkeeper row goes last). Players are spread evenly across each row.
 */
function formation(id: string, name: string, rows: Role[][]): Formation {
  const counts = new Map<Role, number>();
  rows.flat().forEach((role) => counts.set(role, (counts.get(role) ?? 0) + 1));
  const seen = new Map<Role, number>();
  const lastRow = rows.length - 1;
  const slots: Slot[] = rows.flatMap((row, rowIndex) =>
    row.map((role, i): Slot => {
      const n = (seen.get(role) ?? 0) + 1;
      seen.set(role, n);
      return {
        id: counts.get(role)! > 1 ? `${role}${n}` : role,
        role,
        x: Math.round((100 * (i + 1)) / (row.length + 1)),
        y: Math.round(10 + (80 * rowIndex) / lastRow),
      };
    }),
  );
  return { id, name, slots };
}

export const FORMATIONS: Formation[] = [
  formation('433', '4-3-3', [['LW', 'ST', 'RW'], ['CM', 'CM', 'CM'], ['LB', 'CB', 'CB', 'RB'], ['GK']]),
  formation('4231', '4-2-3-1', [['ST'], ['LW', 'AM', 'RW'], ['DM', 'DM'], ['LB', 'CB', 'CB', 'RB'], ['GK']]),
  formation('442', '4-4-2', [['ST', 'ST'], ['LM', 'CM', 'CM', 'RM'], ['LB', 'CB', 'CB', 'RB'], ['GK']]),
  formation('442d', '4-4-2 diamond', [['ST', 'ST'], ['AM'], ['CM', 'CM'], ['DM'], ['LB', 'CB', 'CB', 'RB'], ['GK']]),
  formation('4141', '4-1-4-1', [['ST'], ['LM', 'CM', 'CM', 'RM'], ['DM'], ['LB', 'CB', 'CB', 'RB'], ['GK']]),
  formation('451', '4-5-1', [['ST'], ['LM', 'CM', 'AM', 'CM', 'RM'], ['LB', 'CB', 'CB', 'RB'], ['GK']]),
  formation('4312', '4-3-1-2', [['ST', 'ST'], ['AM'], ['CM', 'CM', 'CM'], ['LB', 'CB', 'CB', 'RB'], ['GK']]),
  formation('4321', '4-3-2-1', [['ST'], ['AM', 'AM'], ['CM', 'CM', 'CM'], ['LB', 'CB', 'CB', 'RB'], ['GK']]),
  formation('352', '3-5-2', [['ST', 'ST'], ['LM', 'CM', 'AM', 'CM', 'RM'], ['CB', 'CB', 'CB'], ['GK']]),
  formation('343', '3-4-3', [['LW', 'ST', 'RW'], ['LM', 'CM', 'CM', 'RM'], ['CB', 'CB', 'CB'], ['GK']]),
  formation('3421', '3-4-2-1', [['ST'], ['AM', 'AM'], ['LM', 'CM', 'CM', 'RM'], ['CB', 'CB', 'CB'], ['GK']]),
  formation('532', '5-3-2', [['ST', 'ST'], ['CM', 'CM', 'CM'], ['LB', 'CB', 'CB', 'CB', 'RB'], ['GK']]),
  formation('541', '5-4-1', [['ST'], ['LM', 'CM', 'CM', 'RM'], ['LB', 'CB', 'CB', 'CB', 'RB'], ['GK']]),
  formation('4222', '4-2-2-2', [['ST', 'ST'], ['AM', 'AM'], ['DM', 'DM'], ['LB', 'CB', 'CB', 'RB'], ['GK']]),
];

const GK: Role[] = ['GK'];

/**
 * Smaller formats (5 v 5 to 10 v 10), mostly youth football. Ids start with the team size so they never clash
 * with the 11-a-side ones; names count the outfield players from defence to attack, like the 11-a-side ones.
 */
export const SMALL_SIDED_FORMATIONS: Formation[] = [
  formation('5-121', '1-2-1', [['ST'], ['LM', 'RM'], ['CB'], GK]),
  formation('5-211', '2-1-1', [['ST'], ['CM'], ['CB', 'CB'], GK]),
  formation('5-22', '2-2', [['ST', 'ST'], ['CB', 'CB'], GK]),
  formation('6-212', '2-1-2', [['ST', 'ST'], ['CM'], ['CB', 'CB'], GK]),
  formation('6-131', '1-3-1', [['ST'], ['LM', 'CM', 'RM'], ['CB'], GK]),
  formation('6-221', '2-2-1', [['ST'], ['LM', 'RM'], ['CB', 'CB'], GK]),
  formation('6-311', '3-1-1', [['ST'], ['CM'], ['LB', 'CB', 'RB'], GK]),
  formation('7-231', '2-3-1', [['ST'], ['LM', 'CM', 'RM'], ['CB', 'CB'], GK]),
  formation('7-321', '3-2-1', [['ST'], ['CM', 'CM'], ['LB', 'CB', 'RB'], GK]),
  formation('7-312', '3-1-2', [['ST', 'ST'], ['CM'], ['LB', 'CB', 'RB'], GK]),
  formation('7-222', '2-2-2', [['ST', 'ST'], ['CM', 'CM'], ['CB', 'CB'], GK]),
  formation('8-331', '3-3-1', [['ST'], ['LM', 'CM', 'RM'], ['LB', 'CB', 'RB'], GK]),
  formation('8-232', '2-3-2', [['ST', 'ST'], ['LM', 'CM', 'RM'], ['CB', 'CB'], GK]),
  formation('8-322', '3-2-2', [['ST', 'ST'], ['CM', 'CM'], ['LB', 'CB', 'RB'], GK]),
  formation('8-313', '3-1-3', [['LW', 'ST', 'RW'], ['CM'], ['LB', 'CB', 'RB'], GK]),
  formation('9-332', '3-3-2', [['ST', 'ST'], ['LM', 'CM', 'RM'], ['LB', 'CB', 'RB'], GK]),
  formation('9-323', '3-2-3', [['LW', 'ST', 'RW'], ['CM', 'CM'], ['LB', 'CB', 'RB'], GK]),
  formation('9-431', '4-3-1', [['ST'], ['LM', 'CM', 'RM'], ['LB', 'CB', 'CB', 'RB'], GK]),
  formation('9-341', '3-4-1', [['ST'], ['LM', 'CM', 'CM', 'RM'], ['LB', 'CB', 'RB'], GK]),
  formation('10-432', '4-3-2', [['ST', 'ST'], ['CM', 'CM', 'CM'], ['LB', 'CB', 'CB', 'RB'], GK]),
  formation('10-441', '4-4-1', [['ST'], ['LM', 'CM', 'CM', 'RM'], ['LB', 'CB', 'CB', 'RB'], GK]),
  formation('10-342', '3-4-2', [['ST', 'ST'], ['LM', 'CM', 'CM', 'RM'], ['LB', 'CB', 'RB'], GK]),
  formation('10-333', '3-3-3', [['LW', 'ST', 'RW'], ['CM', 'CM', 'CM'], ['LB', 'CB', 'RB'], GK]),
];

/** Every formation the app knows, 11-a-side first. */
export const ALL_FORMATIONS: Formation[] = [...FORMATIONS, ...SMALL_SIDED_FORMATIONS];

/** Team sizes the app plans for: players on the pitch, the goalkeeper included. */
export const TEAM_SIZES = [5, 6, 7, 8, 9, 10, 11] as const;

/** Players on the pitch in this formation, the goalkeeper included. */
export const teamSize = (formation: Formation): number => formation.slots.length;

/** The formations for a team size, the most common first. */
export const formationsFor = (size: number): Formation[] => ALL_FORMATIONS.filter((f) => teamSize(f) === size);

/**
 * The formation for the match, or 4-3-3 for an id this version doesn't know (a shared team set up by a newer
 * version of the app), so the screens keep working.
 */
export function matchFormation(id: string): Formation {
  return ALL_FORMATIONS.find((f) => f.id === id) ?? FORMATIONS[0];
}

export function getFormation(id: string): Formation {
  const found = ALL_FORMATIONS.find((f) => f.id === id);
  if (!found) throw new Error(`Unknown formation: ${id}`);
  return found;
}
