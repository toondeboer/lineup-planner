import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import {
  rotationGroups,
  slotLabel,
  substitutionMoments,
  type Formation,
  type Plan,
  type Player,
  type Rating,
  type SubstitutionMoment,
} from '../../core';
import { makeStyles, useTheme } from '../../design';
import { useStore } from '../../state/store';
import { usePlan } from '../../state/usePlan';
import { Button, Card, Chip, GroupBadge, Grow, Heading, Muted, Row, Screen, Text, Title } from '../../ui/components';
import { SubstitutionIcon } from '../../ui/icons';
import { benchMarkers, Pitch, pitchMarkers } from '../../ui/Pitch';
import { RATING_LABELS, ROLE_NAMES } from '../../ui/roles';

function FitSummary({ plan }: { plan: Plan }) {
  const { fit } = plan;
  const total = fit.preferred + fit.ok + fit.emergency + fit.unsuited;
  const pct = (n: number) => `${Math.round((100 * n) / total)}%`;
  return (
    <Card>
      <Heading>Position fit</Heading>
      <Text>
        {`${pct(fit.preferred)} preferred · ${pct(fit.ok)} OK · ${pct(fit.emergency)} emergency · ${pct(fit.unsuited)} not suited`}
      </Text>
      <Text tone={plan.optimal ? 'success' : 'muted'}>
        {plan.optimal
          ? 'Best plan: every rotation was checked, and no other line-up fits better.'
          : 'Best plan found in the time available. It may not be the very best.'}
      </Text>
      {fit.emergency > 0 && fit.unsuited === 0 && (
        <Muted>Some minutes are in emergency positions. Rating players for more positions on the Squad tab may help.</Muted>
      )}
    </Card>
  );
}

/**
 * Positions nobody available is rated for: offers to rate someone for this match only, so the coach
 * decides who covers it instead of the planner putting someone there who "can't" play it.
 */
function OpenPositions({ plan, formation, players }: { plan: Plan; formation: Formation; players: Player[] }) {
  const setTempRating = useStore((s) => s.setTempRating);
  const tempRatings = useStore((s) => s.match.tempRatings);
  const [expanded, setExpanded] = useState<string | undefined>();

  const roleOf = (slotId: string) => formation.slots.find((s) => s.id === slotId)!.role;
  const open = new Map<string, { from: number; to: number; playerId: string }[]>();
  for (const w of plan.warnings) {
    if (w.type !== 'unsuited-position' || w.slotId === undefined || roleOf(w.slotId) === 'GK') continue;
    open.set(w.slotId, [...(open.get(w.slotId) ?? []), { from: w.from!, to: w.to!, playerId: w.playerId }]);
  }
  if (open.size === 0) return null;
  const keepers = new Set(plan.goalkeepers.map((g) => g.playerId));
  const outfield = players.filter((p) => !keepers.has(p.id));

  return (
    <>
      {[...open.entries()].map(([slotId, spells]) => {
        const role = roleOf(slotId);
        const planned = [...new Set(spells.map((s) => s.playerId))];
        const rated = (p: Player) => p.ratings[role] ?? 0;
        // players not rated for it, and those given a rating for this match (so it can be taken back);
        // players already rated for it are only needed elsewhere at those minutes
        const eligible = outfield.filter((p) => rated(p) === 0 || tempRatings?.[p.id]?.[role] !== undefined);
        const candidates = [
          ...planned.map((id) => eligible.find((p) => p.id === id)).filter((p): p is Player => p !== undefined),
          ...eligible.filter((p) => !planned.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name)),
        ];
        const shown = expanded === slotId ? candidates : candidates.slice(0, 5);
        return (
          <Card key={slotId} tone="warning">
            <Text variant="heading" tone="warning" header>
              {`${slotLabel(formation, slotId)} is open`}
            </Text>
            <Text tone="warning">
              {`Nobody rated for ${ROLE_NAMES[role]} is free to play there ${spells.map((s) => `${s.from}'–${s.to}'`).join(', ')}. Who can cover it in this match?`}
            </Text>
            {shown.map((p) => {
              const temp = tempRatings?.[p.id]?.[role];
              const choose = (value: Rating) => setTempRating(p.id, role, temp === value ? undefined : value);
              return (
                <Row key={p.id} justify="space-between" wrap={false}>
                  <Grow>
                    <Text>{p.name}</Text>
                    <Muted>
                      {planned.includes(p.id)
                        ? `Planned here now · ${RATING_LABELS[rated(p)]}`
                        : `${ROLE_NAMES[role]}: ${RATING_LABELS[rated(p)]}${tempRatings?.[p.id]?.[role] !== undefined ? ' (this match)' : ''}`}
                    </Muted>
                  </Grow>
                  <Row gap="xs" wrap={false}>
                    <Chip label="Emergency" selected={temp === 1} onPress={() => choose(1)} />
                    <Chip label="OK" selected={temp === 2} onPress={() => choose(2)} />
                  </Row>
                </Row>
              );
            })}
            {candidates.length > shown.length && (
              <Button label="Show everyone" kind="secondary" onPress={() => setExpanded(slotId)} />
            )}
            <Muted>The rating only counts for this match; you can remove it on the Match tab.</Muted>
          </Card>
        );
      })}
    </>
  );
}

function Substitutions({ moments }: { moments: SubstitutionMoment[] }) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <Card>
      <Heading>Substitutions</Heading>
      {moments.length === 0 && <Muted>No substitutions.</Muted>}
      {moments.map((moment) => (
        <View key={moment.minute} style={styles.moment}>
          <Text variant="bodyStrong" tabular header>
            {moment.halfTime ? `Half-time · ${moment.minute}'` : moment.label}
          </Text>
          {moment.changes.map((c, i) => (
            <View key={i} style={styles.change}>
              <Row wrap={false} gap="sm">
                <GroupBadge group={c.group} />
                <SubstitutionIcon name="on" color={t.color.status.success.fg} />
                <Grow>
                  <Text>
                    <Text variant="bodyStrong">{c.on}</Text>
                    <Text tone="muted">{` comes on · ${c.position}`}</Text>
                  </Text>
                </Grow>
              </Row>
              <Row wrap={false} gap="sm">
                <View style={styles.badgeSpace} />
                <SubstitutionIcon name="off" color={t.color.status.danger.fg} />
                <Grow>
                  <Text>
                    <Text>{c.off}</Text>
                    <Text tone="muted">{c.offPosition === c.position ? ' goes off' : ` goes off · ${c.offPosition}`}</Text>
                  </Text>
                </Grow>
              </Row>
            </View>
          ))}
          {moment.shifts.map((s, i) => (
            <Row key={`shift-${i}`} wrap={false} gap="sm">
              <GroupBadge group={s.group} />
              <SubstitutionIcon name="shift" color={t.color.text.muted} />
              <Grow>
                <Text>
                  <Text>{s.name}</Text>
                  <Text tone="muted">{` moves ${s.from} → ${s.to}`}</Text>
                </Text>
              </Grow>
            </Row>
          ))}
        </View>
      ))}
    </Card>
  );
}

export default function PlanScreen() {
  const styles = useStyles();
  const { plan, error, formation, players, pending } = usePlan();
  const pinned = useStore((s) => s.match.pinned);
  const pin = useStore((s) => s.pin);
  const clearPins = useStore((s) => s.clearPins);
  const recalculate = useStore((s) => s.recalculate);
  const [selected, setSelected] = useState<string | undefined>();

  if (!plan) {
    return (
      <Screen>
        <Title>Plan</Title>
        <Card>
          <Muted>
            {pending
              ? 'Making the plan…'
              : players.length < 11
                ? `Select at least 11 players on the Match tab (now ${players.length}).`
                : (error ?? '')}
          </Muted>
        </Card>
      </Screen>
    );
  }

  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? id;
  const markers = pitchMarkers(plan, formation, players, { pinned, notes: true });
  const bench = benchMarkers(plan, players);
  const groups = rotationGroups(plan);
  const hasFullTime = plan.groups.some((g) => g.memberIds.length === 1);
  const hasPins = Object.keys(pinned).length > 0;
  const otherWarnings = plan.warnings.filter((w) => w.type === 'no-goalkeeper-rating');

  return (
    <Screen>
      <Title>Plan</Title>
      <View style={pending && styles.pending}>
        <Pitch
          formation={formation}
          markers={markers}
          bench={bench}
          selectedSlot={selected}
          onSlotPress={(s) => setSelected(s === selected ? undefined : s)}
        />
      </View>
      <Row gap="sm">
        {groups.map((g, i) => (
          <Row key={g.id} gap="xs">
            <GroupBadge group={i} />
            <Text variant="caption" tone="muted">
              {g.slotIds.map((id) => slotLabel(formation, id)).join(' ')}
            </Text>
          </Row>
        ))}
        {hasFullTime && (
          <Row gap="xs">
            <GroupBadge group={undefined} />
            <Text variant="caption" tone="muted">
              Full match
            </Text>
          </Row>
        )}
      </Row>
      <Muted>
        {pending
          ? 'Updating the plan…'
          : 'Colours and letters show rotation groups; the bench shows who starts there and when they come on. Tap a position to choose who starts there.'}
      </Muted>

      {selected && (
        <Card>
          <Heading>{`Who starts at ${slotLabel(formation, selected)}?`}</Heading>
          <Row>
            {players.map((p) => (
              <Chip
                key={p.id}
                label={p.name}
                selected={plan.starting[selected] === p.id}
                onPress={() => {
                  pin(selected, p.id);
                  setSelected(undefined);
                }}
              />
            ))}
          </Row>
          <Row>
            {pinned[selected] !== undefined && (
              <Button
                label="Back to automatic"
                kind="secondary"
                onPress={() => {
                  pin(selected, undefined);
                  setSelected(undefined);
                }}
              />
            )}
            <Button label="Cancel" kind="secondary" onPress={() => setSelected(undefined)} />
          </Row>
        </Card>
      )}

      <OpenPositions plan={plan} formation={formation} players={players} />

      {otherWarnings.length > 0 && (
        <Card tone="warning">
          <Text variant="heading" tone="warning" header>
            Heads up
          </Text>
          {otherWarnings.map((w, i) => (
            <Text key={i} tone="warning">{`${nameOf(w.playerId)} is not rated as a goalkeeper`}</Text>
          ))}
        </Card>
      )}

      {plan.alternatives > 1 ? (
        <Button
          label="Show another equally good plan"
          kind="secondary"
          onPress={() => {
            recalculate();
            setSelected(undefined);
          }}
        />
      ) : (
        <Muted>This is the only best plan for this squad.</Muted>
      )}
      <Button label="Share lineup" onPress={() => router.push('/share')} />
      {hasPins && (
        <Button
          label="Reset to automatic lineup"
          kind="secondary"
          onPress={() => {
            clearPins();
            setSelected(undefined);
          }}
        />
      )}

      <FitSummary plan={plan} />

      <Substitutions moments={substitutionMoments(plan, players)} />

      <Card>
        <Heading>Minutes played</Heading>
        {players
          .slice()
          .sort((a, b) => plan.minutes[b.id] - plan.minutes[a.id] || a.name.localeCompare(b.name))
          .map((p) => (
            <Row key={p.id} justify="space-between" wrap={false}>
              <Grow>
                <Text>{p.name}</Text>
              </Grow>
              <Text tone="muted" tabular>{`${plan.minutes[p.id]} min`}</Text>
            </Row>
          ))}
      </Card>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  pending: { opacity: t.opacity.pending },
  moment: { gap: t.space.xs, paddingTop: t.space.sm },
  change: { gap: t.space.xxs },
  badgeSpace: { width: t.component.groupBadge.size },
}));
