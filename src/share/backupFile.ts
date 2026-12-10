import { Platform } from 'react-native';

const MIME = 'application/json';

/**
 * Hands a backup to the coach: on a phone through the share sheet (save to Files, send to themselves,
 * AirDrop), in a browser as a download.
 */
export async function saveBackupFile(json: string, fileName: string, dialogTitle: string): Promise<void> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: MIME }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const { File, Paths } = await import('expo-file-system');
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  await file.write(json);
  const Sharing = await import('expo-sharing');
  await Sharing.shareAsync(file.uri, { mimeType: MIME, UTI: 'public.json', dialogTitle });
}

/** Lets the coach pick a backup file and returns its text, or null when they cancel. */
export async function pickBackupFile(): Promise<string | null> {
  if (Platform.OS === 'web') return pickWebFile();
  const { File } = await import('expo-file-system');
  // any type: a .json file that went through a chat app or e-mail often lost its type on the way
  const picked = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (picked.canceled) return null;
  return picked.result.text();
}

function pickWebFile(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = `${MIME},.json`;
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      file.text().then(resolve, reject);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
