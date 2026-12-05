import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { newId, useStore } from '../../state/store';
import { isCloudEnabled } from '../../sync/api';
import { dismissLostAccess, useSyncStatus } from '../../sync/useSync';
import type { Player } from '../../core';
import { Button, Card, Grow, Heading, Muted, Row, Screen, Text, Title } from '../../ui/components';
import { roleSummary } from '../../ui/roles';

export default function SquadScreen() {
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
      <Title>Squad</Title>
      <Muted>Add your players and rate how well they play each position.</Muted>
      {isCloudEnabled() &&
        (team ? (
          <Card>
            <Row justify="space-between">
              <Grow>
                <Text variant="bodyStrong">{team.name}</Text>
                <Muted>{SYNC_TEXT[sync.state]}</Muted>
              </Grow>
              <Button label="Team & invite link" kind="secondary" onPress={() => router.push('/team')} />
            </Row>
          </Card>
        ) : (
          <Button label="Share with your coaches" kind="secondary" onPress={() => router.push('/team')} />
        ))}
      {sync.lostAccess && (
        <Card>
          <Muted>You're no longer in the shared team. The squad stays on this phone as your own copy.</Muted>
          <Button label="OK" kind="secondary" onPress={dismissLostAccess} />
        </Card>
      )}
      {hasDemo && (
        <Card>
          <Muted>You're trying the app with the demo team. Remove it to start with your own players.</Muted>
          <Button label="Remove demo team" kind="danger" onPress={removeDemoSquad} />
        </Card>
      )}
      {squad.length === 0 && (
        <Card>
          <Muted>No players yet. Add your first player to get started, or try the app with a demo team.</Muted>
          <Button label="Load demo team (15 players)" kind="secondary" onPress={loadDemoSquad} />
        </Card>
      )}
      {regulars.map((p) => (
        <PlayerCard key={p.id} player={p} />
      ))}
      <Button label="Add player" onPress={() => router.push(`/player/${newId()}`)} />

      <Heading>Guests</Heading>
      <Muted>
        {guests.length === 0
          ? 'People who play now and then. Save them once, then pick them on the Match tab when they join.'
          : 'Pick them on the Match tab when they join.'}
      </Muted>
      {guests.map((p) => (
        <PlayerCard key={p.id} player={p} />
      ))}
      <Button label="Add guest" kind="secondary" onPress={() => router.push(`/player/${newId()}?guest=1`)} />
    </Screen>
  );
}

function PlayerCard({ player }: { player: Player }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${player.name}`} onPress={() => router.push(`/player/${player.id}`)}>
      <Card>
        <Row justify="space-between" wrap={false}>
          <Grow>
            <Text variant="heading">{player.name}</Text>
            <Muted>{roleSummary(player)}</Muted>
          </Grow>
          {player.isDemo && <Muted>demo</Muted>}
        </Row>
      </Card>
    </Pressable>
  );
}

const SYNC_TEXT = {
  off: 'Shared with your coaches',
  synced: 'Shared with your coaches · up to date',
  saving: 'Saving changes…',
  offline: "Offline · changes are saved when you're back online",
  error: "Some changes couldn't be saved",
} as const;
