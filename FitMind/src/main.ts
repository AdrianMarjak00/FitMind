import { mergeApplicationConfig } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { isDemo } from './app/demo/demo-mode';

async function start() {
  // Ukážka (/ukazka) vymení služby s Firestore za vymyslené údaje v pamäti; bežná appka ten kód nesťahuje.
  const config = isDemo
    ? mergeApplicationConfig(appConfig, (await import('./app/demo/demo-providers')).demoConfig)
    : appConfig;
  await bootstrapApplication(App, config);
}

start().catch((err) => console.error(err));
