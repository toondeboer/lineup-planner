import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { newId, useStore } from '../../state/store';
import { isCloudEnabled } from '../../sync/api';
import { dismissLostAccess, useSyncStatus } from '../../sync/useSync';
import type { Player } from '../../core';
import { useStrings } from '../../i18n';
import { Button, Card, Grow, Heading, Muted, Row, Screen, Text, Title } from '../../ui/components';
import { roleSummary } from '../../ui/roles';

export default function SquadScreen() {
  const s = useStrings();
  const t = s.squad;
  const squad = useStore((s) => s.squad);
  const loadDemoSquad = useStore((s) => s.loadDemoSquad);
  const removeDemoSquad = useStore((s) => s.removeDemoSquad);
  const hasDemo = squad.some((p) => p.isDemo);
  const regulars = squad.filter((p) => !p.isGuest);
  const guests = squad.filter((p) => p.isGuest);
  const team = useStore((s) => s.team);
  const sync = useSyncStatus();
  return (
    <Screen>
      <Title>{s.screens.squad}</Title>
      <Muted>{t.intro}</Muted>
      {isCloudEnabled() &&
        (team ? (
          <Card>
            <Row justify="space-between">
              <Grow>
                <Text variant="bodyStrong">{team.name}</Text>
                <Muted>{t.sync[sync.state]}</Muted>
              </Grow>
              <Button label={t.teamButton} kind="secondary" onPress={() => router.push('/team')} />
            </Row>
          </Card>
        ) : (
          <Button label={t.shareWithCoaches} kind="secondary" onPress={() => router.push('/team')} />
        ))}
      {sync.lostAccess && (
        <Card>
          <Muted>{t.lostAccess}</Muted>
          <Button label={s.common.ok} kind="secondary" onPress={dismissLostAccess} />
        </Card>
      )}
      {hasDemo && (
        <Card>
          <Muted>{t.demoActive}</Muted>
          <Button label={t.removeDemo} kind="danger" onPress={removeDemoSquad} />
        </Card>
      )}
      {squad.length === 0 && (
        <Card>
          <Muted>{t.empty}</Muted>
          <Button label={t.loadDemo} kind="secondary" onPress={loadDemoSquad} />
        </Card>
      )}
      {regulars.map((p) => (
        <PlayerCard key={p.id} player={p} />
      ))}
      <Button label={t.addPlayer} onPress={() => router.push(`/player/${newId()}`)} />

      <Heading>{t.guests}</Heading>
      <Muted>
        {guests.length === 0 ? t.guestsEmpty : t.guestsHint}
      </Muted>
      {guests.map((p) => (
        <PlayerCard key={p.id} player={p} />
      ))}
      <Button label={t.addGuest} kind="secondary" onPress={() => router.push(`/player/${newId()}?guest=1`)} />
    </Screen>
  );
}

function PlayerCard({ player }: { player: Player }) {
  const t = useStrings().squad;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t.edit(player.name)} onPress={() => router.push(`/player/${player.id}`)}>
      <Card>
        <Row justify="space-between" wrap={false}>
          <Grow>
            <Text variant="heading">{player.name}</Text>
            <Muted>{roleSummary(player, t.noPositions)}</Muted>
          </Grow>
          {player.isDemo && <Muted>{t.demo}</Muted>}
        </Row>
      </Card>
    </Pressable>
  );
}
