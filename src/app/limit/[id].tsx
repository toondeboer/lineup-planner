import { router, Stack, useLocalSearchParams } from 'expo-router';
import { chooseGoalkeepers, cleanLimit, LIMIT_STEP, matchFormat, matchLength, MIN_LIMITED_MINUTES, type PlayerLimit } from '../../core';
import { useStrings } from '../../i18n';
import { availablePlayers, kickoffOf, useStore, type Kickoff } from '../../state/store';
import { Button, Card, Chip, Heading, Muted, Row, Screen, Text } from '../../ui/components';

/** A player's limits for this match: arrives late, leaves early, plays at most so long, starts. */
export default function LimitScreen() {
  const s = useStrings();
  const t = s.limit;
  const { id } = useLocalSearchParams<{ id: string }>();
  const squad = useStore((st) => st.squad);
  const match = useStore((st) => st.match);
  const setLimit = useStore((st) => st.setLimit);
  const setKickoff = useStore((st) => st.setKickoff);

  const players = availablePlayers(squad, match);
  const player = players.find((p) => p.id === id);
  if (!player) {
    return (
      <Screen>
        <Muted>{t.notInMatch}</Muted>
        <Button label={t.done} onPress={() => router.back()} />
      </Screen>
    );
  }
  const keepers = match.goalkeeperIds.length ? match.goalkeeperIds : chooseGoalkeepers(players);
  const M = matchLength(match);
  const { periods, periodMinutes } = matchFormat(match);
  const limit: PlayerLimit = cleanLimit(match.limits?.[player.id], M) ?? {};
  const kickoff = kickoffOf(match, player.id);
  // one who arrives late isn't there at kick-off, one who leaves early plays the start: no choice then
  const kickoffChoices: Kickoff[] = ['auto', 'pitch', 'bench'];
  const kickoffFixed = limit.arrive !== undefined || limit.leave !== undefined;
  const kickoffLabel = { auto: t.kickoffAuto, pitch: t.kickoffPitch, bench: t.kickoffBench };
  const change = (next: PlayerLimit) => setLimit(player.id, next);
  // the breaks between halves or quarters, as quick choices
  const breaks = Array.from({ length: periods - 1 }, (_, i) => (i + 1) * periodMinutes).filter(
    (m) => m >= MIN_LIMITED_MINUTES && m <= M - MIN_LIMITED_MINUTES,
  );
  const breakName = (minute: number) => (periods === 2 ? t.halfTime : t.afterQuarter(minute / periodMinutes));
  const middle = breaks[Math.floor((breaks.length - 1) / 2)] ?? Math.round(M / 2 / LIMIT_STEP) * LIMIT_STEP;

  return (
    <Screen>
      <Stack.Screen options={{ title: player.name }} />
      <Muted>{t.hint}</Muted>
      {keepers.includes(player.id) && <Muted>{t.keeper}</Muted>}

      <Card>
        <Heading>{t.arrives}</Heading>
        <MinutePicker
          value={limit.arrive}
          presets={breaks}
          presetLabel={breakName}
          matchMinutes={M}
          noLabel={t.no}
          otherLabel={t.other}
          valueLabel={t.arrivesAt}
          less={t.earlier}
          more={t.later}
          fallback={middle}
          // arriving late and leaving early don't go together: one stretch at the start or the end
          onChange={(arrive) => change({ max: limit.max, arrive })}
        />
      </Card>

      <Card>
        <Heading>{t.leaves}</Heading>
        <MinutePicker
          value={limit.leave}
          presets={breaks}
          presetLabel={breakName}
          matchMinutes={M}
          noLabel={t.no}
          otherLabel={t.other}
          valueLabel={t.leavesAt}
          less={t.earlier}
          more={t.later}
          fallback={middle}
          onChange={(leave) => change({ max: limit.max, leave })}
        />
      </Card>

      <Card>
        <Heading>{t.atMost}</Heading>
        <MinutePicker
          value={limit.max}
          presets={breaks}
          presetLabel={(m) => s.plan.minutes(m)}
          matchMinutes={M}
          noLabel={t.noLimit}
          otherLabel={t.other}
          valueLabel={t.atMostMinutes}
          less={t.less}
          more={t.more}
          fallback={middle}
          onChange={(max) => change({ ...limit, max })}
        />
      </Card>

      <Card>
        <Heading>{t.kickoff}</Heading>
        <Muted>{limit.arrive !== undefined ? t.lateCantStart : limit.leave !== undefined ? t.earlyStarts : t.kickoffHint}</Muted>
        {!kickoffFixed && (
          <Row>
            {kickoffChoices.map((where) => (
              <Chip key={where} label={kickoffLabel[where]} selected={kickoff === where} onPress={() => setKickoff(player.id, where)} />
            ))}
          </Row>
        )}
      </Card>

      <Row>
        <Button label={t.done} onPress={() => router.back()} />
        {(Object.keys(limit).length > 0 || kickoff !== 'auto') && (
          <Button
            label={t.clear}
            kind="secondary"
            onPress={() => {
              setLimit(player.id, undefined);
              setKickoff(player.id, 'auto');
            }}
          />
        )}
      </Row>
    </Screen>
  );
}

/** No, a quick choice, or any minute in steps of `LIMIT_STEP` with − and +. */
function MinutePicker(props: {
  value: number | undefined;
  presets: number[];
  presetLabel: (minute: number) => string;
  matchMinutes: number;
  noLabel: string;
  otherLabel: string;
  valueLabel: (minute: number) => string;
  less: string;
  more: string;
  /** The minute "other" starts at. */
  fallback: number;
  onChange: (minute: number | undefined) => void;
}) {
  const { value, presets, matchMinutes: M, onChange } = props;
  const lo = MIN_LIMITED_MINUTES;
  const hi = M - MIN_LIMITED_MINUTES;
  // whole steps of 5, like the match length
  const step = (by: 1 | -1) => {
    const from = value ?? props.fallback;
    const next = by > 0 ? Math.floor(from / LIMIT_STEP) * LIMIT_STEP + LIMIT_STEP : Math.ceil(from / LIMIT_STEP) * LIMIT_STEP - LIMIT_STEP;
    onChange(Math.max(lo, Math.min(hi, next)));
  };
  const custom = value !== undefined && !presets.includes(value);
  return (
    <>
      <Row>
        <Chip label={props.noLabel} selected={value === undefined} onPress={() => onChange(undefined)} />
        {presets.map((m) => (
          <Chip key={m} label={props.presetLabel(m)} selected={value === m} onPress={() => onChange(m)} />
        ))}
        <Chip
          label={props.otherLabel}
          selected={custom}
          // start next to the quick choice, so "other" visibly is another minute
          onPress={() => onChange(custom ? value : Math.max(lo, Math.min(hi, (value ?? props.fallback) - LIMIT_STEP)))}
        />
      </Row>
      {value !== undefined && (
        <Row wrap={false}>
          <Chip label="−" accessibilityLabel={props.less} onPress={() => step(-1)} />
          <Text tabular>{props.valueLabel(value)}</Text>
          <Chip label="+" accessibilityLabel={props.more} onPress={() => step(1)} />
        </Row>
      )}
    </>
  );
}
