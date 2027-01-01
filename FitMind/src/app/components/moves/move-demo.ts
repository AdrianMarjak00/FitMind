import { ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';
import { Clip } from '../../moves/clips';
import { boundsOf, drawScene } from '../../moves/draw';
import { lengthOf, momentAt, peakOf, timeOfStep } from '../../moves/rig';
import { VIDEOS } from '../../moves/videos';
import { Lang, MUSCLE_NAMES, WORDS } from '../../moves/words';
import { isNativeApp } from '../../services/native';
import { UI } from './ui-text';

/** Jeden cvik: pohyblivá figurína, kroky zosynchronizované s pohybom a časté chyby. */
@Component({
  selector: 'app-move-demo',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './move-demo.html',
  styleUrl: './move-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MoveDemo implements OnDestroy {
  readonly clip = input.required<Clip>();
  readonly lang = input<Lang>('sk');

  protected readonly ui = computed(() => UI[this.lang()]);
  protected readonly words = computed(() => WORDS[this.clip().id][this.lang()]);
  protected readonly muscles = computed(() => ({
    main: this.clip().main.map(m => MUSCLE_NAMES[m][this.lang()]).join(', '),
    also: (this.clip().also || []).map(m => MUSCLE_NAMES[m][this.lang()]).join(', ')
  }));
  protected readonly video = computed(() => VIDEOS[this.clip().id]);
  /** Video beží namiesto figuríny. Do YouTube sa appka pripojí až vtedy. */
  protected readonly watching = signal(false);
  /** V nainštalovanej aplikácii YouTube vložené video často odmietne, tam sa otvorí odkaz. */
  protected readonly canEmbed = !isNativeApp;
  private readonly safe = inject(DomSanitizer);
  protected readonly player = computed(() => this.safe.bypassSecurityTrustResourceUrl(`https://www.youtube-nocookie.com/embed/${this.video()?.id}?autoplay=1&playsinline=1&rel=0&hl=${this.lang()}`));
  protected readonly playing = signal(true);
  protected readonly slow = signal(false);
  protected readonly bad = signal(false);
  protected readonly step = signal(0);
  protected readonly breath = signal<'in' | 'out' | 'free'>('free');
  /** 0 – 1000, poloha na časovej osi */
  protected readonly at = signal(0);
  private readonly scene = computed(() => {
    const clip = this.clip(), keys = this.bad() && clip.bad ? clip.bad : clip.keys;
    const scene = { ...clip, keys };
    return { scene, total: lengthOf(keys), bounds: boundsOf(scene) };
  });

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('stage');
  private readonly zone = inject(NgZone);
  private time = 0;
  private last = 0;
  private frame = 0;
  private size?: ResizeObserver;

  constructor() {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm) this.playing.set(false);
    // iný cvik začína od začiatku; bez animácií sa ukáže hneď spodná poloha
    effect(() => {
      const clip = this.clip();
      untracked(() => { this.bad.set(false); this.watching.set(false); this.time = calm ? peakOf(clip.keys) : 0; this.paint(); });
    });
    effect(() => { this.scene(); untracked(() => this.paint()); });
    afterNextRender(() => this.zone.runOutsideAngular(() => {
      this.size = new ResizeObserver(() => this.paint());
      this.size.observe(this.canvas().nativeElement);
      const tick = (now: number) => {
        const passed = Math.min(0.1, (now - this.last) / 1000);
        this.last = now;
        if (this.playing()) { this.time += passed * (this.slow() ? 0.4 : 1); this.paint(); }
        this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    }));
  }

  ngOnDestroy(): void { cancelAnimationFrame(this.frame); this.size?.disconnect(); }

  protected toStep(step: number): void {
    const { scene } = this.scene();
    this.playing.set(false);
    // pohyb sa zastaví tam, kde je krok najlepšie vidno: na konci pohybu, nie na začiatku
    const start = timeOfStep(scene.keys, step), move = scene.keys.find(k => k.next === step && k.step !== step);
    this.time = step === 1 ? peakOf(scene.keys) : start + (step === 2 && move ? move.move * 0.55 : 0.01);
    this.paint();
    this.step.set(step);
  }
  protected scrub(value: string): void {
    this.playing.set(false);
    this.time = +value / 1000 * this.scene().total;
    this.paint();
  }
  protected toggleBad(on: boolean): void { this.bad.set(on); this.time = 0; this.playing.set(!matchMedia('(prefers-reduced-motion: reduce)').matches); }

  private paint(): void {
    let el: HTMLCanvasElement;
    try { el = this.canvas().nativeElement; } catch { return; }   // pred prvým vykreslením
    const w = el.clientWidth, h = el.clientHeight, c = el.getContext('2d');
    if (!w || !h || !c) return;
    const dpr = Math.min(3, devicePixelRatio || 1), { scene, total, bounds } = this.scene();
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = this.time % total, m = momentAt(scene.keys, t);
    drawScene(c, scene, t, { w, h, bounds, bad: this.bad() });
    this.step.set(m.step);
    this.breath.set(m.breath);
    this.at.set(Math.round(t / total * 100) * 10);
  }
}
