import { Component, OnDestroy, OnInit } from '@angular/core';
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
import { CoachContext, EMPTY_ENTRIES, targetCalories } from '../../ai/context';
import { DayPlan, MenuOptions, PlannedIngredient, buildDayPlan, ingredientText, planGap } from '../../ai/meal-planner';

type Diet = 'all' | 'vegetarian' | 'vegan';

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
  /** Jedálniček vypočítaný z profilu používateľa (kalorický cieľ, diéta). */
  plan: DayPlan | null = null;
  /** Profil sa nenačítal: plán nevie o alergiách ani o cieli. */
  profileFailed = false;
  /** Cieľ je z údajov človeka, nie všeobecných 2000 kcal. */
  personal = false;
  loading = false;
  mealsPerDay = 4;
  diet: Diet = 'all';
  readonly mealOptions = [3, 4, 5];
  readonly dietOptions: Array<{ value: Diet; label: string }> = [
    { value: 'all', label: 'Všetko' },
    { value: 'vegetarian', label: 'Vegetariánsky' },
    { value: 'vegan', label: 'Vegánsky' }
  ];

  private context: CoachContext = { profile: null, entries: { ...EMPTY_ENTRIES }, now: new Date() };
  private uid = '';
  private userSubscription?: Subscription;

  constructor(private authService: AuthService, private aiService: AiService) { }

  ngOnInit(): void {
    // the plan waits for the profile, so it never shows a generic 2000 kcal first
    this.userSubscription = this.authService.getCurrentUser().subscribe(user => {
      this.uid = user?.uid || '';
      if (!this.uid) { this.regenerate(); return; }
      this.load();
    });
  }

  /** Načíta profil a poskladá plán; pri výpadku sa dá skúsiť znova. */
  load(): void {
    if (this.loading) return;
    const uid = this.uid;
    this.loading = true;
    this.aiService.getCoachContext(uid).subscribe({
      next: ctx => { this.loading = false; if (uid === this.uid) this.use(ctx, !!ctx.profileFailed); },
      error: () => { this.loading = false; this.use(this.context, true); }
    });
  }

  private use(ctx: CoachContext, failed: boolean): void {
    this.context = ctx;
    this.profileFailed = failed;
    this.personal = !failed && !!targetCalories(ctx);
    this.regenerate();
  }

  ngOnDestroy(): void {
    this.userSubscription?.unsubscribe();
  }

  regenerate(): void {
    const opts: MenuOptions = {
      mealsPerDay: this.mealsPerDay,
      vegetarian: this.diet === 'vegetarian',
      vegan: this.diet === 'vegan'
    };
    this.plan = buildDayPlan(this.context, opts);
  }

  /** Koľko kcal do cieľa chýba (+) alebo prebýva (−), malý rozdiel je 0. */
  get gap(): number {
    return this.plan ? planGap(this.plan) : 0;
  }

  setMeals(count: number): void {
    this.mealsPerDay = count;
    this.regenerate();
  }

  setDiet(diet: Diet): void {
    this.diet = diet;
    this.regenerate();
  }

  ingredients(list: PlannedIngredient[]): string {
    return list.map(ingredientText).join(', ');
  }
}
