import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Task } from '../../game/game';

/** Tri úlohy na tento týždeň, rovnaké v Prehľade aj v Zbierke. */
@Component({
  selector: 'app-game-tasks',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <ul>
      @for (t of tasks(); track t.id) {
      <li [class.done]="t.done">
        <span class="mark" aria-hidden="true">@if (t.done) { <mat-icon>check</mat-icon> }</span>
        <span class="text">{{ t.text }}</span>
        <span class="count">@if (t.done) { Hotovo } @else { {{ t.have }}<span aria-hidden="true">/</span><span class="cdk-visually-hidden"> z </span>{{ t.goal }} }</span>
      </li>
      }
    </ul>
  `,
  styles: [`
    ul { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
    li { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; gap: 12px; align-items: center; min-height: 36px; line-height: 1.35; }
    .mark { display: grid; place-items: center; box-sizing: border-box; width: 24px; height: 24px; border: 2px solid var(--fm-muted); border-radius: 50%; }
    .done .mark { border-color: var(--fm-primary); background: var(--fm-primary); color: var(--fm-primary-ink); }
    .mark mat-icon { width: 16px; height: 16px; font-size: 16px; color: inherit; }
    .count { color: var(--fm-text-soft); font-variant-numeric: tabular-nums; font-size: .9375rem; }
    .done .count { color: var(--fm-primary); font-weight: 600; }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameTasks { readonly tasks = input.required<Task[]>(); }
