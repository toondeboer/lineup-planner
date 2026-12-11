import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { DesignProvider, useAppFonts, useTheme } from '../design';
import { useStrings } from '../i18n';
import { useSettingsLoaded } from '../state/settings';
import { useStore } from '../state/store';
import { useSync } from '../sync/useSync';

// keep the splash screen up until the fonts are ready, so text never jumps from one font to another
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  useSync();
  useAdoptMatchGuests();
  const [fontsLoaded, fontError] = useAppFonts();
  // the saved language too, so the first screen doesn't switch language right after it shows
  const settingsLoaded = useSettingsLoaded();
  const ready = (fontsLoaded || fontError !== null) && settingsLoaded;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  return (
    <DesignProvider customFont={fontsLoaded}>
      <AppStack />
    </DesignProvider>
  );
}

/**
 * Older versions of the app (still used by other coaches of a shared team) could add guests to the
 * match only. Those become saved guests, so they can be picked again next week.
 */
function useAdoptMatchGuests() {
  const legacyGuests = useStore((s) => (s.match.guests ?? []).length);
  const adopt = useStore((s) => s.adoptMatchGuests);
  useEffect(() => {
    if (legacyGuests > 0) adopt();
  }, [legacyGuests, adopt]);
}

function AppStack() {
  const t = useTheme();
  const s = useStrings().screens;
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: t.color.bg.canvas },
          headerStyle: { backgroundColor: t.color.bg.surface },
          headerTintColor: t.color.text.link,
          headerTitleStyle: t.navigation.headerTitle,
          headerBackTitleStyle: t.navigation.headerBackTitle,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="share" options={{ presentation: 'modal', title: s.share }} />
        <Stack.Screen name="player/[id]" options={{ presentation: 'modal', title: s.player }} />
        <Stack.Screen name="team" options={{ presentation: 'modal', title: s.team }} />
        <Stack.Screen name="join/[code]" options={{ title: s.join }} />
        <Stack.Screen name="privacy" options={{ presentation: 'modal', title: s.privacy }} />
        <Stack.Screen name="settings" options={{ presentation: 'modal', title: s.settings }} />
        <Stack.Screen name="played" options={{ presentation: 'modal', title: s.played }} />
        <Stack.Screen name="edit-match/[id]" options={{ presentation: 'modal', title: s.editMatch }} />
        <Stack.Screen name="limit/[id]" options={{ presentation: 'modal', title: s.limit }} />
        <Stack.Screen name="teams" options={{ presentation: 'modal', title: s.teams }} />
      </Stack>
    </>
  );
}
