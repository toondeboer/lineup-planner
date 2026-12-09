import { router } from 'expo-router';
import { useState } from 'react';
import { addDays, localDate, playedMinutes, withPlayed, type MatchChange, type Plan, type PlayedMinutes, type Player } from '../core';
import { useStrings } from '../i18n';
import { newId, useStore } from '../state/store';
import { usePlan } from '../state/usePlan';
import { Button, Card, Chip, Grow, Heading, Muted, Notice, Row, Screen, Text, TextField } from '../ui/components';

/** What the coach is adding, step by step. */
type Adding =
  | { kind: 'sub'; index?: number; minute: string }
  | { kind: 'left'; playerId?: string; minute: string; replacedBy?: string | null }
  | { kind: 'absent'; playerId?: string; replacedBy?: string | null };

/** "Sun 7 Dec" in the app's language. */
function dayLabel(date: string, locale: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
}

/**
 * After the match: confirm that it went to plan, or say what went differently in a few taps, so the
 * season's minutes are right. Changes are turned into minutes per player, which the coach can correct.
 */
export default function PlayedScreen() {
  const s = useStrings();
  const t = s.played;
  const { plan, players, pending } = usePlan();
  const saved = useStore((st) => st.played);
  const savePlayed = useStore((st) => st.savePlayed);
  const today = localDate();
  const [date, setDate] = useState(today);
  const [changing, setChanging] = useState(false);
  const [changes, setChanges] = useState<MatchChange[]>([]);
  const [corrections, setCorrections] = useState<Record<string, number>>({});
  const [adding, setAdding] = useState<Adding | null>(null);

  if (!plan) {
    return (
      <Screen>
        <Card>
          <Muted>{pending ? s.plan.making : t.noPlan}</Muted>
        </Card>
      </Screen>
    );
  }

  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? id;
  const computed = playedMinutes(plan, changes);
  const minutes: Record<string, PlayedMinutes> = Object.fromEntries(
    Object.entries(computed).map(([id, m]) => [id, corrections[id] === undefined ? m : withPlayed(m, corrections[id])]),
  );
  const existing = saved.find((m) => m.date === date);

  const save = () => {
    savePlayed({ id: existing?.id ?? newId(), date, matchMinutes: plan.matchMinutes, players: minutes });
    router.back();
  };

  const describe = (c: MatchChange) => {
    if (c.type === 'sub') {
      const sub = plan.substitutions[c.index];
      return t.describeSub(sub.minute, nameOf(sub.onId), nameOf(sub.offId), c.minute);
    }
    const by = c.replacedBy === null ? null : nameOf(c.replacedBy);
    return c.type === 'left' ? t.describeLeft(nameOf(c.playerId), c.minute, by) : t.describeAbsent(nameOf(c.playerId), by);
  };

  return (
    <Screen>
      <Card>
        <Heading>{t.heading}</Heading>
        <Row justify="space-between" wrap={false}>
          <Chip label="‹" onPress={() => setDate(addDays(date, -1))} accessibilityLabel={t.earlier} />
          <Text>
            {t.date} {dayLabel(date, s.locale)}
          </Text>
          <Chip label="›" onPress={() => date < today && setDate(addDays(date, 1))} accessibilityLabel={t.later} />
        </Row>
        {existing && <Notice tone="warning">{t.replaces}</Notice>}
        {!changing && (
          <>
            <Button label={t.asPlanned} onPress={save} />
            <Button label={t.different} kind="secondary" onPress={() => setChanging(true)} />
          </>
        )}
      </Card>

      {changing && (
        <>
          <Card>
            <Heading>{t.changesHeading}</Heading>
            {changes.length === 0 && <Muted>{t.noChanges}</Muted>}
            {changes.map((c, i) => (
              <Row key={i} justify="space-between" wrap={false}>
                <Grow>
                  <Text>{describe(c)}</Text>
                </Grow>
                <Chip label={t.remove} onPress={() => setChanges(changes.filter((_, j) => j !== i))} />
              </Row>
            ))}
            {adding ? (
              <AddChange
                plan={plan}
                players={players}
                minutes={computed}
                adding={adding}
                setAdding={setAdding}
                onAdd={(c) => {
                  setChanges([...changes, c]);
                  setAdding(null);
                }}
              />
            ) : (
              <>
                {plan.substitutions.length > 0 && (
                  <Button label={t.addSub} kind="secondary" onPress={() => setAdding({ kind: 'sub', minute: '' })} />
                )}
                <Button label={t.addLeft} kind="secondary" onPress={() => setAdding({ kind: 'left', minute: '' })} />
                <Button label={t.addAbsent} kind="secondary" onPress={() => setAdding({ kind: 'absent' })} />
              </>
            )}
          </Card>

          <Card>
            <Heading>{t.minutesHeading}</Heading>
            <Muted>{t.minutesHint}</Muted>
            {players
              .filter((p) => minutes[p.id])
              .map((p) => {
                const m = minutes[p.id];
                const plannedMinutes = plan.minutes[p.id] ?? 0;
                const adjust = (by: number) => setCorrections({ ...corrections, [p.id]: m.played + by });
                return (
                  <Row key={p.id} justify="space-between" wrap={false}>
                    <Grow>
                      <Text>{p.name}</Text>
                      {m.played !== plannedMinutes && <Muted>{t.planned(plannedMinutes)}</Muted>}
                    </Grow>
                    <Chip label="−" onPress={() => adjust(-5)} accessibilityLabel={t.less(p.name)} />
                    <Text tabular>{t.played(m.played)}</Text>
                    <Chip label="+" onPress={() => adjust(5)} accessibilityLabel={t.more(p.name)} />
                  </Row>
                );
              })}
          </Card>
          <Button label={t.save} onPress={save} />
        </>
      )}
    </Screen>
  );
}

function AddChange({
  plan,
  players,
  minutes,
  adding,
  setAdding,
  onAdd,
}: {
  plan: Plan;
  players: Player[];
  minutes: Record<string, PlayedMinutes>;
  adding: Adding;
  setAdding: (a: Adding | null) => void;
  onAdd: (c: MatchChange) => void;
}) {
  const s = useStrings();
  const t = s.played;
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? id;
  const minuteOf = (text: string) => {
    const n = Number(text);
    return text.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= plan.matchMinutes ? n : undefined;
  };
  const cancel = <Button label={s.common.cancel} kind="secondary" onPress={() => setAdding(null)} />;
  const pickPlayer = (heading: string, ids: string[], selected: string | undefined, pick: (id: string) => void) => (
    <>
      <Text>{heading}</Text>
      <Row>
        {ids.map((id) => (
          <Chip key={id} label={nameOf(id)} selected={selected === id} onPress={() => pick(id)} />
        ))}
      </Row>
    </>
  );
  const pickReplacement = (heading: string, leaving: string, selected: string | null | undefined, pick: (id: string | null) => void) => (
    <>
      <Text>{heading}</Text>
      <Row>
        {players
          .filter((p) => p.id !== leaving && minutes[p.id])
          .map((p) => (
            <Chip key={p.id} label={p.name} selected={selected === p.id} onPress={() => pick(p.id)} />
          ))}
        <Chip label={t.nobody} selected={selected === null} onPress={() => pick(null)} />
      </Row>
    </>
  );

  if (adding.kind === 'sub') {
    const minute = minuteOf(adding.minute);
    return (
      <>
        <Text>{t.whichSub}</Text>
        <Row>
          {plan.substitutions.map((sub, index) => (
            <Chip
              key={index}
              label={t.subLabel(sub.minute, nameOf(sub.onId), nameOf(sub.offId))}
              selected={adding.index === index}
              onPress={() => setAdding({ ...adding, index, minute: String(sub.minute) })}
            />
          ))}
        </Row>
        {adding.index !== undefined && (
          <>
            <Text>{t.when}</Text>
            <TextField
              label={t.atMinute}
              keyboardType="number-pad"
              value={adding.minute}
              onChangeText={(text) => setAdding({ ...adding, minute: text })}
            />
            <Row>
              <Button label={t.add} disabled={minute === undefined} onPress={() => onAdd({ type: 'sub', index: adding.index!, minute: minute! })} />
              <Button label={t.never} kind="secondary" onPress={() => onAdd({ type: 'sub', index: adding.index!, minute: null })} />
            </Row>
          </>
        )}
        {cancel}
      </>
    );
  }

  if (adding.kind === 'left') {
    const minute = minuteOf(adding.minute);
    const onPitch = players.filter((p) => (minutes[p.id]?.played ?? 0) > 0).map((p) => p.id);
    return (
      <>
        {pickPlayer(t.whoLeft, onPitch, adding.playerId, (playerId) => setAdding({ ...adding, playerId }))}
        {adding.playerId && (
          <>
            <TextField
              label={t.atMinute}
              keyboardType="number-pad"
              value={adding.minute}
              onChangeText={(text) => setAdding({ ...adding, minute: text })}
            />
            {pickReplacement(t.whoOn, adding.playerId, adding.replacedBy, (replacedBy) => setAdding({ ...adding, replacedBy }))}
            <Button
              label={t.add}
              disabled={minute === undefined || adding.replacedBy === undefined}
              onPress={() => onAdd({ type: 'left', playerId: adding.playerId!, minute: minute!, replacedBy: adding.replacedBy ?? null })}
            />
          </>
        )}
        {cancel}
      </>
    );
  }

  const there = players.filter((p) => minutes[p.id]).map((p) => p.id);
  return (
    <>
      {pickPlayer(t.whoAbsent, there, adding.playerId, (playerId) => setAdding({ ...adding, playerId }))}
      {adding.playerId && (
        <>
          {pickReplacement(t.whoInstead, adding.playerId, adding.replacedBy, (replacedBy) => setAdding({ ...adding, replacedBy }))}
          <Button
            label={t.add}
            disabled={adding.replacedBy === undefined}
            onPress={() => onAdd({ type: 'absent', playerId: adding.playerId!, replacedBy: adding.replacedBy ?? null })}
          />
        </>
      )}
      {cancel}
    </>
  );
}
