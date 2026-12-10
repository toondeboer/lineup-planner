import { Fragment } from 'react';
import { addDays, localDate, MAX_GOALS, type Goal, type PlayedMatch, type Player } from '../core';
import { useStrings } from '../i18n';
import { Card, Chip, Grow, Heading, Muted, Row, Text } from './components';

/*
 * The parts of a played match the coach fills in, shared by "After the match" and editing a saved match:
 * the day, the score, and who scored and assisted.
 */

/** "Sun 7 Dec" in the app's language. */
export function dayLabel(date: string, locale: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "3 Dec, 14:05" in the app's language: when a coach changed something. */
export function whenLabel(iso: string, locale: string): string {
  return new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** "Sun 7 Dec · 2–1 · Goals: Jan, Piet": enough to tell versions of a match apart. */
export function matchSummary(match: PlayedMatch, nameOf: (id: string) => string, locale: string, goalsSummary: (scorers: string) => string): string {
  const parts = [dayLabel(match.date, locale)];
  if (match.score) parts.push(`${match.score.for}–${match.score.against}`);
  const scorers = (match.goals ?? []).filter((g) => g.scorerId).map((g) => nameOf(g.scorerId!));
  if (scorers.length > 0) parts.push(goalsSummary(scorers.join(', ')));
  return parts.join(' · ');
}

/** A goal while the coach fills it in: undefined = not answered yet. */
export interface DraftGoal {
  /** A player, 'own' for an own goal by the opponent, or null for don't know. */
  scorer?: string | 'own' | null;
  assist?: string | null;
}

/** The goals as saved. Questions left open are saved as unknown. */
export function toGoals(drafts: DraftGoal[]): Goal[] {
  return drafts.map((g) =>
    g.scorer === 'own' ? { scorerId: null, assistId: null, ownGoal: true } : { scorerId: g.scorer ?? null, assistId: g.assist ?? null },
  );
}

/**
 * Saved goals to fill in again. A goal without a known scorer asks for its scorer again, so goals left
 * open after the match can be filled in later; a known scorer keeps their assist (or "no assist").
 */
export function draftGoals(goals: Goal[] | undefined, count: number): DraftGoal[] {
  const drafts = (goals ?? []).map((g): DraftGoal => (g.ownGoal ? { scorer: 'own' } : g.scorerId ? { scorer: g.scorerId, assist: g.assistId } : {}));
  return resizeGoals(drafts, count);
}

/** As many goals as we scored: new ones unanswered, extra ones dropped from the end. */
export const resizeGoals = (goals: DraftGoal[], count: number): DraftGoal[] => Array.from({ length: count }, (_, i) => goals[i] ?? {});

/** The day a match was played, a day earlier or later per tap (never after today). */
export function DateRow({ date, onChange }: { date: string; onChange: (date: string) => void }) {
  const s = useStrings();
  const t = s.played;
  const today = localDate();
  return (
    <Row justify="space-between" wrap={false}>
      <Chip label="‹" onPress={() => onChange(addDays(date, -1))} accessibilityLabel={t.earlier} />
      <Text>
        {t.date} {dayLabel(date, s.locale)}
      </Text>
      <Chip label="›" onPress={() => date < today && onChange(addDays(date, 1))} accessibilityLabel={t.later} />
    </Row>
  );
}

type Score = { for: number; against: number };

/** The final score with − and +. Not entered until the coach taps one (shown as –). */
export function ScoreInput({ score, onChange }: { score: Score | null; onChange: (score: Score) => void }) {
  const t = useStrings().played;
  const change = (side: keyof Score, by: number) => {
    const next = { for: score?.for ?? 0, against: score?.against ?? 0 };
    next[side] = Math.max(0, Math.min(MAX_GOALS, next[side] + by));
    onChange(next);
  };
  const stepper = (side: keyof Score, label: string) => (
    <Row gap="sm" wrap={false}>
      <Text>{label}</Text>
      <Chip label="−" onPress={() => change(side, -1)} accessibilityLabel={t.less(label)} />
      <Text variant="title" tabular>
        {score ? String(score[side]) : '–'}
      </Text>
      <Chip label="+" onPress={() => change(side, 1)} accessibilityLabel={t.more(label)} />
    </Row>
  );
  return (
    <>
      <Text variant="heading">{t.score}</Text>
      <Row justify="space-between">
        {stepper('for', t.us)}
        {stepper('against', t.them)}
      </Row>
      {!score && <Muted>{t.notEntered}</Muted>}
    </>
  );
}

/**
 * Who scored and who assisted, one question at a time: the first unanswered goal asks for its scorer,
 * then its assist, then moves on to the next goal. Answered goals show as a line that can be changed.
 */
export function GoalsCard({
  goals,
  setGoals,
  players,
  nameOf,
}: {
  goals: DraftGoal[];
  setGoals: (goals: DraftGoal[]) => void;
  players: Player[];
  nameOf: (id: string) => string;
}) {
  const t = useStrings().played;
  const done = (g: DraftGoal) => g.scorer !== undefined && (g.scorer === 'own' || g.assist !== undefined);
  const open = goals.findIndex((g) => !done(g));
  const update = (i: number, goal: DraftGoal) => setGoals(goals.map((g, j) => (j === i ? goal : g)));
  const scorerName = (g: DraftGoal) => (g.scorer === 'own' ? t.ownGoal : g.scorer ? nameOf(g.scorer) : t.unknown);

  return (
    <Card>
      <Heading>{t.goalsHeading}</Heading>
      {goals.map((g, i) => {
        if (i !== open) {
          if (!done(g)) return null;
          return (
            <Row key={i} justify="space-between" wrap={false}>
              <Grow>
                <Text>{t.goalLine(i + 1, scorerName(g), g.assist ? nameOf(g.assist) : null)}</Text>
              </Grow>
              <Chip label={t.change} onPress={() => update(i, {})} />
            </Row>
          );
        }
        if (g.scorer === undefined) {
          return (
            <Fragment key={i}>
              <Text>{t.whoScored(i + 1)}</Text>
              <Row>
                {players.map((p) => (
                  <Chip key={p.id} label={p.name} onPress={() => update(i, { scorer: p.id })} />
                ))}
                <Chip label={t.ownGoal} onPress={() => update(i, { scorer: 'own' })} />
                <Chip label={t.unknown} onPress={() => update(i, { scorer: null })} />
              </Row>
            </Fragment>
          );
        }
        return (
          <Fragment key={i}>
            <Text>{t.whoAssisted(i + 1, scorerName(g))}</Text>
            <Row>
              {players
                .filter((p) => p.id !== g.scorer)
                .map((p) => (
                  <Chip key={p.id} label={p.name} onPress={() => update(i, { ...g, assist: p.id })} />
                ))}
              <Chip label={t.noAssist} onPress={() => update(i, { ...g, assist: null })} />
            </Row>
          </Fragment>
        );
      })}
    </Card>
  );
}

