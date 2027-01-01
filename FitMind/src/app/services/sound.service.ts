import { Injectable, signal } from '@angular/core';
import { initSound, onSound, setSound, soundOn } from '../fx/sound';

/** Zapnuté zvuky ako signál pre hlavičku a nastavenia. */
@Injectable({ providedIn: 'root' })
export class SoundService {
  readonly on = signal(soundOn());
  constructor() { initSound(); onSound(on => this.on.set(on)); }
  toggle(): void { setSound(!this.on()); }
}
