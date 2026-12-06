import { useSettings } from '../state/settings';
import { en, type Strings } from './en';
import { deviceLanguage, type Language } from './languages';
import { nl } from './nl';

export type { Strings } from './en';
export { LANGUAGES, deviceLanguage, type Language } from './languages';

export const STRINGS: Record<Language, Strings> = { en, nl };

function resolve(setting: ReturnType<typeof useSettings.getState>['language']): Language {
  return setting === 'system' ? deviceLanguage() : setting;
}

/** The language the app shows: the chosen one, or the phone's. */
export function useLanguage(): Language {
  return resolve(useSettings((s) => s.language));
}

/** The texts in the app's language; screens rerender when the language changes. */
export function useStrings(): Strings {
  return STRINGS[useLanguage()];
}

/** The texts in the app's language, for code outside components (e.g. error messages). */
export function getStrings(): Strings {
  return STRINGS[resolve(useSettings.getState().language)];
}

/** The formation's name in the app's language. */
export function formationName(s: Strings, formation: { id: string; name: string }): string {
  return s.formations[formation.id] ?? formation.name;
}
