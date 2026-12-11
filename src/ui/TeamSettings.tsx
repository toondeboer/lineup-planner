import { formationsFor, localDate, matchFormat, matchFormation, PERIOD_COUNTS, TEAM_SIZES, teamSize } from '../core';
import { formationName, useStrings } from '../i18n';
import { useCanManage } from '../state/season';
import { useStore } from '../state/store';
import { Button, Card, Chip, ConfirmButton, Heading, Muted, Row, Text } from './components';

/**
 * How the team plays, which rarely changes: match format, formation, substitutions and the season. Part of
 * the match, so in a shared team it applies to everyone.
 */
export function TeamSettings() {
  const s = useStrings();
  const t = s.match;
  const match = useStore((st) => st.match);
  const setFormation = useStore((st) => st.setFormation);
  const setTeamSize = useStore((st) => st.setTeamSize);
  const setFormat = useStore((st) => st.setFormat);
  const setStrictSwaps = useStore((st) => st.setStrictSwaps);
  const size = teamSize(matchFormation(match.formationId));
  const { periods, periodMinutes } = matchFormat(match);
  // steps of 5 minutes, landing on multiples of 5 (4 × 12 becomes 4 × 15 with "longer")
  const step = (by: 1 | -1) => setFormat(periods, by > 0 ? Math.floor(periodMinutes / 5) * 5 + 5 : Math.ceil(periodMinutes / 5) * 5 - 5);

  return (
    <>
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
          <Chip label="−" accessibilityLabel={t.shorter} onPress={() => step(-1)} />
          <Text tabular>{t.length(periods, periodMinutes)}</Text>
          <Chip label="+" accessibilityLabel={t.longer} onPress={() => step(1)} />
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
        <Heading>{t.substitutions}</Heading>
        <Muted>{t.swapsHint}</Muted>
        <Row>
          <Chip label={t.mayShift} selected={!match.strictSwaps} onPress={() => setStrictSwaps(false)} />
          <Chip label={t.likeForLike} selected={!!match.strictSwaps} onPress={() => setStrictSwaps(true)} />
        </Row>
      </Card>

      <SeasonCard />
    </>
  );
}

/** When the season started: matches before it don't count. Only admins change it in a shared team. */
function SeasonCard() {
  const s = useStrings();
  const t = s.stats;
  const seasonStart = useStore((st) => st.match.seasonStart ?? '');
  const setSeasonStart = useStore((st) => st.setSeasonStart);
  const hasPlayed = useStore((st) => st.played.length > 0);
  const canManage = useCanManage();
  return (
    <Card>
      <Heading>{s.settings.season}</Heading>
      <Muted>{seasonStart ? t.since(dateLabel(seasonStart, s.locale)) : t.all}</Muted>
      {!canManage ? (
        hasPlayed && <Muted>{t.seasonAdminOnly}</Muted>
      ) : (
        <>
          {hasPlayed && (
            <ConfirmButton label={t.newSeason} confirmLabel={t.newSeasonConfirm} kind="secondary" onConfirm={() => setSeasonStart(localDate())} />
          )}
          {seasonStart !== '' && <Button label={t.countAll} kind="secondary" onPress={() => setSeasonStart('')} />}
        </>
      )}
    </Card>
  );
}

/** "7 Dec 2026" in the app's language. */
export function dateLabel(date: string, locale: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}
