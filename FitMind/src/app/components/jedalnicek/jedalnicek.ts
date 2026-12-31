import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';

import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatDividerModule } from '@angular/material/divider';
import { MatChipsModule } from '@angular/material/chips';
import { MatButtonModule } from '@angular/material/button';

import { AuthService } from '../../services/auth.service';
import { AiService } from '../../services/ai.service';
import { PlansService } from '../../services/plans.service';
import { CoachContext, EMPTY_ENTRIES, targetCalories } from '../../ai/context';
import { profileDiets } from '../../ai/diet';
import { PlannedIngredient, amountText, ingredientText, mondayOf, planGap, shoppingList } from '../../ai/meal-planner';
import { MenuPrefs, addDays, dateKey, mealsPerDay, weekMenu } from '../../plans/plans';

type View = 'today' | 'tomorrow' | 'week' | 'next';
type Toggle = 'highProtein' | 'noLactose' | 'noGluten';

const SHORT = ['Ne', 'Po', 'Ut', 'St', 'Št', 'Pi', 'So'];

@Component({
  selector: 'app-jedalnicek',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatIconModule,
    MatDividerModule,
    MatChipsModule,
    MatButtonModule,
    RouterModule
  ],
  templateUrl: './jedalnicek.html',
  styleUrl: './jedalnicek.scss'
})
export class JedalnicekComponent implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private aiService = inject(AiService);
  private plans = inject(PlansService);

  readonly mealOptions = [3, 4, 5];
  readonly dietOptions: Array<{ value: MenuPrefs['diet']; label: string }> = [
    { value: 'all', label: 'Všetko' },
    { value: 'vegetarian', label: 'Vegetariánsky' },
    { value: 'vegan', label: 'Vegánsky' }
  ];
  readonly toggles: Array<{ key: Toggle; label: string; diet?: string }> = [
    { key: 'highProtein', label: 'Viac bielkovín' },
    { key: 'noLactose', label: 'Bez laktózy', diet: 'bez laktózy' },
    { key: 'noGluten', label: 'Bez lepku', diet: 'bez lepku' }
  ];
  readonly views: Array<{ id: View; label: string }> = [
    { id: 'today', label: 'Dnes' }, { id: 'tomorrow', label: 'Zajtra' },
    { id: 'week', label: 'Tento týždeň' }, { id: 'next', label: 'Budúci týždeň' }
  ];

  /** Kým sa nenačíta profil, plán sa neukazuje: všeobecných 2000 kcal by len bliklo. */
  readonly ready = signal(false);
  /** Profil sa nenačítal: plán nevie o alergiách ani o cieli. */
  readonly profileFailed = signal(false);
  readonly loading = signal(false);
  readonly view = signal<View>('today');
  /** Vybraný deň v týždennom zobrazení, 0 = pondelok. */
  readonly weekday = signal((new Date().getDay() + 6) % 7);

  private readonly now = signal(new Date());
  private readonly context = signal<CoachContext>({ profile: null, entries: { ...EMPTY_ENTRIES }, now: new Date() });
  readonly menu = computed(() => this.plans.state().menu);

  /** Cieľ je z údajov človeka, nie všeobecných 2000 kcal. */
  readonly personal = computed(() => !this.profileFailed() && !!targetCalories(this.context()));
  readonly meals = computed(() => mealsPerDay(this.context(), this.menu()));
  /** Čo má človek v profile, platí vždy a vypnúť sa tu nedá. */
  readonly fromProfile = computed(() => profileDiets(this.context()));
  readonly wide = computed(() => this.view() === 'week' || this.view() === 'next');

  /** Dni, medzi ktorými sa dá prepínať (týždeň), alebo jediný deň. */
  readonly days = computed(() => {
    const view = this.view(), now = this.now();
    const start = view === 'tomorrow' ? addDays(now, 1) : view === 'next' ? addDays(mondayOf(now), 7) : now;
    const week = weekMenu(this.context(), this.menu(), start);
    const list = this.wide() ? week : [week[(start.getDay() + 6) % 7]];
    return list.map(d => ({ ...d, key: dateKey(d.date), weekday: SHORT[d.date.getDay()], day: `${d.date.getDate()}. ${d.date.getMonth() + 1}.` }));
  });
  readonly shown = computed(() => this.days()[this.wide() ? this.weekday() : 0]);
  readonly plan = computed(() => this.shown().plan);
  /** Koľko kcal do cieľa chýba (+) alebo prebýva (−), malý rozdiel je 0. */
  readonly gap = computed(() => planGap(this.plan()));
  readonly title = computed(() => {
    const day = this.shown().date.toLocaleDateString('sk-SK', { weekday: 'long', day: 'numeric', month: 'numeric' });
    const when = this.view() === 'today' ? 'dnes' : this.view() === 'tomorrow' ? 'zajtra' : day;
    return `${this.personal() ? 'Tvoj jedálniček' : 'Všeobecný jedálniček'} na ${when}`.replace('na streda', 'na stredu').replace('na sobota', 'na sobotu').replace('na nedeľa', 'na nedeľu');
  });

  // --- Nákupný zoznam ---
  private readonly shopKey = computed(() => this.days()[0].key + (this.wide() ? '-tyzden' : ''));
  readonly shopping = computed(() => {
    const bought = this.plans.state().bought[this.shopKey()] || {};
    return shoppingList({ days: this.days().map(d => d.plan) }).map(item => ({ name: item.name, amount: amountText(item), done: !!bought[item.name] }));
  });
  readonly boughtCount = computed(() => this.shopping().filter(i => i.done).length);
  readonly shopFor = computed(() => ({ today: 'na dnes', tomorrow: 'na zajtra', week: 'na tento týždeň', next: 'na budúci týždeň' })[this.view()]);

  private uid = '';
  private userSubscription?: Subscription;

  ngOnInit(): void {
    this.userSubscription = this.authService.getCurrentUser().subscribe(user => {
      this.uid = user?.uid || '';
      if (this.uid) this.load();
      else { void this.plans.load(''); this.ready.set(true); }
    });
  }

  /** Načíta profil a nastavenia; pri výpadku sa dá skúsiť znova. */
  load(): void {
    if (this.loading()) return;
    const uid = this.uid;
    this.loading.set(true);
    const done = (ctx: CoachContext, failed: boolean) => prefs.then(() => {
      this.loading.set(false);
      if (uid !== this.uid) return;
      this.now.set(new Date());
      this.context.set(ctx);
      this.profileFailed.set(failed);
      this.ready.set(true);
    });
    const prefs = this.plans.load(uid);
    this.aiService.getCoachContext(uid).subscribe({
      next: ctx => done(ctx, !!ctx.profileFailed),
      error: () => done(this.context(), true)
    });
  }

  ngOnDestroy(): void {
    this.userSubscription?.unsubscribe();
  }

  /** Iný návrh len na zobrazený deň, zvyšok týždňa ostane, ako bol. */
  regenerate(): void {
    const key = this.shown().key;
    this.plans.change({ menu: { swap: { [key]: (this.menu().swap[key] || 0) + 1 } } });
  }

  setMeals(meals: number): void { this.plans.change({ menu: { meals } }); }
  setDiet(diet: MenuPrefs['diet']): void { this.plans.change({ menu: { diet } }); }
  toggle(key: Toggle): void { this.plans.change({ menu: { [key]: !this.menu()[key] } }); }

  buy(name: string, on: boolean): void { this.plans.tick('bought', this.shopKey(), name, on); }

  ingredients(list: PlannedIngredient[]): string {
    return list.map(ingredientText).join(', ');
  }
}
