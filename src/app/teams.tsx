import { router } from 'expo-router';
import { useState } from 'react';
import { useStrings } from '../i18n';
import { allTeams, MAX_TEAMS, teamName, useStore } from '../state/store';
import { isCloudEnabled } from '../sync/api';
import { parseInviteCode } from '../sync/helpers';
import { Button, Card, Chip, ConfirmButton, Grow, Heading, Muted, Notice, Row, Screen, Text, TextField } from '../ui/components';

/** The teams on this phone: open one, add one, rename or remove the open one, or join a shared team. */
export default function TeamsScreen() {
  const s = useStrings();
  const t = s.teams;
  const state = useStore();
  const teams = allTeams(state)
    .map((team) => ({ ...team, name: teamName(team, t.defaultName) }))
    .sort((a, b) => a.name.localeCompare(b.name, s.locale));
  const full = teams.length >= MAX_TEAMS;

  return (
    <Screen>
      <Muted>{t.intro}</Muted>
      <Card>
        <Heading>{s.screens.teams}</Heading>
        {teams.map((team) => (
          <Row key={team.key} justify="space-between" wrap={false}>
            <Grow>
              <Text>{team.name}</Text>
              <Muted>{`${t.players(team.squad.length)} · ${team.team ? t.shared : t.local}`}</Muted>
            </Grow>
            {team.open ? (
              <Chip label={t.isOpen} selected />
            ) : (
              <Button
                label={t.open}
                kind="secondary"
                onPress={() => {
                  state.switchTeam(team.key);
                  router.back();
                }}
              />
            )}
          </Row>
        ))}
      </Card>

      {/* keyed by the open team, so the name field starts over after switching */}
      <OpenTeam key={state.teamKey} />

      <AddTeam full={full} />

      {isCloudEnabled() && <JoinTeam />}
    </Screen>
  );
}

/** The open team: its name on this phone, and removing it. */
function OpenTeam() {
  const s = useStrings();
  const t = s.teams;
  const key = useStore((st) => st.teamKey);
  const label = useStore((st) => st.teamLabel);
  const shared = useStore((st) => st.team);
  const others = useStore((st) => st.otherTeams.length);
  const rename = useStore((st) => st.renameTeam);
  const remove = useStore((st) => st.removeTeam);
  const [name, setName] = useState(label || shared?.name || '');
  return (
    <Card>
      <Heading>{t.thisTeam}</Heading>
      <TextField label={t.name} value={name} onChangeText={setName} maxLength={60} />
      <Button label={t.save} kind="secondary" disabled={name.trim() === (label || shared?.name || '')} onPress={() => rename(key, name)} />
      {shared ? (
        <>
          <Muted>{t.sharedRemove}</Muted>
          <Button label={s.screens.team} kind="secondary" onPress={() => router.push('/team')} />
        </>
      ) : others === 0 ? (
        <Muted>{t.lastTeam}</Muted>
      ) : (
        <ConfirmButton label={t.remove} confirmLabel={t.removeConfirm} kind="secondary" onConfirm={() => remove(key)} />
      )}
    </Card>
  );
}

/** A new team: empty, or with the demo players. */
function AddTeam({ full }: { full: boolean }) {
  const t = useStrings().teams;
  const addTeam = useStore((st) => st.addTeam);
  const [name, setName] = useState('');
  const add = (withDemo: boolean) => {
    if (addTeam(name, withDemo)) router.back();
  };
  return (
    <Card>
      <Heading>{t.add}</Heading>
      {full ? (
        <Notice tone="warning">{t.full(MAX_TEAMS)}</Notice>
      ) : (
        <>
          <Muted>{t.addHint}</Muted>
          <TextField label={t.name} value={name} onChangeText={setName} maxLength={60} />
          <Button label={t.addEmpty} onPress={() => add(false)} />
          <Button label={t.addDemo} kind="secondary" onPress={() => add(true)} />
        </>
      )}
    </Card>
  );
}

/** Joining a shared team with an invite link: it becomes a new team on this phone. */
function JoinTeam() {
  const s = useStrings();
  const t = s.teams;
  const [invite, setInvite] = useState('');
  const code = parseInviteCode(invite);
  return (
    <Card>
      <Heading>{t.join}</Heading>
      <Muted>{t.joinHint}</Muted>
      <TextField label={s.team.inviteField} value={invite} onChangeText={setInvite} autoCapitalize="none" autoCorrect={false} />
      <Button label={s.common.continue} kind="secondary" disabled={!code} onPress={() => code && router.push(`/join/${code}`)} />
    </Card>
  );
}
