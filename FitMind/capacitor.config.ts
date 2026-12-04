import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Natívne aplikácie FitMind pre Android a iOS.
 * Zabaľujú ten istý webový build (dist/FitMind/browser) – rovnaký kód,
 * rovnaká Firestore databáza a rovnaké účty ako na fit-mind.sk.
 *
 *   npm run build && npx cap sync
 */
const config: CapacitorConfig = {
  appId: 'sk.fitmind.app',
  appName: 'FitMind',
  webDir: 'dist/FitMind/browser',
  backgroundColor: '#050505',
  android: {
    allowMixedContent: false
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#050505'
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#050505',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: false,
      splashImmersive: false
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#050505',
      overlaysWebView: false
    }
  }
};

export default config;
