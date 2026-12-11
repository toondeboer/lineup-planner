import { limitWindow } from './limits';
import { lineupAt, type Plan } from './plan';

/*
 * Season fairness. After each match the coach confirms who played how long; over the season every
 * player builds up a balance of "minutes owed": the minutes they would have played with a perfectly
 * fair share of the matches they were at, minus the minutes they did play. The planner uses the
 * balances only to choose between plans that are equally good on the pitch (see `SeasonInput`).
 */

/** One player's minutes in a played match. */
export interface PlayedMinutes {
  /** Minutes on the pitch. */
  played: number;
  /** Minutes on the bench while able to play (not after leaving injured or sent off). */
  bench: number;
  /** On the bench at kick-off. */
  benchStart: boolean;
  /**
   * Planned as goalkeeper in this match: their minutes are in goal and don't count for minutes owed.
   * Missing means false.
   */
  keeper?: boolean;
  /**
   * Had a limit this match (arrived late, left early, or played at most so long): their minutes don't count
   * for minutes owed, either way. Missing means false.
   */
  limited?: boolean;
}

/** One of our goals. Unknown scorer or assist: null. */
export interface Goal {
  scorerId: string | null;
  assistId: string | null;
  /** Put in their own net by the opponent (no scorer of ours). */
  ownGoal?: boolean;
}

/** A match as it was played. Shared with the team like players are. */
export interface PlayedMatch {
  id: string;
  /** The day it was played, YYYY-MM-DD. */
  date: string;
  matchMinutes: number;
  /** Everyone who was there, by player id. */
  players: Record<string, PlayedMinutes>;
  /** The final score, when the coach entered it. */
  score?: { for: number; against: number };
  /** Our goals, in order; may be fewer than the score when the coach skipped some. */
  goals?: Goal[];
  /** In a shared team: the coach who last saved it, and when (set by the server). */
  changedBy?: string;
  changedAt?: string;
}

/** Something that went differently from the plan. */
export type MatchChange =
  /** A planned substitution (index in `plan.substitutions`) happened at another minute, or not at all (null). */
  | { type: 'sub'; index: number; minute: number | null }
  /** A player left the pitch for good (injury, red card) at `minute`; `replacedBy` came on, if anyone. */
  | { type: 'left'; playerId: string; minute: number; replacedBy: string | null }
  /** A player didn't play at all; `replacedBy` played their minutes, if anyone. */
  | { type: 'absent'; playerId: string; replacedBy: string | null };

/**
 * Who played how long, from the plan and what went differently. Works per minute: a change of a
 * substitution's minute moves minutes between the two players involved, a player who leaves stops
 * counting from then on (not as bench time either), and their replacement plays the minutes they
 * would have played. That is close enough for season totals; the coach can correct any player after.
 */
export function playedMinutes(plan: Plan, changes: MatchChange[] = []): Record<string, PlayedMinutes> {
  const M = plan.matchMinutes;
  const ids = Object.keys(plan.minutes);
  const on = new Map(ids.map((id) => [id, new Uint8Array(M)]));
  // a player who arrives late or leaves early is only there part of the match
  const able = new Map(
    ids.map((id) => {
      const [from, to] = limitWindow(plan.limits?.[id], M);
      return [id, new Uint8Array(M).fill(1, from, to)];
    }),
  );
  const bounds = [...new Set([0, ...plan.substitutions.map((s) => s.minute), M])].sort((a, b) => a - b);
  for (let b = 0; b < bounds.length - 1; b++) {
    for (const id of Object.values(lineupAt(plan, bounds[b]))) on.get(id)?.fill(1, bounds[b], bounds[b + 1]);
  }

  for (const change of changes) {
    if (change.type !== 'sub') continue;
    const sub = plan.substitutions[change.index];
    if (!sub) continue;
    const off = on.get(sub.offId);
    const into = on.get(sub.onId);
    if (!off || !into) continue;
    const to = Math.max(0, Math.min(M, change.minute ?? M));
    // later (or never): the player going off stays on while the one coming on waits, and the reverse
    if (to > sub.minute) {
      for (let x = sub.minute; x < to && !off[x] && into[x]; x++) [off[x], into[x]] = [1, 0];
    } else {
      for (let x = sub.minute - 1; x >= to && off[x] && !into[x]; x--) [off[x], into[x]] = [0, 1];
    }
  }

  const leaving = changes
    .filter((c): c is Extract<MatchChange, { type: 'left' | 'absent' }> => c.type === 'left' || c.type === 'absent')
    .map((c) => ({ ...c, minute: c.type === 'absent' ? 0 : Math.max(0, Math.min(M, c.minute)) }))
    .sort((a, b) => a.minute - b.minute);
  for (const { playerId, minute, replacedBy } of leaving) {
    const gone = on.get(playerId);
    if (!gone) continue;
    const sub = replacedBy !== null && replacedBy !== playerId ? on.get(replacedBy) : undefined;
    const subAble = replacedBy !== null ? able.get(replacedBy) : undefined;
    for (let x = minute; x < M; x++) {
      if (gone[x] && sub && subAble?.[x] && !sub[x]) sub[x] = 1;
      gone[x] = 0;
      able.get(playerId)![x] = 0;
    }
  }

  const keepers = new Set(plan.goalkeepers.map((g) => g.playerId));
  const result: Record<string, PlayedMinutes> = {};
  for (const id of ids) {
    const o = on.get(id)!;
    const a = able.get(id)!;
    let played = 0;
    let bench = 0;
    for (let x = 0; x < M; x++) {
      if (o[x]) played++;
      else if (a[x]) bench++;
    }
    // someone who didn't play at all and wasn't there isn't part of this match
    if (played === 0 && bench === 0) continue;
    result[id] = {
      played,
      bench,
      benchStart: a[0] === 1 && o[0] === 0,
      ...(keepers.has(id) ? { keeper: true } : {}),
      ...(plan.limits?.[id] ? { limited: true } : {}),
    };
  }
  return result;
}

/** A coach's correction of one player's minutes: moves minutes between the pitch and the bench. */
export function withPlayed(minutes: PlayedMinutes, played: number): PlayedMinutes {
  const total = minutes.played + minutes.bench;
  const clamped = Math.max(0, Math.min(total, Math.round(played)));
  return { ...minutes, played: clamped, bench: total - clamped };
}

/** One player's season so far. */
export interface SeasonTotals {
  /** Matches they were at. */
  matches: number;
  played: number;
  bench: number;
  /** Times on the bench at kick-off as an outfield player. */
  benchStarts: number;
  /** Minutes in goal (in matches they were planned as goalkeeper). */
  keeperMinutes: number;
  /**
   * Fair share minus minutes played as an outfield player, summed over their matches. Positive: they
   * played less than their share; the balances of everyone add up to 0. Matches in goal don't count.
   */
  owed: number;
  goals: number;
  assists: number;
  /** Their minutes on the pitch in full matches: the minutes of each match divided by its length, added up. */
  fullMatches: number;
}

/** The team's results. */
export interface SeasonRecord {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
}

export function seasonRecord(history: PlayedMatch[], since = ''): SeasonRecord {
  const r: SeasonRecord = { played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 };
  for (const m of history) {
    if (m.date < since || !m.score) continue;
    r.played++;
    r.goalsFor += m.score.for;
    r.goalsAgainst += m.score.against;
    if (m.score.for > m.score.against) r.won++;
    else if (m.score.for < m.score.against) r.lost++;
    else r.drawn++;
  }
  return r;
}

/**
 * Each player's season from the played matches on or after `since` (YYYY-MM-DD; '' for all).
 *
 * Minutes owed are about outfield time: the goalkeepers of a match are left out of it. A player's fair
 * share is their available minutes (pitch + bench) times the outfield minutes on the pitch divided by
 * every outfield player's available minutes. With 13 outfield players there all match that is
 * 10 × 90 / 13 ≈ 69.2 minutes each. A player who left injured was available for less, so their fair
 * share is smaller too. A player with a limit (arrived late, left early, at most so long) is left out like
 * a goalkeeper: their minutes are their own business, not owed in either direction.
 */
export function seasonTotals(history: PlayedMatch[], since = ''): Record<string, SeasonTotals> {
  const totals: Record<string, SeasonTotals> = {};
  for (const match of history) {
    if (match.date < since) continue;
    const entries = Object.entries(match.players);
    // keepers and limited players are left out of the shares
    const outfield = entries.filter(([, m]) => !m.keeper && !m.limited);
    const pitch = outfield.reduce((sum, [, m]) => sum + m.played, 0);
    const available = outfield.reduce((sum, [, m]) => sum + m.played + m.bench, 0);
    const total = (id: string) =>
      (totals[id] ??= { matches: 0, played: 0, bench: 0, benchStarts: 0, keeperMinutes: 0, owed: 0, goals: 0, assists: 0, fullMatches: 0 });
    for (const [id, m] of entries) {
      const t = total(id);
      t.matches++;
      t.played += m.played;
      t.bench += m.bench;
      t.fullMatches += m.played / match.matchMinutes;
      if (m.keeper) {
        t.keeperMinutes += m.played;
        continue;
      }
      if (m.benchStart) t.benchStarts++;
      if (m.limited) continue;
      if (available > 0) t.owed += ((m.played + m.bench) * pitch) / available - m.played;
    }
    for (const goal of match.goals ?? []) {
      if (goal.scorerId && !goal.ownGoal) total(goal.scorerId).goals++;
      if (goal.assistId) total(goal.assistId).assists++;
    }
  }
  return totals;
}

/** What the planner uses to choose between equally good plans. */
export interface SeasonInput {
  /** Minutes owed per player id (see `seasonTotals`); missing means 0. */
  owed: Record<string, number>;
  /** Times on the bench at kick-off per player id; missing means 0. */
  benchStarts: Record<string, number>;
}

export function seasonInput(totals: Record<string, SeasonTotals>): SeasonInput | undefined {
  const entries = Object.entries(totals);
  if (entries.length === 0) return undefined;
  return {
    owed: Object.fromEntries(entries.map(([id, t]) => [id, t.owed])),
    benchStarts: Object.fromEntries(entries.map(([id, t]) => [id, t.benchStarts])),
  };
}

/** Today in the phone's time zone, YYYY-MM-DD. */
export function localDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A YYYY-MM-DD date moved by whole days. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return localDate(new Date(y, m - 1, d + days));
}
