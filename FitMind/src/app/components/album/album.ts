import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { MatIconModule } from '@angular/material/icon';
import { ALBUM, Food, Page } from '../../game/album';
import { FACTS } from '../../game/facts';
import { play } from '../../fx/sound';
import { POINTS } from '../../game/game';
import { GameService } from '../../services/game.service';
import { FoodPic } from '../../Shared/food-pic/food-pic';
import { GameTasks } from '../../Shared/game-card/game-tasks';

/** Zbierka: album jedál, týždenné úlohy a úroveň. */
@Component({
  selector: 'app-album',
  standalone: true,
  imports: [MatIconModule, FoodPic, GameTasks],
  templateUrl: './album.html',
  styleUrl: './album.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AlbumComponent {
  protected game = inject(GameService);
  protected readonly pages = ALBUM;
  protected readonly gain = POINTS;
  protected readonly facts = FACTS;
  protected open = signal('');
  /** Obrázok, na ktorý sa práve ťuklo. */
  protected tapped = signal('');

  constructor() {
    inject(Title).setTitle('Zbierka jedál | FitMind');
    void this.game.start();
  }

  /** Nájdené jedlo sa pohne a zahrá svoj tón; šesť obrázkov v rade je stupnica. */
  protected tap(f: Food, page: number, at: number): void {
    this.open.update(id => id === f.id ? '' : f.id);
    if (!this.game.state().found[f.id]) return;
    play('food', page + at);
    this.tapped.set('');
    requestAnimationFrame(() => this.tapped.set(f.id));
  }

  protected chosen(page: Page): Food | undefined { return page.foods.find(f => f.id === this.open()); }
  protected count(page: Page): string {
    const { found, skip } = this.game.state(), mine = page.foods.filter(f => found[f.id] || !skip[f.id]);
    return `${mine.filter(f => found[f.id]).length} z ${mine.length}`;
  }
  protected stateOf(f: Food): string {
    const { found, skip } = this.game.state();
    return found[f.id] ? 'nájdené' : skip[f.id] ? 'toto nejem' : 'ešte nenájdené';
  }
  protected dayText(key: string): string {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('sk', { day: 'numeric', month: 'long', year: 'numeric' });
  }
}
