import { router } from 'expo-router';
import { FORMATIONS, chooseGoalkeepers, describeRotation, type Rating, type Role } from '../../core';
import { availablePlayers, newId, useStore } from '../../state/store';
import { Button, Card, Chip, Grow, Heading, Muted, Row, Screen, Text, Title } from '../../ui/components';
import { RATING_LABELS, ROLE_NAMES } from '../../ui/roles';

export default function MatchScreen() {
  const squad = useStore((s) => s.squad);
  const match = useStore((s) => s.match);
  const toggleAvailable = useStore((s) => s.toggleAvailable);
  const setAll = useStore((s) => s.setAllAvailable);
  const setFormation = useStore((s) => s.setFormation);
  const toggleGoalkeeper = useStore((s) => s.toggleGoalkeeper);
  const setStrictSwaps = useStore((s) => s.setStrictSwaps);
  const setTempRating = useStore((s) => s.setTempRating);
  const clearTempRatings = useStore((s) => s.clearTempRatings);

  const regulars = squad.filter((p) => !p.isGuest);
  const guests = squad.filter((p) => p.isGuest);
  const players = availablePlayers(squad, match);
  const keepers = match.goalkeeperIds.length ? match.goalkeeperIds : players.length ? chooseGoalkeepers(players) : [];
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? squad.find((p) => p.id === id)?.name ?? id;
  const tempRatings = Object.entries(match.tempRatings ?? {}).flatMap(([playerId, ratings]) =>
    Object.entries(ratings).map(([role, rating]) => ({ playerId, role: role as Role, rating: rating as Rating })),
  );

  return (
    <Screen>
      <Title>Match</Title>

      <Card>
        <Heading>Who is playing?</Heading>
        {regulars.length === 0 && <Muted>Add players on the Squad tab first.</Muted>}
        <Row>
          {regulars.map((p) => (
            <Chip key={p.id} label={p.name} selected={match.availableIds.includes(p.id)} onPress={() => toggleAvailable(p.id)} />
          ))}
        </Row>
        {regulars.length > 0 && (
          <Row>
            <Button label="Everyone" kind="secondary" onPress={() => setAll(true)} />
            <Button label="Nobody" kind="secondary" onPress={() => setAll(false)} />
          </Row>
        )}
      </Card>

      <Card>
        <Heading>Guests</Heading>
        <Muted>
          {guests.length === 0
            ? 'Add the people who join now and then. They are saved, so next time you only tap their name.'
            : 'Tap the guests who join this match.'}
        </Muted>
        {guests.length > 0 && (
          <Row>
            {guests.map((p) => (
              <Chip key={p.id} label={p.name} selected={match.availableIds.includes(p.id)} onPress={() => toggleAvailable(p.id)} />
            ))}
          </Row>
        )}
        <Button label="Add guest" kind="secondary" onPress={() => router.push(`/player/${newId()}?guest=1`)} />
      </Card>

      {tempRatings.length > 0 && (
        <Card>
          <Heading>Ratings for this match</Heading>
          <Muted>Set on the Plan tab to fill an open position. They only count for this match.</Muted>
          {tempRatings.map(({ playerId, role, rating }) => (
            <Row key={`${playerId}-${role}`} justify="space-between" wrap={false}>
              <Grow>
                <Text>{`${nameOf(playerId)} · ${ROLE_NAMES[role]}: ${RATING_LABELS[rating]}`}</Text>
              </Grow>
              <Button label="Remove" kind="secondary" onPress={() => setTempRating(playerId, role, undefined)} />
            </Row>
          ))}
          <Button label="Clear all" kind="secondary" onPress={clearTempRatings} />
        </Card>
      )}

      <Card>
        <Heading>Formation</Heading>
        <Row>
          {FORMATIONS.map((f) => (
            <Chip key={f.id} label={f.name} selected={match.formationId === f.id} onPress={() => setFormation(f.id)} />
          ))}
        </Row>
      </Card>

      <Card>
        <Heading>Goalkeeper</Heading>
        <Muted>
          {match.goalkeeperIds.length
            ? 'Pick two keepers to share the match, a half each.'
            : `Chosen automatically: ${keepers.map(nameOf).join(' and ') || 'nobody yet'}. Tap players to choose yourself.`}
        </Muted>
        <Row>
          {players.map((p) => (
            <Chip key={p.id} label={p.name} selected={match.goalkeeperIds.includes(p.id)} onPress={() => toggleGoalkeeper(p.id)} />
          ))}
        </Row>
      </Card>

      <Card>
        <Heading>Substitutions</Heading>
        <Muted>
          A teammate may shift position at a substitution when that keeps players in their preferred positions for
          longer. Choose like-for-like if the substitute must always take the exact position of the player going off.
        </Muted>
        <Row>
          <Chip label="Teammates may shift" selected={!match.strictSwaps} onPress={() => setStrictSwaps(false)} />
          <Chip label="Like-for-like only" selected={!!match.strictSwaps} onPress={() => setStrictSwaps(true)} />
        </Row>
      </Card>

      <Card>
        <Heading>{`${players.length} players`}</Heading>
        <Muted>{describeRotation(players.length, keepers.length || 1)}</Muted>
      </Card>
    </Screen>
  );
}
