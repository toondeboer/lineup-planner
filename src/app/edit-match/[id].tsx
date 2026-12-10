import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { withPlayed, type PlayedMatch, type PlayedVersion, type Player } from '../../core';
import { useStrings } from '../../i18n';
import { useCanManage } from '../../state/season';
import { useStore } from '../../state/store';
import { errorMessage, loadVersions } from '../../sync/teams';
import { Button, Card, Chip, ConfirmButton, Grow, Heading, Muted, Notice, Row, Screen, Text } from '../../ui/components';
import {
  DateRow,
  draftGoals,
  GoalsCard,
  matchSummary,
  resizeGoals,
  ScoreInput,
  toGoals,
  whenLabel,
  type DraftGoal,
} from '../../ui/MatchForm';

/**
 * Edits a saved match: the day, the score, who scored and assisted (goals left open after the match ask
 * again), and anyone's minutes. Also deletes it.
 */
export default function EditMatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useStrings();
  const saved = useStore((st) => st.played.find((m) => m.id === id));
  if (!saved) {
    return (
      <Screen>
        <Card>
          <Muted>{s.stats.notFound}</Muted>
        </Card>
      </Screen>
    );
  }
  // a new form when another match is opened
  return <EditMatch key={saved.id} saved={saved} />;
}

function EditMatch({ saved }: { saved: PlayedMatch }) {
  const s = useStrings();
  const t = s.stats;
  const squad = useStore((st) => st.squad);
  const updatePlayed = useStore((st) => st.updatePlayed);
  const deletePlayed = useStore((st) => st.deletePlayed);
  const inTeam = useStore((st) => st.team !== null);
  const canManage = useCanManage();
  const [date, setDate] = useState(saved.date);
  const [score, setScore] = useState(saved.score ?? null);
  const [goals, setGoals] = useState<DraftGoal[]>(() => draftGoals(saved.goals, saved.score?.for ?? 0));
  const [minutes, setMinutes] = useState(saved.players);

  // everyone who was there, by name; a player removed from the squad since keeps their minutes
  const there: Player[] = Object.keys(minutes)
    .map((id) => squad.find((p) => p.id === id) ?? { id, name: t.removedPlayer, ratings: {} })
    .sort((a, b) => a.name.localeCompare(b.name, s.locale));
  const nameOf = (id: string) => there.find((p) => p.id === id)?.name ?? id;
  const scorers = there.filter((p) => minutes[p.id].played > 0);

  const save = () => {
    updatePlayed({ ...saved, date, players: minutes, ...(score ? { score, goals: toGoals(goals) } : {}) });
    router.back();
  };

  return (
    <Screen>
      <Card>
        <Heading>{s.played.heading}</Heading>
        <DateRow date={date} onChange={setDate} />
        <ScoreInput
          score={score}
          onChange={(next) => {
            setScore(next);
            setGoals((g) => resizeGoals(g, next.for));
          }}
        />
      </Card>

      {goals.length > 0 && <GoalsCard goals={goals} setGoals={setGoals} players={scorers} nameOf={nameOf} />}

      <Card>
        <Heading>{s.played.minutesHeading}</Heading>
        <Muted>{t.minutesHint}</Muted>
        {there.map((p) => {
          const m = minutes[p.id];
          const adjust = (by: number) => setMinutes({ ...minutes, [p.id]: withPlayed(m, m.played + by) });
          return (
            <Row key={p.id} justify="space-between" wrap={false}>
              <Grow>
                <Text>{p.name}</Text>
              </Grow>
              <Chip label="−" onPress={() => adjust(-5)} accessibilityLabel={s.played.fewer(p.name)} />
              <Text tabular>{s.played.played(m.played)}</Text>
              <Chip label="+" onPress={() => adjust(5)} accessibilityLabel={s.played.extra(p.name)} />
            </Row>
          );
        })}
      </Card>

      <Button label={t.saveChanges} onPress={save} />
      {inTeam && <History saved={saved} nameOf={nameOf} />}
      {canManage ? (
        <ConfirmButton
          label={t.delete}
          confirmLabel={t.deleteConfirm}
          onConfirm={() => {
            deletePlayed(saved.id);
            router.back();
          }}
        />
      ) : (
        <Muted>{t.deleteAdminOnly}</Muted>
      )}
    </Screen>
  );
}

/** Who changed the match last, and its earlier versions (kept by the server) to restore. */
function History({ saved, nameOf }: { saved: PlayedMatch; nameOf: (id: string) => string }) {
  const s = useStrings();
  const t = s.stats;
  const updatePlayed = useStore((st) => st.updatePlayed);
  const [versions, setVersions] = useState<PlayedVersion[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const show = async () => {
    setLoading(true);
    setError('');
    try {
      setVersions(await loadVersions(saved.id));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <Heading>{t.versionsHeading}</Heading>
      {saved.changedBy && saved.changedAt && <Muted>{t.lastChanged(saved.changedBy, whenLabel(saved.changedAt, s.locale))}</Muted>}
      {versions === null ? (
        <Button label={loading ? t.loading : t.showVersions} kind="secondary" disabled={loading} onPress={() => void show()} />
      ) : versions.length === 0 ? (
        <Muted>{t.noVersions}</Muted>
      ) : (
        versions.map((v) => (
          <Row key={v.replacedAt} justify="space-between" wrap={false}>
            <Grow>
              <Text>{matchSummary(v.match, nameOf, s.locale, t.goalsSummary)}</Text>
              {v.match.changedBy && v.match.changedAt && <Muted>{t.versionLine(v.match.changedBy, whenLabel(v.match.changedAt, s.locale))}</Muted>}
            </Grow>
            <ConfirmButton
              label={t.restore}
              confirmLabel={t.restoreConfirm}
              kind="secondary"
              onConfirm={() => {
                // restoring saves that version again; the current one becomes an earlier version
                updatePlayed({ ...v.match, id: saved.id });
                router.back();
              }}
            />
          </Row>
        ))
      )}
      {error ? <Notice error>{error}</Notice> : null}
    </Card>
  );
}
