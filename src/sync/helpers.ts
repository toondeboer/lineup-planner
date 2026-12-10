import type { TeamView, TeamWithToken } from '../core';
import type { TeamLink } from '../state/persisted';

/** This device's membership, from the answer to creating or joining a team. */
export function toLink({ team, token }: TeamWithToken): TeamLink {
  return { id: team.id, name: team.name, inviteCode: team.inviteCode, token, memberId: team.you, version: team.version, admin: isAdmin(team) };
}

/** Whether the caller is an admin; a server from before admins says nothing, and then everyone is. */
export function isAdmin(team: TeamView): boolean {
  return team.members.find((m) => m.id === team.you)?.admin ?? true;
}

/** The invite code in a pasted link or code, or undefined. */
export function parseInviteCode(text: string): string | undefined {
  return text.trim().toLowerCase().match(/(?:^|[^0-9a-f])([0-9a-f]{32})(?:$|[^0-9a-f])/)?.[1];
}

/** The words for when a coach was last seen, so the app can show them in the coach's language. */
export interface SeenText {
  today: string;
  yesterday: string;
  daysAgo: (days: number) => string;
}

export const ENGLISH_SEEN_TEXT: SeenText = {
  today: 'today',
  yesterday: 'yesterday',
  daysAgo: (days) => `${days} days ago`,
};

/** "today", "yesterday", "3 days ago", or a date for anything older than a week. */
export function formatSeen(iso: string, now: Date = new Date(), text: SeenText = ENGLISH_SEEN_TEXT, locale?: string): string {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((day(now) - day(new Date(iso))) / 86_400_000);
  if (days <= 0) return text.today;
  if (days === 1) return text.yesterday;
  if (days < 7) return text.daysAgo(days);
  return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}
