import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { FOODS } from '../../game/album';
import { GameService } from '../../services/game.service';
import { FoodPic } from '../food-pic/food-pic';
import { GameTasks } from './game-tasks';

/** Karta hry v Prehľade: úlohy týždňa a posledné nájdené jedlá. Vypnutá alebo nenačítaná nezaberá miesto. */
@Component({
  selector: 'app-game-card',
  standalone: true,
  imports: [RouterLink, MatIconModule, FoodPic, GameTasks],
  template: `
    @if (game.status() === 'ready' && !game.state().off) {
    <section aria-labelledby="game-card-h">
      <div class="week">
        <h2 id="game-card-h">Úlohy na tento týždeň</h2>
        <app-game-tasks [tasks]="game.tasks()"></app-game-tasks>
      </div>
      <a class="album" routerLink="/zbierka">
        <span class="top"><b>Zbierka jedál</b><span class="count">{{ game.album().found }} z {{ game.album().total }}</span><mat-icon aria-hidden="true">chevron_right</mat-icon></span>
        @if (last().length) {
        <span class="pics" aria-hidden="true">@for (f of last(); track f) { <app-food-pic [food]="f" [class.is-new]="game.fresh().has(f)"></app-food-pic> }</span>
        } @else {
        <span class="hint">Prvý obrázok získaš, keď si zapíšeš jedlo.</span>
        }
        <span class="hint">{{ game.level().name }}@if (game.level().next) {, do ďalšej úrovne {{ game.level().left }} bodov}</span>
      </a>
    </section>
    }
  `,
  styleUrl: './game-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameCard {
  protected game = inject(GameService);
  /** Naposledy nájdené, nové úplne prvé. */
  protected last = computed(() => {
    const { found } = this.game.state(), fresh = this.game.fresh(), rank = (id: string) => (fresh.has(id) ? '9' : '0') + found[id];
    return FOODS.map(f => f.id).filter(id => found[id]).sort((a, b) => rank(b).localeCompare(rank(a))).slice(0, 5);
  });
  constructor() { void this.game.start(); }
}
