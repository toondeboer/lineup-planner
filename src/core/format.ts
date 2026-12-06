import { getFormation } from './formations';
import { rotationGroupOf, type Plan } from './plan';
import type { Formation, Player } from './types';

/**
 * A short name for a slot that tells same-role slots apart the way coaches do: LCB and RCB, or LCM,
 * CM and RCM; a role that appears once keeps its plain name.
 */
export function slotLabel(formation: Formation, slotId: string): string {
  const slot = formation.slots.find((s) => s.id === slotId);
  if (!slot) return slotId;
  const same = formation.slots.filter((s) => s.role === slot.role).sort((a, b) => a.x - b.x);
  if (same.length === 1) return slot.role;
  const index = same.indexOf(slot);
  if (same.length % 2 === 1 && index === (same.length - 1) / 2) return slot.role;
  return `${index < same.length / 2 ? 'L' : 'R'}${slot.role}`;
}

/** One player coming on for another. */
export interface MomentChange {
  /** The rotation group, or undefined for a goalkeeper change. */
  group?: number;
  onId: string;
  offId: string;
  on: string;
  off: string;
  /** Where the player coming on plays. */
  position: string;
  /** Where the player going off played; differs from `position` when teammates shift. */
  offPosition: string;
}

/** A teammate on the pitch who changes position. */
export interface MomentShift {
  group?: number;
  playerId: string;
  name: string;
  from: string;
  to: string;
}

/** Everything that happens at one substitution moment. */
export interface SubstitutionMoment {
  minute: number;
  /** "22'", or "Half-time" at half-time. */
  label: string;
  halfTime: boolean;
  changes: MomentChange[];
  shifts: MomentShift[];
}

/** The substitutions grouped by minute, with names and readable positions. */
export function substitutionMoments(plan: Plan, players: Player[]): SubstitutionMoment[] {
  const formation = getFormation(plan.formationId);
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? id;
  const groupOf = (playerId: string) => rotationGroupOf(plan, { playerId });
  const label = (slotId: string) => slotLabel(formation, slotId);
  const halfTime = Math.floor(plan.matchMinutes / 2);

  const moments: SubstitutionMoment[] = [];
  for (const sub of plan.substitutions) {
    let moment = moments.find((m) => m.minute === sub.minute);
    if (!moment) {
      moment = { minute: sub.minute, label: sub.minute === halfTime ? 'Half-time' : `${sub.minute}'`, halfTime: sub.minute === halfTime, changes: [], shifts: [] };
      moments.push(moment);
    }
    moment.changes.push({
      group: groupOf(sub.onId),
      onId: sub.onId,
      offId: sub.offId,
      on: name(sub.onId),
      off: name(sub.offId),
      position: label(sub.onSlotId),
      offPosition: label(sub.slotId),
    });
    for (const move of sub.moves) {
      moment.shifts.push({ group: groupOf(move.playerId), playerId: move.playerId, name: name(move.playerId), from: label(move.fromSlotId), to: label(move.toSlotId) });
    }
  }
  return moments.sort((a, b) => a.minute - b.minute);
}

/** The words in the shared message, so the app can send it in the coach's language. */
export interface ShareMessageText {
  title: string;
  noSubstitutions: string;
  substitutions: string;
  halfTime: (minute: number) => string;
  /** A substitute taking the position of the player going off. */
  onFor: (on: string, off: string, position: string) => string;
  /** A substitute coming on in a different position than the player going off (teammates shift). */
  onAtFor: (on: string, position: string, off: string, offPosition: string) => string;
  shift: (name: string, from: string, to: string) => string;
  benchAtKickOff: (names: string) => string;
}

export const ENGLISH_SHARE_TEXT: ShareMessageText = {
  title: 'Lineup',
  noSubstitutions: 'No substitutions.',
  substitutions: 'Substitutions',
  halfTime: (minute) => `Half-time (${minute}')`,
  onFor: (on, off, position) => `🟢 ${on} on for 🔴 ${off} (${position})`,
  onAtFor: (on, position, off, offPosition) => `🟢 ${on} on (${position}) for 🔴 ${off} (${offPosition})`,
  shift: (name, from, to) => `↔️ ${name}: ${from} → ${to}`,
  benchAtKickOff: (names) => `Bench at kick-off: ${names}`,
};

/**
 * WhatsApp message with the substitutions per moment. Uses WhatsApp's *bold* markup. The starting
 * lineup goes along as an image.
 */
export function formatShareMessage(
  plan: Plan,
  players: Player[],
  formationName: string,
  text: ShareMessageText = ENGLISH_SHARE_TEXT,
): string {
  const lines: string[] = [`⚽ *${text.title}* (${formationName})`];
  const moments = substitutionMoments(plan, players);

  if (moments.length === 0) {
    lines.push('', text.noSubstitutions);
  } else {
    lines.push('', `*${text.substitutions}*`);
    for (const moment of moments) {
      lines.push('', `*${moment.halfTime ? text.halfTime(moment.minute) : moment.label}*`);
      for (const c of moment.changes) {
        lines.push(
          c.position === c.offPosition
            ? text.onFor(c.on, c.off, c.position)
            : text.onAtFor(c.on, c.position, c.off, c.offPosition),
        );
      }
      for (const s of moment.shifts) lines.push(text.shift(s.name, s.from, s.to));
    }
  }

  if (plan.startingBench.length > 0) {
    const name = (id: string) => players.find((p) => p.id === id)?.name ?? id;
    lines.push('', text.benchAtKickOff(plan.startingBench.map(name).join(', ')));
  }
  return lines.join('\n');
}
