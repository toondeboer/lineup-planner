import { penalty, rating } from './fit';
import { lineupAt, type Plan } from './plan';
import { SHIFT_COST } from './groupSolver';
import type { Formation, Player, Rating } from './types';

/*
 * How a lineup the coach changed by hand compares with the best plan: overall, and per player who now
 * starts somewhere else.
 */

/** How much worse a moved player's part of the plan got. */
export type Impact =
  /** Not worse: the plan is as good, or this player's minutes fit as well as before. */
  | 'same'
  /** Worse, but only at positions rated OK or better. */
  | 'small'
  /** Worse, and they now play at a position rated "emergency". */
  | 'big'
  /** Worse, and they now play at a position they're not suited for. */
  | 'severe';

/** Where a player starts: a slot id, 'bench', or undefined when not in the plan. */
function startOf(plan: Plan, id: string): string | undefined {
  for (const [slot, player] of Object.entries(plan.starting)) if (player === id) return slot;
  return plan.startingBench.includes(id) ? 'bench' : undefined;
}

function boundaries(plan: Plan): number[] {
  return [...new Set([0, ...plan.substitutions.map((s) => s.minute), plan.matchMinutes])].sort((a, b) => a - b);
}

/** Per player: the cost of their minutes (as the planner counts it) and the worst rating they play at. */
export function playerFit(plan: Plan, formation: Formation, players: Player[]): Record<string, { cost: number; worst: Rating }> {
  const byId = new Map(players.map((p) => [p.id, p]));
  const roleOf = new Map(formation.slots.map((s) => [s.id, s.role]));
  const result: Record<string, { cost: number; worst: Rating }> = {};
  const bounds = boundaries(plan);
  for (let b = 0; b < bounds.length - 1; b++) {
    const length = bounds[b + 1] - bounds[b];
    for (const [slot, id] of Object.entries(lineupAt(plan, bounds[b]))) {
      const player = byId.get(id);
      const role = roleOf.get(slot);
      if (!player || !role) continue;
      const r = (result[id] ??= { cost: 0, worst: 3 });
      r.cost += length * penalty(player, role);
      r.worst = Math.min(r.worst, rating(player, role)) as Rating;
    }
  }
  return result;
}

/** Position changes at substitutions: teammates who move, and a substitute taking another slot. */
export function shifts(plan: Plan): number {
  return plan.substitutions.reduce((n, s) => n + s.moves.length + (s.onSlotId !== s.slotId ? 1 : 0), 0);
}

/** The whole plan's cost as the planner counts it: lower is better. */
export function planCost(plan: Plan, formation: Formation, players: Player[]): number {
  const fit = Object.values(playerFit(plan, formation, players)).reduce((sum, p) => sum + p.cost, 0);
  return fit + shifts(plan) * SHIFT_COST;
}

export interface Comparison {
  /** The changed plan fits less well than the best plan. */
  worse: boolean;
  /**
   * Players who start somewhere else than in the best plan, with how much worse their part got. Only
   * those in `movedByCoach` when given: teammates the planner rearranged around them get no mark.
   */
  moved: Record<string, Impact>;
}

export function compareWithBest(
  plan: Plan,
  best: Plan,
  formation: Formation,
  players: Player[],
  movedByCoach?: ReadonlySet<string>,
): Comparison {
  const worse = planCost(plan, formation, players) > planCost(best, formation, players) + 0.5;
  const now = playerFit(plan, formation, players);
  const before = playerFit(best, formation, players);
  const moved: Record<string, Impact> = {};
  for (const p of players) {
    if (movedByCoach && !movedByCoach.has(p.id)) continue;
    const start = startOf(plan, p.id);
    if (start === undefined || start === startOf(best, p.id)) continue;
    const mine = now[p.id];
    if (!worse || !mine || mine.cost <= (before[p.id]?.cost ?? 0) + 0.5) moved[p.id] = 'same';
    else moved[p.id] = mine.worst === 0 ? 'severe' : mine.worst === 1 ? 'big' : 'small';
  }
  return { worse, moved };
}

/** Whether the coach's changes (forced starters, players moved to the bench) all match the best plan. */
export function overridesMatch(match: { pinned: Record<string, string>; benchIds?: string[] }, best: Plan): boolean {
  return (
    Object.entries(match.pinned).every(([slot, id]) => best.starting[slot] === id) &&
    (match.benchIds ?? []).every((id) => best.startingBench.includes(id))
  );
}
