import { getLocales } from 'expo-localization';

export const LANGUAGES = ['en', 'nl'] as const;
export type Language = (typeof LANGUAGES)[number];

const isLanguage = (code: string | null): code is Language => LANGUAGES.includes(code as Language);

/** The first of the phone's preferred languages that the app speaks; English otherwise. */
export function deviceLanguage(): Language {
  try {
    for (const locale of getLocales()) if (isLanguage(locale.languageCode)) return locale.languageCode;
  } catch {
    // no locale information (e.g. a development build without the native module): fall back to English
  }
  return 'en';
}
