import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useTheme } from '../design';
import { useStrings } from '../i18n';
import { teamName, useStore } from '../state/store';

/** The open team's name in the header; opens the Teams screen to switch, add or rename teams. */
export function TeamButton() {
  const t = useTheme();
  const s = useStrings();
  const name = useStore((st) => teamName({ label: st.teamLabel, team: st.team }, s.teams.defaultName));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={s.teams.switchLabel(name)} hitSlop={8} onPress={() => router.push('/teams')}>
      <Text numberOfLines={1} style={[t.navigation.headerTitle, { color: t.color.text.link }]}>
        {`${name} ▾`}
      </Text>
    </Pressable>
  );
}
