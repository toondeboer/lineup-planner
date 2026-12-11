import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import {
  compareWithBest,
  explainMinutes,
  overridesMatch,
  rating,
  rotationGroups,
  shifts,
  type Comparison,
  slotLabel,
  substitutionMoments,
  teamSize,
  type Formation,
  type LongerReason,
  type Plan,
  type Player,
  type Rating,
  type SubstitutionMoment,
} from '../../core';
import { makeStyles, useTheme } from '../../design';
import { useSeasonTotals } from '../../state/season';
import { useStore } from '../../state/store';
import { hasOverrides, usePlan } from '../../state/usePlan';
import { Button, Card, Chip, GroupBadge, Grow, Heading, Muted, Notice, Row, Screen, Text, Title } from '../../ui/components';
import { SubstitutionIcon } from '../../ui/icons';
import { benchMarkers, Pitch, pitchMarkers, sameTarget, type PitchTarget } from '../../ui/Pitch';
import { useStrings } from '../../i18n';

/**
 * How well the plan fits. With the coach's lineup changes it compares with the best plan without them:
 * "as good", or what got worse, with a way back.
 */
function FitSummary({
  plan,
  changed,
  baseline,
  comparison,
}: {
  plan: Plan;
  changed: boolean;
  baseline: Plan | null | undefined;
  comparison: Comparison | undefined;
}) {
  const t = useStrings().plan.fit;
  const clearOverrides = useStore((s) => s.clearOverrides);
  const { fit } = plan;
  const total = fit.preferred + fit.ok + fit.emergency + fit.unsuited;
  const pct = (n: number) => `${Math.round((100 * n) / total)}%`;
  const buckets = ['unsuited', 'emergency', 'ok', 'preferred'] as const;
  return (
    <Card>
      <Heading>{t.heading}</Heading>
      <Text>
        {t.summary(pct(fit.preferred), pct(fit.ok), pct(fit.emergency), pct(fit.unsuited))}
      </Text>
      {!changed ? (
        <Text tone={plan.optimal ? 'success' : 'muted'}>{plan.optimal ? t.optimal : t.notOptimal}</Text>
      ) : !baseline || !comparison ? (
        <Muted>{t.comparing}</Muted>
      ) : !comparison.worse ? (
        <Text tone="success">{t.asGood}</Text>
      ) : (
        <>
          <Text tone="warning">{t.worse}</Text>
          {buckets
            .filter((b) => baseline.fit[b] !== fit[b])
            .map((b) => (
              <Text key={b} tone="warning" tabular>
                {t.change(t.labels[b], baseline.fit[b], fit[b])}
              </Text>
            ))}
          {shifts(baseline) !== shifts(plan) && (
            <Text tone="warning" tabular>
              {t.shifts(shifts(baseline), shifts(plan))}
            </Text>
          )}
          <Button label={t.backToBest} kind="secondary" onPress={clearOverrides} />
        </>
      )}
      {fit.emergency > 0 && fit.unsuited === 0 && (
        <Muted>{t.emergencyHint}</Muted>
      )}
    </Card>
  );
}

/**
 * Positions nobody available is rated for: offers to rate someone for this match only, so the coach
 * decides who covers it instead of the planner putting someone there who "can't" play it.
 */
function OpenPositions({ plan, formation, players }: { plan: Plan; formation: Formation; players: Player[] }) {
  const s = useStrings();
  const t = s.plan.open;
  const setTempRating = useStore((st) => st.setTempRating);
  const tempRatings = useStore((st) => st.match.tempRatings);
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
          ...eligible.filter((p) => !planned.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name, s.locale)),
        ];
        const shown = expanded === slotId ? candidates : candidates.slice(0, 5);
        return (
          <Card key={slotId} tone="warning">
            <Text variant="heading" tone="warning" header>
              {t.title(slotLabel(formation, slotId))}
            </Text>
            <Text tone="warning">
              {t.body(s.roles[role], spells.map((sp) => `${sp.from}'–${sp.to}'`).join(', '))}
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
                        ? t.plannedHere(s.ratings[rated(p)])
                        : `${s.roles[role]}: ${s.ratings[rated(p)]}${tempRatings?.[p.id]?.[role] !== undefined ? t.thisMatch : ''}`}
                    </Muted>
                  </Grow>
                  <Row gap="xs" wrap={false}>
                    <Chip label={s.ratings[1]} selected={temp === 1} onPress={() => choose(1)} />
                    <Chip label={s.ratings[2]} selected={temp === 2} onPress={() => choose(2)} />
                  </Row>
                </Row>
              );
            })}
            {candidates.length > shown.length && (
              <Button label={t.showEveryone} kind="secondary" onPress={() => setExpanded(slotId)} />
            )}
            <Muted>{t.footer}</Muted>
          </Card>
        );
      })}
    </>
  );
}

/**
 * Who plays the whole match, when the squad leaves room for that (13 outfield players: three groups of 4
 * and one full-match player). The planner's choice comes first, with everyone who can do it in an
 * equally good plan; the coach can pick one of them, or anyone else.
 */
function WholeMatch({ plan, automatic, players }: { plan: Plan; automatic: Plan | null | undefined; players: Player[] }) {
  const s = useStrings();
  const t = s.plan.whole;
  const chosen = useStore((st) => st.match.fullTimeIds ?? []);
  const toggle = useStore((st) => st.toggleFullTime);
  const clear = useStore((st) => st.clearFullTime);
  const [everyone, setEveryone] = useState(false);
  const season = useSeasonTotals();

  const fullOf = (p: Plan) => p.groups.filter((g) => g.memberIds.length === 1).map((g) => g.memberIds[0]);
  const full = fullOf(plan);
  if (full.length === 0) return null;
  const keepers = new Set(plan.goalkeepers.map((g) => g.playerId));
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? id;
  // with season minutes, the most owed first, so the coach can choose by them
  const hasSeason = Object.keys(season).length > 0;
  const owed = (p: Player) => Math.round(season[p.id]?.owed ?? 0);
  const order = (a: Player, b: Player) => (hasSeason ? owed(b) - owed(a) : 0) || a.name.localeCompare(b.name, s.locale);
  const outfield = players.filter((p) => !keepers.has(p.id)).sort(order);
  const byPlanner = chosen.length === 0;
  // the choices as good as the best plan come from the plan the planner makes itself, also after a choice
  const reference = byPlanner ? plan : automatic;
  const best = new Set(reference ? [...fullOf(reference), ...reference.fullTimeOptions] : full);
  const good = outfield.filter((p) => best.has(p.id));
  const rest = outfield.filter((p) => !best.has(p.id));
  const shown = everyone ? rest : rest.filter((p) => full.includes(p.id));
  const chip = (p: Player) => (
    <Chip
      key={p.id}
      label={hasSeason ? `${p.name} · ${t.owed(owed(p))}` : p.name}
      selected={full.includes(p.id)}
      onPress={() => toggle(p.id, full.length)}
    />
  );

  return (
    <Card>
      <Heading>{t.heading}</Heading>
      <Text>{t.plays(s.common.list(full.map(nameOf)), full.length)}</Text>
      <Muted>{byPlanner ? t.pick(full.length) : t.chosen}</Muted>
      {good.length > 0 && (
        <>
          <Muted>{t.equallyGood}</Muted>
          <Row>{good.map(chip)}</Row>
        </>
      )}
      {shown.length > 0 && (
        <>
          <Muted>{t.others}</Muted>
          <Row>{shown.map(chip)}</Row>
        </>
      )}
      {!everyone && rest.length > shown.length && (
        <Button label={s.plan.open.showEveryone} kind="secondary" onPress={() => setEveryone(true)} />
      )}
      {!byPlanner && <Button label={s.plan.backToAutomatic} kind="secondary" onPress={clear} />}
    </Card>
  );
}

/**
 * Why some players play longer than others: the squad doesn't divide evenly over the places, and who gets
 * a longer share is the coach's choice, the lineup, the season, or nothing in particular.
 */
function WhyMinutes({ plan, players, formation }: { plan: Plan; players: Player[]; formation: Formation }) {
  const s = useStrings();
  const t = s.plan.why;
  const fullTimeIds = useStore((st) => st.match.fullTimeIds ?? []);
  const season = useSeasonTotals();
  const owed = Object.fromEntries(Object.entries(season).map(([id, totals]) => [id, totals.owed]));
  const why = explainMinutes(plan, { places: teamSize(formation) - 1, fullTimeIds, owed });
  if (!why) return null;
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? id;
  const minutes = (from: number, to: number) => (from === to ? `${from}'` : `${from}–${to}'`);
  const byName = (ids: string[]) => ids.map(nameOf).sort((a, b) => a.localeCompare(b, s.locale));
  // on the shortest share, minutes owed show why the season didn't help them this time
  const owedBy = (id: string) => Math.round(owed[id] ?? 0);
  const withOwed = (id: string) => (owedBy(id) > 0 ? `${nameOf(id)} (${s.plan.whole.owed(owedBy(id))})` : nameOf(id));
  const owedShort = why.shortest.some((p) => owedBy(p.id) > 0);
  const ofType = (type: LongerReason['type']) => why.longer.filter((p) => p.reason.type === type);
  const owedOf = (p: (typeof why.longer)[number]) => (p.reason.type === 'season' ? p.reason.owed : 0);
  const limitText = (id: string) => {
    const limit = plan.limits?.[id] ?? {};
    return [
      ...(limit.arrive !== undefined ? [s.match.limitFrom(limit.arrive)] : []),
      ...(limit.leave !== undefined ? [s.match.limitUntil(limit.leave)] : []),
      ...(limit.max !== undefined ? [s.match.limitMax(limit.max)] : []),
    ].join(', ');
  };
  const parts = [
    ...why.shares.map((share) => t.share(share.count, minutes(share.from, share.to))),
    ...(why.limited.length > 0 ? [t.withLimit(why.limited.length)] : []),
  ];
  // one line per reason, names in alphabetical order (the season's by minutes owed)
  const lines: [label: string, names: string][] = [
    [t.chosen, byName(ofType('chosen').map((p) => p.id)).join(', ')],
    [t.position, byName(ofType('position').map((p) => p.id)).join(', ')],
    [t.season, ofType('season').sort((a, b) => owedOf(b) - owedOf(a)).map((p) => `${nameOf(p.id)} (${owedOf(p)}')`).join(', ')],
    [t.either, byName(ofType('either').map((p) => p.id)).join(', ')],
    [t.shortest, why.shortest.map((p) => p.id).sort((a, b) => nameOf(a).localeCompare(nameOf(b), s.locale)).map(withOwed).join(', ')],
    [t.limited, why.limited.map((p) => `${nameOf(p.id)} ${p.minutes}' (${limitText(p.id)})`).join(', ')],
  ];
  return (
    <Card>
      <Heading>{t.heading}</Heading>
      <Text>{t.split(why.outfield, why.places, s.common.list(parts))}</Text>
      {lines
        .filter(([, names]) => names !== '')
        .map(([label, names]) => (
          <Text key={label}>{`${label}: ${names}`}</Text>
        ))}
      {owedShort && <Muted>{t.owedShort}</Muted>}
      {plan.alternatives > 1 && ofType('either').length + ofType('season').length > 0 && <Muted>{t.eitherHint}</Muted>}
    </Card>
  );
}

function Substitutions({ moments }: { moments: SubstitutionMoment[] }) {
  const t = useTheme();
  const s = useStrings().plan.subs;
  const styles = useStyles();
  return (
    <Card>
      <Heading>{s.heading}</Heading>
      {moments.length === 0 && <Muted>{s.none}</Muted>}
      {moments.map((moment) => (
        <View key={moment.minute} style={styles.moment}>
          <Text variant="bodyStrong" tabular header>
            {moment.halfTime
              ? s.halfTime(moment.minute)
              : moment.quarterBreak
                ? s.quarterBreak(moment.quarterBreak, moment.minute)
                : moment.label}
          </Text>
          {moment.changes.map((c, i) => (
            <View key={i} style={styles.change}>
              <Row wrap={false} gap="sm">
                <GroupBadge group={c.group} />
                <SubstitutionIcon name="on" color={t.color.status.success.fg} />
                <Grow>
                  <Text>
                    <Text variant="bodyStrong">{c.on}</Text>
                    <Text tone="muted">{s.comesOn(c.position)}</Text>
                  </Text>
                </Grow>
              </Row>
              <Row wrap={false} gap="sm">
                <View style={styles.badgeSpace} />
                <SubstitutionIcon name="off" color={t.color.status.danger.fg} />
                <Grow>
                  <Text>
                    <Text>{c.off}</Text>
                    <Text tone="muted">{c.offPosition === c.position ? s.goesOff : s.goesOffFrom(c.offPosition)}</Text>
                  </Text>
                </Grow>
              </Row>
            </View>
          ))}
          {moment.shifts.map((sh, i) => (
            <Row key={`shift-${i}`} wrap={false} gap="sm">
              <GroupBadge group={sh.group} />
              <SubstitutionIcon name="shift" color={t.color.text.muted} />
              <Grow>
                <Text>
                  <Text>{sh.name}</Text>
                  <Text tone="muted">{s.moves(sh.from, sh.to)}</Text>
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
  const s = useStrings();
  const t = s.plan;
  const { plan, error, formation, players, pending, baseline, automatic } = usePlan({ baseline: true });
  const match = useStore((s) => s.match);
  const clearOverrides = useStore((s) => s.clearOverrides);
  const changed = hasOverrides(match);
  // moved everyone back to where the best plan has them: no changes left to keep
  const backToBest = changed && !pending && !!plan && !!baseline && overridesMatch(match, baseline);
  useEffect(() => {
    if (backToBest) clearOverrides();
  }, [backToBest, clearOverrides]);
  const pinned = useStore((s) => s.match.pinned);
  const pin = useStore((s) => s.pin);
  const clearPins = useStore((s) => s.clearPins);
  const recalculate = useStore((s) => s.recalculate);
  const arrange = useStore((s) => s.arrange);
  const benchIds = useStore((s) => s.match.benchIds ?? []);
  const [selected, setSelected] = useState<PitchTarget | undefined>();

  if (!plan) {
    return (
      <Screen>
        <Title>{s.screens.plan}</Title>
        <Card>
          <Muted>
            {pending
              ? t.making
              : players.length < teamSize(formation)
                ? t.selectAtLeast(teamSize(formation), players.length)
                : error
                  ? t.failed(error)
                  : ''}
          </Muted>
        </Card>
      </Screen>
    );
  }

  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? id;
  const movedByCoach = new Set([...Object.values(match.pinned), ...(match.benchIds ?? [])]);
  const comparison = changed && baseline && !pending ? compareWithBest(plan, baseline, formation, players, movedByCoach) : undefined;
  const markers = pitchMarkers(plan, formation, players, { moved: comparison?.moved, notes: s.pitch });
  const bench = benchMarkers(plan, players, s.pitch, comparison?.moved);
  const movedAny = Object.keys(comparison?.moved ?? {}).length > 0;
  // the selected (or dragged) player's rating at every other position
  const selectedPlayerId = selected?.kind === 'slot' ? plan.starting[selected.slotId] : selected?.playerId;
  const selectedPlayer = players.find((p) => p.id === selectedPlayerId);
  const fitBySlot = selectedPlayer
    ? Object.fromEntries(formation.slots.map((slot) => [slot.id, rating(selectedPlayer, slot.role)]))
    : undefined;
  const groups = rotationGroups(plan);
  const hasFullTime = plan.groups.some((g) => g.memberIds.length === 1);
  const hasPins = Object.keys(pinned).length > 0 || benchIds.length > 0;
  const selectedSlot = selected?.kind === 'slot' ? selected.slotId : undefined;

  /** Swaps two players: both on the pitch, or one on the pitch and one on the bench. */
  const swap = (a: PitchTarget, b: PitchTarget) => {
    setSelected(undefined);
    if (a.kind === 'slot' && b.kind === 'slot') {
      const pa = plan.starting[a.slotId];
      const pb = plan.starting[b.slotId];
      arrange([{ slotId: a.slotId, playerId: pb }, { slotId: b.slotId, playerId: pa }], []);
    } else if (a.kind !== b.kind) {
      const slot = a.kind === 'slot' ? a : (b as Extract<PitchTarget, { kind: 'slot' }>);
      const benched = a.kind === 'bench' ? a : (b as Extract<PitchTarget, { kind: 'bench' }>);
      arrange([{ slotId: slot.slotId, playerId: benched.playerId }], [plan.starting[slot.slotId]]);
    }
  };
  const tap = (target: PitchTarget) => {
    if (!selected) setSelected(target);
    else if (sameTarget(selected, target)) setSelected(undefined);
    else if (selected.kind === 'bench' && target.kind === 'bench') setSelected(target);
    else swap(selected, target);
  };
  const otherWarnings = plan.warnings.filter((w) => w.type === 'no-goalkeeper-rating');

  return (
    <Screen>
      <Title>{s.screens.plan}</Title>
      <View style={pending && styles.pending}>
        <Pitch
          formation={formation}
          markers={markers}
          bench={bench}
          selected={selected}
          fitBySlot={fitBySlot}
          onTargetPress={tap}
          onDrop={swap}
          onDragStart={setSelected}
          onDragCancel={() => setSelected(undefined)}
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
              {t.fullMatch}
            </Text>
          </Row>
        )}
      </Row>
      {selectedPlayer ? (
        <FitLegend title={t.fitOf(selectedPlayer.name)} items={t.fitLegend} fadedUnsuited />
      ) : movedAny ? (
        <FitLegend title={t.movedLegend} items={{ preferred: s.pitch.impact.same, ok: s.pitch.impact.small, emergency: s.pitch.impact.big, unsuited: s.pitch.impact.severe }} />
      ) : null}
      <Muted>
        {pending ? t.updating : t.legend}
      </Muted>

      {selected?.kind === 'bench' && (
        <Card>
          <Text>{t.benchSelected(nameOf(selected.playerId))}</Text>
          <Button label={s.common.cancel} kind="secondary" onPress={() => setSelected(undefined)} />
        </Card>
      )}

      {selectedSlot && (
        <Card>
          <Heading>{t.whoStartsAt(slotLabel(formation, selectedSlot))}</Heading>
          <Muted>{t.swapHint}</Muted>
          <Row>
            {players.map((p) => (
              <Chip
                key={p.id}
                label={p.name}
                selected={plan.starting[selectedSlot] === p.id}
                onPress={() => {
                  pin(selectedSlot, p.id);
                  setSelected(undefined);
                }}
              />
            ))}
          </Row>
          <Row>
            {pinned[selectedSlot] !== undefined && (
              <Button
                label={t.backToAutomatic}
                kind="secondary"
                onPress={() => {
                  pin(selectedSlot, undefined);
                  setSelected(undefined);
                }}
              />
            )}
            <Button label={s.common.cancel} kind="secondary" onPress={() => setSelected(undefined)} />
          </Row>
        </Card>
      )}

      {/* positions left open by the coach's own moves need no prompt */}
      {!changed && <OpenPositions plan={plan} formation={formation} players={players} />}

      <WholeMatch plan={plan} automatic={automatic} players={players} />

      <WhyMinutes plan={plan} players={players} formation={formation} />

      {plan.limitsIgnored && <Notice tone="warning">{t.limitsIgnored}</Notice>}

      {otherWarnings.length > 0 && (
        <Card tone="warning">
          <Text variant="heading" tone="warning" header>
            {t.headsUp}
          </Text>
          {otherWarnings.map((w, i) => (
            <Text key={i} tone="warning">{t.notRatedAsKeeper(nameOf(w.playerId))}</Text>
          ))}
        </Card>
      )}

      {plan.alternatives > 1 ? (
        <Button
          label={t.anotherPlan}
          kind="secondary"
          onPress={() => {
            recalculate();
            setSelected(undefined);
          }}
        />
      ) : (
        <Muted>{t.onlyBest}</Muted>
      )}
      <Button label={t.shareLineup} onPress={() => router.push('/share')} />
      <Card>
        <Heading>{t.afterHeading}</Heading>
        <Muted>{t.afterHint}</Muted>
        <Button label={t.confirmMinutes} kind="secondary" onPress={() => router.push('/played')} />
      </Card>
      {hasPins && (
        <Button
          label={t.resetLineup}
          kind="secondary"
          onPress={() => {
            clearPins();
            setSelected(undefined);
          }}
        />
      )}

      <FitSummary plan={plan} changed={changed} baseline={baseline} comparison={comparison} />

      <Substitutions moments={substitutionMoments(plan, players)} />

      <Card>
        <Heading>{t.minutesPlayed}</Heading>
        {players
          .slice()
          .sort((a, b) => plan.minutes[b.id] - plan.minutes[a.id] || a.name.localeCompare(b.name, s.locale))
          .map((p) => (
            <Row key={p.id} justify="space-between" wrap={false}>
              <Grow>
                <Text>{p.name}</Text>
              </Grow>
              <Text tone="muted" tabular>{t.minutes(plan.minutes[p.id])}</Text>
            </Row>
          ))}
      </Card>
    </Screen>
  );
}

/** A line of coloured dots with words: the colours on the pitch never stand alone. */
function FitLegend({
  title,
  items,
  fadedUnsuited,
}: {
  title: string;
  items: Record<'preferred' | 'ok' | 'emergency' | 'unsuited', string>;
  /** Unsuited positions are faded rather than red (when showing where a player fits). */
  fadedUnsuited?: boolean;
}) {
  const styles = useStyles();
  const t = useTheme();
  return (
    <Row gap="sm">
      <Text variant="caption" tone="muted">
        {title}
      </Text>
      {(['preferred', 'ok', 'emergency', 'unsuited'] as const).map((k) => (
        <Row key={k} gap="xs" wrap={false}>
          <View
            style={[
              styles.dot,
              k === 'unsuited' && fadedUnsuited
                ? { backgroundColor: t.color.text.muted, opacity: t.color.pitch.unsuitedOpacity }
                : { backgroundColor: t.color.pitch.fit[k] },
            ]}
          />
          <Text variant="caption" tone="muted">
            {items[k]}
          </Text>
        </Row>
      ))}
    </Row>
  );
}

const useStyles = makeStyles((t) => ({
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: t.color.border.subtle },
  pending: { opacity: t.opacity.pending },
  moment: { gap: t.space.xs, paddingTop: t.space.sm },
  change: { gap: t.space.xxs },
  badgeSpace: { width: t.component.groupBadge.size },
}));
