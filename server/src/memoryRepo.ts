import type { MatchState } from '../../src/core/match';
import { sortPlayed } from '../../src/core/sanitize';
import type { PlayedMatch } from '../../src/core/season';
import { DELETED_KEEP_DAYS, MAX_VERSIONS, type DeletedPlayed, type PlayedVersion } from '../../src/core/sharing';
import type { Player } from '../../src/core/types';
import { TeamGoneError, type Member, type Repo, type TeamData, type TeamMeta, type TokenRecord } from './model';

/** In-memory `Repo` for tests and local development. Stores copies, as a database would. */
export class MemoryRepo implements Repo {
  private teams = new Map<string, TeamData>();
  private invites = new Map<string, string>();
  private tokens = new Map<string, TokenRecord>();
  /** Per team: earlier versions per played match (newest first), and recently deleted matches. */
  private versions = new Map<string, Map<string, PlayedVersion[]>>();
  private deleted = new Map<string, Map<string, DeletedPlayed>>();

  async createTeam(team: TeamData) {
    this.teams.set(team.meta.id, structuredClone(team));
    this.invites.set(team.meta.inviteCode, team.meta.id);
    for (const m of team.members) {
      this.tokens.set(m.tokenHash, { teamId: team.meta.id, memberId: m.id, lastSeenAt: m.lastSeenAt });
    }
  }

  async teamIdForInvite(code: string) {
    return this.invites.get(code);
  }

  async token(tokenHash: string) {
    const t = this.tokens.get(tokenHash);
    return t && { ...t };
  }

  async meta(teamId: string): Promise<TeamMeta | undefined> {
    const t = this.teams.get(teamId);
    return t && { ...t.meta };
  }

  async team(teamId: string) {
    const t = this.teams.get(teamId);
    return t && structuredClone(t);
  }

  async addMember(teamId: string, member: Member) {
    return this.change(teamId, (t) => {
      t.members.push(structuredClone(member));
      this.tokens.set(member.tokenHash, { teamId, memberId: member.id, lastSeenAt: member.lastSeenAt });
    });
  }

  async removeMember(teamId: string, member: Member) {
    return this.change(teamId, (t) => {
      t.members = t.members.filter((m) => m.id !== member.id);
      this.tokens.delete(member.tokenHash);
    });
  }

  async touch(teamId: string, member: { id: string; tokenHash: string }, at: string) {
    const t = this.teams.get(teamId);
    const m = t?.members.find((x) => x.id === member.id);
    if (m) m.lastSeenAt = at;
    const token = this.tokens.get(member.tokenHash);
    if (token) token.lastSeenAt = at;
  }

  async putPlayer(teamId: string, player: Player) {
    return this.change(teamId, (t) => {
      const copy = structuredClone(player);
      const i = t.players.findIndex((p) => p.id === player.id);
      if (i >= 0) t.players[i] = copy;
      else t.players.push(copy);
    });
  }

  async deletePlayer(teamId: string, playerId: string, matchFields: Partial<MatchState>) {
    return this.change(teamId, (t) => {
      t.players = t.players.filter((p) => p.id !== playerId);
      t.match = { ...t.match, ...structuredClone(matchFields) };
    });
  }

  async patchMatch(teamId: string, fields: Partial<MatchState>) {
    return this.change(teamId, (t) => {
      t.match = { ...t.match, ...structuredClone(fields) };
    });
  }

  async putPlayed(teamId: string, match: PlayedMatch, previous?: PlayedVersion) {
    return this.change(teamId, (t) => {
      t.played = sortPlayed([...t.played.filter((m) => m.id !== match.id), structuredClone(match)]);
      if (previous) {
        const byMatch = this.versions.get(teamId) ?? new Map<string, PlayedVersion[]>();
        byMatch.set(match.id, [structuredClone(previous), ...(byMatch.get(match.id) ?? [])].slice(0, MAX_VERSIONS));
        this.versions.set(teamId, byMatch);
      }
      this.deleted.get(teamId)?.delete(match.id);
    });
  }

  async deletePlayed(teamId: string, id: string, deleted?: DeletedPlayed) {
    return this.change(teamId, (t) => {
      t.played = t.played.filter((m) => m.id !== id);
      if (deleted) {
        const byMatch = this.deleted.get(teamId) ?? new Map<string, DeletedPlayed>();
        byMatch.set(id, structuredClone(deleted));
        this.deleted.set(teamId, byMatch);
      }
    });
  }

  async playedVersions(teamId: string, id: string) {
    return structuredClone(this.versions.get(teamId)?.get(id) ?? []);
  }

  async deletedPlayed(teamId: string, now: Date) {
    const cutoff = new Date(now.getTime() - DELETED_KEEP_DAYS * 86_400_000).toISOString();
    return structuredClone([...(this.deleted.get(teamId)?.values() ?? [])])
      .filter((d) => d.deletedAt >= cutoff)
      .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }

  async setAdmin(teamId: string, memberId: string, admin: boolean) {
    return this.change(teamId, (t) => {
      const m = t.members.find((x) => x.id === memberId);
      if (m) m.admin = admin;
    });
  }

  async rename(teamId: string, name: string) {
    return this.change(teamId, (t) => {
      t.meta.name = name;
    });
  }

  async resetInvite(teamId: string, oldCode: string, newCode: string) {
    return this.change(teamId, (t) => {
      this.invites.delete(oldCode);
      this.invites.set(newCode, teamId);
      t.meta.inviteCode = newCode;
    });
  }

  async deleteTeam(team: TeamData) {
    this.teams.delete(team.meta.id);
    this.versions.delete(team.meta.id);
    this.deleted.delete(team.meta.id);
    this.invites.delete(team.meta.inviteCode);
    for (const m of team.members) this.tokens.delete(m.tokenHash);
  }

  private change(teamId: string, apply: (team: TeamData) => void): number {
    const t = this.teams.get(teamId);
    if (!t) throw new TeamGoneError();
    apply(t);
    t.meta.version += 1;
    return t.meta.version;
  }
}
