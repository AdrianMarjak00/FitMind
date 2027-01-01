import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { VIEWS } from '../../guides/scenes';
import { GUIDES, Guide } from '../../guides/text';
import { Scene } from '../../moves/draw';
import { Lang } from '../../moves/words';
import { SceneThumb } from './scene-thumb';
import { UI } from './ui-text';

/** Zoznam manuálov: /manualy a /en/guides. Funguje aj bez prihlásenia. */
@Component({
  selector: 'app-guides',
  standalone: true,
  imports: [MatIconModule, RouterModule, SceneThumb],
  template: `
    <section class="page" [attr.lang]="lang">
      <div class="container">
        <header class="page-header">
          <h1 class="title-lg">{{ ui.title }}</h1>
          <p class="subtitle">{{ ui.lead }}</p>
        </header>
        <ul class="guides">
          @for (g of guides; track g.id) {
          <li><a [routerLink]="[home, lang === 'en' ? g.en : g.id]">
            <canvas [appSceneThumb]="scene(g)" [phase]="g.id === 'zacat-behat' ? 0.42 : 0.03" aria-hidden="true"></canvas>
            <strong>{{ g.title[lang] }}</strong>
            <span>{{ g.lead[lang] }}</span>
          </a></li>
          }
        </ul>
        <a class="moves" [routerLink]="lang === 'en' ? '/en/exercises' : '/cviky'"><mat-icon aria-hidden="true">accessibility_new</mat-icon><span><strong>{{ ui.moves }}</strong>{{ ui.movesText }}</span><mat-icon aria-hidden="true">arrow_forward</mat-icon></a>
      </div>
    </section>
  `,
  styleUrl: './guides.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GuidesComponent {
  protected readonly lang: Lang = inject(ActivatedRoute).snapshot.data['lang'] ?? 'sk';
  protected readonly ui = UI[this.lang];
  protected readonly home = this.lang === 'en' ? '/en/guides' : '/manualy';
  protected readonly guides = GUIDES;
  constructor() { inject(Title).setTitle(`${this.ui.title} | FitMind`); }
  protected scene(g: Guide): Scene { return VIEWS[g.id][g.id === 'rozcvicka' ? 3 : 0].scene; }
}
