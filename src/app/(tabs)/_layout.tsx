import { router, Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../design';
import { useStrings } from '../../i18n';
import { SettingsButton, TabIcon } from '../../ui/icons';
import { TeamButton } from '../../ui/TeamButton';

export default function TabsLayout() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const s = useStrings();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: t.color.text.link,
        tabBarInactiveTintColor: t.color.text.muted,
        tabBarStyle: {
          backgroundColor: t.color.bg.surface,
          borderTopColor: t.color.border.subtle,
          // a custom height replaces the default, so the home-indicator inset is added here
          height: t.component.tabBar.height + insets.bottom,
        },
        tabBarLabelStyle: t.typography[t.component.tabBar.text],
        headerStyle: { backgroundColor: t.color.bg.surface },
        headerTitleStyle: t.navigation.headerTitle,
        headerRight: () => <SettingsButton label={s.common.settings} onPress={() => router.push('/settings')} />,
        // the open team, to switch teams from any tab (each tab shows its own title on the page)
        headerTitle: () => <TeamButton />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: s.screens.squad, tabBarIcon: ({ color, size }) => <TabIcon name="squad" color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="match"
        options={{ title: s.screens.match, tabBarIcon: ({ color, size }) => <TabIcon name="match" color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="plan"
        options={{ title: s.screens.plan, tabBarIcon: ({ color, size }) => <TabIcon name="plan" color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="stats"
        options={{ title: s.screens.stats, tabBarIcon: ({ color, size }) => <TabIcon name="stats" color={color} size={size} /> }}
      />
    </Tabs>
  );
}
