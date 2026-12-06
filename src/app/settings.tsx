import { router } from 'expo-router';
import { deviceLanguage, LANGUAGES, STRINGS, useStrings } from '../i18n';
import { useSettings } from '../state/settings';
import { Button, Card, Chip, Heading, Muted, Row, Screen } from '../ui/components';

export default function SettingsScreen() {
  const s = useStrings();
  const language = useSettings((st) => st.language);
  const setLanguage = useSettings((st) => st.setLanguage);
  return (
    <Screen>
      <Card>
        <Heading>{s.settings.language}</Heading>
        <Row>
          <Chip
            label={s.settings.phoneSetting(STRINGS[deviceLanguage()].name)}
            selected={language === 'system'}
            onPress={() => setLanguage('system')}
          />
          {/* each language in its own name, so it can be found whatever the app shows now */}
          {LANGUAGES.map((code) => (
            <Chip key={code} label={STRINGS[code].name} selected={language === code} onPress={() => setLanguage(code)} />
          ))}
        </Row>
        <Muted>{s.settings.languageHint}</Muted>
      </Card>
      <Button label={s.common.privacyLink} kind="secondary" onPress={() => router.push('/privacy')} />
    </Screen>
  );
}
