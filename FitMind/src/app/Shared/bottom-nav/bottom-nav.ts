import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';

/**
 * Spodná navigácia ako v mobilných aplikáciách. Zobrazuje sa prihláseným
 * používateľom na šírke do 1024 px (telefón, tablet, natívna appka).
 */
@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [RouterModule, MatIconModule],
  template: `
    <nav class="bottom-nav" aria-label="Hlavná navigácia">
      <a routerLink="/dashboard" routerLinkActive="active" aria-label="Prehľad">
        <mat-icon>space_dashboard</mat-icon><span>Prehľad</span>
      </a>
      <a routerLink="/jedalnicek" routerLinkActive="active" aria-label="Jedálniček">
        <mat-icon>restaurant</mat-icon><span>Jedlo</span>
      </a>
      <a routerLink="/ai-chat" routerLinkActive="active" class="coach" aria-label="AI tréner">
        <span class="coach-bubble"><mat-icon>auto_awesome</mat-icon></span><span>Tréner</span>
      </a>
      <a routerLink="/training" routerLinkActive="active" aria-label="Tréning">
        <mat-icon>fitness_center</mat-icon><span>Tréning</span>
      </a>
      <a routerLink="/settings" routerLinkActive="active" aria-label="Profil">
        <mat-icon>person</mat-icon><span>Profil</span>
      </a>
    </nav>
  `,
  styles: [`
    :host { display: none; }
    @media (max-width: 1024px) { :host { display: block; } }

    .bottom-nav {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 900;
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      align-items: end;
      height: calc(var(--fm-bottom-nav-h) + env(safe-area-inset-bottom));
      padding: 0 6px env(safe-area-inset-bottom);
      background: rgba(10, 10, 10, 0.92);
      backdrop-filter: blur(18px) saturate(160%);
      -webkit-backdrop-filter: blur(18px) saturate(160%);
      border-top: 1px solid var(--fm-border);
    }

    a {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      height: var(--fm-bottom-nav-h);
      color: var(--fm-muted);
      font-size: 0.68rem;
      font-weight: 600;
      letter-spacing: 0.2px;
      text-decoration: none;
      -webkit-tap-highlight-color: transparent;
      transition: color 0.2s ease;

      mat-icon { color: inherit; font-size: 24px; width: 24px; height: 24px; transition: transform 0.2s ease; }
      &.active { color: var(--fm-primary); }
      &.active mat-icon { transform: translateY(-1px); }
      @media (hover: hover) { &:hover { text-shadow: none; } }
    }

    .coach .coach-bubble {
      display: grid;
      place-items: center;
      width: 46px;
      height: 46px;
      margin-top: -18px;
      border-radius: var(--fm-radius-md);
      background: var(--fm-primary);
      mat-icon { color: var(--fm-primary-ink); }
    }
    .coach.active { color: var(--fm-primary); }

    @media (max-height: 500px) {
      .coach .coach-bubble { width: 32px; height: 28px; margin: 0; border-radius: var(--fm-radius-sm); }
      a { gap: 0; }
    }
  `]
})
export class BottomNav { }
