import { Component, ElementRef, OnDestroy, ViewEncapsulation, afterNextRender, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, take } from 'rxjs';
import { dayTotals, targetCalories } from '../../ai/context';
import { askSave, clearSave, pendingSave, takeFirst } from '../../pot/pending';
import { PotEntry, mountPot } from '../../pot/ui';
import { foodsInPot } from '../../game/album';
import { AiService } from '../../services/ai.service';
import { AuthService } from '../../services/auth.service';
import { ChartsService } from '../../services/charts.service';
import { GameService } from '../../services/game.service';
import { isNativeApp } from '../../services/native';
import { NotifyService } from '../../services/notify.service';
import { mealByHour } from '../../Shared/meal';

/**
 * Jeden hrniec, viac tanierov. Obrazovku kreslí pot/ui.ts, rovnakú ako verejná stránka /hrniec/;
 * appka k nej pridáva uloženie do denníka a zvyšok dnešného cieľa. Funguje aj bez prihlásenia.
 */
@Component({
  selector: 'app-pot',
  standalone: true,
  template: `<div class="pt" #host></div>`,
  styleUrls: ['../../../../landing/assets/site/pot.css', './pot.scss'],
  encapsulation: ViewEncapsulation.None
})
export class PotComponent implements OnDestroy {
  private auth = inject(AuthService);
  private ai = inject(AiService);
  private charts = inject(ChartsService);
  private notify = inject(NotifyService);
  private game = inject(GameService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private lang: 'sk' | 'en' = this.route.snapshot.data['lang'] ?? 'sk';
  private host = viewChild.required<ElementRef<HTMLElement>>('host');
  private view?: { destroy(): void; refresh(): void };
  /** Zápis spustila appka po návrate z prihlásenia, nie ťuknutie. */
  private auto = false;

  constructor() {
    afterNextRender(() => {
      const site = isNativeApp ? 'https://fit-mind.sk' : location.origin;
      this.view = mountPot(this.host().nativeElement, {
        lang: this.lang,
        linkBase: site + (this.lang === 'en' ? '/en/pot/index.html#' : '/hrniec/index.html#'),
        canDownload: !isNativeApp,
        // denník je zatiaľ len po slovensky
        onSave: this.lang === 'sk' ? (entry, hash) => this.save(entry, hash) : undefined,
        autoSave: hash => this.auto = pendingSave() === hash,
        remaining: () => this.remaining()
      });
    });
    // odkaz „Hrniec“ v menu mení len adresu, hashchange vtedy nepríde
    this.route.fragment.pipe(takeUntilDestroyed()).subscribe(() => setTimeout(() => this.view?.refresh()));
  }

  ngOnDestroy(): void { this.view?.destroy(); }

  private user() { return firstValueFrom(this.auth.getCurrentUser().pipe(take(1))); }

  private async save(entry: PotEntry, hash: string): Promise<boolean | 'waiting'> {
    const auto = this.auto, user = await this.user();
    this.auto = false;
    if (!user) {
      // z verejnej stránky: prihlásenie nahradí túto adresu, aby tlačidlo Späť viedlo k tanieru
      const first = auto && takeFirst();
      if (auto && !first) { clearSave(); return false; }
      askSave(hash);
      await this.router.navigate(['/login'], { replaceUrl: first });
      return false;
    }
    clearSave();   // pred zápisom, aby obnovenie stránky neuložilo to isté druhýkrát
    const write = firstValueFrom(this.charts.addEntry(user.uid, 'food', {
      name: `${entry.name}, ${entry.amount}`, calories: entry.kcal, protein: entry.protein, carbs: entry.carbs, fats: entry.fats,
      mealType: mealByHour(), category: 'food', pot: true, foods: foodsInPot(entry.inside)
    }));
    const done = async () => { clearSave(); await this.game.soon(); this.notify.ok(this.game.withNews(entry.quiet ? `Zapísané: ${entry.name}, ${entry.amount}.` : `Zapísané: ${entry.name}, ${entry.kcal} kcal.`)); };
    // bez internetu Firestore čaká bez chyby; zápis je v pamäti a odošle sa po pripojení
    const waited = await Promise.race([write.then(() => false), new Promise<boolean>(r => setTimeout(() => r(true), navigator.onLine ? 8000 : 1500))]);
    if (!waited) { void done(); return true; }
    askSave(hash);
    write.then(done).catch(() => this.notify.error('Zápis z hrnca sa nepodaril. Skús to znova.'));
    return 'waiting';
  }

  private async remaining(): Promise<number | null> {
    const user = await this.user();
    if (!user) return null;
    const ctx = await firstValueFrom(this.ai.getCoachContext(user.uid));
    const target = ctx.profile ? targetCalories(ctx) : 0;
    return target ? target - dayTotals(ctx).calories : null;
  }
}
