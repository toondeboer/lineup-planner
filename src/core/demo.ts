import { ROLES, type Player, type Rating, type Role } from './types';

/** Ratings with the given roles at 3 (preferred), 2 (OK) and 1 (emergency); every other outfield role at 0. */
function ratings(preferred: Role[], ok: Role[] = [], emergency: Role[] = []): Partial<Record<Role, Rating>> {
  const out: Partial<Record<Role, Rating>> = {};
  for (const role of ROLES) if (role !== 'GK') out[role] = 0;
  for (const role of emergency) out[role] = 1;
  for (const role of ok) out[role] = 2;
  for (const role of preferred) out[role] = 3;
  return out;
}

/**
 * A realistic amateur squad: one keeper and 14 outfield players spread over every line. Most can play two
 * positions well and a few more OK, as in most youth and amateur teams, so the planner has real choices:
 * several plans are equally good, and the season's minutes decide between them.
 */
const DEMO_PLAYERS: { name: string; ratings: Partial<Record<Role, Rating>> }[] = [
  { name: 'Sam', ratings: { GK: 3 } },
  { name: 'Noah', ratings: ratings(['CB', 'DM'], ['LB', 'RB', 'CM']) },
  { name: 'Liam', ratings: ratings(['CB', 'RB'], ['LB', 'DM']) },
  { name: 'Daan', ratings: ratings(['CB', 'LB'], ['RB', 'DM']) },
  { name: 'Milan', ratings: ratings(['LB', 'LM', 'LW'], ['CB', 'RB', 'CM']) },
  { name: 'Jesse', ratings: ratings(['RB', 'RM'], ['CB', 'RW', 'LB']) },
  { name: 'Finn', ratings: ratings(['DM', 'CM'], ['CB', 'AM']) },
  { name: 'Luuk', ratings: ratings(['CM', 'AM'], ['DM', 'LM', 'RM']) },
  { name: 'Sem', ratings: ratings(['CM', 'DM'], ['AM', 'LM', 'RM', 'RB']) },
  { name: 'Lucas', ratings: ratings(['AM', 'CM'], ['ST', 'LW', 'RW']) },
  { name: 'Thijs', ratings: ratings(['LM', 'LW', 'CM'], ['LB', 'RW', 'AM']) },
  { name: 'Mees', ratings: ratings(['RM', 'RW', 'RB'], ['AM', 'LW', 'CB']) },
  { name: 'Bram', ratings: ratings(['LW', 'RW', 'CM'], ['ST', 'LM', 'RM']) },
  { name: 'Ruben', ratings: ratings(['ST', 'AM'], ['LW', 'RW', 'CM']) },
  // the backup keeper: an outfield player who can go in goal in an emergency
  { name: 'Owen', ratings: { ...ratings(['ST', 'RW', 'CB'], ['AM', 'LW', 'RB']), GK: 1 } },
];

/** A 15-player demo squad to try the app with, marked `isDemo`. `makeId` gives each player a fresh id. */
export function demoSquad(makeId: () => string): Player[] {
  return DEMO_PLAYERS.map((p) => ({ id: makeId(), name: p.name, ratings: { ...p.ratings }, isDemo: true }));
}
