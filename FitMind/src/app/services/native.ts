import { Capacitor } from '@capacitor/core';
import { themeColors } from '../theme';

/**
 * Beží appka ako natívna aplikácia (Android / iOS cez Capacitor)?
 * Na webe a v nainštalovanej PWA je to false.
 */
export const isNativeApp = Capacitor.isNativePlatform();
export const nativePlatform = Capacitor.getPlatform() as 'android' | 'ios' | 'web';

/**
 * Nastavenia, ktoré dávajú zmysel len v natívnej appke: stavový riadok,
 * úvodná obrazovka a systémové tlačidlo Späť na Androide.
 * Pluginy sa načítajú až tu, takže webový build ich nesťahuje zbytočne skoro.
 */
export async function initNativeShell(): Promise<void> {
  document.documentElement.classList.add(isNativeApp ? 'native-app' : 'web-app', `platform-${nativePlatform}`);
  if (!isNativeApp) return;

  const [{ StatusBar, Style }, { SplashScreen }, { App }] = await Promise.all([
    import('@capacitor/status-bar'),
    import('@capacitor/splash-screen'),
    import('@capacitor/app')
  ]);

  try {
    await StatusBar.setStyle({ style: Style.Dark });
    if (nativePlatform === 'android') await StatusBar.setBackgroundColor({ color: themeColors().bg });
  } catch { /* stavový riadok nie je kritický */ }

  App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else App.exitApp();
  });

  setTimeout(() => SplashScreen.hide().catch(() => undefined), 300);
}
