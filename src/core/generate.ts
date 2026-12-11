import { rating } from './fit';
import { planGoalkeepers } from './goalkeepers';
import { DEFAULT_MAX_GROUP_SIZE } from './groups';
import { MAX_SOLVABLE_GROUP } from './groupSolver';
import { cleanLimits, type PlayerLimit } from './limits';
import type { Plan, PlanGroup, PlanWarning, PositionChange, Substitution } from './plan';
import { lineupAt, slotGoalkeeper } from './plan';
import type { SeasonInput } from './season';
import { lineupSearch, runToEnd, type SolvedGroup } from './solver';
import type { Formation, Player, Slot } from './types';
import { DEFAULT_MATCH_MINUTES } from './windows';

export interface PlanInput {
  formation: Formation;
  /** Everyone available, goalkeepers included. */
  players: Player[];
  /** Explicit goalkeepers (one, or two who play a half each). Chosen automatically if omitted. */
  goalkeeperIds?: string[];
  matchMinutes?: number;
  /** 2 halves (the default) or 4 quarters: only names the breaks between them. */
  periods?: number;
  maxGroupSize?: number;
  /**
   * Manual override: slot id -> player id who must start in that slot (partial or a full
   * starting 11). Groups and substitutions are planned around these players.
   */
  pinned?: Record<string, string>;
  /**
   * Only allow like-for-like swaps (the substitute takes exactly the position of the player going
   * off). By default teammates may shift position at a substitution when that is worth it.
   */
  strictSwaps?: boolean;
  /**
   * Picks another of the equally good plans ("recalculate"). Never makes the plan worse. Without a seed
   * the plan is the same every time.
   */
  seed?: number;
  /** Stop searching after this long and use the best plan found (then `plan.optimal` is false). */
  timeLimitMs?: number;
  /**
   * Outfield players who must play the whole match, when the squad size leaves room for that (e.g. 13
   * outfield players: three groups of 4 and one full-match player). Extra or unknown ids are ignored.
   */
  fullTimeIds?: string[];
  /** Outfield players who start on the bench (moved there by the coach). Others are ignored. */
  benchIds?: string[];
  /** Outfield players who must not start on the bench. */
  startIds?: string[];
  /**
   * Outfield players who arrive late, leave early or play at most so long (see `PlayerLimit`). A late
   * arriver can't start, so their pin and start are dropped; one who leaves early can't start on the bench.
   */
  limits?: Record<string, PlayerLimit>;
  /**
   * The season so far (see `seasonTotals`). Among equally good plans, whoever is owed most minutes gets
   * the extra minutes, and whoever started on the bench least often starts there.
   */
  season?: SeasonInput;
}

/**
 * Picks the goalkeeper(s): everyone rated 3 for GK (at most two), otherwise the best-rated
 * single player.
 */
export function chooseGoalkeepers(players: Player[]): string[] {
  if (players.length === 0) return [];
  const preferred = players.filter((p) => rating(p, 'GK') === 3);
  if (preferred.length > 0) return preferred.slice(0, 2).map((p) => p.id);
  let best = players[0];
  for (const p of players) if (rating(p, 'GK') > rating(best, 'GK')) best = p;
  return [best.id];
}

/**
 * The best plan for the squad: the most equal playing time, then the fewest minutes in positions
 * rated "no", then "emergency", then the best balance of minutes at "OK" against position shifts
 * (see `lineupSearch`). Deterministic: the same squad gives the same plan in any order.
 */
export function generatePlan(input: PlanInput): Plan {
  return runToEnd(planSearch(input));
}

/** `generatePlan` as a generator that pauses now and then, so an app can plan without freezing. */
export function* planSearch(input: PlanInput): Generator<void, Plan, void> {
  const matchMinutes = input.matchMinutes ?? DEFAULT_MATCH_MINUTES;
  const maxGroupSize = Math.min(input.maxGroupSize ?? DEFAULT_MAX_GROUP_SIZE, MAX_SOLVABLE_GROUP);
  const { formation, players } = input;
  const gkSlotId = slotGoalkeeper(formation);
  const outfieldSlots = formation.slots.filter((s) => s.id !== gkSlotId);
  if (outfieldSlots.length < 1 || outfieldSlots.length !== formation.slots.length - 1) {
    throw new Error(`Formation ${formation.id} must have one goalkeeper and at least one outfield slot`);
  }
  if (new Set(players.map((p) => p.id)).size !== players.length) {
    throw new Error('Player ids must be unique');
  }

  const pinned = input.pinned ?? {};
  validatePins(pinned, formation, players);
  const limits = cleanLimits(input.limits ?? {}, matchMinutes);
  const late = (id: string) => limits[id]?.arrive !== undefined;
  const pinnedOutfield = Object.fromEntries(Object.entries(pinned).filter(([slot, id]) => slot !== gkSlotId && !late(id)));
  const outfieldPinned = new Set(Object.values(pinnedOutfield));

  let goalkeeperIds =
    input.goalkeeperIds ?? chooseGoalkeepers(players.filter((p) => !outfieldPinned.has(p.id)));
  for (const id of goalkeeperIds) {
    if (!players.some((p) => p.id === id)) throw new Error(`Unknown goalkeeper: ${id}`);
    if (outfieldPinned.has(id)) throw new Error(`Goalkeeper ${id} cannot be pinned to an outfield slot`);
  }
  const pinnedKeeper = pinned[gkSlotId];
  if (pinnedKeeper !== undefined) {
    // The pinned keeper starts in goal; a second keeper (if any) takes over at half-time.
    goalkeeperIds = goalkeeperIds.includes(pinnedKeeper)
      ? [pinnedKeeper, ...goalkeeperIds.filter((id) => id !== pinnedKeeper)]
      : [pinnedKeeper];
  }
  const goalkeepers = planGoalkeepers(goalkeeperIds, matchMinutes);
  // Sorted by id, so the order of the squad list never changes the plan.
  const outfield = players
    .filter((p) => !goalkeeperIds.includes(p.id))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // goalkeepers play their halves (limits are for outfield players)
  const outfieldLimits = Object.fromEntries(Object.entries(limits).filter(([id]) => outfield.some((p) => p.id === id)));

  const result = yield* lineupSearch({
    players: outfield,
    slots: outfieldSlots,
    matchMinutes,
    maxGroupSize,
    pinned: pinnedOutfield,
    strict: input.strictSwaps ?? false,
    fullTime: input.fullTimeIds,
    bench: (input.benchIds ?? []).filter((id) => limits[id]?.leave === undefined),
    start: (input.startIds ?? []).filter((id) => !late(id)),
    limits: outfieldLimits,
    season: input.season,
    seed: input.seed,
    timeLimitMs: input.timeLimitMs,
  });
  const plan = buildPlan(input, matchMinutes, goalkeepers, goalkeeperIds, result.groups);
  plan.optimal = result.optimal;
  plan.alternatives = result.alternatives;
  plan.fullTimeOptions = result.fullTimeOptions;
  plan.shortOptions = result.shortOptions;
  if (result.limitsIgnored) plan.limitsIgnored = true;
  else if (Object.keys(outfieldLimits).length > 0) plan.limits = outfieldLimits;
  return plan;
}

function validatePins(pinned: Record<string, string>, formation: Formation, players: Player[]): void {
  const seen = new Set<string>();
  for (const [slotId, playerId] of Object.entries(pinned)) {
    if (!formation.slots.some((s) => s.id === slotId)) throw new Error(`Unknown slot in pins: ${slotId}`);
    if (!players.some((p) => p.id === playerId)) throw new Error(`Unknown player in pins: ${playerId}`);
    if (seen.has(playerId)) throw new Error(`Player ${playerId} is pinned to more than one slot`);
    seen.add(playerId);
  }
}

// --- plan assembly ------------------------------------------------------------------------

function buildPlan(
  input: PlanInput,
  matchMinutes: number,
  goalkeepers: Plan['goalkeepers'],
  goalkeeperIds: string[],
  solved: SolvedGroup[],
): Plan {
  const { formation, players } = input;
  const gkSlotId = slotGoalkeeper(formation);
  const starting: Record<string, string> = { [gkSlotId]: goalkeepers[0].playerId };
  const startingBench: string[] = goalkeepers.slice(1).map((s) => s.playerId);
  const substitutions: Substitution[] = [];
  const groups: PlanGroup[] = [];

  // Stable group order: top-left of the pitch first.
  const sorted = [...solved].sort((a, b) => firstSlotKey(a.slots) - firstSlotKey(b.slots));
  sorted.forEach(({ solution, segments }, index) => {
    const { order, assignments } = solution;
    const g = order.length;
    // the minutes at which the group's segments end (equal parts, or fitted around a limited player)
    const windows = segments.slice(0, -1).map((_, k) => segments.slice(0, k + 1).reduce((a, b) => a + b, 0));
    const slotIds = [...new Set(assignments.flatMap((a) => Object.values(a).map((slot) => slot.id)))];
    groups.push({ id: `G${index + 1}`, slotIds, memberIds: order.map((p) => p.id), windows });
    for (const [playerId, slot] of Object.entries(assignments[0])) starting[slot.id] = playerId;
    if (g === 1) return;
    // on the bench at kick-off: one member, or several in a rolling group
    for (const p of order) if (!assignments[0][p.id]) startingBench.push(p.id);
    // at every cut one member goes off and one comes on
    for (let k = 1; k < assignments.length; k++) {
      const before = assignments[k - 1];
      const after = assignments[k];
      const on = order.find((p) => after[p.id] && !before[p.id])!;
      const off = order.find((p) => before[p.id] && !after[p.id])!;
      const moves: PositionChange[] = [];
      for (const [playerId, slot] of Object.entries(after)) {
        if (playerId !== on.id && before[playerId] && before[playerId].id !== slot.id) {
          moves.push({ playerId, fromSlotId: before[playerId].id, toSlotId: slot.id });
        }
      }
      substitutions.push({
        minute: windows[k - 1],
        slotId: before[off.id].id,
        offId: off.id,
        onId: on.id,
        onSlotId: after[on.id].id,
        moves,
      });
    }
  });

  if (goalkeepers.length === 2) {
    substitutions.push({
      minute: goalkeepers[1].from,
      slotId: gkSlotId,
      offId: goalkeepers[0].playerId,
      onId: goalkeepers[1].playerId,
      onSlotId: gkSlotId,
      moves: [],
    });
  }
  const slotIndex = new Map(formation.slots.map((s, i) => [s.id, i]));
  substitutions.sort((a, b) => a.minute - b.minute || slotIndex.get(a.slotId)! - slotIndex.get(b.slotId)!);

  const plan: Plan = {
    formationId: formation.id,
    matchMinutes,
    periods: input.periods ?? 2,
    goalkeepers,
    groups,
    starting,
    startingBench,
    substitutions,
    minutes: {},
    fit: { preferred: 0, ok: 0, emergency: 0, unsuited: 0 },
    warnings: [],
    optimal: true,
    alternatives: 1,
    fullTimeOptions: [],
  };
  plan.minutes = playingMinutes(plan, players);
  plan.fit = fitMinutes(plan, formation, players);
  plan.warnings = findWarnings(plan, formation, players, goalkeeperIds);
  return plan;
}

function firstSlotKey(slots: Slot[]): number {
  const first = [...slots].sort((a, b) => a.y - b.y || a.x - b.x)[0];
  return first.y * 1000 + first.x;
}

function boundaries(plan: Plan): number[] {
  return [...new Set([0, ...plan.substitutions.map((s) => s.minute), plan.matchMinutes])].sort((a, b) => a - b);
}

function playingMinutes(plan: Plan, players: Player[]): Record<string, number> {
  const minutes: Record<string, number> = Object.fromEntries(players.map((p) => [p.id, 0]));
  const bounds = boundaries(plan);
  bounds.slice(0, -1).forEach((from, i) => {
    const lineup = lineupAt(plan, from);
    for (const id of Object.values(lineup)) minutes[id] += bounds[i + 1] - from;
  });
  return minutes;
}

function findWarnings(plan: Plan, formation: Formation, players: Player[], goalkeeperIds: string[]): PlanWarning[] {
  const warnings: PlanWarning[] = [];
  const byId = new Map(players.map((p) => [p.id, p]));
  const roleOf = new Map(formation.slots.map((s) => [s.id, s.role]));
  const bounds = boundaries(plan);
  const open = new Map<string, PlanWarning>();
  bounds.slice(0, -1).forEach((from, i) => {
    const lineup = lineupAt(plan, from);
    const seen = new Set<string>();
    for (const [slotId, playerId] of Object.entries(lineup)) {
      const key = `${slotId}|${playerId}`;
      seen.add(key);
      if (rating(byId.get(playerId)!, roleOf.get(slotId)!) === 0) {
        const existing = open.get(key);
        if (existing) existing.to = bounds[i + 1];
        else {
          const w: PlanWarning = { type: 'unsuited-position', playerId, slotId, from, to: bounds[i + 1] };
          open.set(key, w);
          warnings.push(w);
        }
      }
    }
    for (const key of open.keys()) if (!seen.has(key)) open.delete(key);
  });
  for (const id of goalkeeperIds) {
    if (rating(byId.get(id)!, 'GK') === 0) warnings.push({ type: 'no-goalkeeper-rating', playerId: id });
  }
  return warnings;
}

const FIT_NAMES = ['unsuited', 'emergency', 'ok', 'preferred'] as const;

function fitMinutes(plan: Plan, formation: Formation, players: Player[]): Plan['fit'] {
  const fit = { preferred: 0, ok: 0, emergency: 0, unsuited: 0 };
  const byId = new Map(players.map((p) => [p.id, p]));
  const roleOf = new Map(formation.slots.map((s) => [s.id, s.role]));
  const bounds = boundaries(plan);
  bounds.slice(0, -1).forEach((from, i) => {
    for (const [slotId, playerId] of Object.entries(lineupAt(plan, from))) {
      fit[FIT_NAMES[rating(byId.get(playerId)!, roleOf.get(slotId)!)]] += bounds[i + 1] - from;
    }
  });
  return fit;
}
