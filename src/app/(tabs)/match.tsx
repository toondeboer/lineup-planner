import { router } from 'expo-router';
import {
  chooseGoalkeepers,
  cleanLimit,
  describeRotation,
  formationsFor,
  matchFormation,
  matchFormat,
  PERIOD_COUNTS,
  TEAM_SIZES,
  teamSize,
  type Rating,
  type Role,
} from '../../core';
import { availablePlayers, kickoffOf, newId, useStore } from '../../state/store';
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
  const setTeamSize = useStore((s) => s.setTeamSize);
  const setFormat = useStore((s) => s.setFormat);
  const toggleGoalkeeper = useStore((s) => s.toggleGoalkeeper);
  const setStrictSwaps = useStore((s) => s.setStrictSwaps);
  const setTempRating = useStore((s) => s.setTempRating);
  const clearTempRatings = useStore((s) => s.clearTempRatings);

  const regulars = squad.filter((p) => !p.isGuest);
  const guests = squad.filter((p) => p.isGuest);
  const players = availablePlayers(squad, match);
  const keepers = match.goalkeeperIds.length ? match.goalkeeperIds : players.length ? chooseGoalkeepers(players) : [];
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? squad.find((p) => p.id === id)?.name ?? id;
  const size = teamSize(matchFormation(match.formationId));
  const { periods, periodMinutes } = matchFormat(match);
  // steps of 5 minutes, landing on multiples of 5 (4 × 12 becomes 4 × 15 with "longer")
  const step = (by: 1 | -1) => setFormat(periods, by > 0 ? Math.floor(periodMinutes / 5) * 5 + 5 : Math.ceil(periodMinutes / 5) * 5 - 5);
  // what a player's limit chip says: "Sam · from 30' · max 40'"
  const limitLabel = (id: string, name: string) => {
    const limit = cleanLimit(match.limits?.[id], periods * periodMinutes);
    const parts = [
      ...(limit?.arrive !== undefined ? [t.limitFrom(limit.arrive)] : []),
      ...(limit?.leave !== undefined ? [t.limitUntil(limit.leave)] : []),
      ...(limit?.max !== undefined ? [t.limitMax(limit.max)] : []),
      ...(kickoffOf(match, id) === 'pitch' ? [t.limitStarts] : kickoffOf(match, id) === 'bench' && limit?.arrive === undefined ? [t.limitBench] : []),
    ];
    return { label: [name, ...parts].join(' · '), limited: parts.length > 0 };
  };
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

      {players.length > 0 && (
        <Card>
          <Heading>{t.limits}</Heading>
          <Muted>{t.limitsHint}</Muted>
          <Row>
            {players
              .filter((p) => !keepers.includes(p.id))
              .map((p) => {
                const { label, limited } = limitLabel(p.id, p.name);
                return <Chip key={p.id} label={label} selected={limited} onPress={() => router.push(`/limit/${p.id}`)} />;
              })}
          </Row>
        </Card>
      )}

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
        <Heading>{t.format}</Heading>
        <Muted>{t.formatHint}</Muted>
        <Row>
          {TEAM_SIZES.map((n) => (
            <Chip key={n} label={t.teamSize(n)} selected={size === n} onPress={() => setTeamSize(n)} />
          ))}
        </Row>
        <Row>
          {PERIOD_COUNTS.map((n) => (
            <Chip
              key={n}
              label={n === 2 ? t.halves : t.quarters}
              selected={periods === n}
              // keep the match about as long: 2 × 30 becomes 4 × 15, 2 × 45 becomes 4 × 25 (whole fives)
              onPress={() => {
                const minutes = (periods * periodMinutes) / n;
                setFormat(n, Number.isInteger(minutes) ? minutes : Math.round(minutes / 5) * 5);
              }}
            />
          ))}
        </Row>
        <Row wrap={false}>
          <Chip
            label="−"
            accessibilityLabel={t.shorter}
            onPress={() => step(-1)}
          />
          <Text tabular>{t.length(periods, periodMinutes)}</Text>
          <Chip
            label="+"
            accessibilityLabel={t.longer}
            onPress={() => step(1)}
          />
        </Row>
      </Card>

      <Card>
        <Heading>{t.formation}</Heading>
        <Row>
          {formationsFor(size).map((f) => (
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
        <Muted>{describeRotation(players.length, keepers.length || 1, t.rotation, size - 1, periods * periodMinutes)}</Muted>
      </Card>
    </Screen>
  );
}
