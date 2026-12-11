import { useIsFocused } from 'expo-router';
import { useEffect, useReducer, useState } from 'react';
import { matchFormation, matchLength, planSearch, seasonInput, seasonTotals, type Formation, type PlayedMatch, type Plan, type Player } from '../core';
import { availablePlayers, useStore, type MatchState } from './store';

export interface PlanResult {
  formation: Formation;
  players: Player[];
  plan?: Plan;
  error?: string;
}

export interface PlanState extends PlanResult {
  /** The plan shown is for older inputs (or missing) while the new one is being made. */
  pending: boolean;
}

interface Inputs {
  squad: Player[];
  match: MatchState;
  played: PlayedMatch[];
}

/**
 * How long the search may take in the app. It runs in slices, so the app stays responsive meanwhile;
 * a search cut short still gives a good plan (`plan.optimal` is false then).
 */
const TIME_LIMIT_MS = 8000;
/** Work per slice before giving the app a turn. */
const SLICE_MS = 12;

/**
 * Plans by input. The store hands out the same `squad` and `match` objects until they change, so the
 * Plan tab and the Share screen share one computation, and switching screens never replans.
 */
const cache = new WeakMap<Player[], WeakMap<MatchState, WeakMap<PlayedMatch[], PlanResult>>>();

function cached({ squad, match, played }: Inputs): PlanResult | undefined {
  return cache.get(squad)?.get(match)?.get(played);
}

/** The plan finished last, shown while a new one is being made. */
let latest: PlanResult | undefined;

function store({ squad, match, played }: Inputs, result: PlanResult, remember: boolean) {
  if (!cache.has(squad)) cache.set(squad, new WeakMap());
  const bySquad = cache.get(squad)!;
  if (!bySquad.has(match)) bySquad.set(match, new WeakMap());
  bySquad.get(match)!.set(played, result);
  if (remember) latest = result;
}

interface Job {
  listeners: Set<() => void>;
  stopped: boolean;
}

const jobs = new WeakMap<Player[], WeakMap<MatchState, WeakMap<PlayedMatch[], Job>>>();

function jobFor({ squad, match, played }: Inputs): Job | undefined {
  return jobs.get(squad)?.get(match)?.get(played);
}

function setJob({ squad, match, played }: Inputs, job: Job | undefined) {
  if (!jobs.has(squad)) jobs.set(squad, new WeakMap());
  const bySquad = jobs.get(squad)!;
  if (!bySquad.has(match)) bySquad.set(match, new WeakMap());
  if (job) bySquad.get(match)!.set(played, job);
  else bySquad.get(match)!.delete(played);
}

/**
 * Makes the plan for `inputs` in slices, calling `onDone` when it is cached. Screens asking for the same
 * inputs share one job; it stops when nobody waits for it any more. Returns a function to stop waiting.
 */
function plan(inputs: Inputs, onDone: () => void, remember = true): () => void {
  const { squad, match, played } = inputs;
  let job = jobFor(inputs);
  if (!job) {
    const created: Job = { listeners: new Set(), stopped: false };
    job = created;
    setJob(inputs, created);

    const formation = matchFormation(match.formationId);
    const players = availablePlayers(squad, match);
    const finish = (result: PlanResult) => {
      store(inputs, result, remember);
      setJob(inputs, undefined);
      for (const listener of created.listeners) listener();
    };
    let search: ReturnType<typeof planSearch>;
    try {
      search = planSearch({
        formation,
        players,
        goalkeeperIds: match.goalkeeperIds.length ? match.goalkeeperIds : undefined,
        pinned: match.pinned,
        strictSwaps: match.strictSwaps,
        matchMinutes: matchLength(match),
        periods: match.periods,
        fullTimeIds: match.fullTimeIds ?? [],
        benchIds: match.benchIds ?? [],
        startIds: match.startIds ?? [],
        limits: match.limits ?? {},
        season: seasonInput(seasonTotals(played, match.seasonStart ?? '')),
        seed: match.seed ? match.seed : undefined,
        timeLimitMs: TIME_LIMIT_MS,
      });
    } catch (e) {
      finish({ formation, players, error: e instanceof Error ? e.message : String(e) });
      return () => undefined;
    }
    const slice = () => {
      if (created.stopped) return;
      const until = Date.now() + SLICE_MS;
      try {
        while (Date.now() < until) {
          const next = search.next();
          if (next.done) {
            finish({ formation, players, plan: next.value });
            return;
          }
        }
      } catch (e) {
        finish({ formation, players, error: e instanceof Error ? e.message : String(e) });
        return;
      }
      setTimeout(slice, 0);
    };
    setTimeout(slice, 0);
  }
  const running = job;
  running.listeners.add(onDone);
  return () => {
    running.listeners.delete(onDone);
    if (running.listeners.size === 0 && !cached(inputs)) {
      running.stopped = true;
      setJob(inputs, undefined);
    }
  };
}

/**
 * The current plan. Planning can take a noticeable moment on a phone, so:
 * - a screen that is not focused (the Plan tab while the Match tab is edited) keeps its last inputs
 *   instead of replanning on every tap;
 * - the plan is made in slices between renders, so taps respond at once; meanwhile the last plan stays
 *   on screen and `pending` is true.
 */
/** The coach changed the starting lineup by hand: forced starters or players moved to the bench. */
export const hasOverrides = (match: MatchState) => Object.keys(match.pinned).length > 0 || (match.benchIds ?? []).length > 0;

/**
 * The same match without the coach's lineup changes. One object per setup, whatever the changes, so
 * the plan cache finds it again after every swap instead of planning it anew.
 */
const baselines = new Map<string, MatchState>();
function baselineMatch(match: MatchState): MatchState {
  return sameMatch({ ...match, pinned: {}, benchIds: [] });
}

/** The same match with the planner choosing who plays the whole match. */
function automaticWholeMatch(match: MatchState): MatchState {
  return sameMatch({ ...match, fullTimeIds: [] });
}

/** One object per setup, so the plan cache finds it again. */
function sameMatch(base: MatchState): MatchState {
  const key = JSON.stringify(base);
  const known = baselines.get(key);
  if (known) return known;
  if (baselines.size > 20) baselines.clear();
  baselines.set(key, base);
  return base;
}

export function usePlan(opts: { baseline?: boolean } = {}): PlanState & {
  /**
   * With `baseline`: the best plan without the coach's lineup changes, to compare with. null when there
   * are no changes; undefined while it is being made.
   */
  baseline?: Plan | null;
  /**
   * With `baseline`: the best plan with the planner choosing who plays the whole match, so the choices
   * that are as good stay visible after the coach picks one. null when the coach chose nobody; undefined
   * while it is being made.
   */
  automatic?: Plan | null;
} {
  const squad = useStore((s) => s.squad);
  const match = useStore((s) => s.match);
  const played = useStore((s) => s.played);
  const focused = useIsFocused();

  const [inputs, setInputs] = useState<Inputs>({ squad, match, played });
  if (focused && (inputs.squad !== squad || inputs.match !== match || inputs.played !== played)) setInputs({ squad, match, played });

  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const result = cached(inputs);
  useEffect(() => (cached(inputs) ? undefined : plan(inputs, rerender)), [inputs]);

  // the best plan without the coach's changes, made after (and not instead of) the plan itself
  const baseMatch = opts.baseline && hasOverrides(inputs.match) ? baselineMatch(inputs.match) : undefined;
  const baseInputs = baseMatch && { squad: inputs.squad, match: baseMatch, played: inputs.played };
  const baseResult = baseInputs ? cached(baseInputs) : undefined;
  const mainDone = result !== undefined;
  useEffect(() => {
    if (!baseMatch || !mainDone) return undefined;
    const base = { squad: inputs.squad, match: baseMatch, played: inputs.played };
    return cached(base) ? undefined : plan(base, rerender, false);
  }, [inputs, baseMatch, mainDone]);
  const baseline = baseMatch ? baseResult?.plan : null;

  // the same for the plan without a whole-match choice
  const autoMatch = opts.baseline && (inputs.match.fullTimeIds ?? []).length > 0 ? automaticWholeMatch(inputs.match) : undefined;
  const autoResult = autoMatch ? cached({ squad: inputs.squad, match: autoMatch, played: inputs.played }) : undefined;
  useEffect(() => {
    if (!autoMatch || !mainDone) return undefined;
    const auto = { squad: inputs.squad, match: autoMatch, played: inputs.played };
    return cached(auto) ? undefined : plan(auto, rerender, false);
  }, [inputs, autoMatch, mainDone]);
  const automatic = autoMatch ? autoResult?.plan : null;

  if (result) return { ...result, pending: false, baseline, automatic };
  if (latest) return { ...latest, pending: true, baseline, automatic };
  return {
    formation: matchFormation(inputs.match.formationId),
    players: availablePlayers(inputs.squad, inputs.match),
    pending: true,
    baseline,
    automatic,
  };
}
