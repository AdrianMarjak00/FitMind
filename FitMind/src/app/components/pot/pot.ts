import { Component, ElementRef, OnDestroy, ViewEncapsulation, afterNextRender, inject, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, take } from 'rxjs';
import { dayTotals, targetCalories } from '../../ai/context';
import { askSave, clearSave, pendingSave } from '../../pot/pending';
import { PotEntry, mountPot } from '../../pot/ui';
import { AiService } from '../../services/ai.service';
import { AuthService } from '../../services/auth.service';
import { ChartsService } from '../../services/charts.service';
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
  private router = inject(Router);
  private lang: 'sk' | 'en' = inject(ActivatedRoute).snapshot.data['lang'] ?? 'sk';
  private host = viewChild.required<ElementRef<HTMLElement>>('host');
  private view?: { destroy(): void };

  constructor() {
    afterNextRender(() => {
      const site = isNativeApp ? 'https://fit-mind.sk' : location.origin;
      this.view = mountPot(this.host().nativeElement, {
        lang: this.lang,
        linkBase: site + (this.lang === 'en' ? '/en/pot/#' : '/hrniec/#'),
        canDownload: !isNativeApp,
        // denník je zatiaľ len po slovensky
        onSave: this.lang === 'sk' ? (entry, hash) => this.save(entry, hash) : undefined,
        autoSave: hash => pendingSave() === hash,
        remaining: () => this.remaining()
      });
    });
  }

  ngOnDestroy(): void { this.view?.destroy(); }

  private user() { return firstValueFrom(this.auth.getCurrentUser().pipe(take(1))); }

  private async save(entry: PotEntry, hash: string): Promise<boolean> {
    const user = await this.user();
    if (!user) {
      askSave(hash);
      await this.router.navigate(['/login']);
      return false;
    }
    clearSave();   // pred zápisom, aby obnovenie stránky neuložilo to isté druhýkrát
    await firstValueFrom(this.charts.addEntry(user.uid, 'food', {
      name: `${entry.name}, ${entry.amount}`, calories: entry.kcal, protein: entry.protein, carbs: entry.carbs, fats: entry.fats,
      mealType: mealByHour(), category: 'food'
    }));
    this.notify.ok(`Zapísané: ${entry.name}, ${entry.kcal} kcal.`);
    return true;
  }

  private async remaining(): Promise<number | null> {
    const user = await this.user();
    if (!user) return null;
    const ctx = await firstValueFrom(this.ai.getCoachContext(user.uid));
    const target = ctx.profile ? targetCalories(ctx) : 0;
    return target ? target - dayTotals(ctx).calories : null;
  }
}
