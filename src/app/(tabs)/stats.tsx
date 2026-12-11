import { router } from 'expo-router';
import { useState } from 'react';
import { seasonRecord, type DeletedPlayed } from '../../core';
import { useStrings } from '../../i18n';
import { useSeasonTotals } from '../../state/season';
import { useStore } from '../../state/store';
import { errorMessage, loadDeleted } from '../../sync/teams';
import { Button, Card, Chip, ConfirmButton, Grow, Heading, Muted, Notice, Row, Screen, Text, Title } from '../../ui/components';
import { matchSummary, whenLabel } from '../../ui/MatchForm';
import { StatsLegend, StatsTable } from '../../ui/StatsTable';
import { dateLabel } from '../../ui/TeamSettings';

/** The season: a sortable table per player, the team's results, the saved matches and a new season. */
export default function StatsScreen() {
  const s = useStrings();
  const t = s.stats;
  const squad = useStore((st) => st.squad);
  const played = useStore((st) => st.played);
  const seasonStart = useStore((st) => st.match.seasonStart ?? '');
  const totals = useSeasonTotals();
  const inTeam = useStore((st) => st.team !== null);

  const rows = squad.filter((p) => totals[p.id]).map((p) => ({ id: p.id, name: p.name, totals: totals[p.id] }));
  const counted = played.filter((m) => m.date >= seasonStart);
  const record = seasonRecord(played, seasonStart);

  return (
    <Screen>
      <Title>{s.screens.stats}</Title>
      <Muted>{`${seasonStart ? t.since(dateLabel(seasonStart, s.locale)) : t.all} ${t.seasonInSettings}`}</Muted>

      {record.played > 0 && (
        <Card>
          <Heading>{t.record}</Heading>
          <Text>{t.recordLine(record.played, record.won, record.drawn, record.lost)}</Text>
          <Muted>{t.goalsLine(record.goalsFor, record.goalsAgainst)}</Muted>
        </Card>
      )}

      <Card>
        <Heading>{t.heading}</Heading>
        {rows.length === 0 ? (
          <Muted>{t.none}</Muted>
        ) : (
          <>
            <StatsTable rows={rows} />
            <StatsLegend />
            <Muted>{t.explain}</Muted>
          </>
        )}
      </Card>

      {counted.length > 0 && (
        <Card>
          <Heading>{t.matches}</Heading>
          {[...counted].reverse().map((m) => {
            // goals we scored that nobody has filled in yet: a nudge to complete them
            const unknown = (m.score?.for ?? 0) - (m.goals ?? []).filter((g) => g.scorerId || g.ownGoal).length;
            return (
              <Row key={m.id} justify="space-between" wrap={false}>
                <Grow>
                  <Text>{dateLabel(m.date, s.locale)}</Text>
                  <Muted>{t.matchLine(Object.keys(m.players).length, m.score ? `${m.score.for}–${m.score.against}` : undefined)}</Muted>
                  {unknown > 0 && (
                    <Text variant="caption" tone="warning">
                      {t.unknownScorers(unknown)}
                    </Text>
                  )}
                </Grow>
                <Chip label={t.edit} onPress={() => router.push(`/edit-match/${m.id}`)} />
              </Row>
            );
          })}
        </Card>
      )}

      {inTeam && <RecentlyDeleted />}

    </Screen>
  );
}

/** Matches deleted in the last 60 days (kept by the server); anyone in the team can restore them. */
function RecentlyDeleted() {
  const s = useStrings();
  const t = s.stats;
  const squad = useStore((st) => st.squad);
  const updatePlayed = useStore((st) => st.updatePlayed);
  const [deleted, setDeleted] = useState<DeletedPlayed[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const nameOf = (id: string) => squad.find((p) => p.id === id)?.name ?? t.removedPlayer;

  const show = async () => {
    setLoading(true);
    setError('');
    try {
      setDeleted(await loadDeleted());
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <Heading>{t.deletedHeading}</Heading>
      {deleted === null ? (
        <Button label={loading ? t.loading : t.showDeleted} kind="secondary" disabled={loading} onPress={() => void show()} />
      ) : deleted.length === 0 ? (
        <Muted>{t.noDeleted}</Muted>
      ) : (
        deleted.map((d) => (
          <Row key={d.match.id} justify="space-between" wrap={false}>
            <Grow>
              <Text>{matchSummary(d.match, nameOf, s.locale, t.goalsSummary)}</Text>
              <Muted>{t.deletedLine(d.deletedBy, whenLabel(d.deletedAt, s.locale))}</Muted>
            </Grow>
            <ConfirmButton
              label={t.restore}
              confirmLabel={t.restoreConfirm}
              kind="secondary"
              onConfirm={() => {
                // saved again like any change; the server takes it off this list
                updatePlayed(d.match);
                setDeleted(deleted.filter((x) => x.match.id !== d.match.id));
              }}
            />
          </Row>
        ))
      )}
      {error ? <Notice error>{error}</Notice> : null}
    </Card>
  );
}
