import { Router, RouterModule } from '@angular/router';
import { A11yModule } from '@angular/cdk/a11y';
import { AfterViewChecked, Component, ElementRef, HostListener, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatIconModule } from '@angular/material/icon';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { SK_DATE_PROVIDERS } from '../../Shared/date-sk/date-sk';
import { csvDay, toCsv } from './csv';
import { QuickAdd } from '../quick-add/quick-add';
import { MAX_DAYS, Period, customPeriod, limitRange } from './period';
import { GameCard } from '../../Shared/game-card/game-card';
import { BodyCard } from '../../Shared/body-card/body-card';
import { InstallCard } from '../../Shared/install-card/install-card';
import { NgxEchartsModule } from 'ngx-echarts';
import { trigger, state, style, transition, animate } from '@angular/animations';
import { filter, switchMap } from 'rxjs';
import { NotifyService } from '../../services/notify.service';
import { AuthService } from '../../services/auth.service';
import { UserFitnessService } from '../../services/user-fitness.service';
import { ChartsService, ENTRY_LIMIT } from '../../services/charts.service';
import { PaymentService, SubscriptionStatus } from '../../services/payment.service';
import { UserProfile } from '../../models/user-profile.interface';
import { FoodEntry, WorkoutEntry, WeightEntry, MoodEntry, SleepEntry, StressEntry } from '../../models/user-fitness-data.interface';
import { CoachContext, EMPTY_ENTRIES, bmi, bmiLabel, careful, currentWeight, proteinTarget, targetCalories } from '../../ai/context';
import { AiService } from '../../services/ai.service';
import { dayKey } from '../../ai/text';
import { Insight, moodInsight, sleepInsight, stepsOn, weightInsight } from './insights';
import { FitDataService } from '../../services/fit-data.service';
import { FRESH_MS } from '../../services/entry-cache';
import { isEmptyChart, chartLabel, dayBarChart, lineChart, pieChart } from './dashboard-charts';
import { User } from '@angular/fire/auth';

type PeriodId = 'today' | 'week' | 'month' | 'custom';

/** Koľko záznamov sa kreslí v paneli naraz. */
const PANEL_STEP = 100;

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule, FormsModule, NgxEchartsModule, RouterModule,
    MatButtonModule, MatFormFieldModule, MatInputModule,
    MatSelectModule, MatTableModule, MatIconModule,
    MatDatepickerModule, A11yModule, InstallCard, QuickAdd, BodyCard, GameCard
  ],
  providers: [SK_DATE_PROVIDERS],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.scss'],
  animations: [
    trigger('slideIn', [
      transition(':enter', [
        style({ transform: 'translateX(100%)' }),
        animate('300ms ease-out', style({ transform: 'translateX(0)' }))
      ]),
      transition(':leave', [
        animate('300ms ease-in', style({ transform: 'translateX(100%)' }))
      ])
    ])
  ]
})
export class DashboardComponent implements OnInit, AfterViewChecked {
  currentUser: User | null = null;
  userId = '';
  userProfile: UserProfile | null = null;
  loading = true;
  showEmailVerificationBanner = false;

  // Grafy
  daysChart: any = {};
  dayAverage: { value: number; diff: number } | null = null;
  private caloriesByDay: Record<string, number> = {};
  caloriesChart: any = {};
  calorieCategoryChart: any = {};
  exerciseChart: any = {};
  moodChart: any = {};
  stressChart: any = {};
  sleepChart: any = {};
  weightChart: any = {};

  // Detailné záznamy
  recentFoodEntries: FoodEntry[] = [];
  /** Jedlá za týždeň: graf dní ho ukazuje, aj keď je zvolený len dnešok. */
  private weekFood: FoodEntry[] = [];
  private panelWeek = false;
  private loadedDay = '';
  /** Jedlá pre ponuku „Naposledy“, nezávislé od zvoleného obdobia. */
  latestFood: FoodEntry[] = [];
  recentWorkoutEntries: WorkoutEntry[] = [];
  recentWeightEntries: WeightEntry[] = [];
  recentMoodEntries: MoodEntry[] = [];
  recentSleepEntries: SleepEntry[] = [];
  recentStressEntries: StressEntry[] = [];

  // Zobrazenie detailného panelu
  showDetailsPanel = false;
  /** Koľko záznamov je v paneli vidno; ďalšie pridá tlačidlo pod nimi. */
  panelLimit = PANEL_STEP;
  @ViewChild('panelClose') private panelClose?: ElementRef<HTMLButtonElement>;
  selectedDetailType: 'food' | 'exercise' | 'weight' | 'mood' | 'sleep' | 'stress' | null = null;

  // 🆕 Denné štatistiky
  todayStats = {
    calories: { consumed: 0, target: 2000, remaining: 2000 },
    protein: { eaten: 0, target: 0 },
    exercise: { minutes: 0, target: 30, burned: 0, steps: 0 }
  };

  /** Posledná zapísaná váha (nie tá z registrácie) a BMI z nej. */
  body = { weight: 0, bmi: 0, label: '', healthy: true };
  /** Denník sa nenačítal: nuly na obrazovke by vyzerali ako prázdny deň. */
  failed = false;
  private loadedAt = 0;

  // 🗓️ FILTROVANIE OBDOBIA
  /** Označená záložka. Pri „Vlastné“ platí až po tlačidle Použiť, dovtedy karty ukazujú `applied`. */
  selectedPeriod: PeriodId = 'week';
  private applied: PeriodId = 'week';
  periodOptions = [
    { id: 'today', label: 'Dnes', days: 1 },
    { id: 'week', label: '7 dní', days: 7 },
    { id: 'month', label: '30 dní', days: 30 },
    { id: 'custom', label: 'Vlastné', days: 0 }
  ];

  // Vlastný rozsah dátumov: draft je to, čo je v poliach, customDate to, čo platí
  draftFrom: Date | null = null;
  draftTo: Date | null = null;
  customDateFrom: Date | null = null;
  customDateTo: Date | null = null;
  showCustomDatePicker = false;

  // Premium
  isPremium = false;
  subscription: SubscriptionStatus | null = null;

  constructor(
    private authService: AuthService,
    private userFitnessService: UserFitnessService,
    private chartsService: ChartsService,
    private paymentService: PaymentService,
    private aiService: AiService,
    private notify: NotifyService,
    private dialog: MatDialog,
    private router: Router,
    private data: FitDataService
  ) { }

  ngOnInit(): void {
    this.authService.getCurrentUser().subscribe(user => {
      this.currentUser = user;
      this.userId = user?.uid || '';

      // Skontroluj či má overený email (iba pre email/password users)
      if (user && user.providerData.some(p => p?.providerId === 'password')) {
        this.showEmailVerificationBanner = !user.emailVerified;
      }

      if (this.userId) {
        this.loadUserProfile();
        this.refreshAllData();
      } else {
        this.loading = false;
      }
    });
  }

  // === PREMIUM FUNKCIE ===

  loadSubscriptionStatus(): void {
    if (!this.userId) return;
    this.paymentService.getPaymentStatus(this.userId).subscribe({
      next: (response) => {
        this.subscription = response.subscription;
        this.isPremium = this.paymentService.hasPaidPlan(response.subscription);
      },
      error: () => {
        this.isPremium = false;
      }
    });
  }

  exportToCSV(): void {
    if (!this.isPremium) {
      this.notify.error('Export dát je súčasťou plateného plánu.');
      return;
    }

    const rows: unknown[][] = [
      ['Typ', 'Dátum', 'Názov/Typ', 'Hodnota', 'Detaily'],
      ...this.recentFoodEntries.map(e => ['Jedlo', csvDay(e.timestamp), e.name, `${e.calories} kcal`, `B: ${e.protein || 0} g, S: ${e.carbs || 0} g, T: ${e.fats || 0} g`]),
      ...this.recentWorkoutEntries.map(e => ['Tréning', csvDay(e.timestamp), e.type, `${e.duration} min`, e.intensity]),
      ...this.recentWeightEntries.map(e => ['Váha', csvDay(e.timestamp), '', `${e.weight} kg`, '']),
      ...this.recentMoodEntries.map(e => ['Nálada', csvDay(e.timestamp), '', `${e.score}/10`, e.note]),
      ...this.recentSleepEntries.map(e => ['Spánok', csvDay(e.timestamp), '', `${e.hours} h`, e.quality]),
      ...this.recentStressEntries.map(e => ['Stres', csvDay(e.timestamp), '', `${e.level}/10`, e.source])
    ];

    const blob = new Blob(['\ufeff' + toCsv(rows)], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `fitmind-export-${csvDay(new Date())}.csv`;
    link.click();
  }

  resendVerificationEmail(): void {
    this.authService.sendVerificationEmail().subscribe({
      next: () => {
        this.notify.ok('Overovací e-mail je odoslaný. Pozri si schránku.');
      },
      error: () => {
        this.notify.error('E-mail sa nepodarilo odoslať. Skús to znova neskôr.');
      }
    });
  }

  dismissEmailBanner(): void {
    this.showEmailVerificationBanner = false;
  }

  loadUserProfile(): void {
    this.userFitnessService.getUserProfile(this.userId).subscribe({
      next: profile => {
        this.userProfile = profile;
        if (profile) {
          // first from the profile alone, then from the coach's full context (latest logged weight included),
          // so the dashboard shows the same daily target as the coach and the meal plan
          this.applyContext({ profile, entries: { ...EMPTY_ENTRIES }, now: new Date() });
          this.loadContext();
        } else {
          // účet bez profilu (nedokončená registrácia): bez neho nie je z čoho rátať ciele
          this.router.navigate(['/complete-profile']);
        }
      },
      error: () => {
        // Profile might not exist yet or permission denied
        // This is OK for new users
      }
    });
  }

  private loadContext(): void {
    this.aiService.getCoachContext(this.userId).subscribe({
      next: ctx => this.applyContext(ctx),
      error: () => { /* the profile-only target stays */ }
    });
  }

  /** Po zápise alebo zmazaní záznamu: grafy, a s novou váhou aj postava a denný cieľ. */
  onDiaryChange(): void {
    this.refreshAllData();
    if (this.userProfile) this.loadContext();
  }

  /** Appka otvorená cez polnoc by ďalej ukazovala včerajšok ako dnešok, a na počítači by chýbalo, čo sa zapísalo v mobile. */
  @HostListener('document:visibilitychange')
  @HostListener('window:focus')
  onReturn(): void {
    if (!this.userId || document.visibilityState !== 'visible') return;
    // po chvíli preč mohlo niečo pribudnúť z iného zariadenia; pri krátkom prepnutí okna sa nečíta nič
    if (this.loadedDay === dayKey(new Date()) && Date.now() - this.loadedAt < FRESH_MS) return;
    this.reload();
  }

  /** Načíta denník zo servera znova, bez blikania kostry. */
  reload(): void {
    this.data.refresh();
    this.refreshAllData(true);
    this.loadUserProfile();
  }

  private applyContext(ctx: CoachContext): void {
    this.todayStats.calories.target = targetCalories(ctx) || 2000;
    this.todayStats.protein.target = proteinTarget(ctx);
    const value = bmi(ctx);
    const care = careful(ctx);
    this.body = { weight: currentWeight(ctx), bmi: value, label: bmiLabel(value), healthy: !care || care === 'thin' };
    this.updateRemaining();
    this.buildDaysChart();
  }

  private updateRemaining(): void {
    const c = this.todayStats.calories;
    c.remaining = Math.max(0, c.target - c.consumed);
  }

  /** Stĺpec za každý deň zvoleného obdobia; priemer ráta len ukončené dni so záznamom. */
  private buildDaysChart(): void {
    const { length, until } = this.period;
    const count = Math.min(MAX_DAYS, length);
    const days = Array.from({ length: count }, (_, i) => {
      const date = until ? new Date(until) : new Date();
      date.setDate(date.getDate() - (count - 1 - i));
      return { date, value: this.caloriesByDay[dayKey(date)] || 0 };
    });
    this.daysChart = dayBarChart(days, this.todayStats.calories.target);
    const logged = (until ? days : days.slice(0, -1)).filter(d => d.value > 0);
    const average = logged.reduce((sum, d) => sum + d.value, 0) / (logged.length || 1);
    this.dayAverage = logged.length
      ? { value: Math.round(average), diff: Math.round(average - this.todayStats.calories.target) }
      : null;
  }

  // 🆕 Počítaj percentá
  getPercentage(current: number, target: number): number {
    if (target === 0) return 0;
    return Math.min((current / target) * 100, 100);
  }

  // 🆕 Aktuálny dátum
  getCurrentDateMessage(): string {
    const today = new Date();
    const days = ['Nedeľa', 'Pondelok', 'Utorok', 'Streda', 'Štvrtok', 'Piatok', 'Sobota'];
    const months = ['januára', 'februára', 'marca', 'apríla', 'mája', 'júna',
      'júla', 'augusta', 'septembra', 'októbra', 'novembra', 'decembra'];
    return `${days[today.getDay()]}, ${today.getDate()}. ${months[today.getMonth()]} ${today.getFullYear()}`;
  }

  /** Zvolené obdobie. Graf dní má aspoň týždeň, vlastný rozsah presne toľko, koľko si vybral. */
  get period(): Period {
    if (this.applied === 'custom' && this.customDateFrom && this.customDateTo) {
      return customPeriod(new Date(this.customDateFrom), new Date(this.customDateTo));
    }
    const days = this.periodOptions.find(o => o.id === this.applied)?.days || 7;
    return { days, length: Math.max(7, days), until: null };
  }

  // Zmena obdobia
  onPeriodChange(period: string): void {
    this.selectedPeriod = period as PeriodId;
    setTimeout(() => this.movePeriodPill(true));

    if (period === 'custom') {
      this.draftFrom = this.customDateFrom;
      this.draftTo = this.customDateTo;
      this.showCustomDatePicker = true;
    } else {
      this.showCustomDatePicker = false;
      this.applied = this.selectedPeriod;
      this.refreshAllData();
    }
  }

  // Aplikovať vlastný rozsah dátumov
  applyCustomDateRange(): void {
    // nečitateľný dátum dá pole ako null, takisto prázdne pole
    if (!this.draftFrom || !this.draftTo) {
      this.notify.error('Vyplň oba dátumy, napríklad 6. 12. 2026.');
      return;
    }
    if (this.draftFrom > this.draftTo) {
      this.notify.error('Dátum „Od“ je neskôr ako „Do“. Prehoď ich.');
      return;
    }
    if (this.draftFrom > new Date()) {
      this.notify.error('Tieto dni ešte neboli. Vyber dátum najneskôr dnes.');
      return;
    }
    const range = limitRange(this.draftFrom, this.draftTo);
    this.customDateFrom = range.from;
    this.customDateTo = range.to;
    this.applied = 'custom';
    if (range.shortened) this.notify.ok(`Naraz sa dá zobraziť najviac ${MAX_DAYS} dní, začiatok som posunul.`);
    this.showCustomDatePicker = false;
    this.refreshAllData();
  }

  // Získaj popis aktuálneho obdobia
  getPeriodLabel(): string {
    const opt = this.periodOptions.find(o => o.id === this.applied);
    if (opt && opt.id !== 'custom') return opt.label;
    if (this.customDateFrom && this.customDateTo) {
      const from = new Date(this.customDateFrom).toLocaleDateString('sk-SK');
      const to = new Date(this.customDateTo).toLocaleDateString('sk-SK');
      return `${from} – ${to}`;
    }
    return 'Vlastné';
  }


  // ===== KARTY GRAFOV =====
  // Všetky grafy majú rovnakú kartu: ikona, názov, obdobie, počet záznamov, graf alebo prázdny stav.
  private get daysFood(): FoodEntry[] { return this.applied === 'today' ? this.weekFood : this.recentFoodEntries; }

  private notes: { sleep: Insight | null; mood: Insight | null } = { sleep: null, mood: null };

  get chartCards() {
    const period = this.getPeriodLabel();
    return [
      { key: 'days', icon: 'bar_chart', title: 'Kalórie po dňoch', period: this.applied === 'today' ? '7 dní' : period, option: this.daysChart, detail: 'food' as const, count: this.daysFood.length, wide: true, average: this.dayAverage, empty: 'Zapíš prvé jedlo a uvidíš, ako sa darí držať denný cieľ.' },
      { key: 'meals', icon: 'restaurant', title: 'Kalórie podľa jedla', period, option: this.caloriesChart, detail: 'food' as const, count: this.recentFoodEntries.length, empty: 'Zapíš prvé jedlo a uvidíš, ako sa kalórie delia medzi raňajky, obed a večeru.' },
      { key: 'category', icon: 'local_drink', title: 'Jedlo a nápoje', period, option: this.calorieCategoryChart, detail: 'food' as const, count: this.recentFoodEntries.length, empty: 'Pomer kalórií z jedla a z nápojov sa ukáže po prvom zázname.' },
      { key: 'exercise', icon: 'fitness_center', title: 'Cvičenie podľa typu', period, option: this.exerciseChart, detail: 'exercise' as const, count: this.recentWorkoutEntries.length, empty: 'Zapíš tréning a uvidíš, koľko minút dávaš kardiu, sile či strečingu.' },
      { key: 'sleep', icon: 'bedtime', title: 'Spánok', period, option: this.sleepChart, detail: 'sleep' as const, note: this.notes.sleep, count: this.recentSleepEntries.length, empty: 'Zapisuj hodiny spánku a uvidíš, ako sa menia.' },
      { key: 'weight', icon: 'monitor_weight', title: 'Vývoj váhy', period: 'Posledných 90 dní', option: this.weightChart, detail: 'weight' as const, note: weightInsight(this.body.weight, this.userProfile?.targetWeight || 0), count: this.recentWeightEntries.length, wide: true, empty: 'Zaznamenaj váhu aspoň raz týždenne a tu uvidíš svoj trend.' },
      { key: 'mood', icon: 'mood', title: 'Nálada', period: 'Posledných 30 dní', option: this.moodChart, detail: 'mood' as const, note: this.notes.mood, count: this.recentMoodEntries.length, empty: 'Ohodnoť náladu od 1 do 10 a uvidíš jej priebeh.' },
      { key: 'stress', icon: 'psychology', title: 'Úroveň stresu', period: 'Posledných 30 dní', option: this.stressChart, detail: 'stress' as const, count: this.recentStressEntries.length, empty: 'Zapisuj stres od 1 do 10 a uvidíš, kedy je ho najviac.' }
    ];
  }

  // ===== PREPÍNAČ OBDOBIA (posuvná pilulka, transitions.dev „Tabs sliding“) =====
  @ViewChild('periodBar') periodBar?: ElementRef<HTMLElement>;
  private pillReady = false;

  ngAfterViewChecked(): void {
    // Prvé umiestnenie bez animácie, potom už len pri zmene
    if (!this.pillReady && this.periodBar) {
      this.pillReady = this.movePeriodPill(false);
    }
  }

  @HostListener('window:resize')
  onResize(): void { this.movePeriodPill(false); }

  movePeriodPill(animate = true): boolean {
    const bar = this.periodBar?.nativeElement;
    const pill = bar?.querySelector<HTMLElement>('.period-pill');
    const tab = bar?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!bar || !pill || !tab || !tab.offsetWidth) return false;
    if (!animate) pill.style.transition = 'none';
    pill.style.transform = `translateX(${tab.offsetLeft}px)`;
    pill.style.width = `${tab.offsetWidth}px`;
    if (!animate) { void pill.offsetWidth; pill.style.transition = ''; }
    return true;
  }

  refreshAllData(quiet = false): void {
    if (!this.userId) return;
    this.loading = !quiet;
    this.failed = false;
    this.loadedDay = dayKey(new Date());
    this.loadedAt = Date.now();
    const { days, until } = this.period;
    let completed = 0;
    const total = 6; // dnešok, dni, graf jedla, graf cvičenia, záznamy jedla, záznamy cvičenia

    const checkDone = () => {
      completed++;
      if (completed >= total) {
        this.loading = false;
      }
    };

    // 1. Dnešok
    this.chartsService.getStats(this.userId, 1).subscribe({
      next: ({ calories, exercise }) => {
        this.todayStats.calories.consumed = Math.round(calories.total || 0);
        this.todayStats.protein.eaten = calories.protein || 0;
        this.todayStats.exercise.minutes = Math.round(exercise.total_minutes || 0);
        this.todayStats.exercise.burned = Math.round(exercise.total_calories || 0);
        this.updateRemaining();
        checkDone();
      },
      error: () => { this.failed = true; checkDone(); }
    });

    // 2. Kalórie po dňoch (aspoň týždeň, aj keď je zvolený len dnešok)
    this.chartsService.getChartData(this.userId, 'calories', Math.max(7, days), until).subscribe({
      next: data => {
        this.caloriesByDay = data.data.by_day || {};
        this.buildDaysChart();
        checkDone();
      },
      error: () => checkDone()
    });

    // 3. Grafy - Jedlo
    this.chartsService.getChartData(this.userId, 'calories', days, until).subscribe({
      next: data => {
        this.caloriesChart = this.createPieChart(data.data.by_meal || {}, 'Kalórie podľa jedla');
        this.calorieCategoryChart = this.createPieChart(data.data.by_category || {}, 'Stravovací pomer');
        checkDone();
      },
      error: () => checkDone()
    });

    // 4. Grafy - Cvičenie
    this.chartsService.getChartData(this.userId, 'exercise', days, until).subscribe({
      next: data => {
        this.exerciseChart = this.createPieChart(data.data.by_type || {}, 'Cvičenie podľa typu', 'min');
        checkDone();
      },
      error: () => checkDone()
    });

    // 5. Posledné záznamy - Jedlo
    this.chartsService.getEntries(this.userId, 'food', days, ENTRY_LIMIT, until).subscribe({
      next: (entries: any) => { this.recentFoodEntries = entries; checkDone(); },
      error: () => checkDone()
    });

    // 6. Posledné záznamy - Cvičenie
    this.chartsService.getEntries(this.userId, 'exercise', days, ENTRY_LIMIT, until).subscribe({
      next: (entries: any) => { this.recentWorkoutEntries = entries; checkDone(); },
      error: () => checkDone()
    });

    // Ostatné záznamy (Váha, Nálada, Spánok, Stres) - na pozadí
    this.loadRemainingEntries();

    // Na pozadí (neblokuje loading)
    this.loadExtraCharts();
    this.loadSubscriptionStatus();

    // Poistka proti zaseknutiu
    setTimeout(() => { if (this.loading) this.loading = false; }, 5000);
  }

  // Načítaj zvyšné záznamy na pozadí. Váha, nálada a stres majú pevné obdobie, ktoré píše ich karta.
  loadRemainingEntries(): void {
    const { days, until } = this.period;
    this.chartsService.getEntries(this.userId, 'weight', 90, ENTRY_LIMIT).subscribe((res: any) => this.recentWeightEntries = res);
    this.chartsService.getEntries(this.userId, 'mood', 30, ENTRY_LIMIT).subscribe((res: any) => { this.recentMoodEntries = res; this.notes.mood = moodInsight(res); });
    this.chartsService.getEntries(this.userId, 'sleep', days, ENTRY_LIMIT, until).subscribe((res: any) => this.recentSleepEntries = res);
    this.chartsService.getEntries(this.userId, 'sleep', 30, ENTRY_LIMIT).subscribe((res: any) => this.notes.sleep = sleepInsight(res));
    this.chartsService.getEntries(this.userId, 'exercise', 1, ENTRY_LIMIT).subscribe((res: any) => this.todayStats.exercise.steps = stepsOn(res));
    this.chartsService.getEntries(this.userId, 'stress', 30, ENTRY_LIMIT).subscribe((res: any) => this.recentStressEntries = res);
    this.chartsService.getEntries(this.userId, 'food', 30, 60).subscribe((res: any) => this.latestFood = res);
    if (this.applied === 'today') this.chartsService.getEntries(this.userId, 'food', 7, ENTRY_LIMIT).subscribe((res: any) => this.weekFood = res);
  }

  // Načítaj zvyšné grafy (Váha, Nálada, Stres, Spánok) na pozadí
  loadExtraCharts(): void {
    const { days, until } = this.period;

    this.chartsService.getChartData(this.userId, 'mood', 30).subscribe({
      next: data => this.moodChart = this.createLineChart(data.data.trend || [], 'Nálada', 'score', '/ 10', [0, 10]),
      error: () => this.moodChart = this.createLineChart([], 'Nálada', 'score')
    });
    this.chartsService.getChartData(this.userId, 'stress', 30).subscribe({
      next: data => this.stressChart = this.createLineChart(data.data.trend || [], 'Stres', 'level', '/ 10', [0, 10]),
      error: () => this.stressChart = this.createLineChart([], 'Stres', 'level')
    });
    this.chartsService.getChartData(this.userId, 'sleep', days, until).subscribe({
      next: data => this.sleepChart = this.createLineChart(data.data.trend || [], 'Spánok', 'hours', 'h'),
      error: () => this.sleepChart = this.createLineChart([], 'Spánok (h)', 'hours')
    });
    this.chartsService.getChartData(this.userId, 'weight', 90).subscribe({
      next: data => this.weightChart = this.createLineChart(data.data.trend || [], 'Váha', 'weight', 'kg'),
      error: () => this.weightChart = this.createLineChart([], 'Váha', 'weight')
    });
  }

  // Formátuj timestamp na čitateľný dátum
  formatDate(timestamp: any): string {
    if (!timestamp) return '';

    let date: Date;
    if (timestamp.toDate) {
      date = timestamp.toDate();
    } else if (timestamp.seconds) {
      date = new Date(timestamp.seconds * 1000);
    } else {
      date = new Date(timestamp);
    }

    return date.toLocaleDateString('sk-SK', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  // Otvor detail panel pre konkrétny typ
  openDetailsPanel(type: 'food' | 'exercise' | 'weight' | 'mood' | 'sleep' | 'stress', wholeWeek = false): void {
    this.selectedDetailType = type;
    this.panelWeek = wholeWeek;
    this.panelLimit = PANEL_STEP;
    this.showDetailsPanel = true;
  }

  // Zatvor detail panel
  closeDetailsPanel(): void {
    this.showDetailsPanel = false;
    this.selectedDetailType = null;
  }

  /** Esc zavrie panel, ale nie vtedy, keď ním človek zatvára potvrdenie nad panelom. */
  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    if (this.showDetailsPanel && !event.defaultPrevented && !this.dialog.openDialogs.length) this.closeDetailsPanel();
  }

  showMoreEntries(): void { this.panelLimit += PANEL_STEP; }


  // Získaj záznamy pre aktuálne vybraný typ
  // Každý zoznam je už načítaný za obdobie, ktoré píše jeho karta, preto sa tu nič nefiltruje.
  getSelectedEntries(): any[] {
    switch (this.selectedDetailType) {
      case 'food':     return this.panelWeek ? this.daysFood : this.recentFoodEntries;
      case 'exercise': return this.recentWorkoutEntries;
      case 'weight':   return this.recentWeightEntries;
      case 'mood':     return this.recentMoodEntries;
      case 'sleep':    return this.recentSleepEntries;
      case 'stress':   return this.recentStressEntries;
      default: return [];
    }
  }

  // Získaj názov pre aktuálne vybraný typ
  getDetailTitle(): string {
    switch (this.selectedDetailType) {
      case 'food': return 'Záznamy jedál';
      case 'exercise': return 'Záznamy cvičení';
      case 'weight': return 'Záznamy váhy';
      case 'mood': return 'Záznamy nálady';
      case 'sleep': return 'Záznamy spánku';
      case 'stress': return 'Záznamy stresu';
      default: return 'Detaily';
    }
  }

  // 🗑️ DELETE FUNKCIE
  deleteEntry(entryId: string | undefined, type: 'food' | 'exercise' | 'weight' | 'mood' | 'sleep' | 'stress'): void {
    if (!entryId) {
      this.notify.error('Tento záznam sa nedá vymazať.');
      return;
    }

    this.notify.confirm({ title: 'Vymazať tento záznam?', text: 'Záznam zmizne z denníka aj z grafov.', action: 'Vymazať' }).pipe(
      filter(yes => yes),
      switchMap(() => this.chartsService.deleteEntry(this.userId, type, entryId))
    ).subscribe({
      next: () => {
        this.notify.ok('Záznam je vymazaný.');
        this.panelClose?.nativeElement.focus(); // tlačidlo, z ktorého sa mazalo, zmizne aj so záznamom
        this.onDiaryChange();
      },
      error: () => this.notify.error('Záznam sa nepodarilo vymazať. Skús to znova.')
    });
  }

  isEmptyChart = isEmptyChart;
  translateKey = chartLabel;

  createPieChart(data: any, title: string, unit = 'kcal'): any {
    return pieChart(data, title, unit);
  }

  createLineChart(data: any[], title: string, valueKey: string, unit = '', range?: [number, number]): any {
    return lineChart(data, valueKey, title, unit, range);
  }
}
