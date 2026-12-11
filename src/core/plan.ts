import type { GoalkeeperStint } from './goalkeepers';
import type { PlayerLimit } from './limits';
import type { Formation } from './types';

export interface PlanGroup {
  id: string;
  /** Slots this group covers (one for a full-time player). */
  slotIds: string[];
  /**
   * Members in sit-out order: the first one starts on the bench, the k-th one sits out the
   * k-th segment. A full-time player is a group of one.
   */
  memberIds: string[];
  /** Minutes at which this group makes a substitution. Empty for full-time players. */
  windows: number[];
}

/** A teammate who changes position at a substitution. */
export interface PositionChange {
  playerId: string;
  fromSlotId: string;
  toSlotId: string;
}

export interface Substitution {
  minute: number;
  /** Slot the player going off leaves. */
  slotId: string;
  offId: string;
  onId: string;
  /** Slot the incoming player takes. Equals `slotId` unless teammates shift around. */
  onSlotId: string;
  /** Teammates who change position as part of this substitution. */
  moves: PositionChange[];
}

export interface PlanWarning {
  type: 'unsuited-position' | 'no-goalkeeper-rating';
  playerId: string;
  slotId?: string;
  from?: number;
  to?: number;
}

export interface Plan {
  formationId: string;
  matchMinutes: number;
  /** 2 halves or 4 quarters (2 when missing). */
  periods?: number;
  goalkeepers: GoalkeeperStint[];
  groups: PlanGroup[];
  /** Slot id -> player id at kick-off, including the goalkeeper slot. */
  starting: Record<string, string>;
  /** Players on the bench at kick-off. */
  startingBench: string[];
  /** All substitutions, including a goalkeeper change, ordered by minute. */
  substitutions: Substitution[];
  /** Minutes on the pitch per player. */
  minutes: Record<string, number>;
  /** Player-minutes at each rating of the position played (goalkeepers included). */
  fit: Record<'preferred' | 'ok' | 'emergency' | 'unsuited', number>;
  warnings: PlanWarning[];
  /** No plan scores better (the search finished within its time limit). */
  optimal: boolean;
  /** How many equally good plans there are to choose from with "recalculate" (capped). */
  alternatives: number;
  /**
   * Outfield players who play the whole match in one of the equally good plans (empty when the squad
   * has no room for a full-match player). Choosing one of them keeps the plan as good.
   */
  fullTimeOptions: string[];
  /** The outfield players' limits the plan keeps to (arrive late, leave early, at most so long). */
  limits?: Record<string, PlayerLimit>;
  /**
   * Outfield players who play one of the shortest shares in an equally good plan; the others are needed on
   * a longer share (see `explainMinutes`). Missing in plans made by older versions.
   */
  shortOptions?: string[];
  /** Too few substitutes to plan the players' limits, so the plan leaves them out. */
  limitsIgnored?: boolean;
}

/** Slot id -> player id on the pitch at the given minute (substitutions at that minute applied). */
export function lineupAt(plan: Plan, minute: number): Record<string, string> {
  const lineup = { ...plan.starting };
  for (const sub of plan.substitutions) {
    if (sub.minute > minute) continue;
    // Vacate every slot involved first, then fill them, so teammates can swap places.
    delete lineup[sub.slotId];
    for (const move of sub.moves) delete lineup[move.fromSlotId];
    lineup[sub.onSlotId] = sub.onId;
    for (const move of sub.moves) lineup[move.toSlotId] = move.playerId;
  }
  return lineup;
}

/**
 * The groups that rotate (full-time players are groups of one in `plan.groups`). The index in this list
 * is the group's number for colours and letters.
 */
export function rotationGroups(plan: Plan): PlanGroup[] {
  return plan.groups.filter((g) => g.memberIds.length > 1);
}

/** The number of the rotation group a player or slot belongs to (see `rotationGroups`), if any. */
export function rotationGroupOf(plan: Plan, { playerId, slotId }: { playerId?: string; slotId?: string }): number | undefined {
  const index = rotationGroups(plan).findIndex(
    (g) => (playerId !== undefined && g.memberIds.includes(playerId)) || (slotId !== undefined && g.slotIds.includes(slotId)),
  );
  return index < 0 ? undefined : index;
}

export function slotGoalkeeper(formation: Formation): string {
  const slot = formation.slots.find((s) => s.role === 'GK');
  if (!slot) throw new Error(`Formation ${formation.id} has no goalkeeper slot`);
  return slot.id;
}

