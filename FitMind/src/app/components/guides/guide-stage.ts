import { ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { play, setSound, soundOn } from '../../fx/sound';
import { VIEWS } from '../../guides/scenes';
import { Guide } from '../../guides/text';
import { boundsOf, drawScene } from '../../moves/draw';
import { lengthOf, momentAt } from '../../moves/rig';
import { Lang } from '../../moves/words';
import { UI } from './ui-text';

/** Pohyblivá figurína pri manuáli: prepínanie pohľadov, rýchlosť krokov a zvuk dopadu. */
@Component({
  selector: 'app-guide-stage',
  standalone: true,
  imports: [MatIconModule],
  template: `
    @let t = ui();
    @let words = guide().views[index()];
    <div class="stage" [class.is-bad]="view().tone === 'bad'" [class.is-ok]="view().tone === 'ok'">
      <canvas #stage role="img" [attr.aria-label]="words.name[lang()]"></canvas>
      @if (view().breath) { <span class="breath" [attr.data-b]="breath()">{{ t[breath()] }}</span> }
      <div class="buttons">
        @if (walks()) { <button type="button" [attr.aria-pressed]="sound()" [class.active]="sound()" (click)="toggleSound()" [attr.aria-label]="t.sound"><mat-icon aria-hidden="true">{{ sound() ? 'volume_up' : 'volume_off' }}</mat-icon></button> }
        <button type="button" [attr.aria-pressed]="slow()" [class.active]="slow()" (click)="slow.set(!slow())" [attr.aria-label]="t.slow"><mat-icon aria-hidden="true">slow_motion_video</mat-icon></button>
        <button type="button" (click)="playing.set(!playing())" [attr.aria-label]="playing() ? t.pause : t.play"><mat-icon aria-hidden="true">{{ playing() ? 'pause' : 'play_arrow' }}</mat-icon></button>
      </div>
    </div>

    @if (guide().views.length > 1) {
    <div class="tabs" role="group" [attr.aria-label]="t.views">
      @for (v of guide().views; track $index) { <button type="button" [class.active]="index() === $index" [attr.aria-pressed]="index() === $index" (click)="index.set($index)">{{ v.name[lang()] }}</button> }
    </div>
    }

    @if (view().tempo; as tempo) {
    <label class="tempo">
      <span>{{ t.tempo }}</span><b>{{ cadence() }}</b><em>{{ t.stepLength }} {{ tempo.step(cadence()).toFixed(0) }} cm</em>
      <input type="range" [min]="tempo.min" [max]="tempo.max" step="1" [value]="cadence()" (input)="cadence.set(+$any($event.target).value)" [style.--at]="(cadence() - tempo.min) / (tempo.max - tempo.min) * 100 + '%'">
    </label>
    }
    <p class="caption">{{ (words.note[step()] || words.note[0])[lang()] }}</p>
  `,
  styleUrl: './guide-stage.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GuideStage implements OnDestroy {
  readonly guide = input.required<Guide>();
  readonly lang = input<Lang>('sk');

  protected readonly ui = computed(() => UI[this.lang()]);
  protected readonly index = signal(0);
  protected readonly cadence = signal(165);
  protected readonly playing = signal(true);
  protected readonly slow = signal(false);
  protected readonly sound = signal(false);
  protected readonly step = signal(0);
  protected readonly breath = signal<'in' | 'out' | 'free'>('free');
  private readonly views = computed(() => VIEWS[this.guide().id]);
  protected readonly view = computed(() => this.views()[this.index()] || this.views()[0]);
  private readonly scene = computed(() => {
    const { tempo, scene } = this.view(), now = tempo ? tempo.make(Math.min(tempo.max, Math.max(tempo.min, this.cadence()))) : scene;
    return { scene: now, total: lengthOf(now.keys), bounds: boundsOf(now) };
  });
  /** Pri behu a chôdzi sa dá pustiť zvuk dopadu. */
  protected readonly walks = computed(() => !!this.scene().scene.tick);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('stage');
  private readonly zone = inject(NgZone);
  /** poloha v slučke 0–1, aby pohyb pri zmene rýchlosti neskočil */
  private phase = 0;
  private last = 0;
  private frame = 0;
  private foot = 0;
  private borrowed = false;
  private size?: ResizeObserver;

  constructor() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.playing.set(false);
    effect(() => { this.guide(); untracked(() => { this.index.set(0); this.giveBack(); this.sound.set(false); }); });
    effect(() => { const start = this.view().tempo?.start; untracked(() => { this.phase = 0; this.foot = 0; if (start) this.cadence.set(start); }); });
    effect(() => { this.scene(); untracked(() => this.paint()); });
    afterNextRender(() => this.zone.runOutsideAngular(() => {
      this.size = new ResizeObserver(() => this.paint());
      this.size.observe(this.canvas().nativeElement);
      const tick = (now: number) => {
        const passed = Math.min(0.1, (now - this.last) / 1000);
        this.last = now;
        if (this.playing()) { this.phase = (this.phase + passed * (this.slow() ? 0.35 : 1) / this.scene().total) % 1; this.paint(); }
        this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    }));
  }

  ngOnDestroy(): void { cancelAnimationFrame(this.frame); this.size?.disconnect(); this.giveBack(); }

  protected toggleSound(): void {
    const on = !this.sound();
    if (on && !soundOn()) { this.borrowed = true; setSound(true); }
    if (!on) this.giveBack();
    this.sound.set(on);
  }

  /** Kto má zvuky appky vypnuté, tomu po krokoch ostanú vypnuté. */
  private giveBack(): void { if (this.borrowed) { this.borrowed = false; setSound(false); } }

  private paint(): void {
    let el: HTMLCanvasElement;
    try { el = this.canvas().nativeElement; } catch { return; }   // pred prvým vykreslením
    const w = el.clientWidth, h = el.clientHeight, c = el.getContext('2d');
    if (!w || !h || !c) return;
    const dpr = Math.min(3, devicePixelRatio || 1), { scene, total, bounds } = this.scene();
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = this.phase * total, m = momentAt(scene.keys, t);
    drawScene(c, scene, t, { w, h, bounds });
    // polovice slučky: 0 = dopadla bližšia noha, 1 = druhá
    const foot = this.phase < 0.5 ? 0 : 1;
    if (foot !== this.foot) { this.foot = foot; if (this.sound() && this.walks() && this.playing()) play('step', foot); }
    this.step.set(m.step);
    this.breath.set(m.breath);
  }
}
