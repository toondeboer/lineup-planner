import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { formatStat, sortStats, STAT_KEYS, statValue, type SeasonTotals, type StatKey, type StatSort } from '../core';
import { makeStyles } from '../design';
import { useStrings } from '../i18n';
import { Text } from './components';

export interface StatsRow {
  id: string;
  name: string;
  totals: SeasonTotals;
}

/**
 * The season per player: names stay in place on the left while the numbers scroll sideways. Tap a
 * column header to sort by it (highest first), tap again to turn the order around.
 */
export function StatsTable({ rows }: { rows: StatsRow[] }) {
  const s = useStrings();
  const t = s.stats;
  const styles = useStyles();
  const [sort, setSort] = useState<StatSort>({ key: 'owed', descending: true });
  const sorted = sortStats(rows, sort, s.locale);

  const header = (key: StatKey | 'name', label: string, title: string, wide?: boolean) => {
    const active = sort.key === key;
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={t.sortBy(title)}
        accessibilityState={{ selected: active }}
        onPress={() =>
          // numbers start highest first, names A to Z
          setSort(active ? { key, descending: !sort.descending } : { key, descending: key !== 'name' })
        }
        style={[styles.cell, styles.headerCell, wide ? styles.nameCell : styles.numberCell]}
      >
        <Text variant="caption" tone={active ? 'link' : 'muted'} numberOfLines={1} style={wide ? undefined : styles.right}>
          {label}
          {active ? (sort.descending ? ' ▼' : ' ▲') : ''}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.table}>
      <View>
        {header('name', t.player, t.player, true)}
        {sorted.map((row, i) => (
          <View key={row.id} style={[styles.cell, styles.nameCell, i % 2 === 1 && styles.stripe]}>
            <Text numberOfLines={1}>{row.name}</Text>
          </View>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View>
          <View style={styles.row}>{STAT_KEYS.map((key) => header(key, t.columns[key][0], t.columns[key][1]))}</View>
          {sorted.map((row, i) => (
            <View key={row.id} style={[styles.row, i % 2 === 1 && styles.stripe]}>
              {STAT_KEYS.map((key) => (
                <View key={key} style={[styles.cell, styles.numberCell]}>
                  <Text tabular style={styles.right}>
                    {formatStat(key, statValue(key, row.totals))}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

/** What the column abbreviations mean. */
export function StatsLegend() {
  const t = useStrings().stats;
  return (
    <Text variant="caption" tone="muted">
      {STAT_KEYS.map((key) => `${t.columns[key][0]}: ${t.columns[key][1]}`).join(' · ')}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  table: { flexDirection: 'row' },
  row: { flexDirection: 'row' },
  cell: { height: 40, justifyContent: 'center', paddingHorizontal: t.space.sm },
  headerCell: { borderBottomWidth: 1, borderBottomColor: t.color.border.subtle },
  nameCell: { width: 110 },
  numberCell: { width: 58 },
  right: { textAlign: 'right' },
  stripe: { backgroundColor: t.color.bg.canvas },
}));
