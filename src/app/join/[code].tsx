import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import type { InvitePreview } from '../../core';
import { useStrings } from '../../i18n';
import { useStore } from '../../state/store';
import { api, isCloudEnabled } from '../../sync/api';
import { parseInviteCode } from '../../sync/helpers';
import { errorMessage, joinTeam } from '../../sync/teams';
import { Button, Card, Heading, Muted, Notice, Screen, TextField } from '../../ui/components';

/** Opened from an invite link: /join/<code>. */
export default function JoinScreen() {
  const s = useStrings();
  const t = s.join;
  const { code: raw } = useLocalSearchParams<{ code: string }>();
  const code = parseInviteCode(String(raw ?? ''));
  const team = useStore((s) => s.team);
  const ownPlayers = useStore((s) => s.squad.filter((p) => !p.isDemo).length);
  const [preview, setPreview] = useState<InvitePreview | undefined>();
  const [yourName, setYourName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!code || !isCloudEnabled() || team) return;
    api.previewInvite(code).then(setPreview, (e) => setError(errorMessage(e)));
  }, [code, team]);

  // the link may be the first thing opened, so there may be no screen to go back to
  const home = () => router.replace('/');

  if (!isCloudEnabled()) {
    return (
      <Message text={s.team.unavailable} onDone={home} />
    );
  }
  if (!code) {
    return <Message text={t.incomplete} onDone={home} />;
  }
  if (team) {
    return (
      <Message
        text={t.alreadyInTeam(team.name)}
        onDone={home}
      />
    );
  }

  const join = async () => {
    setBusy(true);
    setError('');
    try {
      await joinTeam(code, yourName.trim());
      home();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Card>
        {preview ? (
          <>
            <Heading>{t.title(preview.teamName)}</Heading>
            <Muted>
              {t.body(preview.playerCount, preview.memberCount)}
            </Muted>
            {ownPlayers > 0 && (
              <Notice error>
                {t.replaces(ownPlayers)}
              </Notice>
            )}
            <TextField label={s.team.yourName} value={yourName} onChangeText={setYourName} maxLength={40} autoComplete="name" />
            <Button
              label={busy ? t.joining : t.join}
              onPress={join}
              disabled={busy || !yourName.trim()}
            />
          </>
        ) : (
          <Muted>{error ? '' : t.checking}</Muted>
        )}
        {error ? <Notice error>{error}</Notice> : null}
      </Card>
      <Button label={s.common.cancel} kind="secondary" onPress={home} />
      <Button label={s.common.privacyLink} kind="secondary" onPress={() => router.push('/privacy')} />
    </Screen>
  );
}

function Message({ text, onDone }: { text: string; onDone: () => void }) {
  const t = useStrings().join;
  return (
    <Screen>
      <Card>
        <Muted>{text}</Muted>
      </Card>
      <Button label={t.goToSquad} kind="secondary" onPress={onDone} />
    </Screen>
  );
}
