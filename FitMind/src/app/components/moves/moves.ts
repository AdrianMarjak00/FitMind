import { ChangeDetectionStrategy, Component, DestroyRef, Directive, ElementRef, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Area, CLIPS, Clip, Gear } from '../../moves/clips';
import { boundsOf, drawScene } from '../../moves/draw';
import { peakOf } from '../../moves/rig';
import { AREA_NAMES, GEAR_NAMES, Lang, WORDS } from '../../moves/words';
import { openMoves } from './move-dialog';
import { UI } from './ui-text';

/** Nehybná miniatúra cviku. Kreslí sa, až keď je blízko obrazovky. */
@Directive({ selector: 'canvas[appMoveThumb]', standalone: true })
export class MoveThumb {
  readonly clip = input.required<Clip>({ alias: 'appMoveThumb' });
  constructor() {
    const el = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement;
    const seen = new IntersectionObserver(hits => {
      if (!hits.some(h => h.isIntersecting)) return;
      seen.disconnect();
      const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(2, devicePixelRatio || 1), c = el.getContext('2d'), clip = this.clip();
      if (!c || !w) return;
      el.width = w * dpr; el.height = h * dpr;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawScene(c, clip, peakOf(clip.keys), { w, h, bounds: boundsOf(clip) });
    }, { rootMargin: '300px' });
    afterNextRender(() => seen.observe(el));
    inject(DestroyRef).onDestroy(() => seen.disconnect());
  }
}

/** Všetky cviky s ukážkou: /cviky a /en/exercises. Funguje aj bez prihlásenia. */
@Component({
  selector: 'app-moves',
  standalone: true,
  imports: [MatIconModule, RouterModule, MoveThumb],
  templateUrl: './moves.html',
  styleUrl: './moves.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MovesComponent {
  private readonly dialog = inject(MatDialog);
  protected readonly lang: Lang = inject(ActivatedRoute).snapshot.data['lang'] ?? 'sk';
  protected readonly ui = UI[this.lang];
  protected readonly gears: Gear[] = ['body', 'gym', 'band'];
  protected readonly areas = Object.keys(AREA_NAMES) as Area[];
  protected readonly gear = signal<Gear | ''>('');
  protected readonly area = signal<Area | ''>('');
  protected readonly shown = computed(() => CLIPS.filter(c => (!this.gear() || c.gear === this.gear()) && (!this.area() || c.area === this.area())));

  constructor() { inject(Title).setTitle(`${this.ui.title} | FitMind`); }

  protected name(c: Clip): string { return WORDS[c.id][this.lang].name; }
  protected gearName(g: Gear): string { return GEAR_NAMES[g][this.lang]; }
  protected areaName(a: Area): string { return AREA_NAMES[a][this.lang]; }
  protected open(c: Clip): void { openMoves(this.dialog, [c], this.lang); }
}
