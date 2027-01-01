import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { play } from '../../fx/sound';
import { KINDS, SOURCES, Source, SourceId, local } from '../../guides/sources';
import { GUIDES, Claim, Verdict, guideById } from '../../guides/text';
import { Lang } from '../../moves/words';
import { NextWeight, RunPlan } from './guide-extra';
import { GuideStage } from './guide-stage';
import { UI, VERDICTS } from './ui-text';

/** Jeden manuál: /manualy/beh alebo /en/guides/running. */
@Component({
  selector: 'app-guide',
  standalone: true,
  imports: [MatIconModule, RouterModule, GuideStage, RunPlan, NextWeight],
  templateUrl: './guide.html',
  styleUrl: './guide.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GuideComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly lang: Lang = this.route.snapshot.data['lang'] ?? 'sk';
  protected readonly ui = UI[this.lang];
  protected readonly home = this.lang === 'en' ? '/en/guides' : '/manualy';
  private readonly params = toSignal(this.route.paramMap, { requireSync: true });
  protected readonly guide = computed(() => guideById(this.params().get('id') || ''));
  protected readonly next = computed(() => GUIDES[(GUIDES.indexOf(this.guide()!) + 1) % GUIDES.length]);
  /** Zdroje v poradí, v akom sa v texte prvýkrát objavia; odtiaľ majú čísla. */
  private readonly ids = computed<SourceId[]>(() => {
    const g = this.guide();
    return g ? [...new Set([...g.points.flatMap(p => p.src), ...g.claims.flatMap(c => c.src), ...g.stopSrc])] : [];
  });
  protected readonly sources = computed(() => this.ids().map((id): Source => SOURCES[id]));
  protected readonly verdicts: Verdict[] = ['true', 'myth', 'open'];
  /** Tipy v kvíze podľa poradia tvrdenia. */
  protected readonly guesses = signal<Record<number, Verdict>>({});
  /** Zdroj, na ktorý sa práve ťuklo. */
  protected readonly lit = signal(0);

  constructor() {
    const title = inject(Title), router = inject(Router);
    effect(() => {
      const g = this.guide();
      untracked(() => {
        this.guesses.set({}); this.lit.set(0);
        if (!g) { router.navigateByUrl(this.home, { replaceUrl: true }); return; }
        title.setTitle(`${g.title[this.lang]} | FitMind`);
      });
    });
  }

  protected numberOf(id: SourceId): number { return this.ids().indexOf(id) + 1; }
  protected slug(g: { id: string; en: string }): string { return this.lang === 'en' ? g.en : g.id; }
  protected verdict(v: Verdict): string { return VERDICTS[v][this.lang]; }
  protected kind(s: Source): string { return KINDS[s.kind][this.lang]; }
  protected local(text: string): string { return local(text, this.lang); }

  protected guess(i: number, claim: Claim, v: Verdict): void {
    if (this.guesses()[i]) return;
    this.guesses.update(g => ({ ...g, [i]: v }));
    play(v === claim.verdict ? 'right' : 'miss');
  }
  protected toSource(n: number): void {
    this.lit.set(n);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = this.host.nativeElement.querySelector<HTMLElement>(`[data-source="${n}"]`);
    el?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    el?.querySelector('a')?.focus({ preventScroll: true });
  }
}
