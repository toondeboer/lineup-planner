import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Language } from '../i18n/languages';

/** 'system' follows the phone's language. */
export type LanguageSetting = 'system' | Language;

interface Settings {
  language: LanguageSetting;
  setLanguage: (language: LanguageSetting) => void;
}

/**
 * This device's preferences. Kept apart from the squad store: they are never shared with a team,
 * and the squad store's save format stays as it is.
 */
export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      language: 'system',
      setLanguage: (language) => set({ language }),
    }),
    {
      name: 'lineup-planner-settings',
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      partialize: ({ language }) => ({ language }),
    },
  ),
);

/** True once the saved settings are loaded, so the first screen is already in the chosen language. */
export function useSettingsLoaded(): boolean {
  return useSyncExternalStore(useSettings.persist.onFinishHydration, useSettings.persist.hasHydrated);
}
