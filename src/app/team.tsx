import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { APP_NAME } from '../config/app';
import { canClaimAdmin, type MemberView } from '../core';
import { useStrings } from '../i18n';
import { copyText, shareText } from '../share/share';
import { useStore } from '../state/store';
import { isCloudEnabled } from '../sync/api';
import { formatSeen, parseInviteCode } from '../sync/helpers';
import {
  claimAdmin,
  createTeam,
  currentInviteUrl,
  setAdmin,
  deleteTeamForEveryone,
  errorMessage,
  leaveTeam,
  loadMembers,
  removeMember,
  resetInvite,
} from '../sync/teams';
import { Button, Card, Chip, ConfirmButton, Grow, Heading, Muted, Notice, Row, Screen, Text, TextField } from '../ui/components';

/** Back to where the coach came from, or to the squad when the screen was opened directly. */
const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function TeamScreen() {
  const t = useStrings().team;
  const team = useStore((s) => s.team);
  if (!isCloudEnabled()) {
    return (
      <Screen>
        <Muted>{t.unavailable}</Muted>
      </Screen>
    );
  }
  return team ? <SharedTeam /> : <StartSharing />;
}

/** Not in a team yet: share this squad as a new team, or join one with a link. */
function StartSharing() {
  const s = useStrings();
  const t = s.team;
  const players = useStore((s) => s.squad.length);
  const [teamName, setTeamName] = useState('');
  const [yourName, setYourName] = useState('');
  const [invite, setInvite] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      await createTeam(teamName.trim(), yourName.trim());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const code = parseInviteCode(invite);

  return (
    <Screen>
      <Card>
        <Heading>{t.shareSquad}</Heading>
        <Muted>
          {t.shareSquadBody(players)}
        </Muted>
        <TextField label={t.teamName} value={teamName} onChangeText={setTeamName} maxLength={60} />
        <TextField label={t.yourName} value={yourName} onChangeText={setYourName} maxLength={40} autoComplete="name" />
        <Muted>{t.privacyWarning}</Muted>
        <Button label={s.common.privacyLink} kind="secondary" onPress={() => router.push('/privacy')} />
        <Button
          label={busy ? t.creating : t.create}
          onPress={create}
          disabled={busy || !teamName.trim() || !yourName.trim()}
        />
        {error ? <Notice error>{error}</Notice> : null}
      </Card>
      <Card>
        <Heading>{t.gotInvite}</Heading>
        <Muted>{t.gotInviteBody}</Muted>
        <TextField label={t.inviteField} value={invite} onChangeText={setInvite} autoCapitalize="none" autoCorrect={false} />
        <Button label={s.common.continue} kind="secondary" disabled={!code} onPress={() => code && router.push(`/join/${code}`)} />
      </Card>
    </Screen>
  );
}

/** In a team: invite link, members, and leaving. */
function SharedTeam() {
  const s = useStrings();
  const t = s.team;
  const team = useStore((s) => s.team)!;
  const [members, setMembers] = useState<MemberView[] | undefined>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [showDelete, setShowDelete] = useState(false);
  // the members list is the freshest word on who is admin; the stored flag until it has loaded
  const storedAdmin = team.admin !== false;
  const amAdmin = members?.find((m) => m.id === team.memberId)?.admin ?? storedAdmin;

  const refresh = useCallback(async () => {
    try {
      setMembers(await loadMembers());
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => {
    loadMembers().then(setMembers, (e) => setError(errorMessage(e)));
  }, []);

  const run = (action: () => Promise<string | void>) => async () => {
    setError('');
    setStatus('');
    try {
      setStatus((await action()) ?? '');
    } catch (e) {
      const text = e instanceof Error ? e.message : '';
      // dismissing the share sheet isn't an error
      if (!/abort|cancel|dismiss/i.test(text)) setError(errorMessage(e));
    }
  };

  const link = currentInviteUrl(team.inviteCode);
  const message = t.inviteMessage(team.name, APP_NAME, link);

  return (
    <Screen>
      <Card>
        <Heading>{team.name}</Heading>
        <Muted>{t.sharedBody}</Muted>
      </Card>

      <Card>
        <Heading>{t.inviteLink}</Heading>
        <Text selectable tone="link">
          {link}
        </Text>
        <Muted>{t.privacyWarning}</Muted>
        <Button label={s.common.privacyLink} kind="secondary" onPress={() => router.push('/privacy')} />
        <Button label={t.shareLink} onPress={run(async () => ((await shareText(message)) === 'copied' ? t.linkCopied : ''))} />
        <Button label={t.copyLink} kind="secondary" onPress={run(async () => { await copyText(link); return t.linkCopied; })} />
        <ConfirmButton
          label={t.resetLink}
          confirmLabel={t.resetConfirm}
          kind="secondary"
          onConfirm={run(async () => { await resetInvite(); return t.linkReset; })}
        />
      </Card>

      <Card>
        <Heading>{t.coaches}</Heading>
        {members === undefined && <Muted>{t.loading}</Muted>}
        {members?.map((m) => (
          <Row key={m.id} justify="space-between" wrap={false}>
            <Grow>
              <Text>
                {m.id === team.memberId ? t.you(m.displayName) : m.displayName}
                {m.admin ? ` · ${t.admin}` : ''}
              </Text>
              <Muted>{t.lastSeen(formatSeen(m.lastSeenAt, new Date(), t.seen, s.locale))}</Muted>
              {amAdmin && (
                <Row>
                  <Chip
                    label={m.admin ? t.removeAdmin : t.makeAdmin}
                    onPress={run(async () => {
                      await setAdmin(m.id, !m.admin);
                      await refresh();
                    })}
                  />
                </Row>
              )}
            </Grow>
            {amAdmin && m.id !== team.memberId && (
              <ConfirmButton
                label={s.common.remove}
                confirmLabel={t.removeConfirm}
                onConfirm={run(async () => {
                  await removeMember(m.id);
                  await refresh();
                  return t.removed(m.displayName);
                })}
              />
            )}
          </Row>
        ))}
        <Muted>{t.adminsExplain}</Muted>
        {members && !amAdmin && canClaimAdmin(members) && (
          <>
            <Muted>{t.becomeAdminExplain}</Muted>
            <Button
              label={t.becomeAdmin}
              kind="secondary"
              onPress={run(async () => {
                await claimAdmin();
                await refresh();
              })}
            />
          </>
        )}
      </Card>

      {status ? <Notice>{status}</Notice> : null}
      {error ? <Notice error>{error}</Notice> : null}

      <ConfirmButton
        label={t.leave}
        confirmLabel={t.leaveConfirm}
        onConfirm={run(async () => {
          await leaveTeam();
          close();
        })}
      />
      {!amAdmin ? (
        <Muted>{t.deleteAdminOnly}</Muted>
      ) : !showDelete ? (
        <Button label={t.deleteOpen} kind="secondary" onPress={() => setShowDelete(true)} />
      ) : (
        <Card>
          <Heading>{t.deleteHeading}</Heading>
          <Muted>{t.deleteBody(team.name)}</Muted>
          <TextField label={t.deleteField} value={confirmName} onChangeText={setConfirmName} autoCapitalize="none" />
          <Button
            label={t.delete}
            kind="danger"
            disabled={confirmName.trim().toLowerCase() !== team.name.toLowerCase()}
            onPress={run(async () => {
              await deleteTeamForEveryone(confirmName.trim());
              close();
            })}
          />
        </Card>
      )}
    </Screen>
  );
}
