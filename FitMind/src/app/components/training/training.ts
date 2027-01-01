import { Component, OnInit, OnDestroy, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatDividerModule } from '@angular/material/divider';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterModule } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { Subscription } from 'rxjs';

import { PaymentService, SubscriptionStatus } from '../../services/payment.service';
import { AuthService } from '../../services/auth.service';
import { NotifyService } from '../../services/notify.service';
import { AiService } from '../../services/ai.service';
import { FitDataService } from '../../services/fit-data.service';
import { GameService } from '../../services/game.service';
import { PlansService } from '../../services/plans.service';
import { Stepper } from '../../Shared/stepper/stepper';
import { CoachContext, EMPTY_ENTRIES, currentWeight } from '../../ai/context';
import { ACTIVITIES } from '../../ai/exercise-db';
import { mondayOf } from '../../ai/meal-planner';
import { LIMITS, Limit, limitsOf } from '../../ai/limits';
import { buildWorkoutPlan } from '../../ai/planner';
import { clipsFor } from '../../moves/find';
import { guideFor } from '../../guides/text';
import { openMoves } from '../moves/move-dialog';
import { dateKey, workoutEntry } from '../../plans/plans';

@Component({
  selector: 'app-training',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatCardModule,
    MatIconModule,
    MatDividerModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    Stepper
  ],
  templateUrl: './training.html',
  styleUrl: './training.scss',
})
export class Training implements OnInit, OnDestroy {
  isLoading = false;
  loadingPlan: string | null = null;
  currentSubscription: SubscriptionStatus | null = null;
  userId: string | null = null;
  isLoggedIn = false;

  /** Pri vypnutých platbách stránka ukazuje osobný tréningový plán. */
  readonly paymentsEnabled: boolean;
  readonly dayOptions = [3, 4, 5];
  private plans = inject(PlansService);
  private data = inject(FitDataService);
  private game = inject(GameService);
  private context = signal<CoachContext>({ profile: null, entries: { ...EMPTY_ENTRIES }, now: new Date() });
  private dialog = inject(MatDialog);
  private now = signal(new Date());
  readonly plan = computed(() => buildWorkoutPlan(this.context(), this.plans.state().train.days || undefined));

  /** Tréningy tohto týždňa aj s tým, čo je v nich hotové. */
  readonly sessions = computed(() => {
    const { done, logged } = this.plans.state().train, now = this.now(), week = dateKey(mondayOf(now));
    const today = now.toLocaleDateString('sk-SK', { weekday: 'long' });
    return this.plan().days.map(day => {
      const key = `${week} ${day.day}`, ticks = done[key] || {};
      const items = day.items.map(item => ({ ...item, done: !!ticks[item.name], clips: clipsFor(item.name), guide: guideFor(item.name)?.id }));
      return { ...day, items, key, today: day.day.toLowerCase() === today, count: items.filter(i => i.done).length, minutes: logged[key] || 0 };
    });
  });
  /** Tréning, pri ktorom sa práve zadáva dĺžka. */
  readonly finishing = signal('');
  readonly minutes = signal(45);
  readonly saving = signal(false);

  private authSubscription?: Subscription;

  constructor(
    private paymentService: PaymentService,
    private authService: AuthService,
    private aiService: AiService,
    private router: Router,
    private notify: NotifyService
  ) {
    this.paymentsEnabled = this.paymentService.enabled;
  }

  ngOnInit(): void {
    this.authSubscription = this.authService.getCurrentUser().subscribe(user => {
      this.isLoggedIn = !!user;
      this.userId = user?.uid || null;

      this.now.set(new Date());
      void this.plans.load(this.userId || '');
      if (this.userId) {
        this.loadSubscriptionStatus();
        this.aiService.getCoachContext(this.userId).subscribe({
          next: ctx => this.context.set(ctx),
          error: () => { /* ostane všeobecný plán */ }
        });
      }
    });
  }

  ngOnDestroy(): void {
    this.authSubscription?.unsubscribe();
  }

  // === TRÉNINGOVÝ PLÁN ===

  setDays(days: number): void { this.plans.change({ train: { days } }); }

  limitName(limit: Limit): string { return LIMITS[limit].on; }

  /** Zrušiť sa dá len to, čo si uložil tréner; tlak zapísaný v profile medzi chorobami tu nezmizne. */
  canDrop(limit: Limit): boolean { return limitsOf(this.context().profile).includes(limit); }

  async dropLimit(limit: Limit): Promise<void> {
    const uid = this.userId, ctx = this.context();
    if (!uid || this.saving()) return;
    const trainingLimits = limitsOf(ctx.profile).filter(l => l !== limit);
    this.saving.set(true);
    try {
      await this.data.saveProfileFields(uid, { trainingLimits });
      this.context.set({ ...ctx, profile: { ...ctx.profile, trainingLimits } });
      this.notify.ok('Zrušené. Začni zľahka a pridávaj postupne.');
    } catch {
      this.notify.error('Nepodarilo sa to uložiť. Skontroluj pripojenie a skús to znova.');
    } finally {
      this.saving.set(false);
    }
  }

  /** Ukážka techniky; do panela ide aj verzia pre fitko, aj s vlastnou váhou. */
  show(clips: ReturnType<typeof clipsFor>): void { openMoves(this.dialog, clips); }

  tick(key: string, name: string, on: boolean): void { this.plans.tick('done', key, name, on); }

  /** Opýta sa na dĺžku, predvyplní bežnú. */
  finish(key: string, name: string): void {
    this.minutes.set(workoutEntry(name).minutes);
    this.finishing.set(key);
  }

  /** Odcvičené zapíše do dnešného denníka, kalórie ráta rovnako ako tréner a panel Pridať záznam. */
  async log(key: string, name: string): Promise<void> {
    const uid = this.userId, minutes = this.minutes();
    if (!uid || this.saving()) return;
    if (!(minutes > 0)) return this.notify.error('Zadaj, koľko minút si cvičil.');
    this.saving.set(true);
    const { type } = workoutEntry(name), met = ACTIVITIES.find(a => a.name === type)?.met || 5;
    try {
      await this.data.addEntry(uid, 'exercise', {
        type, duration: minutes, intensity: 'medium', caloriesBurned: Math.round(met * (currentWeight(this.context()) || 75) * minutes / 60)
      });
      this.plans.change({ train: { logged: { [key]: minutes } } });
      this.finishing.set('');
      this.notify.ok(this.game.withNews(`Zapísané: ${name}, ${minutes} min.`));
    } catch {
      this.notify.error('Tréning sa nepodarilo zapísať. Skontroluj pripojenie a skús to znova.');
    } finally {
      this.saving.set(false);
    }
  }

  // === PLATBY (aktívne len pri paymentsEnabled) ===

  loadSubscriptionStatus(): void {
    if (!this.userId) return;

    this.paymentService.getPaymentStatus(this.userId).subscribe({
      next: (response) => {
        this.currentSubscription = response.subscription;
      },
      error: (err) => {
        console.error('Error loading subscription status:', err);
      }
    });
  }

  buyPlan(planType: string): void {
    if (!this.isLoggedIn) {
      this.notify.error('Najprv sa prihlás, potom si vyber plán.');
      this.router.navigate(['/login']);
      return;
    }

    if (planType === 'free') {
      return;
    }

    const isSubscriptionPlan = planType === 'basic' || planType === 'pro';
    if (this.currentSubscription?.status === 'active' &&
      this.currentSubscription?.plan_type === planType &&
      isSubscriptionPlan) {
      this.openCustomerPortal();
      return;
    }

    this.isLoading = true;
    this.loadingPlan = planType;

    this.paymentService.createCheckoutSession(planType).subscribe({
      next: (response) => {
        window.location.href = response.url;
      },
      error: (err) => {
        this.isLoading = false;
        this.loadingPlan = null;
        console.error('Error creating checkout session:', err);
        this.notify.error('Platbu sa nepodarilo otvoriť. Skús to znova.');
      }
    });
  }

  openCustomerPortal(): void {
    this.isLoading = true;

    this.paymentService.getCustomerPortalUrl().subscribe({
      next: (response) => {
        window.location.href = response.url;
      },
      error: (err) => {
        this.isLoading = false;
        console.error('Error opening customer portal:', err);
        this.notify.error('Správu predplatného sa nepodarilo otvoriť.');
      }
    });
  }

  hasPlan(planType: string): boolean {
    if (!this.currentSubscription) return false;

    if (planType === 'free') {
      const hasPaidPlan = Object.values(this.currentSubscription.active_plans || {}).some(p => p.status === 'active');
      return !hasPaidPlan;
    }

    const plan = this.currentSubscription.active_plans?.[planType];
    return plan?.status === 'active';
  }

  getButtonText(planType: string): string {
    if (this.hasPlan(planType)) {
      if (planType === 'basic' || planType === 'pro') {
        return 'SPRAVOVAŤ PREDPLATNÉ';
      }
      return 'AKTÍVNE';
    }
    return planType === 'free' ? 'ZVOLIŤ FREE' : 'KÚPIŤ PLÁN';
  }

  isButtonDisabled(planType: string): boolean {
    if (this.isLoading && this.loadingPlan !== planType) return true;

    if (this.hasPlan(planType)) {
      if (planType === 'basic' || planType === 'pro') return false;
      return true;
    }

    return false;
  }
}
