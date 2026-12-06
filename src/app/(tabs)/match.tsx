import { router } from 'expo-router';
import { FORMATIONS, chooseGoalkeepers, describeRotation, type Rating, type Role } from '../../core';
import { availablePlayers, newId, useStore } from '../../state/store';
import { Button, Card, Chip, Grow, Heading, Muted, Row, Screen, Text, Title } from '../../ui/components';
import { formationName, useStrings } from '../../i18n';

export default function MatchScreen() {
  const s = useStrings();
  const t = s.match;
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
      <Title>{s.screens.match}</Title>

      <Card>
        <Heading>{t.whoIsPlaying}</Heading>
        {regulars.length === 0 && <Muted>{t.addPlayersFirst}</Muted>}
        <Row>
          {regulars.map((p) => (
            <Chip key={p.id} label={p.name} selected={match.availableIds.includes(p.id)} onPress={() => toggleAvailable(p.id)} />
          ))}
        </Row>
        {regulars.length > 0 && (
          <Row>
            <Button label={t.everyone} kind="secondary" onPress={() => setAll(true)} />
            <Button label={t.nobody} kind="secondary" onPress={() => setAll(false)} />
          </Row>
        )}
      </Card>

      <Card>
        <Heading>{t.guests}</Heading>
        <Muted>
          {guests.length === 0 ? t.guestsEmpty : t.guestsPick}
        </Muted>
        {guests.length > 0 && (
          <Row>
            {guests.map((p) => (
              <Chip key={p.id} label={p.name} selected={match.availableIds.includes(p.id)} onPress={() => toggleAvailable(p.id)} />
            ))}
          </Row>
        )}
        <Button label={t.addGuest} kind="secondary" onPress={() => router.push(`/player/${newId()}?guest=1`)} />
      </Card>

      {tempRatings.length > 0 && (
        <Card>
          <Heading>{t.tempRatings}</Heading>
          <Muted>{t.tempRatingsHint}</Muted>
          {tempRatings.map(({ playerId, role, rating }) => (
            <Row key={`${playerId}-${role}`} justify="space-between" wrap={false}>
              <Grow>
                <Text>{`${nameOf(playerId)} · ${s.roles[role]}: ${s.ratings[rating]}`}</Text>
              </Grow>
              <Button label={s.common.remove} kind="secondary" onPress={() => setTempRating(playerId, role, undefined)} />
            </Row>
          ))}
          <Button label={t.clearAll} kind="secondary" onPress={clearTempRatings} />
        </Card>
      )}

      <Card>
        <Heading>{t.formation}</Heading>
        <Row>
          {FORMATIONS.map((f) => (
            <Chip key={f.id} label={formationName(s, f)} selected={match.formationId === f.id} onPress={() => setFormation(f.id)} />
          ))}
        </Row>
      </Card>

      <Card>
        <Heading>{t.goalkeeper}</Heading>
        <Muted>
          {match.goalkeeperIds.length ? t.keepersPicked : t.keepersAuto(s.common.list(keepers.map(nameOf)))}
        </Muted>
        <Row>
          {players.map((p) => (
            <Chip key={p.id} label={p.name} selected={match.goalkeeperIds.includes(p.id)} onPress={() => toggleGoalkeeper(p.id)} />
          ))}
        </Row>
      </Card>

      <Card>
        <Heading>{t.substitutions}</Heading>
        <Muted>{t.swapsHint}</Muted>
        <Row>
          <Chip label={t.mayShift} selected={!match.strictSwaps} onPress={() => setStrictSwaps(false)} />
          <Chip label={t.likeForLike} selected={!!match.strictSwaps} onPress={() => setStrictSwaps(true)} />
        </Row>
      </Card>

      <Card>
        <Heading>{t.playerCount(players.length)}</Heading>
        <Muted>{describeRotation(players.length, keepers.length || 1, t.rotation)}</Muted>
      </Card>
    </Screen>
  );
}
