import { localDate } from '../core';
import { useStrings } from '../i18n';
import { useSeasonTotals } from '../state/season';
import { useStore } from '../state/store';
import { Button, Card, ConfirmButton, Grow, Heading, Muted, Row, Screen, Text } from '../ui/components';

/** "7 Dec 2026" in the app's language. */
function dateLabel(date: string, locale: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Each player's minutes this season, the saved matches, and starting a new season. */
export default function SeasonScreen() {
  const s = useStrings();
  const t = s.season;
  const squad = useStore((st) => st.squad);
  const played = useStore((st) => st.played);
  const seasonStart = useStore((st) => st.match.seasonStart ?? '');
  const deletePlayed = useStore((st) => st.deletePlayed);
  const setSeasonStart = useStore((st) => st.setSeasonStart);
  const totals = useSeasonTotals();

  const rows = squad
    .filter((p) => totals[p.id])
    .map((p) => ({ player: p, total: totals[p.id], owed: Math.round(totals[p.id].owed) }))
    .sort((a, b) => b.owed - a.owed || a.player.name.localeCompare(b.player.name, s.locale));
  const counted = played.filter((m) => m.date >= seasonStart);

  return (
    <Screen>
      <Card>
        <Heading>{t.heading}</Heading>
        <Muted>{seasonStart ? t.since(dateLabel(seasonStart, s.locale)) : t.all}</Muted>
        {rows.length === 0 ? (
          <Muted>{t.none}</Muted>
        ) : (
          rows.map(({ player, total, owed }) => (
            <Row key={player.id} justify="space-between" wrap={false}>
              <Grow>
                <Text>{player.name}</Text>
                <Muted>{t.line(total.matches, Math.round(total.played), Math.round(total.bench), total.benchStarts)}</Muted>
              </Grow>
              <Text tabular>{t.owed(owed)}</Text>
            </Row>
          ))
        )}
        <Muted>{t.explain}</Muted>
      </Card>

      {counted.length > 0 && (
        <Card>
          <Heading>{t.matches}</Heading>
          {[...counted].reverse().map((m) => (
            <Row key={m.id} justify="space-between" wrap={false}>
              <Grow>
                <Text>{dateLabel(m.date, s.locale)}</Text>
                <Muted>{t.matchLine(Object.keys(m.players).length)}</Muted>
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
