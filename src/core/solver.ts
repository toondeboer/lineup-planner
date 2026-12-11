import { penalty } from './fit';
import { candidateSizings, fairnessCost, placesOf, type GroupSizing } from './groups';
import { MAX_FLEXIBLE_GROUP, PIN_VIOLATION, SHIFT_COST, makePins, solveGroup, type GroupSolution } from './groupSolver';
import { Assignment } from './hungarian';
import { limitCap, limitedSplits, limitSides, type LimitedPlayer, type LimitedSplit, type PlayerLimit } from './limits';
import type { SeasonInput } from './season';
import type { Player, Slot } from './types';
import { segmentBounds } from './windows';

/**
 * The exact lineup search.
 *
 * A plan is a split of the outfield slots into rotation groups (plus full-time slots), a rotation
 * pattern per group, and who plays which part of it. Fix the first two (a *template*) and every player
 * gets a *track*: the slot they play, or the bench, in each segment of their group. Choosing which
 * player takes which track is then an assignment problem, solved exactly by the Hungarian algorithm.
 *
 * The templates are searched completely with branch and bound. Slots with the same role (two centre
 * backs) are interchangeable, which keeps the number of templates small. Lower bounds come from the same
 * assignment problem with the groups not yet fixed relaxed: each player costs their cheapest slot in that
 * group for every minute they are on the pitch.
 *
 * Patterns per group:
 * - like-for-like chains: whoever comes on takes the place of whoever goes off (no position shifts);
 * - unless `strict`: fixed positions with one utility player who covers for whoever is resting.
 * After the search, groups of up to `MAX_FLEXIBLE_GROUP` are re-solved with `solveGroup`, which tries
 * every arrangement for the chosen members; that only ever lowers the cost.
 *
 * The cost of a plan: per player-minute `penalty` (no ≫ emergency ≫ OK > preferred), plus
 * `SHIFT_COST` per position shift. Everything is an integer, so ties are exact.
 */

export interface LineupInput {
  /** Outfield players. Their order only decides between exactly equal plans. */
  players: Player[];
  /** The formation's outfield slots. */
  slots: Slot[];
  matchMinutes: number;
  maxGroupSize: number;
  /** Outfield slot id -> id of the player who must start there. */
  pinned: Record<string, string>;
  /** Like-for-like substitutions only. */
  strict: boolean;
  /**
   * Players who must play the whole match, when the squad leaves room for full-match players. Only as
   * many as there is room for count, the last ones in the list first.
   */
  fullTime?: string[];
  /**
   * Players who must start on the bench (the coach moved them there). Only as many as there are bench
   * places count, the last ones in the list first.
   */
  bench?: string[];
  /** Players who must not be on the bench at kick-off. Only as many as there are places count, the last ones first. */
  start?: string[];
  /**
   * Players who arrive late, leave early or play at most so long, by id (see `PlayerLimit`). Each plays one
   * stretch of at most a fair share. Limits the squad can't cover are ignored (`limitsIgnored`).
   */
  limits?: Record<string, PlayerLimit>;
  /**
   * The season so far. Among the plans that are equally good on the pitch, prefer the one that gives
   * the most minutes to whoever is owed most, and after that puts those who started on the bench least
   * often on the bench at kick-off. Never changes how good the plan is.
   */
  season?: SeasonInput;
  /** Picks one of the equally good plans; without it the first one is used (the season's best). */
  seed?: number;
  /** Stop searching after this long and use the best plan found so far. */
  timeLimitMs?: number;
  /** Turns off all pruning: every template is solved. Only for checking the search in tests. */
  exhaustive?: boolean;
}

export interface SolvedGroup {
  slots: Slot[];
  segments: number[];
  solution: GroupSolution;
}

export interface LineupResult {
  groups: SolvedGroup[];
  cost: number;
  /** The search finished: no plan scores better. False when the time limit cut it short. */
  optimal: boolean;
  /** How many different plans share the best score (at most `MAX_ALTERNATIVES`). */
  alternatives: number;
  /** Players who play the whole match in at least one of the equally good plans found. */
  fullTimeOptions: string[];
  /**
   * Players who play one of the shortest shares in an equally good plan. The others play longer in every
   * equally good plan: the lineup needs them there. Empty when everyone plays about as long.
   */
  shortOptions: string[];
  /** The limits couldn't be planned (too few substitutes), so the plan ignores them. */
  limitsIgnored: boolean;
}

/** Equally good plans kept for "show another plan". */
export const MAX_ALTERNATIVES = 32;

/** Tries the most equal splits of the squad; more than this many equally fair splits is never needed. */
const MAX_SIZINGS = 8;

export const DEFAULT_TIME_LIMIT_MS = 1500;

/** Assignment solves between pauses of `lineupSearch`. */
const YIELD_EVERY = 200;

export function solveLineup(input: LineupInput): LineupResult {
  return runToEnd(lineupSearch(input));
}

/** Runs a generator to the end without pausing and returns its result. */
export function runToEnd<T>(search: Generator<void, T, void>): T {
  for (;;) {
    const next = search.next();
    if (next.done) return next.value;
  }
}

/** A rotation group (or a full-time slot) to fill. */
interface Unit {
  /** Members; a full-time slot has one. */
  members: number;
  /** Slots covered: members - 1 (or fewer in a rolling group), or 1 for a full-time slot. */
  places: number;
  full: boolean;
  /**
   * Segment lengths in minutes; member m sits out segment m (a full-time slot has one segment). In a
   * rolling group member m sits out `members - places` segments from segment m on, wrapping around.
   */
  segments: number[];
  /** Minutes on the pitch per member. */
  played: number[];
  /** Per member: on the bench at kick-off. */
  benchStart: boolean[];
  /** Per member: the row of the limited player who must take that place, or -1. */
  fixed: Int32Array;
  /** Units of the same kind play the same: members, places, segments and fixed players. */
  kind: string;
  /** Column of its first member in the assignment matrix. */
  start: number;
}

interface Pattern {
  /** Slot keys, by place. */
  seq: number[];
  /** pos[member][segment]: index into `seq`, or -1 on the bench. */
  pos: Int8Array[];
  shifts: number;
  /** The slot key of every member in every segment, equal for patterns that play the same (`signatureOf`). */
  signature?: string;
  /** Per member, the id of its track's cost column (see `columnOf`); filled on first use. */
  columns?: Int32Array;
}

interface Partition {
  units: Unit[];
  /** Sorted slot keys per unit. */
  picks: number[][];
  bound: number;
  /** Which price set gives this partition its bound (see `relaxedCosts`). */
  prices: number;
  id: number;
}

interface Candidate {
  partition: Partition;
  patterns: Pattern[];
  rowOfCol: Int32Array;
}

/**
 * The search, as a generator that pauses now and then (`yield`), so an app can run it in slices and
 * stay responsive. `solveLineup` runs it in one go.
 */
export function* lineupSearch(input: LineupInput): Generator<void, LineupResult, void> {
  const { players, slots, matchMinutes: M, strict } = input;
  const n = players.length;
  const timeLimit = input.timeLimitMs ?? DEFAULT_TIME_LIMIT_MS;
  const deadline = Date.now() + timeLimit;

  // --- slot keys: one per role, and one per pinned slot ---------------------------------------
  const keys: { role: Slot['role']; slots: Slot[]; pinnedRow: number }[] = [];
  const rowOf = new Map(players.map((p, i) => [p.id, i]));
  const keyByRole = new Map<string, number>();
  const pinKeyOfRow = new Int32Array(n).fill(-1);
  for (const slot of slots) {
    const pinnedPlayer = input.pinned[slot.id];
    if (pinnedPlayer !== undefined) {
      const row = rowOf.get(pinnedPlayer);
      if (row === undefined) throw new Error(`Unknown player in pins: ${pinnedPlayer}`);
      pinKeyOfRow[row] = keys.length;
      keys.push({ role: slot.role, slots: [slot], pinnedRow: row });
      continue;
    }
    let k = keyByRole.get(slot.role);
    if (k === undefined) {
      k = keys.length;
      keyByRole.set(slot.role, k);
      keys.push({ role: slot.role, slots: [], pinnedRow: -1 });
    }
    keys[k].slots.push(slot);
  }
  const K = keys.length;
  const penK = new Float64Array(n * K);
  players.forEach((p, r) => keys.forEach((key, k) => (penK[r * K + k] = penalty(p, key.role))));

  // --- players who must play the whole match, start on the bench, or start --------------------------
  const listed = (ids: string[] | undefined) => (ids ?? []).filter((id) => rowOf.has(id));
  const startSet = new Set(listed(input.start));
  const benchSet = new Set(listed(input.bench));

  // --- limited players: arrive late, leave early, or play at most so long ---------------------------
  let limitedRows: number[] = [];
  const limitedPlayers: LimitedPlayer[] = [];
  for (const [r, player] of players.entries()) {
    const limit = input.limits?.[player.id];
    if (!limit) continue;
    let sides = limitSides(limit);
    // a pinned starter or one who must start plays the start; one moved to the bench plays the end
    if (pinKeyOfRow[r] >= 0 || startSet.has(player.id)) sides = sides.filter((side) => side === 'start');
    else if (benchSet.has(player.id)) sides = sides.filter((side) => side === 'end');
    if (sides.length === 0) sides = limitSides(limit);
    limitedRows.push(r);
    limitedPlayers.push({ cap: limitCap(limit, M), sides });
  }

  const unitOf = (g: number, places: number, segments: number[], start: number, fixed?: Int32Array): Unit => {
    const rest = (m: number, s: number) => (s - m + g) % g < g - places;
    const played = Array.from({ length: g }, (_, m) => segments.reduce((a, len, s) => a + (rest(m, s) ? 0 : len), 0));
    const benchStart = Array.from({ length: g }, (_, m) => rest(m, 0));
    const fixedRows = fixed ?? new Int32Array(g).fill(-1);
    const kind = `${g}|${places}|${segments.join(',')}|${fixedRows.join(',')}`;
    return { members: g, places, full: false, segments, played, benchStart, fixed: fixedRows, kind, start };
  };
  const unitsOf = (sizing: GroupSizing, first = 0): Unit[] => {
    const units: Unit[] = [];
    let start = first;
    sizing.groupSizes.forEach((g, i) => {
      units.push(unitOf(g, placesOf(sizing, i), segmentLengths(g, M), start));
      start += g;
    });
    for (let i = 0; i < sizing.fullTime; i++) {
      units.push({ members: 1, places: 1, full: true, segments: [M], played: [M], benchStart: [false], fixed: Int32Array.of(-1), kind: 'full', start });
      start += 1;
    }
    return units;
  };
  const limitedUnits = (split: LimitedSplit): Unit[] => {
    const units: Unit[] = [];
    let start = 0;
    for (const group of split.groups) {
      const fixed = new Int32Array(group.size).fill(-1);
      if (group.end !== undefined) fixed[0] = limitedRows[group.end];
      if (group.start !== undefined) fixed[group.size - 1] = limitedRows[group.start];
      units.push(unitOf(group.size, group.size - 1, group.segments, start, fixed));
      start += group.size;
    }
    return split.rest ? [...units, ...unitsOf(split.rest, start)] : units;
  };

  // --- units per equally fair split -------------------------------------------------------------
  let unitLists: Unit[][] = [];
  let limitsIgnored = false;
  if (limitedRows.length > 0) {
    const splits = limitedSplits(n - limitedRows.length, slots.length, limitedPlayers, { maxGroupSize: input.maxGroupSize, matchMinutes: M });
    unitLists = splits.filter((split) => split.key[0] === splits[0].key[0]).slice(0, MAX_SIZINGS).map(limitedUnits);
    if (unitLists.length === 0) {
      limitsIgnored = true;
      limitedRows = [];
    }
  }
  if (unitLists.length === 0) unitLists = fairestSizings(n, slots.length, input.maxGroupSize, M).map((s) => unitsOf(s));
  const isLimited = new Uint8Array(n);
  for (const r of limitedRows) isLimited[r] = 1;

  const room = Math.max(0, ...unitLists.map((units) => units.filter((u) => u.full).length));
  const wanted = listed(input.fullTime).filter((id) => !isLimited[rowOf.get(id)!]);
  const mustPlayFull = new Uint8Array(n);
  if (room > 0) for (const id of wanted.slice(-room)) mustPlayFull[rowOf.get(id)!] = 1;
  // each rotation group has one player on the bench at kick-off (a rolling group one per resting member)
  const benchPlaces = Math.min(...unitLists.map((units) => units.reduce((a, u) => a + u.benchStart.filter(Boolean).length, 0)));
  const mustBench = new Uint8Array(n);
  const benched = [...benchSet].filter((id) => !mustPlayFull[rowOf.get(id)!]);
  if (benchPlaces > 0) for (const id of benched.slice(-benchPlaces)) mustBench[rowOf.get(id)!] = 1;
  const mustStart = new Uint8Array(n);
  for (const id of [...startSet].filter((id) => !mustBench[rowOf.get(id)!]).slice(-slots.length)) mustStart[rowOf.get(id)!] = 1;

  // --- cost columns ---------------------------------------------------------------------------
  // Like-for-like plans are searched first, and are a strong start for the search that allows shifts.
  let likeForLike = true;
  const patternCache = new Map<string, Pattern[]>();
  const patternsFor = (unit: Unit, pick: number[]): Pattern[] => {
    const cacheKey = `${likeForLike}|${unit.kind}|${pick.join(',')}`;
    let found = patternCache.get(cacheKey);
    if (!found) {
      found = makePatterns(unit, pick, likeForLike);
      patternCache.set(cacheKey, found);
    }
    return found;
  };

  /**
   * Cost columns of tracks, shared between patterns: a track's cost per player only depends on the
   * minutes it spends at each slot key and the key it starts at (for pins).
   */
  const columns: Float64Array[] = [];
  const columnIds = new Map<string, number>();
  const minutesAt = new Float64Array(K);
  const columnOf = (unit: Unit, pattern: Pattern, m: number): number => {
    const pos = pattern.pos[m];
    minutesAt.fill(0);
    for (let s = 0; s < unit.segments.length; s++) if (pos[s] >= 0) minutesAt[pattern.seq[pos[s]]] += unit.segments[s];
    const startKey = pos[0] < 0 ? -1 : pattern.seq[pos[0]];
    let code = String(startKey);
    for (let k = 0; k < K; k++) if (minutesAt[k] > 0) code += `,${k}:${minutesAt[k]}`;
    const known = columnIds.get(code);
    if (known !== undefined) return known;
    const pinnedStart = startKey < 0 ? -1 : keys[startKey].pinnedRow;
    // every track but a full-match one sits out a segment
    let onPitch = 0;
    for (let k = 0; k < K; k++) onPitch += minutesAt[k];
    const col = new Float64Array(n);
    for (let r = 0; r < n; r++) {
      let c = 0;
      for (let k = 0; k < K; k++) if (minutesAt[k] > 0) c += minutesAt[k] * penK[r * K + k];
      // pinned players start in their slot, and nobody else does
      if (pinKeyOfRow[r] >= 0 && pinKeyOfRow[r] !== startKey) c += PIN_VIOLATION;
      if (pinnedStart >= 0 && pinnedStart !== r) c += PIN_VIOLATION;
      if (mustPlayFull[r] && onPitch < M) c += PIN_VIOLATION;
      if (mustBench[r] && startKey >= 0) c += PIN_VIOLATION;
      if (mustStart[r] && startKey < 0) c += PIN_VIOLATION;
      col[r] = c;
    }
    columns.push(col);
    columnIds.set(code, columns.length - 1);
    return columns.length - 1;
  };
  const trackColumns = (unit: Unit, pattern: Pattern): Int32Array => {
    if (!pattern.columns) pattern.columns = Int32Array.from({ length: unit.members }, (_, m) => columnOf(unit, pattern, m));
    return pattern.columns;
  };

  /**
   * Lower bounds for the units whose pattern is not fixed yet: each member costs their cheapest slot in
   * the unit for every minute they are on the pitch. That alone ignores that every slot must be covered,
   * so it misses scarce positions (nobody can play DM). Prices per slot key and minute fix that (a
   * Lagrangian relaxation of "every slot is covered for the whole match"): any prices give a valid bound,
   * and good ones (`coveragePrices`) make it much tighter. Each partition uses whichever of no prices and
   * the coverage prices gives it the higher bound. The columns are shifted to be at least 0 (the shift is
   * `offset`), as the assignment solver needs.
   */
  const priceSets = [new Float64Array(K), coveragePrices(n, slots.length, keys, penK, M)];
  const relaxedCache = new Map<string, { cols: Float64Array; offset: number }>();
  const relaxedCosts = (unit: Unit, pick: number[], prices: number) => {
    const cacheKey = `${prices}|${unit.kind}|${pick.join(',')}`;
    let found = relaxedCache.get(cacheKey);
    if (found) return found;
    const lambda = priceSets[prices];
    const cols = new Float64Array(unit.members * n);
    let offset = 0;
    for (const k of pick) offset += M * lambda[k];
    for (let r = 0; r < n; r++) {
      let cheapest = Infinity;
      for (const k of pick) cheapest = Math.min(cheapest, penK[r * K + k] - lambda[k]);
      const pinKey = pinKeyOfRow[r];
      const pinnedHere = pinKey >= 0 && pick.includes(pinKey);
      for (let m = 0; m < unit.members; m++) {
        const minutes = unit.played[m];
        let c = minutes * cheapest;
        if (pinKey >= 0 && (!pinnedHere || unit.benchStart[m])) {
          // pinned elsewhere, or a member who always starts on the bench
          c += PIN_VIOLATION;
        } else if (pinnedHere && !unit.full) {
          // a pinned player plays their slot at least until the first substitution
          const first = unit.segments[0];
          c = first * (penK[r * K + pinKey] - lambda[pinKey]) + (minutes - first) * cheapest;
        }
        if (mustPlayFull[r] && !unit.full) c += PIN_VIOLATION;
        // member 0 of a rotation group is the one on the bench at kick-off (in a rolling group, a few more)
        if (mustBench[r] && !unit.benchStart[m]) c += PIN_VIOLATION;
        if (mustStart[r] && unit.benchStart[m]) c += PIN_VIOLATION;
        cols[m * n + r] = c;
      }
    }
    for (let m = 0; m < unit.members; m++) {
      let low = Infinity;
      for (let r = 0; r < n; r++) low = Math.min(low, cols[m * n + r]);
      for (let r = 0; r < n; r++) cols[m * n + r] -= low;
      offset += low;
    }
    found = { cols, offset };
    relaxedCache.set(cacheKey, found);
    return found;
  };

  const C = new Float64Array(n * n);
  const H = new Assignment(n);
  let calls = 0;
  /** Constant part of the cost of each unit as written into `C`. */
  const offsets = new Float64Array(n);
  /** A limited player takes their own place in their group, and only they take it. */
  const markFixed = (unit: Unit, m: number) => {
    const col = unit.start + m;
    const row = unit.fixed[m];
    if (row >= 0) {
      for (let r = 0; r < n; r++) if (r !== row) C[r * n + col] += PIN_VIOLATION;
    } else {
      for (const r of limitedRows) C[r * n + col] += PIN_VIOLATION;
    }
  };
  const writeCols = (unit: Unit, cols: Float64Array) => {
    for (let m = 0; m < unit.members; m++) {
      const col = unit.start + m;
      for (let r = 0; r < n; r++) C[r * n + col] = cols[m * n + r];
      markFixed(unit, m);
    }
  };
  const writeFixed = (i: number, unit: Unit, pattern: Pattern) => {
    const ids = trackColumns(unit, pattern);
    for (let m = 0; m < unit.members; m++) {
      const col = unit.start + m;
      const values = columns[ids[m]];
      for (let r = 0; r < n; r++) C[r * n + col] = values[r];
      markFixed(unit, m);
    }
    offsets[i] = pattern.shifts * SHIFT_COST;
  };
  const writeRelaxed = (i: number, unit: Unit, pick: number[], prices: number) => {
    const relaxed = relaxedCosts(unit, pick, prices);
    writeCols(unit, relaxed.cols);
    offsets[i] = relaxed.offset;
  };
  const offsetSum = (units: number) => {
    let offset = 0;
    for (let i = 0; i < units; i++) offset += offsets[i];
    return offset;
  };
  /** The cheapest assignment for `C` plus the offsets, or Infinity when it is at least `limit`. */
  const solveC = (units: number, limit: number): number => {
    calls++;
    const offset = offsetSum(units);
    const value = H.solve(C, limit - offset);
    // plan costs are whole numbers, so a bound can be rounded up
    return value === Infinity ? Infinity : roundUp(value + offset);
  };

  // Dual values and matching of the last full solve at each depth of the search.
  const rowDuals: Float64Array[] = [];
  const colDuals: Float64Array[] = [];
  const matches: Int32Array[] = [];
  const saveDuals = (depth: number) => {
    rowDuals[depth] ??= new Float64Array(n);
    colDuals[depth] ??= new Float64Array(n);
    matches[depth] ??= new Int32Array(n);
    H.copyDuals(rowDuals[depth], colDuals[depth]);
    matches[depth].set(H.rowOfCol);
  };
  /** Like `solveC` when only `unit`'s columns changed since the solve saved at `depth`. */
  const resolveC = (units: number, depth: number, unit: Unit, limit: number): number => {
    calls++;
    const offset = offsetSum(units);
    const value = H.resolve(C, rowDuals[depth], colDuals[depth], matches[depth], unit.start, unit.start + unit.members, limit - offset);
    return value === Infinity ? Infinity : roundUp(value + offset);
  };

  // --- partitions, best bound first -----------------------------------------------------------
  const partitions: Partition[] = [];
  for (const units of unitLists) {
    for (const picks of slotPartitions(units, keys.map((k) => k.slots.length))) {
      partitions.push({ units, picks, bound: 0, prices: 0, id: partitions.length });
    }
  }
  let lastYield = 0;
  const shouldYield = () => {
    if (calls - lastYield < YIELD_EVERY) return false;
    lastYield = calls;
    return true;
  };
  for (const partition of partitions) {
    for (let prices = 0; prices < priceSets.length; prices++) {
      partition.units.forEach((u, i) => writeRelaxed(i, u, partition.picks[i], prices));
      const bound = solveC(partition.units.length, Infinity);
      if (prices === 0 || bound > partition.bound) {
        partition.bound = bound;
        partition.prices = prices;
      }
    }
    if (shouldYield()) yield;
  }
  partitions.sort((a, b) => a.bound - b.bound); // stable: ties keep enumeration order

  // --- branch and bound -----------------------------------------------------------------------
  let best = Infinity;
  let candidates: Candidate[] = [];
  let timedOut = false;
  // While collecting equally good plans, only strictly worse ones are cut off (costs are integers).
  const cutoff = () => (input.exhaustive ? Infinity : candidates.length < MAX_ALTERNATIVES ? best + 0.5 : best);
  let clockCheckedAt = 0;
  const outOfTime = () => {
    if (timedOut || calls - clockCheckedAt < 32 || candidates.length === 0) return timedOut;
    clockCheckedAt = calls;
    timedOut = Date.now() > deadline;
    return timedOut;
  };

  const chosen: Pattern[] = [];
  const recorded = new Set<string>();
  const record = (partition: Partition, total: number) => {
    if (total < best - 0.5) {
      best = total;
      candidates = [];
      recorded.clear();
    }
    // the second search finds the like-for-like templates again
    const key = `${partition.id}|${chosen.map(signatureOf).join('/')}`;
    if (candidates.length < MAX_ALTERNATIVES && !recorded.has(key)) {
      recorded.add(key);
      candidates.push({ partition, patterns: [...chosen], rowOfCol: H.rowOfCol.slice() });
    }
  };

  let partition = partitions[0];
  let open: number[] = [];

  /**
   * A lower bound for fixing `pattern` on the unit at `depth`, from the duals of the solve with that
   * unit relaxed: keep every other column's value and recompute only the unit's own (no new solve).
   * `base` is the part that does not depend on the pattern (`boundBase`).
   */
  // per column: its lowest value against the current row duals, valid while `stamp[id] === node`
  let lows = new Float64Array(64);
  let stamps = new Uint32Array(64);
  let node = 0;
  const quickBound = (depth: number, unit: Unit, pattern: Pattern, base: number): number => {
    const u = rowDuals[depth];
    const ids = trackColumns(unit, pattern);
    if (columns.length > lows.length) {
      const size = Math.max(columns.length, lows.length * 2);
      lows = new Float64Array(size);
      stamps = new Uint32Array(size);
    }
    let total = base + pattern.shifts * SHIFT_COST;
    for (let m = 0; m < unit.members; m++) {
      const id = ids[m];
      if (stamps[id] !== node) {
        const values = columns[id];
        let low = Infinity;
        for (let r = 0; r < n; r++) {
          const c = values[r] - u[r];
          if (c < low) low = c;
        }
        lows[id] = low;
        stamps[id] = node;
      }
      total += lows[id];
    }
    return roundUp(total);
  };
  const boundBase = (depth: number, i: number): number => {
    node++; // new row duals: the cached column lows are stale
    const { units } = partition;
    const unit = units[i];
    let base = 0;
    for (let k = 0; k < units.length; k++) if (k !== i) base += offsets[k];
    for (let r = 0; r < n; r++) base += rowDuals[depth][r];
    for (let j = 0; j < n; j++) if (j < unit.start || j >= unit.start + unit.members) base += colDuals[depth][j];
    return base;
  };
  /** The patterns for the unit at `depth`, best bound first, so a good plan is found early. */
  const ranked = (depth: number) => {
    const i = open[depth];
    const unit = partition.units[i];
    const base = boundBase(depth, i);
    const list = patternsFor(unit, partition.picks[i]).map((pattern) => ({ pattern, bound: quickBound(depth, unit, pattern, base) }));
    return list.sort((a, b) => a.bound - b.bound);
  };

  /** Fixes `pattern` on the unit at `depth` and searches on from there. */
  const step = (depth: number, pattern: Pattern) => {
    const { units } = partition;
    const i = open[depth];
    chosen[i] = pattern;
    writeFixed(i, units[i], pattern);
    const cost = resolveC(units.length, depth, units[i], cutoff());
    if (cost === Infinity) return;
    if (depth === open.length - 1) {
      record(partition, cost);
    } else {
      saveDuals(depth + 1);
      dfs(depth + 1);
    }
  };

  const dfs = (depth: number) => {
    const i = open[depth];
    const unit = partition.units[i];
    if (depth === open.length - 1) {
      // the last unit: every pattern is a complete plan, so the order matters little; skip sorting
      const base = boundBase(depth, i);
      for (const pattern of patternsFor(unit, partition.picks[i])) {
        if (outOfTime()) break;
        if (quickBound(depth, unit, pattern, base) < cutoff()) step(depth, pattern);
      }
    } else {
      for (const { pattern, bound } of ranked(depth)) {
        if (bound >= cutoff() || outOfTime()) break;
        step(depth, pattern);
      }
    }
    writeRelaxed(i, unit, partition.picks[i], partition.prices);
  };

  for (const phase of strict ? [true] : [true, false]) {
    likeForLike = phase;
  for (const next of partitions) {
      if (next.bound >= cutoff() || timedOut) break;
      partition = next;
      const { units, picks } = partition;
      // Units with a single pattern (full-time slots, pairs) are fixed straight away.
      open = [];
      units.forEach((unit, i) => {
        const patterns = patternsFor(unit, picks[i]);
        if (patterns.length === 1) {
          chosen[i] = patterns[0];
          writeFixed(i, unit, patterns[0]);
        } else {
          open.push(i);
          writeRelaxed(i, unit, picks[i], partition.prices);
        }
      });
      const cost = solveC(units.length, cutoff());
      if (cost === Infinity) continue;
      if (open.length === 0) {
        record(partition, cost);
        continue;
      }
      saveDuals(0);
      // the top level by hand, so the search can pause between its branches
      for (const { pattern, bound } of ranked(0)) {
        if (bound >= cutoff() || outOfTime()) break;
        step(0, pattern);
        if (shouldYield()) yield;
      }
      if (shouldYield()) yield;
    }
    if (timedOut) break;
  }

  if (candidates.length === 0 || best >= PIN_VIOLATION) throw new Error('Could not plan around the pinned starters');

  // --- who could play a shortest share in an equally good plan ---------------------------------------
  // Per template: keep a player off the longer tracks and solve again; an equally low cost means the plan
  // doesn't need them on a longer share. Only the templates found count, so this is close, not exact.
  const shortRows = new Set<number>();
  for (const candidate of candidates) {
    const { units } = candidate.partition;
    units.forEach((unit, i) => writeFixed(i, unit, candidate.patterns[i]));
    let shortest = Infinity;
    for (const unit of units) for (let m = 0; m < unit.members; m++) if (unit.fixed[m] < 0) shortest = Math.min(shortest, unit.played[m]);
    const longer: number[] = [];
    for (const unit of units) for (let m = 0; m < unit.members; m++) if (unit.played[m] > shortest + SAME_SHARE) longer.push(unit.start + m);
    if (longer.length === 0) continue;
    const base = C.slice();
    const lowest = H.solve(base);
    for (let r = 0; r < n; r++) {
      if (shortRows.has(r) || isLimited[r]) continue;
      const kept = base.slice();
      for (const j of longer) kept[r * n + j] += BLOCKED;
      if (H.solve(kept) <= lowest + 0.5) shortRows.add(r);
    }
  }

  // --- the season's choice among equally good assignments ------------------------------------------
  const season = input.season ? seasonRows(input.season, players) : undefined;
  /**
   * For a template, the assignment of players to tracks that is best for the season among the ones
   * with the lowest cost. Exact, in three assignment solves: after a solve, an assignment has the lowest
   * cost exactly when it uses only "tight" pairs (cost = row dual + column dual), so the next solve may
   * only use those pairs (others cost `BLOCKED`) and minimises the next rule.
   */
  const seasonOrder = (candidate: Candidate): Int32Array | undefined => {
    if (!season) return undefined;
    const { units } = candidate.partition;
    units.forEach((unit, i) => writeFixed(i, unit, candidate.patterns[i]));
    const rules = [
      (unit: Unit, m: number, r: number) => (season.maxOwed - season.owed[r]) * unit.played[m],
      (unit: Unit, m: number, r: number) => (unit.benchStart[m] ? season.benchStarts[r] : 0),
    ];
    const cost = C.slice();
    const next = new Float64Array(n * n);
    const u = new Float64Array(n);
    const v = new Float64Array(n);
    for (const rule of rules) {
      if (H.solve(cost) === Infinity) return undefined;
      H.copyDuals(u, v);
      for (const unit of units) {
        for (let m = 0; m < unit.members; m++) {
          const j = unit.start + m;
          for (let r = 0; r < n; r++) {
            const tight = Math.abs(cost[r * n + j] - u[r] - v[j]) < 0.5;
            next[r * n + j] = tight ? rule(unit, m, r) : BLOCKED;
          }
        }
      }
      cost.set(next);
    }
    if (H.solve(cost) >= BLOCKED) return undefined;
    return H.rowOfCol.slice();
  };
  const variants = season
    ? candidates.flatMap((c) => {
        const rowOfCol = seasonOrder(c);
        return rowOfCol ? [c, { ...c, rowOfCol }] : [c];
      })
    : candidates;

  // --- turn templates into groups, polish, and pick ----------------------------------------------
  const pins = Object.keys(input.pinned).length > 0 ? makePins(input.pinned) : undefined;
  const plans = variants.map((candidate) => {
    const groups = toGroups(candidate, players, keys, (pattern, m, row) => columns[pattern.columns![m]][row]);
    if (!strict) {
      for (const group of groups) {
        const g = group.solution.order.length;
        // `solveGroup` knows groups with one member resting at a time only
        if (g < 3 || g > MAX_FLEXIBLE_GROUP || group.slots.length !== g - 1) continue;
        // nor where limited players play: it could move them
        if (group.solution.order.some((p) => isLimited[rowOf.get(p.id)!])) continue;
        const flexible = solveGroup(group.solution.order, group.slots, group.segments, { pins, strict: false });
        // a player the coach moved to the bench must stay the one who starts there
        const benchedHere = group.solution.order.find((p) => mustBench[rowOf.get(p.id)!]);
        if (benchedHere && flexible.order[0]?.id !== benchedHere.id) continue;
        if (flexible.cost < group.solution.cost - 0.5) group.solution = flexible;
      }
    }
    return { groups, cost: groups.reduce((a, g) => a + g.solution.cost, 0) };
  });
  const cheapest = Math.min(...plans.map((p) => p.cost));
  const seen = new Set<string>();
  const finalists = plans.filter((p) => {
    if (p.cost > cheapest + 0.5) return false;
    const signature = JSON.stringify(p.groups.map((g) => [g.slots.map((s) => s.id), g.solution.assignments.map((a) => Object.entries(a).map(([id, s]) => id + s.id).sort())]));
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
  if (season) {
    // stable: equal season scores keep the search's order
    const scored = finalists.map((p) => ({ p, score: seasonScore(p.groups, season, rowOf, M) }));
    scored.sort((a, b) => a.score[0] - b.score[0] || a.score[1] - b.score[1]);
    finalists.splice(0, finalists.length, ...scored.map((s) => s.p));
  }
  const pick = finalists[(input.seed ?? 0) % finalists.length];
  const fullTimeOptions = [
    ...new Set(finalists.flatMap((p) => p.groups.filter((g) => g.solution.order.length === 1).map((g) => g.solution.order[0].id))),
  ];
  return {
    groups: pick.groups,
    cost: pick.cost,
    optimal: !timedOut,
    alternatives: finalists.length,
    fullTimeOptions,
    shortOptions: [...shortRows].map((r) => players[r].id),
    limitsIgnored,
  };
}

/** Minutes this close count as the same share (substitution minutes are rounded down: 67 and 68). */
const SAME_SHARE = 2;

/** Cost of a pair the next season rule may not use: more than any season cost can add up to. */
const BLOCKED = 1e12;

interface SeasonRows {
  /** Minutes owed per row, rounded to whole minutes so the rules stay exact. */
  owed: Float64Array;
  maxOwed: number;
  benchStarts: Float64Array;
}

function seasonRows(season: SeasonInput, players: Player[]): SeasonRows {
  const owed = Float64Array.from(players, (p) => Math.round(season.owed[p.id] ?? 0));
  const benchStarts = Float64Array.from(players, (p) => Math.max(0, Math.round(season.benchStarts[p.id] ?? 0)));
  return { owed, maxOwed: Math.max(...owed), benchStarts };
}

/**
 * How well a finished plan suits the season, lower is better: first minutes given to those owed less
 * than the most-owed player, then kick-off bench places for those who already had many.
 */
function seasonScore(groups: SolvedGroup[], season: SeasonRows, rowOf: Map<string, number>, M: number): [number, number] {
  let minutes = 0;
  let bench = 0;
  for (const { solution, segments } of groups) {
    const { order, assignments } = solution;
    for (const player of order) {
      const r = rowOf.get(player.id)!;
      const played = segments.reduce((a, len, s) => a + (assignments[s][player.id] ? len : 0), 0);
      minutes += (season.maxOwed - season.owed[r]) * played;
      if (!assignments[0][player.id]) bench += season.benchStarts[r];
    }
  }
  return [minutes, bench];
}

/** The splits of the squad into rotation groups with the most equal playing time. */
function fairestSizings(players: number, slots: number, maxGroupSize: number, matchMinutes: number): GroupSizing[] {
  const sizings = candidateSizings(players, { maxGroupSize, slots, matchMinutes });
  const fairest = fairnessCost(sizings[0], matchMinutes);
  return sizings.filter((s) => fairnessCost(s, matchMinutes) <= fairest + 1e-6).slice(0, MAX_SIZINGS);
}

export function segmentLengths(groupSize: number, matchMinutes: number): number[] {
  if (groupSize === 1) return [matchMinutes];
  const bounds = segmentBounds(groupSize, matchMinutes);
  return bounds.slice(1).map((end, i) => end - bounds[i]);
}

/**
 * Every way to hand the slot keys to the units, as sorted key lists. Units of the same kind are
 * interchangeable, so their lists are kept in lexicographic order to list each split once.
 */
function slotPartitions(units: Unit[], available: number[]): number[][][] {
  const out: number[][][] = [];
  const left = [...available];
  const picks: number[][] = [];
  const sameKind = (a: Unit, b: Unit) => a.kind === b.kind;
  const visit = (u: number) => {
    if (u === units.length) {
      out.push(picks.map((p) => [...p]));
      return;
    }
    const unit = units[u];
    const previous = u > 0 && sameKind(units[u - 1], unit) ? picks[u - 1] : undefined;
    const current: number[] = [];
    const choose = (from: number) => {
      if (current.length === unit.places) {
        if (previous && compareLists(current, previous) < 0) return;
        picks[u] = [...current];
        visit(u + 1);
        return;
      }
      for (let k = from; k < left.length; k++) {
        if (left[k] === 0) continue;
        left[k]--;
        current.push(k);
        choose(k);
        current.pop();
        left[k]++;
      }
    };
    choose(0);
  };
  visit(0);
  return out;
}

function compareLists(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** Distinct orderings of a sorted list, in lexicographic order. */
function distinctPermutations(sorted: number[]): number[][] {
  const a = [...sorted];
  const out = [[...a]];
  for (;;) {
    let i = a.length - 2;
    while (i >= 0 && a[i] >= a[i + 1]) i--;
    if (i < 0) return out;
    let j = a.length - 1;
    while (a[j] <= a[i]) j--;
    [a[i], a[j]] = [a[j], a[i]];
    for (let l = i + 1, r = a.length - 1; l < r; l++, r--) [a[l], a[r]] = [a[r], a[l]];
    out.push([...a]);
  }
}

/** The rotation patterns for a unit covering the given slot keys, fewest shifts first, without duplicates. */
function makePatterns(unit: Unit, pick: number[], strict: boolean): Pattern[] {
  if (unit.full) return [{ seq: [pick[0]], pos: [Int8Array.of(0)], shifts: 0 }];
  const P = unit.places;
  const orders = distinctPermutations(pick);
  if (unit.members > P + 1) {
    // a rolling group: like-for-like only
    const pos = rollingTracks(unit.members, P);
    return orders.map((seq) => ({ seq, pos, shifts: 0 }));
  }
  const chains = orders.map((seq): Pattern => ({ seq, pos: chainTracks(P), shifts: 0 }));
  if (strict || P < 2) return chains;
  const rovers: Pattern[] = [];
  for (let r = 0; r <= P; r++) {
    const { pos, shifts } = roverTracks(P, r);
    for (const seq of orders) rovers.push({ seq, pos, shifts });
  }
  const all = [...chains, ...rovers.sort((a, b) => a.shifts - b.shifts)];
  // Distinct orders of distinct slots give distinct patterns, except that with two places a utility
  // player resting in the middle plays like a chain. Only then, or with a repeated slot, can two
  // patterns play the same, and only then is it worth comparing them.
  if (P > 2 && new Set(pick).size === pick.length) return all;
  const seen = new Set<string>();
  return all.filter((p) => {
    const signature = signatureOf(p);
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
}

function signatureOf(p: Pattern): string {
  if (p.signature === undefined) {
    const codes: number[] = [];
    for (const track of p.pos) for (let s = 0; s < track.length; s++) codes.push(track[s] < 0 ? 65 : 66 + p.seq[track[s]]);
    p.signature = String.fromCharCode(...codes);
  }
  return p.signature;
}

// Tracks by place index depend only on the group size (and the utility player), so they are shared.
const chainCache = new Map<number, Int8Array[]>();
const roverCache = new Map<string, { pos: Int8Array[]; shifts: number }>();
const rollingCache = new Map<string, Int8Array[]>();

/**
 * Like-for-like: the player coming on takes the place of the player going off. Member m plays place
 * m - 1 until they sit out, and place m after; member 0 starts on the bench, the last member ends there.
 */
function chainTracks(P: number): Int8Array[] {
  let pos = chainCache.get(P);
  if (!pos) {
    pos = [];
    for (let m = 0; m <= P; m++) {
      const track = new Int8Array(P + 1);
      for (let s = 0; s <= P; s++) track[s] = s === m ? -1 : s < m ? m - 1 : Math.min(m, P - 1);
      pos.push(track);
    }
    chainCache.set(P, pos);
  }
  return pos;
}

/**
 * A rolling group of `g` members on `P` places: member m rests for g - P segments from segment m on
 * (wrapping around to the start), so one member goes off and one comes on at every cut. Whoever comes on
 * takes the place of whoever goes off; at kick-off the members on the pitch take the places in order.
 */
function rollingTracks(g: number, P: number): Int8Array[] {
  const cacheKey = `${g}|${P}`;
  let pos = rollingCache.get(cacheKey);
  if (!pos) {
    const resting = g - P;
    const rest = (m: number, s: number) => (s - m + g) % g < resting;
    pos = Array.from({ length: g }, () => new Int8Array(g).fill(-1));
    const place = new Int8Array(g).fill(-1);
    let next = 0;
    for (let m = 0; m < g; m++) if (!rest(m, 0)) place[m] = next++;
    for (let s = 0; s < g; s++) {
      if (s > 0) {
        // member s starts resting; the member whose rest ended takes their place
        const on = (s - resting + g) % g;
        place[on] = place[s];
        place[s] = -1;
      }
      for (let m = 0; m < g; m++) pos[m][s] = place[m];
    }
    rollingCache.set(cacheKey, pos);
  }
  return pos;
}

/**
 * Fixed positions with one utility player (member r): everyone else always plays their own place, and
 * the utility player covers the place of whoever is resting, shifting at each substitution.
 */
function roverTracks(P: number, r: number): { pos: Int8Array[]; shifts: number } {
  const cacheKey = `${P}|${r}`;
  let found = roverCache.get(cacheKey);
  if (!found) {
    const home = new Int8Array(P + 1);
    for (let m = 0, next = 0; m <= P; m++) home[m] = m === r ? -1 : next++;
    const pos: Int8Array[] = [];
    for (let m = 0; m <= P; m++) {
      const track = new Int8Array(P + 1);
      for (let s = 0; s <= P; s++) track[s] = s === m ? -1 : m === r ? home[s] : home[m];
      pos.push(track);
    }
    let shifts = 0;
    for (let s = 0; s < P; s++) if (s !== r && s + 1 !== r && pos[r][s] !== pos[r][s + 1]) shifts++;
    found = { pos, shifts };
    roverCache.set(cacheKey, found);
  }
  return found;
}

/** The groups of a template with the players the assignment put on each track. */
function toGroups(
  candidate: Candidate,
  players: Player[],
  keys: { slots: Slot[] }[],
  trackCost: (pattern: Pattern, member: number, row: number) => number,
): SolvedGroup[] {
  const pools = keys.map((k) => [...k.slots]);
  const { partition, patterns, rowOfCol } = candidate;
  return partition.units.map((unit, i) => {
    const pattern = patterns[i];
    const slots = pattern.seq.map((k) => pools[k].shift()!);
    const order = Array.from({ length: unit.members }, (_, m) => players[rowOfCol[unit.start + m]]);
    const assignments = unit.segments.map((_, s) => {
      const onPitch: Record<string, Slot> = {};
      order.forEach((player, m) => {
        const place = pattern.pos[m][s];
        if (place >= 0) onPitch[player.id] = slots[place];
      });
      return onPitch;
    });
    let cost = pattern.shifts * SHIFT_COST;
    for (let m = 0; m < unit.members; m++) cost += trackCost(pattern, m, rowOfCol[unit.start + m]);
    return { slots, segments: unit.segments, solution: { cost, order, assignments } };
  });
}

/**
 * Slot prices from the coverage problem without groups: every player plays an equal share of the match
 * and every slot needs `M` minutes. That is an assignment problem once players and slots are cut into
 * equal pieces; its column values are the price per minute of each slot key.
 */
function coveragePrices(n: number, slotCount: number, keys: { slots: Slot[] }[], penK: Float64Array, M: number): Float64Array {
  const K = keys.length;
  const g = gcd(n, slotCount);
  const copiesPerPlayer = slotCount / g;
  const copiesPerSlot = n / g;
  const size = n * copiesPerPlayer;
  const piece = M / copiesPerSlot; // minutes per piece
  const keyOfCol: number[] = [];
  keys.forEach((key, k) => {
    for (let c = 0; c < key.slots.length * copiesPerSlot; c++) keyOfCol.push(k);
  });
  const cost = new Float64Array(size * size);
  for (let row = 0; row < size; row++) {
    const r = Math.floor(row / copiesPerPlayer);
    for (let col = 0; col < size; col++) cost[row * size + col] = piece * penK[r * K + keyOfCol[col]];
  }
  const solver = new Assignment(size);
  solver.solve(cost);
  const sum = new Float64Array(K);
  const count = new Float64Array(K);
  keyOfCol.forEach((k, col) => {
    sum[k] += solver.colPotential(col);
    count[k]++;
  });
  const prices = new Float64Array(K);
  for (let k = 0; k < K; k++) prices[k] = sum[k] / count[k] / piece;
  return prices;
}

/** Rounds a lower bound up to a whole number, allowing for floating-point error. */
function roundUp(bound: number): number {
  return Math.ceil(bound - 1e-6 * Math.max(1, Math.abs(bound) * 1e-9));
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}
