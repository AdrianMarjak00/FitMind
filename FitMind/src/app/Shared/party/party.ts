import { LiveAnnouncer } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FOODS } from '../../game/album';
import { FACTS } from '../../game/facts';
import { newsText } from '../../game/game';
import { burst } from '../../fx/burst';
import { GameService } from '../../services/game.service';
import { FoodPic } from '../food-pic/food-pic';

/**
 * Oslava po zápise: nové jedlo sa vlepí do prázdneho miesta v zbierke, úloha sa odškrtne.
 * Nezastaví prácu: ťuká sa cez ňu a zmizne sama, pri ďalšom ťuknutí hneď.
 */
@Component({
  selector: 'app-party',
  standalone: true,
  imports: [MatIconModule, FoodPic],
  template: `
    @if (game.party(); as news) {
    <div class="card" #card aria-hidden="true">
      @if (foods().length) {
      <div class="slots">@for (f of foods(); track f.id; let i = $index) { <span class="slot" [style.--i]="i"><app-food-pic [food]="f.id"></app-food-pic></span> }</div>
      } @else {
      <span class="stamp"><mat-icon>{{ news.tasks.length ? 'check' : 'soup_kitchen' }}</mat-icon></span>
      }
      <b>{{ title() }}</b>
      @if (foods().length) { <p class="level">Nové v zbierke</p> }
      @if (fact()) { <p>{{ fact() }}</p> }
      @for (t of news.tasks; track t) { <p class="done"><mat-icon>check_circle</mat-icon><span>{{ t }}</span></p> }
      @if (news.level) { <p class="level">Nová úroveň: {{ news.level }}</p> }
    </div>
    }
  `,
  styleUrl: './party.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Party {
  protected game = inject(GameService);
  private card = viewChild<ElementRef<HTMLElement>>('card');
  private voice = inject(LiveAnnouncer);

  private all = computed(() => { const names = this.game.party()?.foods ?? []; return FOODS.filter(f => names.includes(f.name)); });
  protected foods = computed(() => this.all().slice(0, 3));
  protected title = computed(() => {
    const news = this.game.party(), names = this.all().map(f => f.name);
    if (names.length) return names.length > 3 ? `${names.slice(0, 3).join(', ')} a ďalšie (${names.length - 3})` : names.join(', ');
    return !news?.tasks.length ? 'Ide ti to od ruky' : news.tasks.length > 1 ? 'Úlohy splnené' : 'Úloha splnená';
  });
  /** Pri viacerých naraz by sa to nestihlo prečítať, ostatné sú v zbierke. */
  protected fact = computed(() => this.all().length === 1 ? FACTS[this.all()[0].id] : '');

  constructor() {
    effect(onCleanup => {
      const news = this.game.party(), card = this.card()?.nativeElement;
      if (!news || !card) return;
      const text = [newsText(news), this.fact()].filter(Boolean).join(' ');
      void this.voice.announce(text, 'polite');
      const close = () => this.game.party.set(null);
      const pop = setTimeout(() => burst(card.querySelector('.slots, .stamp') ?? card, news.level ? 34 : 22), 260);
      const end = setTimeout(close, Math.min(9000, 2600 + text.length * 50));
      // ťuknutie, ktorým sa práve zapisovalo, ju ešte nezavrie
      const arm = setTimeout(() => { document.addEventListener('pointerdown', close); document.addEventListener('keydown', close); }, 700);
      onCleanup(() => {
        [pop, end, arm].forEach(clearTimeout);
        document.removeEventListener('pointerdown', close);
        document.removeEventListener('keydown', close);
      });
    });
  }
}
