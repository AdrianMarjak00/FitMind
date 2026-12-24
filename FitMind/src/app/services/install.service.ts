import { Injectable, computed, signal } from '@angular/core';
import { isNativeApp } from './native';

/** Udalosť Chrome/Edge, ktorou sa dá otvoriť inštalácia; v typoch TypeScriptu chýba. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISSED = 'fm-install-dismissed';

/** Inštalácia webu ako appky. Chrome a Edge majú tlačidlo, na iPhone a iPade sa ide cez Zdieľať. */
@Injectable({ providedIn: 'root' })
export class InstallService {
  private event = signal<InstallPromptEvent | null>(null);
  private installed = signal(isNativeApp || matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true);
  private hidden = signal(this.wasDismissed());

  /** iPad sa hlási ako Mac s dotykovou obrazovkou. */
  readonly isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  readonly mode = computed<'none' | 'prompt' | 'ios'>(() =>
    this.installed() ? 'none' : this.event() ? 'prompt' : this.isIos ? 'ios' : 'none');
  readonly suggest = computed(() => this.mode() !== 'none' && !this.hidden());

  constructor() {
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      this.event.set(e as InstallPromptEvent);
    });
    window.addEventListener('appinstalled', () => this.installed.set(true));
  }

  async install(): Promise<void> {
    const event = this.event();
    if (!event) return;
    this.event.set(null);           // udalosť sa dá použiť len raz
    await event.prompt();
    if ((await event.userChoice).outcome === 'accepted') this.installed.set(true);
  }

  dismiss(): void {
    this.hidden.set(true);
    try { localStorage.setItem(DISMISSED, '1'); } catch { /* súkromný režim */ }
  }

  private wasDismissed(): boolean {
    try { return localStorage.getItem(DISMISSED) === '1'; } catch { return false; }
  }
}
