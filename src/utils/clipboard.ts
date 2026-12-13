import { Share } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

const hasClipboardNative = Boolean(requireOptionalNativeModule('ExpoClipboard'));

let ClipboardPkg: typeof import('expo-clipboard') | null = null;
if (hasClipboardNative) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ClipboardPkg = require('expo-clipboard');
  } catch {
    ClipboardPkg = null;
  }
}

/**
 * Copia texto para a área de transferência do dispositivo.
 * Usa `expo-clipboard` quando compilado no binário nativo e oferece fallback
 * seguro para navegador ou Share nativo caso executado em cliente dev legado.
 */
export async function copiarParaAreaTransferencia(
  texto: string,
  tituloFallback = 'Código Pix',
): Promise<'clipboard' | 'share'> {
  if (ClipboardPkg?.setStringAsync) {
    await ClipboardPkg.setStringAsync(texto);
    return 'clipboard';
  }

  if (
    typeof globalThis !== 'undefined' &&
    'navigator' in globalThis &&
    (globalThis as any).navigator?.clipboard?.writeText
  ) {
    await (globalThis as any).navigator.clipboard.writeText(texto);
    return 'clipboard';
  }

  await Share.share({ title: tituloFallback, message: texto });
  return 'share';
}
