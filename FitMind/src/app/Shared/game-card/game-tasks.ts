import { ChangeDetectionStrategy, Component, effect, input, signal, untracked } from '@angular/core';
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
      <li [class.done]="t.done" [class.just]="just().has(t.id)">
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
    .just .mark { animation: stamp 480ms cubic-bezier(0.34, 1.56, 0.64, 1) both; }
    @keyframes stamp { from { transform: scale(2.2) rotate(-30deg); opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .just .mark { animation: none; } }
    .mark mat-icon { width: 16px; height: 16px; font-size: 16px; color: inherit; }
    .count { color: var(--fm-text-soft); font-variant-numeric: tabular-nums; font-size: .9375rem; }
    .done .count { color: var(--fm-primary); font-weight: 600; }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameTasks {
  readonly tasks = input.required<Task[]>();
  /** Splnené, odkedy je zoznam na obrazovke; staršie sa pri otvorení nehýbu. */
  protected just = signal<ReadonlySet<string>>(new Set());
  private open: string[] | null = null;
  constructor() {
    effect(() => {
      const tasks = this.tasks(), done = tasks.filter(t => t.done && this.open?.includes(t.id)).map(t => t.id);
      this.open = tasks.filter(t => !t.done).map(t => t.id);
      // zmazaný zápis môže úlohu znova otvoriť, značka sa jej vtedy vezme
      untracked(() => this.just.update(set => new Set([...[...set].filter(id => !this.open!.includes(id)), ...done])));
    });
  }
}
