import { ROLES, type Player, type Role } from '../core';

/** Positions a player is rated 3 (preferred) for, falling back to 2. */
export function mainRoles(player: Player): Role[] {
  const preferred = ROLES.filter((r) => player.ratings[r] === 3);
  return preferred.length ? preferred : ROLES.filter((r) => player.ratings[r] === 2);
}

export function roleSummary(player: Player, noPositions: string): string {
  const roles = mainRoles(player);
  return roles.length ? roles.join(' · ') : noPositions;
}
