import { RouterModule } from '@angular/router';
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
import { MatNativeDateModule } from '@angular/material/core';
import { NgxEchartsModule } from 'ngx-echarts';
import { trigger, state, style, transition, animate } from '@angular/animations';
import { Observable } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { UserFitnessService } from '../../services/user-fitness.service';
import { ChartsService } from '../../services/charts.service';
import { PaymentService, SubscriptionStatus } from '../../services/payment.service';
import { UserProfile } from '../../models/user-profile.interface';
import { FoodEntry, WorkoutEntry, WeightEntry, MoodEntry, SleepEntry, StressEntry } from '../../models/user-fitness-data.interface';
import { EMPTY_ENTRIES, targetCalories } from '../../ai/context';
import { AiService } from '../../services/ai.service';
import { isEmptyChart, chartLabel, lineChart, pieChart } from './dashboard-charts';
import { User } from '@angular/fire/auth';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule, FormsModule, NgxEchartsModule, RouterModule,
    MatButtonModule, MatFormFieldModule, MatInputModule,
    MatSelectModule, MatTableModule, MatIconModule,
    MatDatepickerModule, MatNativeDateModule
  ],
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
  caloriesChart: any = {};
  calorieCategoryChart: any = {};
  exerciseChart: any = {};
  moodChart: any = {};
  stressChart: any = {};
  sleepChart: any = {};
  weightChart: any = {};

  // Detailné záznamy
  recentFoodEntries: FoodEntry[] = [];
  recentWorkoutEntries: WorkoutEntry[] = [];
  recentWeightEntries: WeightEntry[] = [];
  recentMoodEntries: MoodEntry[] = [];
  recentSleepEntries: SleepEntry[] = [];
  recentStressEntries: StressEntry[] = [];

  // Zobrazenie detailného panelu
  showDetailsPanel = false;
  selectedDetailType: 'food' | 'exercise' | 'weight' | 'mood' | 'sleep' | 'stress' | null = null;

  // 🆕 Denné štatistiky
  todayStats = {
    calories: { consumed: 0, target: 2000, remaining: 2000 },
    water: { consumed: 0, target: 2000 }, // ml
    exercise: { minutes: 0, target: 30 },
    steps: { count: 0, target: 10000 }
  };

  // 🆕 Týždenný súhrn
  weeklyStats = {
    calories: { total: 0, avg: 0, days: 0 },
    exercise: { total: 0, count: 0 },
    weight: { current: 0, change: 0 }
  };

  // 🗓️ FILTROVANIE OBDOBIA
  selectedPeriod: 'today' | 'week' | 'month' | 'custom' = 'week';
  periodOptions = [
    { id: 'today', label: 'Dnes', days: 1 },
    { id: 'week', label: 'Tento týždeň', days: 7 },
    { id: 'month', label: 'Tento mesiac', days: 30 },
    { id: 'custom', label: 'Vlastné', days: 0 }
  ];

  // Vlastný rozsah dátumov
  customDateFrom: Date | null = null;
  customDateTo: Date | null = null;
  showCustomDatePicker = false;

  // Aktívna záložka
  activeTab = 'calories';
  tabs = [
    { id: 'calories', label: 'Kalórie', icon: 'restaurant' },
    { id: 'exercise', label: 'Cvičenie', icon: 'fitness_center' },
    { id: 'weight', label: 'Váha', icon: 'monitor_weight' },
    { id: 'mood', label: 'Nálada', icon: 'mood' },
    { id: 'sleep', label: 'Spánok', icon: 'bedtime' },
    { id: 'stress', label: 'Stres', icon: 'psychology' }
  ];

  // Formuláre
  calorieForm = {
    meal: 'breakfast',
    foods: '',
    calories: 0,
    protein: 0,
    carbs: 0,
    fats: 0,
    category: 'food' as 'food' | 'drink',
    autoCalculate: true  // Auto-kalkulácia kalórií z makronutrientov
  };
  exerciseForm = { type: 'cardio', duration: 0, intensity: 'medium', caloriesBurned: 0 };
  weightForm = { weight: 0 };
  moodForm = { score: 5, note: '' };
  sleepForm = { hours: 0, quality: 'good' };
  stressForm = { level: 1, source: '' };

  // AI návrhy
  showAISuggestions = true; // Zobrazené automaticky
  aiSuggestions: string[] = [];

  // Premium
  isPremium = false;
  subscription: SubscriptionStatus | null = null;

  // Submit protection
  isSubmitting = false;

  constructor(
    private authService: AuthService,
    private userFitnessService: UserFitnessService,
    private chartsService: ChartsService,
    private paymentService: PaymentService,
    private aiService: AiService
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
        // Načítaj AI návrhy po načítaní dát
        setTimeout(() => this.loadAISuggestions(), 2000);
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
      alert('Export dát je dostupný len pre Premium používateľov.');
      return;
    }

    const rows: string[] = [];

    // Header
    rows.push('Typ,Dátum,Názov/Typ,Hodnota,Detaily');

    // Food entries
    this.recentFoodEntries.forEach(e => {
      const date = this.formatDateForExport(e.timestamp);
      rows.push(`Jedlo,${date},${e.name},${e.calories} kcal,"P:${e.protein || 0}g C:${e.carbs || 0}g T:${e.fats || 0}g"`);
    });

    // Workout entries
    this.recentWorkoutEntries.forEach(e => {
      const date = this.formatDateForExport(e.timestamp);
      rows.push(`Tréning,${date},${e.type},${e.duration} min,${e.intensity || ''}`);
    });

    // Weight entries
    this.recentWeightEntries.forEach(e => {
      const date = this.formatDateForExport(e.timestamp);
      rows.push(`Váha,${date},-,${e.weight} kg,-`);
    });

    // Mood entries
    this.recentMoodEntries.forEach(e => {
      const date = this.formatDateForExport(e.timestamp);
      rows.push(`Nálada,${date},-,${e.score}/10,${e.note || ''}`);
    });

    // Sleep entries
    this.recentSleepEntries.forEach(e => {
      const date = this.formatDateForExport(e.timestamp);
      rows.push(`Spánok,${date},-,${e.hours} h,${e.quality || ''}`);
    });

    // Stress entries
    this.recentStressEntries.forEach(e => {
      const date = this.formatDateForExport(e.timestamp);
      rows.push(`Stres,${date},-,${e.level}/10,${e.source || ''}`);
    });

    // Download
    const csvContent = rows.join('\n');
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `fitmind-export-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  }

  formatDateForExport(timestamp: any): string {
    if (!timestamp) return '';
    let date: Date;
    if (timestamp.toDate) {
      date = timestamp.toDate();
    } else if (timestamp.seconds) {
      date = new Date(timestamp.seconds * 1000);
    } else {
      date = new Date(timestamp);
    }
    return date.toISOString().split('T')[0];
  }

  resendVerificationEmail(): void {
    this.authService.sendVerificationEmail().subscribe({
      next: () => {
        alert('Verifikačný email bol odoslaný! Skontroluj svoju schránku.');
      },
      error: () => {
        alert('Nepodarilo sa odoslať email. Skús to znova neskôr.');
      }
    });
  }

  dismissEmailBanner(): void {
    this.showEmailVerificationBanner = false;
  }

  // Načítaj posledné záznamy pre detailné zobrazenie
  loadRecentEntries(): void {
    const days = this.getFilterDays();
    this.userFitnessService.getRecentEntries(this.userId, days).subscribe({
      next: entries => {
        this.recentFoodEntries = entries.food;
        this.recentWorkoutEntries = entries.workout;
        this.recentWeightEntries = entries.weight;
        this.recentMoodEntries = entries.mood;
        this.recentSleepEntries = entries.sleep;
        this.recentStressEntries = entries.stress;
      },
      error: () => { }
    });
  }

  loadUserProfile(): void {
    this.userFitnessService.getUserProfile(this.userId).subscribe({
      next: profile => {
        this.userProfile = profile;
        if (profile) {
          this.weightForm.weight = profile.currentWeight || 0;
          // first from the profile alone, then from the coach's full context (latest logged weight included),
          // so the dashboard shows the same daily target as the coach and the meal plan
          this.setCalorieTarget(targetCalories({ profile, entries: { ...EMPTY_ENTRIES }, now: new Date() }));
          this.aiService.getCoachContext(this.userId).subscribe({
            next: ctx => this.setCalorieTarget(targetCalories(ctx)),
            error: () => { /* the profile-only target stays */ }
          });
        }
      },
      error: () => {
        // Profile might not exist yet or permission denied
        // This is OK for new users
      }
    });
  }

  private setCalorieTarget(target: number): void {
    this.todayStats.calories.target = target || 2000;
    this.todayStats.calories.remaining = this.todayStats.calories.target - this.todayStats.calories.consumed;
  }

  // 🆕 Načítaj denné štatistiky
  loadTodayStats(): void {
    // Kalórie dnes
    this.chartsService.getChartData(this.userId, 'calories', 1).subscribe({
      next: data => {
        this.todayStats.calories.consumed = data.data.total || 0;
        this.todayStats.calories.remaining =
          this.todayStats.calories.target - this.todayStats.calories.consumed;
      },
      error: () => { }
    });

    // Cvičenie dnes
    this.chartsService.getChartData(this.userId, 'exercise', 1).subscribe({
      next: data => {
        this.todayStats.exercise.minutes = data.data.total_minutes || 0;
      },
      error: () => { }
    });
  }

  // 🆕 Načítaj týždenné štatistiky
  loadWeeklyStats(): void {
    this.chartsService.getChartData(this.userId, 'calories', 7).subscribe({
      next: data => {
        this.weeklyStats.calories.total = data.data.total || 0;
        this.weeklyStats.calories.avg = data.data.average || 0;
        this.weeklyStats.calories.days = data.data.count || 0;
      },
      error: () => { }
    });

    this.chartsService.getChartData(this.userId, 'exercise', 7).subscribe({
      next: data => {
        this.weeklyStats.exercise.total = data.data.total_minutes || 0;
        this.weeklyStats.exercise.count = data.data.count || 0;
      },
      error: () => { }
    });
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

  calculateBMI(): string {
    if (this.userProfile && this.userProfile.height && this.userProfile.currentWeight) {
      const heightInMeters = this.userProfile.height / 100;
      const bmi = this.userProfile.currentWeight / (heightInMeters * heightInMeters);
      return bmi.toFixed(1);
    }
    return '--';
  }

  // Získaj počet dní pre aktuálny filter (od dnes dozadu)
  // Backend: cutoff = (now - timedelta(days=N)) at midnight
  // Pre days=0: cutoff = dnes o polnoci → len dnešné záznamy
  // Pre days=6: cutoff = pred 6 dňami o polnoci → 7 dní vrátane dnes
  getFilterDays(): number {
    if (this.selectedPeriod !== 'custom') {
      const option = this.periodOptions.find(o => o.id === this.selectedPeriod);
      const raw = option ? option.days : 7;
      return Math.max(0, raw - 1); // Oprava off-by-one v backende
    }

    // Pre vlastný rozsah počítame dni od DNES po ZAČIATOK rozsahu
    if (this.customDateFrom) {
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      const diffTime = today.getTime() - this.customDateFrom.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return Math.max(0, diffDays - 1);
    }

    return 6; // Default (týždeň)
  }

  // Zmena obdobia
  onPeriodChange(period: string): void {
    this.selectedPeriod = period as any;
    setTimeout(() => this.movePeriodPill(true));

    if (period === 'custom') {
      this.showCustomDatePicker = true;
    } else {
      this.showCustomDatePicker = false;
      this.refreshAllData();
    }
  }

  // Aplikovať vlastný rozsah dátumov
  applyCustomDateRange(): void {
    if (this.customDateFrom && this.customDateTo) {
      this.showCustomDatePicker = false;
      this.refreshAllData();
    }
  }

  // Získaj popis aktuálneho obdobia
  getPeriodLabel(): string {
    const opt = this.periodOptions.find(o => o.id === this.selectedPeriod);
    if (opt) return opt.label;
    if (this.customDateFrom && this.customDateTo) {
      const from = new Date(this.customDateFrom).toLocaleDateString('sk-SK');
      const to = new Date(this.customDateTo).toLocaleDateString('sk-SK');
      return `${from} – ${to}`;
    }
    return 'Vlastné';
  }


  // ===== KARTY GRAFOV =====
  // Všetky grafy majú rovnakú kartu: ikona, názov, obdobie, počet záznamov, graf alebo prázdny stav.
  get chartCards() {
    const period = this.getPeriodLabel();
    return [
      { key: 'meals', icon: 'restaurant', title: 'Kalórie podľa jedla', period, option: this.caloriesChart, detail: 'food' as const, count: this.recentFoodEntries.length, empty: 'Zapíš prvé jedlo a uvidíš, ako sa kalórie delia medzi raňajky, obed a večeru.' },
      { key: 'category', icon: 'local_drink', title: 'Jedlo a nápoje', period, option: this.calorieCategoryChart, detail: 'food' as const, count: this.recentFoodEntries.length, empty: 'Pomer kalórií z jedla a z nápojov sa ukáže po prvom zázname.' },
      { key: 'exercise', icon: 'fitness_center', title: 'Cvičenie podľa typu', period, option: this.exerciseChart, detail: 'exercise' as const, count: this.recentWorkoutEntries.length, empty: 'Zapíš tréning a uvidíš, koľko minút dávaš kardiu, sile či strečingu.' },
      { key: 'sleep', icon: 'bedtime', title: 'Spánok', period, option: this.sleepChart, detail: 'sleep' as const, count: this.recentSleepEntries.length, empty: 'Zapisuj hodiny spánku a uvidíš, ako sa menia.' },
      { key: 'weight', icon: 'monitor_weight', title: 'Vývoj váhy', period: 'Posledných 90 dní', option: this.weightChart, detail: 'weight' as const, count: this.recentWeightEntries.length, wide: true, empty: 'Zaznamenaj váhu aspoň raz týždenne a tu uvidíš svoj trend.' },
      { key: 'mood', icon: 'mood', title: 'Nálada', period: 'Posledných 30 dní', option: this.moodChart, detail: 'mood' as const, count: this.recentMoodEntries.length, empty: 'Ohodnoť náladu od 1 do 10 a uvidíš jej priebeh.' },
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

  // ===== PRIDÁVANIE ZÁZNAMOV =====

  addCalorieEntry(): void {
    if (!this.userId || !this.calorieForm.foods || this.calorieForm.calories <= 0) {
      alert('⚠️ Vyplňte názov jedla a kalórie');
      return;
    }

    if (this.isSubmitting) {
      console.log('[GUARD] Already submitting, skipping duplicate request');
      return;
    }

    this.isSubmitting = true;

    const data = {
      name: this.calorieForm.foods,
      calories: this.calorieForm.calories,
      protein: this.calorieForm.protein || 0,
      carbs: this.calorieForm.carbs || 0,
      fats: this.calorieForm.fats || 0,
      mealType: this.calorieForm.meal,
      category: this.calorieForm.category
    };

    this.chartsService.addEntry(this.userId, 'food', data).subscribe({
      next: () => {
        alert('✅ Záznam o jedle pridaný!');
        this.calorieForm = { meal: 'breakfast', foods: '', calories: 0, protein: 0, carbs: 0, fats: 0, category: 'food', autoCalculate: true };
        this.refreshAllData();
        this.isSubmitting = false;
      },
      error: (err: any) => {
        alert('❌ Chyba: ' + (err.error?.detail || err.message || 'Neznáma chyba'));
        this.isSubmitting = false;
      }
    });
  }

  addWorkoutEntry(): void {
    if (!this.userId || this.exerciseForm.duration <= 0) {
      alert('⚠️ Zadajte trvanie cvičenia');
      return;
    }

    if (this.isSubmitting) return;
    this.isSubmitting = true;

    const data = {
      type: this.exerciseForm.type,
      duration: this.exerciseForm.duration,
      intensity: this.exerciseForm.intensity,
      caloriesBurned: this.exerciseForm.caloriesBurned || 0
    };

    this.chartsService.addEntry(this.userId, 'exercise', data).subscribe({
      next: () => {
        alert('✅ Záznam o cvičení pridaný!');
        this.exerciseForm = { type: 'cardio', duration: 0, intensity: 'medium', caloriesBurned: 0 };
        this.refreshAllData();
        this.isSubmitting = false;
      },
      error: (err: any) => {
        alert('❌ Chyba: ' + (err.error?.detail || err.message || 'Neznáma chyba'));
        this.isSubmitting = false;
      }
    });
  }

  addWeightEntry(): void {
    if (!this.userId || this.weightForm.weight <= 0) {
      alert('⚠️ Zadajte váhu');
      return;
    }

    if (this.isSubmitting) return;
    this.isSubmitting = true;

    this.chartsService.addEntry(this.userId, 'weight', { weight: this.weightForm.weight }).subscribe({
      next: () => {
        alert('✅ Váha zaznamenaná!');
        this.refreshAllData();
        this.isSubmitting = false;
      },
      error: (err: any) => {
        alert('❌ Chyba: ' + (err.error?.detail || err.message || 'Neznáma chyba'));
        this.isSubmitting = false;
      }
    });
  }

  // Refresh všetkých dát s koordinovaným loadingom
  refreshAllData(): void {
    if (!this.userId) return;
    this.loading = true;
    let completed = 0;
    const total = 6; // todayStats, weeklyStats, charts_food, charts_exercise, entries_food, entries_exercise

    const checkDone = () => {
      completed++;
      if (completed >= total) {
        this.loading = false;
      }
    };

    // 1. Dnešné štatistiky
    this.chartsService.getChartData(this.userId, 'calories', 1).subscribe({
      next: data => {
        this.todayStats.calories.consumed = data.data.total || 0;
        this.todayStats.calories.remaining = Math.max(0, this.todayStats.calories.target - this.todayStats.calories.consumed);
        checkDone();
      },
      error: () => checkDone()
    });

    // 2. Týždenné štatistiky
    this.chartsService.getChartData(this.userId, 'calories', 7).subscribe({
      next: data => {
        this.weeklyStats.calories.total = data.data.total || 0;
        this.weeklyStats.calories.avg = data.data.average || 0;
        checkDone();
      },
      error: () => checkDone()
    });

    // 3. Grafy - Jedlo
    this.chartsService.getChartData(this.userId, 'calories', this.getFilterDays()).subscribe({
      next: data => {
        this.caloriesChart = this.createPieChart(data.data.by_meal || {}, 'Kalórie podľa jedla');
        this.calorieCategoryChart = this.createPieChart(data.data.by_category || {}, 'Stravovací pomer');
        checkDone();
      },
      error: () => checkDone()
    });

    // 4. Grafy - Cvičenie
    this.chartsService.getChartData(this.userId, 'exercise', this.getFilterDays()).subscribe({
      next: data => {
        this.exerciseChart = this.createPieChart(data.data.by_type || {}, 'Cvičenie podľa typu', 'min');
        checkDone();
      },
      error: () => checkDone()
    });

    // 5. Posledné záznamy - Jedlo
    this.chartsService.getEntries(this.userId, 'food', this.getFilterDays()).subscribe({
      next: (entries: any) => { this.recentFoodEntries = entries; checkDone(); },
      error: () => checkDone()
    });

    // 6. Posledné záznamy - Cvičenie
    this.chartsService.getEntries(this.userId, 'exercise', this.getFilterDays()).subscribe({
      next: (entries: any) => { this.recentWorkoutEntries = entries; checkDone(); },
      error: () => checkDone()
    });

    // Ostatné záznamy (Váha, Nálada, Spánok, Stres) - na pozadí
    this.loadRemainingEntries();

    // Na pozadí (neblokuje loading)
    this.loadExtraCharts();
    this.loadAISuggestions();
    this.loadSubscriptionStatus();

    // Poistka proti zaseknutiu
    setTimeout(() => { if (this.loading) this.loading = false; }, 5000);
  }

  // Načítaj zvyšné záznamy na pozadí
  loadRemainingEntries(): void {
    const days = this.getFilterDays();
    this.chartsService.getEntries(this.userId, 'weight', days).subscribe((res: any) => this.recentWeightEntries = res);
    this.chartsService.getEntries(this.userId, 'mood', days).subscribe((res: any) => this.recentMoodEntries = res);
    this.chartsService.getEntries(this.userId, 'sleep', days).subscribe((res: any) => this.recentSleepEntries = res);
    this.chartsService.getEntries(this.userId, 'stress', days).subscribe((res: any) => this.recentStressEntries = res);
  }

  // Načítaj zvyšné grafy (Váha, Nálada, Stres, Spánok) na pozadí
  loadExtraCharts(): void {
    const days = this.getFilterDays();

    this.chartsService.getChartData(this.userId, 'mood', Math.max(days, 30)).subscribe({
      next: data => this.moodChart = this.createLineChart(data.data.trend || [], 'Nálada', 'score', '/ 10', [0, 10]),
      error: () => this.moodChart = this.createLineChart([], 'Nálada', 'score')
    });
    this.chartsService.getChartData(this.userId, 'stress', Math.max(days, 30)).subscribe({
      next: data => this.stressChart = this.createLineChart(data.data.trend || [], 'Stres', 'level', '/ 10', [0, 10]),
      error: () => this.stressChart = this.createLineChart([], 'Stres', 'level')
    });
    this.chartsService.getChartData(this.userId, 'sleep', days).subscribe({
      next: data => this.sleepChart = this.createLineChart(data.data.trend || [], 'Spánok', 'hours', 'h'),
      error: () => this.sleepChart = this.createLineChart([], 'Spánok (h)', 'hours')
    });
    this.chartsService.getChartData(this.userId, 'weight', Math.max(days, 90)).subscribe({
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
  openDetailsPanel(type: 'food' | 'exercise' | 'weight' | 'mood' | 'sleep' | 'stress'): void {
    this.selectedDetailType = type;
    this.showDetailsPanel = true;
  }

  // Zatvor detail panel
  closeDetailsPanel(): void {
    this.showDetailsPanel = false;
    this.selectedDetailType = null;
  }

  private entryToDate(timestamp: any): Date | null {
    if (!timestamp) return null;
    try {
      if (timestamp.toDate) return timestamp.toDate();
      if (timestamp.seconds) return new Date(timestamp.seconds * 1000);
      return new Date(timestamp);
    } catch { return null; }
  }

  private dateToStr(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  private filterEntriesByDate(entries: any[]): any[] {
    if (this.selectedPeriod === 'today') {
      const todayStr = this.dateToStr(new Date());
      return entries.filter(e => {
        const d = this.entryToDate(e.timestamp);
        return d ? this.dateToStr(d) === todayStr : true;
      });
    }
    if (this.selectedPeriod === 'week') {
      const now = new Date();
      const dayOfWeek = now.getDay();
      const monday = new Date(now);
      monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
      monday.setHours(0, 0, 0, 0);
      return entries.filter(e => {
        const d = this.entryToDate(e.timestamp);
        return d ? d >= monday : true;
      });
    }
    if (this.selectedPeriod === 'month') {
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      return entries.filter(e => {
        const d = this.entryToDate(e.timestamp);
        return d ? d >= startOfMonth : true;
      });
    }
    if (this.selectedPeriod === 'custom' && this.customDateFrom && this.customDateTo) {
      const from = new Date(this.customDateFrom);
      from.setHours(0, 0, 0, 0);
      const to = new Date(this.customDateTo);
      to.setHours(23, 59, 59, 999);
      return entries.filter(e => {
        const d = this.entryToDate(e.timestamp);
        return d ? d >= from && d <= to : true;
      });
    }
    return entries;
  }

  // Získaj záznamy pre aktuálne vybraný typ
  getSelectedEntries(): any[] {
    let entries: any[] = [];
    switch (this.selectedDetailType) {
      case 'food':     entries = this.recentFoodEntries; break;
      case 'exercise': entries = this.recentWorkoutEntries; break;
      case 'weight':   entries = this.recentWeightEntries; break;
      case 'mood':     entries = this.recentMoodEntries; break;
      case 'sleep':    entries = this.recentSleepEntries; break;
      case 'stress':   entries = this.recentStressEntries; break;
      default: return [];
    }
    return this.filterEntriesByDate(entries);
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

  // 🆕 Automaticky vypočítaj kalórie z makronutrientov
  calculateCaloriesFromMacros(): void {
    if (this.calorieForm.autoCalculate) {
      const protein = this.calorieForm.protein || 0;
      const carbs = this.calorieForm.carbs || 0;
      const fats = this.calorieForm.fats || 0;

      // Proteíny: 4 kcal/g, Sacharidy: 4 kcal/g, Tuky: 9 kcal/g
      this.calorieForm.calories = Math.round(
        (protein * 4) + (carbs * 4) + (fats * 9)
      );
    }
  }

  // 🆕 Vypočítaj nutričné skóre (percentá makronutrientov)
  getNutritionScore(entry: FoodEntry): { protein: number, carbs: number, fats: number } {
    const total = (entry.protein || 0) + (entry.carbs || 0) + (entry.fats || 0);
    if (total === 0) return { protein: 0, carbs: 0, fats: 0 };

    return {
      protein: Math.round(((entry.protein || 0) / total) * 100),
      carbs: Math.round(((entry.carbs || 0) / total) * 100),
      fats: Math.round(((entry.fats || 0) / total) * 100)
    };
  }

  // 🆕 Denný nutričný súhrn
  getDailyNutritionSummary(): { protein: number, carbs: number, fats: number, calories: number } {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const todayEntries = this.recentFoodEntries.filter(entry => {
      let entryDate: Date;
      if (entry.timestamp.toDate) {
        entryDate = entry.timestamp.toDate();
      } else if (entry.timestamp.seconds) {
        entryDate = new Date(entry.timestamp.seconds * 1000);
      } else {
        entryDate = new Date(entry.timestamp);
      }
      entryDate.setHours(0, 0, 0, 0);
      return entryDate.getTime() === today.getTime();
    });

    return todayEntries.reduce((acc, entry) => ({
      protein: acc.protein + (entry.protein || 0),
      carbs: acc.carbs + (entry.carbs || 0),
      fats: acc.fats + (entry.fats || 0),
      calories: acc.calories + entry.calories
    }), { protein: 0, carbs: 0, fats: 0, calories: 0 });
  }

  // 🆕 Toggle AI návrhy
  toggleAISuggestions(): void {
    this.showAISuggestions = !this.showAISuggestions;
    if (this.showAISuggestions && this.aiSuggestions.length === 0) {
      this.loadAISuggestions();
    }
  }

  // 🗑️ DELETE FUNKCIE
  deleteEntry(entryId: string | undefined, type: 'food' | 'exercise' | 'weight' | 'mood' | 'sleep' | 'stress'): void {
    if (!entryId) {
      alert('❌ Záznam nemá ID, nemôže byť vymazaný');
      return;
    }

    if (!confirm('Naozaj chcete vymazať tento záznam?')) return;

    let deleteObs: Observable<any>;

    deleteObs = this.chartsService.deleteEntry(this.userId, type, entryId);

    deleteObs.subscribe({
      next: () => {
        alert('✅ Záznam vymazaný!');
        this.refreshAllData();
      },
      error: err => alert('❌ Chyba pri vymazávaní: ' + (err.message || 'Neznáma chyba'))
    });
  }

  loadAISuggestions(): void {
    const summary = this.getDailyNutritionSummary();
    const remaining = this.todayStats.calories.remaining;

    this.aiSuggestions = [];

    if (remaining > 500) {
      this.aiSuggestions.push('💡 Zostáva veľa kalórií - skúste pridať plnohodnotné jedlo');

      if (summary.protein < 50) {
        this.aiSuggestions.push('🥩 Nízky príjem bielkovín - odporúčam kuracie prsia, tuniak alebo cottage cheese');
      }

      if (summary.fats < 30) {
        this.aiSuggestions.push('🥑 Málo zdravých tukov - pridajte avokádo, orechy alebo olivový olej');
      }
    } else if (remaining < 200 && remaining > 0) {
      this.aiSuggestions.push('✅ Skoro splnený denný cieľ! Môžete si dať ľahkú večeru');
      this.aiSuggestions.push('🥗 Odporúčam: zeleninu, jogurt alebo ovocie');
    } else if (remaining <= 0) {
      this.aiSuggestions.push('⚠️ Prekročili ste denný limit - zajtra to vyrovnajte cvičením');
    }
  }

  addMoodEntry(): void {
    if (!this.userId || this.moodForm.score < 1 || this.moodForm.score > 10) {
      alert('⚠️ Zadajte platnú hodnotu (1-10)');
      return;
    }

    if (this.isSubmitting) return;
    this.isSubmitting = true;

    this.chartsService.addEntry(this.userId, 'mood', {
      score: this.moodForm.score,
      note: this.moodForm.note
    }).subscribe({
      next: () => {
        alert('✅ Nálada zaznamenaná!');
        this.moodForm = { score: 5, note: '' };
        this.refreshAllData();
        this.isSubmitting = false;
      },
      error: (err: any) => {
        alert('❌ Chyba: ' + (err.error?.detail || err.message || 'Neznáma chyba'));
        this.isSubmitting = false;
      }
    });
  }

  addSleepEntry(): void {
    if (!this.userId || this.sleepForm.hours <= 0) {
      alert('⚠️ Zadajte hodiny spánku');
      return;
    }

    if (this.isSubmitting) return;
    this.isSubmitting = true;

    this.chartsService.addEntry(this.userId, 'sleep', {
      hours: this.sleepForm.hours,
      quality: this.sleepForm.quality
    }).subscribe({
      next: () => {
        alert('✅ Spánok zaznamenaný!');
        this.sleepForm = { hours: 0, quality: 'good' };
        this.refreshAllData();
        this.isSubmitting = false;
      },
      error: (err: any) => {
        alert('❌ Chyba: ' + (err.error?.detail || err.message || 'Neznáma chyba'));
        this.isSubmitting = false;
      }
    });
  }

  addStressEntry(): void {
    if (!this.userId || this.stressForm.level < 1 || this.stressForm.level > 10) {
      alert('⚠️ Zadajte platnú hodnotu (1-10)');
      return;
    }

    if (this.isSubmitting) return;
    this.isSubmitting = true;

    this.chartsService.addEntry(this.userId, 'stress', {
      level: this.stressForm.level,
      source: this.stressForm.source
    }).subscribe({
      next: () => {
        alert('✅ Stres zaznamenaný!');
        this.stressForm = { level: 1, source: '' };
        this.refreshAllData();
        this.isSubmitting = false;
      },
      error: (err: any) => {
        alert('❌ Chyba: ' + (err.error?.detail || err.message || 'Neznáma chyba'));
        this.isSubmitting = false;
      }
    });
  }

  // ===== TVORBA GRAFOV (dashboard-charts.ts) =====
  isEmptyChart = isEmptyChart;
  translateKey = chartLabel;

  createPieChart(data: any, title: string, unit = 'kcal'): any {
    return pieChart(data, title, unit);
  }

  createLineChart(data: any[], title: string, valueKey: string, unit = '', range?: [number, number]): any {
    return lineChart(data, valueKey, title, unit, range);
  }
}
