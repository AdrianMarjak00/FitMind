import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';
import { Scene, boundsOf, drawScene } from '../../moves/draw';
import { lengthOf, peakOf } from '../../moves/rig';

/** Obrázok manuálu. Na počítači sa pod myšou rozhýbe, inak stojí. Kreslí sa, až keď je blízko obrazovky. */
@Directive({ selector: 'canvas[appSceneThumb]', standalone: true })
export class SceneThumb {
  readonly scene = input.required<Scene>({ alias: 'appSceneThumb' });
  /** okamih chôdze či behu na obrázku, 0–1 */
  readonly phase = input(0.03);
  constructor() {
    const el = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement;
    const still = () => this.scene().tick ? this.phase() * lengthOf(this.scene().keys) : peakOf(this.scene().keys);
    let frame = 0, start = 0;
    const draw = (time: number) => {
      const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(2, devicePixelRatio || 1), c = el.getContext('2d'), scene = this.scene();
      if (!c || !w) return;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawScene(c, scene, time % lengthOf(scene.keys), { w, h, bounds: boundsOf(scene) });
    };
    const seen = new IntersectionObserver(hits => { if (hits.some(h => h.isIntersecting)) { seen.disconnect(); draw(still()); } }, { rootMargin: '300px' });
    const go = (now: number) => { start ||= now; draw(still() + (now - start) / 1000); frame = requestAnimationFrame(go); };
    const stop = () => { cancelAnimationFrame(frame); start = 0; draw(still()); };
    afterNextRender(() => {
      seen.observe(el);
      const card = el.closest('a');
      if (!card || !matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
      card.addEventListener('mouseenter', () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(go); });
      card.addEventListener('mouseleave', stop);
    });
    inject(DestroyRef).onDestroy(() => { seen.disconnect(); cancelAnimationFrame(frame); });
  }
}
