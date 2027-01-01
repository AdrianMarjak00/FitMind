import { registerLocaleData } from '@angular/common';
import localeSk from '@angular/common/locales/sk';
import { ApplicationConfig, LOCALE_ID, isDevMode, provideZoneChangeDetection } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
// Pridaný import withInMemoryScrolling
import { PreloadAllModules, provideRouter, withInMemoryScrolling, withNavigationErrorHandler, withPreloading } from '@angular/router'; 
import { routes } from './app.routes';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { authInterceptor } from './interceptors/auth.interceptor';
import { provideAnimations } from '@angular/platform-browser/animations';

import { provideFirebaseApp, initializeApp, getApp } from '@angular/fire/app';
import { provideAuth, getAuth, initializeAuth, indexedDBLocalPersistence } from '@angular/fire/auth';
import { isNativeApp } from './services/native';
import { reloadIfStale } from './services/stale';
import { provideFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from '@angular/fire/firestore';

import { NGX_ECHARTS_CONFIG } from 'ngx-echarts';

registerLocaleData(localeSk);

const firebaseConfig = {
  apiKey: "AIzaSyArvOFbqncllijGFJPoHNEgtPdZPIuCqjQ",
  authDomain: "fitmind-dba6a.firebaseapp.com",
  projectId: "fitmind-dba6a",
  messagingSenderId: "981233336315",
  appId: "1:981233336315:web:3334043ac9fc1d6a11955e",
  measurementId: "G-74VP65JX6H"
};

export const appConfig: ApplicationConfig = {
  providers: [
    // slovenské čísla a dátumy: 1 326 kcal, 81,5 kg, 8. decembra
    { provide: LOCALE_ID, useValue: 'sk' },
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      // AKTIVÁCIA SCROLLU NAHOR:
      withInMemoryScrolling({
        scrollPositionRestoration: 'enabled',
        anchorScrolling: 'enabled'
      }),
      withPreloading(PreloadAllModules),
      withNavigationErrorHandler(e => { reloadIfStale(e.error, e.url, { now: Date.now(), online: navigator.onLine, store: sessionStorage, go: url => location.assign(url) }); })
    ),
    provideHttpClient(
      withInterceptors([authInterceptor])
    ),
    provideAnimations(),

    provideFirebaseApp(() => initializeApp(firebaseConfig)),
    // V natívnej appke nie sú k dispozícii vyskakovacie okná ani iframe z authDomain,
    // preto sa Auth inicializuje bez nich a reláciu drží v IndexedDB.
    provideAuth(() => isNativeApp
      ? initializeAuth(getApp(), { persistence: indexedDBLocalPersistence })
      : getAuth()),
    // denník je aj v zariadení: bez siete sa dá čítať aj zapisovať a odošle sa po pripojení
    provideFirestore(() => initializeFirestore(getApp(), { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })),

    // PWA: appka sa dá nainštalovať a škrupina funguje aj offline
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode() && !isNativeApp,
      registrationStrategy: 'registerWhenStable:30000'
    }),

    {
      provide: NGX_ECHARTS_CONFIG,
      useFactory: () => ({ echarts: () => import('echarts') })
    }
  ],
};