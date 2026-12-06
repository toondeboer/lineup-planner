import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';
import type Svg from 'react-native-svg';

const FILE_NAME = 'lineup.png';
/** Width of the image made on the web, in pixels; the height follows the drawing. */
const WEB_IMAGE_WIDTH = 1080;

/**
 * Renders the mounted pitch to a PNG and returns it as base64. `aspect` is the drawing's height divided
 * by its width.
 *
 * On iOS and Android the image is made at the pitch's size on screen, in device pixels (sharp on any
 * phone). Asking react-native-svg for another size there draws the pitch at its screen size into the
 * corner of a larger, empty image, so no size is passed. The web draws to the size asked for.
 */
export function captureImage(svg: Svg, aspect: number, failed: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(failed)), 10000);
    const done = (base64: string | undefined) => {
      clearTimeout(timer);
      if (base64) resolve(base64);
      else reject(new Error(failed));
    };
    const svgView = svg as unknown as { toDataURL: (cb: (b64?: string) => void, o?: object) => void };
    if (Platform.OS === 'web') {
      svgView.toDataURL(done, { width: WEB_IMAGE_WIDTH, height: Math.round(WEB_IMAGE_WIDTH * aspect) });
    } else {
      svgView.toDataURL(done);
    }
  });
}

function webFile(base64: string): File {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new File([bytes], FILE_NAME, { type: 'image/png' });
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** What sharing did, so the UI can tell the user. */
export type ShareResult =
  /** The share sheet got the image and the text. */
  | 'shared'
  /** The share sheet got the image only; the text is on the clipboard (Android). */
  | 'shared-text-copied'
  /** The browser can't share files: the image was downloaded. */
  | 'downloaded';

/** Shares the lineup image and the message together, with one share sheet. */
export async function shareImage(base64: string, text: string, dialogTitle: string): Promise<ShareResult> {
  if (Platform.OS === 'web') {
    const file = webFile(base64);
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    // Where the browser can share files (most phones), send the image and the text together.
    if (nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file], text });
      return 'shared';
    }
    download(file);
    return 'downloaded';
  }
  const { File: NativeFile, Paths } = await import('expo-file-system');
  const file = new NativeFile(Paths.cache, FILE_NAME);
  // async since SDK 58: wait, or the share sheet could get a half-written image
  await file.write(base64, { encoding: 'base64' });
  if (Platform.OS === 'ios') {
    // iOS's share sheet takes a file and a text in one go: WhatsApp, Messages and Mail get both.
    await Share.share({ url: file.uri, message: text });
    return 'shared';
  }
  // Android's share intent from React Native carries text only, and expo-sharing a file only: share
  // the image and put the text on the clipboard to paste with it.
  await Clipboard.setStringAsync(text);
  const Sharing = await import('expo-sharing');
  await Sharing.shareAsync(file.uri, { mimeType: 'image/png', dialogTitle });
  return 'shared-text-copied';
}

export async function shareText(text: string): Promise<'shared' | 'copied'> {
  if (Platform.OS === 'web') {
    if (typeof navigator.share === 'function') {
      await navigator.share({ text });
      return 'shared';
    }
    await Clipboard.setStringAsync(text);
    return 'copied';
  }
  await Share.share({ message: text });
  return 'shared';
}

export async function copyText(text: string): Promise<void> {
  await Clipboard.setStringAsync(text);
}

/** WhatsApp link that opens a chat picker with the text filled in (works on web and phones). */
export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
