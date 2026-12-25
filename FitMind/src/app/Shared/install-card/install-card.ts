import { Component, Input, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { InstallService } from '../../services/install.service';

/** Ponuka inštalácie na plochu. V Prehľade sa dá zavrieť natrvalo, v Profile ostáva. */
@Component({
  selector: 'app-install-card',
  standalone: true,
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (dismissible ? install.suggest() : install.mode() !== 'none') {
      <section class="install" aria-labelledby="install-h">
        <img src="icons/icon-192.png" width="48" height="48" alt="">
        <div class="install__text">
          <h3 id="install-h">Maj FitMind na ploche</h3>
          @if (install.mode() === 'ios') {
            <p>V Safari ťukni na <mat-icon aria-hidden="true">ios_share</mat-icon> Zdieľať a vyber Pridať na plochu.</p>
          } @else {
            <p>Otvorí sa ako appka, v celom okne a bez adresného riadka.</p>
          }
        </div>
        <div class="install__actions">
          @if (install.mode() === 'prompt') {
            <button mat-flat-button class="mat-primary" (click)="install.install()">Nainštalovať</button>
          }
          @if (dismissible) {
            <button mat-button (click)="install.dismiss()">Teraz nie</button>
          }
        </div>
      </section>
    }
  `,
  styles: [`
    :host { display: block; }
    .install {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 24px;
      padding: 16px 20px;
      background: var(--fm-surface);
      border: 1px solid var(--fm-border);
      border-radius: var(--fm-radius);
    }
    img { border-radius: 12px; flex: none; }
    .install__text { flex: 1; min-width: 0; }
    h3 { margin: 0 0 2px; font-size: 1rem; font-weight: 600; }
    p { margin: 0; color: var(--fm-text-soft); font-size: 0.9375rem; line-height: 1.5; }
    p mat-icon { width: 18px; height: 18px; font-size: 18px; vertical-align: -3px; }
    .install__actions { display: flex; gap: 4px; flex: none; }
    @media (max-width: 639px) {
      .install { flex-wrap: wrap; padding: 16px; }
      .install__text { flex-basis: calc(100% - 64px); }
      .install__actions { width: 100%; }
    }
  `]
})
export class InstallCard {
  @Input() dismissible = false;
  readonly install = inject(InstallService);
}
