import { Pressable, type ColorValue } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { makeStyles, useTheme } from '../design';

export type TabIconName = 'squad' | 'match' | 'plan' | 'stats';

/** Line icons for the tab bar, drawn on a 24 × 24 grid. The colour comes from the tab bar's tint. */
export function TabIcon({ name, color, size }: { name: TabIconName; color: ColorValue; size: number }) {
  const stroke = { stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {name === 'squad' && (
        <>
          <Circle cx={9} cy={8} r={3.2} {...stroke} />
          <Path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6" {...stroke} />
          <Circle cx={17} cy={9} r={2.4} {...stroke} />
          <Path d="M16 14.6c2.3.1 3.9 1.5 4.5 4.4" {...stroke} />
        </>
      )}
      {name === 'match' && (
        <>
          <Rect x={4} y={5} width={16} height={15} rx={2.5} {...stroke} />
          <Path d="M4 9.5h16M8.5 3v4M15.5 3v4" {...stroke} />
        </>
      )}
      {name === 'stats' && <Path d="M4 20h16M7 16.5V11M12 16.5V6M17 16.5v-8" {...stroke} />}
      {name === 'plan' && (
        <>
          <Rect x={4.5} y={3} width={15} height={18} rx={2} {...stroke} />
          <Path d="M4.5 12h15" {...stroke} />
          <Circle cx={12} cy={12} r={2.6} {...stroke} />
        </>
      )}
    </Svg>
  );
}

export type SubstitutionIconName = 'on' | 'off' | 'shift';

/**
 * Arrows for a substitution: up for the player coming on, down for the player going off, both ways for
 * a teammate changing position. The text next to it always says the same, so colour is never the only cue.
 */
export function SubstitutionIcon({ name, color, size = 18 }: { name: SubstitutionIconName; color: ColorValue; size?: number }) {
  const stroke = { stroke: color, strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {name === 'on' && <Path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" {...stroke} />}
      {name === 'off' && <Path d="M12 5v14M5.5 12.5 12 19l6.5-6.5" {...stroke} />}
      {name === 'shift' && <Path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" {...stroke} />}
    </Svg>
  );
}

/** A gear, for the settings button in the header. */
function SettingsIcon({ color, size = 24 }: { color: ColorValue; size?: number }) {
  const stroke = { stroke: color, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Circle cx={12} cy={12} r={3} {...stroke} />
      <Path
        d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"
        {...stroke}
      />
    </Svg>
  );
}

/** The gear in the tab headers that opens the settings. */
export function SettingsButton({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={12} onPress={onPress} style={styles.settings}>
      <SettingsIcon color={t.color.text.link} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  settings: { paddingHorizontal: t.space.lg },
}));
