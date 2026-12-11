import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  cleanLimit,
  demoSquad,
  emptyMatch,
  formationsFor,
  matchFormation,
  PERIOD_LIMITS,
  slotGoalkeeper,
  teamSize,
  validFormat,
  restoreSquad,
  sortPlayed,
  withTempRatings,
  withoutPlayer,
  type MatchState,
  type PlayedMatch,
  type Player,
  type PlayerLimit,
  type Rating,
  type Role,
} from '../core';
import {
  emptySync,
  MAX_TEAM_LABEL,
  MAX_TEAMS,
  mergePersisted,
  migratePersisted,
  PERSIST_VERSION,
  type SyncState,
  type TeamLink,
  type TeamSlot,
} from './persisted';

export type { MatchState, SyncState, TeamLink, TeamSlot };
export { MAX_TEAMS };

/** Where a player is at kick-off: the coach's choice, or the planner's ('auto'). */
export type Kickoff = 'auto' | 'pitch' | 'bench';

/** The coach's kick-off choice for a player: pinned or marked to start, moved to the bench, or neither. */
export function kickoffOf(match: MatchState, playerId: string): Kickoff {
  if ((match.benchIds ?? []).includes(playerId)) return 'bench';
  if ((match.startIds ?? []).includes(playerId) || Object.values(match.pinned).includes(playerId)) return 'pitch';
  return 'auto';
}

interface Store {
  squad: Player[];
  match: MatchState;
  /** Matches as they were played, oldest first: the season's minutes. */
  played: PlayedMatch[];
  /** The shared team this device is a member of; null when the squad is only on this device. */
  team: TeamLink | null;
  /** Local changes to the shared team that are not saved to it yet. */
  sync: SyncState;
  /** Identifies the open team on this phone. */
  teamKey: string;
  /** The coach's name for the open team on this phone; empty: the shared team's name, or a default. */
  teamLabel: string;
  /** The other teams on this phone (see `TeamSlot`). */
  otherTeams: TeamSlot[];
  /**
   * Opens a new team (empty, or with the demo players), keeping the open one as another team. False when
   * the phone already has `MAX_TEAMS`.
   */
  addTeam: (label: string, withDemo?: boolean) => boolean;
  /** Opens another team on this phone; the open one is kept as it is, unsaved shared changes included. */
  switchTeam: (key: string) => void;
  /** The team's name on this phone. */
  renameTeam: (key: string, label: string) => void;
  /**
   * Removes a team that isn't shared (leave a shared team first). The last team can't be removed. Removing
   * the open team opens another one.
   */
  removeTeam: (key: string) => void;
  upsertPlayer: (player: Player) => void;
  removePlayer: (id: string) => void;
  /** Fills an empty squad with 15 demo players, all available. Does nothing if the squad has players. */
  loadDemoSquad: () => void;
  /** Removes every demo player (and them from the match); players added by the coach stay. */
  removeDemoSquad: () => void;
  toggleAvailable: (id: string) => void;
  /** All regular players available (guests keep their choice), or nobody at all. */
  setAllAvailable: (available: boolean) => void;
  /**
   * Moves guests that older versions of the app kept in the match only into the squad, as guests,
   * available for the match. Does nothing when there are none.
   */
  adoptMatchGuests: () => void;
  /** A rating for this match only; `undefined` removes it. */
  setTempRating: (playerId: string, role: Role, rating: Rating | undefined) => void;
  clearTempRatings: () => void;
  /**
   * Chooses (or un-chooses) a player to play the whole match. `room` is how many full-match places the
   * plan has: choosing more replaces the earliest choice.
   */
  toggleFullTime: (playerId: string, room: number) => void;
  /** Lets the planner choose who plays the whole match again. */
  clearFullTime: () => void;
  /**
   * Sets (or with undefined clears) a player's limit for this match. Drops what no longer fits: a late
   * arriver can't start, one who leaves early can't start on the bench, and neither plays the whole match.
   */
  setLimit: (playerId: string, limit: PlayerLimit | undefined) => void;
  /**
   * Where the player is at kick-off: on the pitch (any position), on the bench, or wherever the planner
   * thinks best ('auto', which also drops a pin to a position).
   */
  setKickoff: (playerId: string, where: Kickoff) => void;
  /**
   * Puts the players from a backup into the squad (see `restoreSquad`): nobody is removed, and new
   * players are available for the match. Returns how many were added and updated.
   */
  restoreBackup: (players: Player[]) => { added: number; updated: number };
  /**
   * Saves how a match went, and clears what was only for that match (forced starters, the whole-match
   * choice, temporary ratings, limits, another plan). Availability, formation and keepers stay for next week.
   */
  savePlayed: (match: PlayedMatch) => void;
  /**
   * Saves a change to a played match (goals filled in later, minutes corrected, an earlier version or a
   * deleted match restored), and nothing else.
   */
  updatePlayed: (match: PlayedMatch) => void;
  deletePlayed: (id: string) => void;
  /** Matches before `date` (YYYY-MM-DD) stop counting for season fairness. '' counts every match. */
  setSeasonStart: (date: string) => void;
  setFormation: (id: string) => void;
  /** Plays with this many players on the pitch: picks that size's first formation unless it already fits. */
  setTeamSize: (size: number) => void;
  /** Halves or quarters, and their length in minutes (kept within the limits). */
  setFormat: (periods: number, periodMinutes: number) => void;
  toggleGoalkeeper: (id: string) => void;
  pin: (slotId: string, playerId: string | undefined) => void;
  /**
   * Changes the starting lineup from the pitch: each player in `starts` starts in that slot, and each
   * player in `toBench` starts on the bench. The planner makes the best plan around that.
   */
  arrange: (starts: { slotId: string; playerId: string }[], toBench: string[]) => void;
  clearPins: () => void;
  /** Drops the lineup changes (forced starters, players moved to the bench), keeping the chosen plan. */
  clearOverrides: () => void;
  recalculate: () => void;
  setStrictSwaps: (strict: boolean) => void;
  /** After creating or joining a team: use the team's squad and match from now on. */
  connectTeam: (team: TeamLink, squad: Player[], match: MatchState, played: PlayedMatch[], sync?: SyncState) => void;
  /** Stop sharing on this device. The squad and match stay here as a local copy. */
  disconnectTeam: () => void;
  /** Changes to the membership itself, e.g. a new invite code. */
  updateTeam: (fields: Partial<TeamLink>) => void;
}

export const newId = () => Math.random().toString(36).slice(2, 10);

/** The open team, as a slot to keep while another team is open. */
const openSlot = (s: Store): TeamSlot => ({
  key: s.teamKey,
  label: s.teamLabel,
  squad: s.squad,
  match: s.match,
  played: s.played,
  team: s.team,
  sync: s.sync,
});

/** The store fields that open `slot`. */
const opened = (slot: TeamSlot) => ({
  teamKey: slot.key,
  teamLabel: slot.label,
  squad: slot.squad,
  match: slot.match,
  played: slot.played,
  team: slot.team,
  sync: slot.sync,
});

/** A team's name: the coach's own name for it, else the shared team's name, else `fallback`. */
export function teamName(slot: Pick<TeamSlot, 'label' | 'team'>, fallback: string): string {
  return slot.label || slot.team?.name || fallback;
}

/** Every team on this phone: the open one first. */
export function allTeams(s: Pick<Store, 'teamKey' | 'teamLabel' | 'squad' | 'match' | 'played' | 'team' | 'sync' | 'otherTeams'>): (TeamSlot & { open: boolean })[] {
  return [{ ...openSlot(s as Store), open: true }, ...s.otherTeams.map((t) => ({ ...t, open: false }))];
}

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      squad: [],
      match: emptyMatch,
      played: [],
      team: null,
      sync: emptySync,
      teamKey: newId(),
      teamLabel: '',
      otherTeams: [],
      addTeam: (label, withDemo = false) => {
        const s = get();
        if (s.otherTeams.length + 1 >= MAX_TEAMS) return false;
        const squad = withDemo ? demoSquad(newId) : [];
        set({
          otherTeams: [...s.otherTeams, openSlot(s)],
          teamKey: newId(),
          teamLabel: label.trim().slice(0, MAX_TEAM_LABEL),
          squad,
          match: { ...emptyMatch, availableIds: squad.map((p) => p.id) },
          played: [],
          team: null,
          sync: emptySync,
        });
        return true;
      },
      switchTeam: (key) =>
        set((s) => {
          const i = s.otherTeams.findIndex((t) => t.key === key);
          if (i < 0) return {};
          const otherTeams = [...s.otherTeams];
          otherTeams[i] = openSlot(s);
          return { ...opened(s.otherTeams[i]), otherTeams };
        }),
      renameTeam: (key, label) =>
        set((s) => {
          const clean = label.trim().slice(0, MAX_TEAM_LABEL);
          if (key === s.teamKey) return { teamLabel: clean };
          return { otherTeams: s.otherTeams.map((t) => (t.key === key ? { ...t, label: clean } : t)) };
        }),
      removeTeam: (key) =>
        set((s) => {
          if (key === s.teamKey) {
            if (s.team || s.otherTeams.length === 0) return {};
            const [next, ...rest] = s.otherTeams;
            return { ...opened(next), otherTeams: rest };
          }
          const slot = s.otherTeams.find((t) => t.key === key);
          if (!slot || slot.team) return {};
          return { otherTeams: s.otherTeams.filter((t) => t.key !== key) };
        }),
      upsertPlayer: (player) =>
        set((s) => ({
          squad: s.squad.some((p) => p.id === player.id)
            ? s.squad.map((p) => (p.id === player.id ? player : p))
            : [...s.squad, player],
          // new squad members are available by default
          match: s.squad.some((p) => p.id === player.id)
            ? s.match
            : { ...s.match, availableIds: [...s.match.availableIds, player.id] },
        })),
      removePlayer: (id) =>
        set((s) => ({
          squad: s.squad.filter((p) => p.id !== id),
          match: withoutPlayer(s.match, id),
        })),
      loadDemoSquad: () =>
        set((s) => {
          if (s.squad.length > 0) return {};
          const squad = demoSquad(newId);
          return {
            squad,
            // keep the match settings (formation, swaps); start from a clean lineup
            match: {
              ...s.match,
              availableIds: squad.map((p) => p.id),
              goalkeeperIds: [],
              pinned: {},
              seed: 0,
              tempRatings: {},
              fullTimeIds: [],
              limits: {},
              startIds: [],
            },
          };
        }),
      removeDemoSquad: () =>
        set((s) => ({
          squad: s.squad.filter((p) => !p.isDemo),
          match: s.squad.filter((p) => p.isDemo).reduce((match, p) => withoutPlayer(match, p.id), s.match),
        })),
      toggleAvailable: (id) =>
        set((s) => {
          const on = s.match.availableIds.includes(id);
          const next = withoutPlayer(s.match, id);
          return {
            match: on ? next : { ...next, availableIds: [...s.match.availableIds, id] },
          };
        }),
      setAllAvailable: (available) =>
        set((s) => {
          const guests = s.squad.filter((p) => p.isGuest && s.match.availableIds.includes(p.id)).map((p) => p.id);
          const regulars = s.squad.filter((p) => !p.isGuest).map((p) => p.id);
          return {
            match: { ...s.match, availableIds: available ? [...regulars, ...guests] : [], pinned: {}, goalkeeperIds: [] },
          };
        }),
      adoptMatchGuests: () =>
        set((s) => {
          if ((s.match.guests ?? []).length === 0) return s; // unchanged: no update, nothing to sync
          const fresh = s.match.guests.filter((g) => !s.squad.some((p) => p.id === g.id));
          return {
            squad: [...s.squad, ...fresh.map((g) => ({ ...g, isGuest: true }))],
            match: {
              ...s.match,
              guests: [],
              availableIds: [...s.match.availableIds, ...fresh.map((g) => g.id).filter((id) => !s.match.availableIds.includes(id))],
            },
          };
        }),
      setTempRating: (playerId, role, rating) =>
        set((s) => {
          const current = { ...(s.match.tempRatings ?? {})[playerId] };
          if (rating === undefined) delete current[role];
          else current[role] = rating;
          const tempRatings = { ...(s.match.tempRatings ?? {}) };
          if (Object.keys(current).length === 0) delete tempRatings[playerId];
          else tempRatings[playerId] = current;
          return { match: { ...s.match, tempRatings } };
        }),
      clearTempRatings: () => set((s) => ({ match: { ...s.match, tempRatings: {} } })),
      toggleFullTime: (playerId, room) =>
        set((s) => {
          const chosen = s.match.fullTimeIds ?? [];
          const fullTimeIds = chosen.includes(playerId)
            ? chosen.filter((id) => id !== playerId)
            : [...chosen, playerId].slice(-Math.max(1, room));
          return { match: { ...s.match, fullTimeIds } };
        }),
      clearFullTime: () => set((s) => ({ match: { ...s.match, fullTimeIds: [] } })),
      setLimit: (playerId, limit) =>
        set((s) => {
          const clean = limit && cleanLimit(limit);
          const limits = { ...(s.match.limits ?? {}) };
          if (clean) limits[playerId] = clean;
          else delete limits[playerId];
          const others = (ids: string[] | undefined, drop: boolean) => (drop ? (ids ?? []).filter((id) => id !== playerId) : (ids ?? []));
          const late = clean?.arrive !== undefined;
          return {
            match: {
              ...s.match,
              limits,
              fullTimeIds: others(s.match.fullTimeIds, !!clean),
              startIds: others(s.match.startIds, late),
              benchIds: others(s.match.benchIds, clean?.leave !== undefined),
              pinned: late ? Object.fromEntries(Object.entries(s.match.pinned).filter(([, id]) => id !== playerId)) : s.match.pinned,
              seed: 0,
            },
          };
        }),
      setKickoff: (playerId, where) =>
        set((s) => {
          const others = (ids: string[] | undefined) => (ids ?? []).filter((id) => id !== playerId);
          // a pinned player starts in their position: keep that for "on the pitch", drop it otherwise
          const pinned = where === 'pitch' ? s.match.pinned : Object.fromEntries(Object.entries(s.match.pinned).filter(([, id]) => id !== playerId));
          return {
            match: {
              ...s.match,
              pinned,
              startIds: where === 'pitch' ? [...others(s.match.startIds), playerId] : others(s.match.startIds),
              benchIds: where === 'bench' ? [...others(s.match.benchIds), playerId] : others(s.match.benchIds),
              fullTimeIds: where === 'bench' ? others(s.match.fullTimeIds) : (s.match.fullTimeIds ?? []),
              seed: 0,
            },
          };
        }),
      restoreBackup: (players) => {
        const s = get();
        const { squad, added, updated } = restoreSquad(s.squad, players);
        if (added.length + updated.length > 0) {
          set({ squad, match: { ...s.match, availableIds: [...s.match.availableIds, ...added] } });
        }
        return { added: added.length, updated: updated.length };
      },
      savePlayed: (record) =>
        set((s) => ({
          played: sortPlayed([...s.played.filter((m) => m.id !== record.id), record]),
          match: { ...s.match, pinned: {}, benchIds: [], seed: 0, fullTimeIds: [], tempRatings: {}, limits: {}, startIds: [] },
        })),
      updatePlayed: (record) => set((s) => ({ played: sortPlayed([...s.played.filter((m) => m.id !== record.id), record]) })),
      deletePlayed: (id) => set((s) => ({ played: s.played.filter((m) => m.id !== id) })),
      setSeasonStart: (seasonStart) => set((s) => ({ match: { ...s.match, seasonStart } })),
      setFormation: (formationId) => set((s) => ({ match: { ...s.match, formationId, pinned: {} } })),
      setTeamSize: (size) =>
        set((s) => {
          if (teamSize(matchFormation(s.match.formationId)) === size) return s;
          const first = formationsFor(size)[0];
          return first ? { match: { ...s.match, formationId: first.id, pinned: {}, seed: 0 } } : s;
        }),
      setFormat: (periods, periodMinutes) =>
        set((s) => {
          const minutes = Math.max(PERIOD_LIMITS.minMinutes, Math.min(Math.round(periodMinutes), Math.floor(PERIOD_LIMITS.maxMatchMinutes / periods)));
          return validFormat(periods, minutes) ? { match: { ...s.match, periods, periodMinutes: minutes, seed: 0 } } : s;
        }),
      toggleGoalkeeper: (id) =>
        set((s) => {
          const has = s.match.goalkeeperIds.includes(id);
          const goalkeeperIds = has
            ? s.match.goalkeeperIds.filter((g) => g !== id)
            : [...s.match.goalkeeperIds, id].slice(-2);
          return { match: { ...s.match, goalkeeperIds, pinned: {} } };
        }),
      pin: (slotId, playerId) =>
        set((s) => {
          const pinned = { ...s.match.pinned };
          if (playerId === undefined) delete pinned[slotId];
          else {
            for (const [slot, id] of Object.entries(pinned)) if (id === playerId) delete pinned[slot];
            pinned[slotId] = playerId;
          }
          const benchIds = (s.match.benchIds ?? []).filter((id) => id !== playerId);
          return { match: { ...s.match, pinned, benchIds } };
        }),
      arrange: (starts, toBench) =>
        set((s) => {
          const pinned = { ...s.match.pinned };
          const moved = new Set([...starts.map((m) => m.playerId), ...toBench]);
          for (const [slot, id] of Object.entries(pinned)) if (moved.has(id)) delete pinned[slot];
          for (const { slotId, playerId } of starts) pinned[slotId] = playerId;
          const benchIds = [...(s.match.benchIds ?? []).filter((id) => !moved.has(id)), ...toBench];
          // whoever leaves goal is no longer a chosen keeper; a new keeper is pinned in goal
          const gkSlot = slotGoalkeeper(matchFormation(s.match.formationId));
          const outOfGoal = (id: string) => moved.has(id) && pinned[gkSlot] !== id;
          return {
            match: {
              ...s.match,
              pinned,
              benchIds,
              goalkeeperIds: s.match.goalkeeperIds.filter((id) => !outOfGoal(id)),
              fullTimeIds: (s.match.fullTimeIds ?? []).filter((id) => !toBench.includes(id)),
              startIds: (s.match.startIds ?? []).filter((id) => !toBench.includes(id)),
            },
          };
        }),
      clearPins: () => set((s) => ({ match: { ...s.match, pinned: {}, benchIds: [], seed: 0 } })),
      clearOverrides: () => set((s) => ({ match: { ...s.match, pinned: {}, benchIds: [] } })),
      recalculate: () => set((s) => ({ match: { ...s.match, seed: (s.match.seed ?? 0) + 1 } })),
      setStrictSwaps: (strictSwaps) => set((s) => ({ match: { ...s.match, strictSwaps, seed: 0 } })),
      connectTeam: (team, squad, match, played, sync = emptySync) =>
        set({ team, squad, match: { ...emptyMatch, ...match }, played: sortPlayed(played), sync }),
      // the squad stays as a team on this phone, under the shared team's name
      disconnectTeam: () => set((s) => ({ team: null, sync: emptySync, teamLabel: s.teamLabel || s.team?.name || '' })),
      updateTeam: (fields) => set((s) => (s.team ? { team: { ...s.team, ...fields } } : {})),
    }),
    {
      name: 'lineup-planner',
      storage: createJSONStorage(() => AsyncStorage),
      version: PERSIST_VERSION,
      migrate: migratePersisted,
      merge: mergePersisted,
    },
  ),
);

/**
 * Everyone available for the match, with this match's temporary ratings: available squad members
 * (guests included), then guests that older versions of the app kept in the match only.
 */
export function availablePlayers(squad: Player[], match: MatchState): Player[] {
  const inSquad = new Set(squad.map((p) => p.id));
  return [
    ...squad.filter((p) => match.availableIds.includes(p.id)),
    ...(match.guests ?? []).filter((g) => !inSquad.has(g.id)),
  ].map((p) => withTempRatings(p, match));
}
