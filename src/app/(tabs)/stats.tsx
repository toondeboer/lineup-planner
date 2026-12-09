import { localDate, seasonRecord } from '../../core';
import { useStrings } from '../../i18n';
import { useSeasonTotals } from '../../state/season';
import { useStore } from '../../state/store';
import { Button, Card, ConfirmButton, Grow, Heading, Muted, Row, Screen, Text, Title } from '../../ui/components';
import { StatsLegend, StatsTable } from '../../ui/StatsTable';

/** "7 Dec 2026" in the app's language. */
function dateLabel(date: string, locale: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The season: a sortable table per player, the team's results, the saved matches and a new season. */
export default function StatsScreen() {
  const s = useStrings();
  const t = s.stats;
  const squad = useStore((st) => st.squad);
  const played = useStore((st) => st.played);
  const seasonStart = useStore((st) => st.match.seasonStart ?? '');
  const deletePlayed = useStore((st) => st.deletePlayed);
  const setSeasonStart = useStore((st) => st.setSeasonStart);
  const totals = useSeasonTotals();

  const rows = squad.filter((p) => totals[p.id]).map((p) => ({ id: p.id, name: p.name, totals: totals[p.id] }));
  const counted = played.filter((m) => m.date >= seasonStart);
  const record = seasonRecord(played, seasonStart);

  return (
    <Screen>
      <Title>{s.screens.stats}</Title>
      <Muted>{seasonStart ? t.since(dateLabel(seasonStart, s.locale)) : t.all}</Muted>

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
          {[...counted].reverse().map((m) => (
            <Row key={m.id} justify="space-between" wrap={false}>
              <Grow>
                <Text>{dateLabel(m.date, s.locale)}</Text>
                <Muted>{t.matchLine(Object.keys(m.players).length, m.score ? `${m.score.for}–${m.score.against}` : undefined)}</Muted>
              </Grow>
              <ConfirmButton label={t.delete} confirmLabel={t.deleteConfirm} kind="secondary" onConfirm={() => deletePlayed(m.id)} />
            </Row>
          ))}
        </Card>
      )}

      {played.length > 0 && (
        <ConfirmButton
          label={t.newSeason}
          confirmLabel={t.newSeasonConfirm}
          kind="secondary"
          onConfirm={() => setSeasonStart(localDate())}
        />
      )}
      {seasonStart !== '' && <Button label={t.countAll} kind="secondary" onPress={() => setSeasonStart('')} />}
    </Screen>
  );
}
