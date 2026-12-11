import { router } from 'expo-router';
import { useState } from 'react';
import { backupFileName, backupJson, MAX_BACKUP_PLAYERS, readBackup } from '../core';
import { deviceLanguage, LANGUAGES, STRINGS, useStrings } from '../i18n';
import { useSettings } from '../state/settings';
import { useStore } from '../state/store';
import { pickBackupFile, saveBackupFile } from '../share/backupFile';
import { Button, Card, Chip, Heading, Muted, Notice, Row, Screen } from '../ui/components';
import { TeamSettings } from '../ui/TeamSettings';

export default function SettingsScreen() {
  const s = useStrings();
  const language = useSettings((st) => st.language);
  const setLanguage = useSettings((st) => st.setLanguage);
  const teamName = useStore((st) => st.team?.name);
  return (
    <Screen>
      <Heading>{s.settings.team}</Heading>
      <Muted>{teamName ? s.settings.teamShared(teamName) : s.settings.teamHint}</Muted>
      <TeamSettings />

      <Heading>{s.settings.phone}</Heading>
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
      <BackupCard />
      <Button label={s.common.privacyLink} kind="secondary" onPress={() => router.push('/privacy')} />
    </Screen>
  );
}

type Message = { text: string; tone: 'success' | 'danger' | 'neutral' };

function BackupCard() {
  const s = useStrings().backup;
  const squadSize = useStore((st) => st.squad.length);
  const restoreBackup = useStore((st) => st.restoreBackup);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const save = async () => {
    setMessage(null);
    if (squadSize === 0) return setMessage({ text: s.noPlayers, tone: 'neutral' });
    setBusy(true);
    try {
      await saveBackupFile(backupJson(useStore.getState().squad), backupFileName(), s.dialogTitle);
    } catch {
      setMessage({ text: s.saveFailed, tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setMessage(null);
    // not busy while the picker is open: a browser may not say when it was closed without a file
    try {
      const text = await pickBackupFile();
      if (text === null) return;
      const read = readBackup(text);
      if (!read.ok) {
        const errors = { 'not-backup': s.notBackup, newer: s.newer, empty: s.empty, 'too-many': s.tooMany(MAX_BACKUP_PLAYERS) };
        return setMessage({ text: errors[read.error], tone: 'danger' });
      }
      const { added, updated } = restoreBackup(read.players);
      const result = added + updated > 0 ? s.restored(added, updated) : s.unchanged;
      setMessage({ text: read.skipped > 0 ? `${result} ${s.skipped(read.skipped)}` : result, tone: 'success' });
    } catch {
      setMessage({ text: s.failed, tone: 'danger' });
    }
  };

  return (
    <Card>
      <Heading>{s.heading}</Heading>
      <Muted>{s.intro}</Muted>
      <Button label={s.save} onPress={() => void save()} disabled={busy} />
      <Button label={s.restore} kind="secondary" onPress={() => void restore()} />
      <Muted>{s.restoreHint}</Muted>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </Card>
  );
}
