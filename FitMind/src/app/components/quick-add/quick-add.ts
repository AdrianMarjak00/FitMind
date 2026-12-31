import { Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { EntryType } from '../../ai/context';
import { ACTIVITIES } from '../../ai/exercise-db';
import { FoodChoice, checkFoodValues, entryName, portionOf, portionWord, recentFoods, searchFoods } from '../../ai/food-search';
import { ChartsService } from '../../services/charts.service';
import { FitDataService } from '../../services/fit-data.service';
import { GameService } from '../../services/game.service';
import { FoodLookupService } from '../../services/food-lookup.service';
import { NotifyService } from '../../services/notify.service';
import { ScanResult, Scanner } from '../../Shared/scanner/scanner';
import { mealByHour } from '../../Shared/meal';
import { Stepper } from '../../Shared/stepper/stepper';

const MEALS = [
  { id: 'breakfast', label: 'Raňajky' }, { id: 'lunch', label: 'Obed' },
  { id: 'dinner', label: 'Večera' }, { id: 'snack', label: 'Desiata' }
];

/** Kroky sa zapíšu ako chôdza, len namiesto minút sa zadáva ich počet. */
const STEPS = 'Kroky';

const emptyManual = () => ({ name: '', kcal: null as number | null, protein: null as number | null, carbs: null as number | null, fats: null as number | null, drink: false, barcode: '' });

/** Panel „Pridať záznam“: jedlo cez hľadanie, skener alebo ručne, ostatné na pár ťuknutí. */
@Component({
  selector: 'app-quick-add',
  standalone: true,
  imports: [DecimalPipe, FormsModule, MatIconModule, RouterLink, Stepper],
  templateUrl: './quick-add.html',
  styleUrl: './quick-add.scss'
})
export class QuickAdd {
  private charts = inject(ChartsService);
  private data = inject(FitDataService);
  private dialog = inject(MatDialog);
  private lookup = inject(FoodLookupService);
  private notify = inject(NotifyService);
  private game = inject(GameService);

  readonly userId = input.required<string>();
  /** Posledná váha v kg – na odhad spálených kalórií a predvyplnenie. */
  readonly weight = input(0);
  /** Záznamy jedla z denníka, najnovšie prvé – z nich je ponuka „Naposledy“. */
  readonly diary = input<any[]>([]);
  readonly saved = output<void>();

  readonly tabs: Array<{ id: EntryType; label: string; icon: string }> = [
    { id: 'food', label: 'Jedlo', icon: 'restaurant' },
    { id: 'exercise', label: 'Cvičenie', icon: 'fitness_center' },
    { id: 'weight', label: 'Váha', icon: 'monitor_weight' },
    { id: 'sleep', label: 'Spánok', icon: 'bedtime' },
    { id: 'mood', label: 'Nálada', icon: 'mood' },
    { id: 'stress', label: 'Stres', icon: 'psychology' }
  ];
  readonly meals = MEALS;
  readonly scale = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  tab = signal<EntryType>('food');
  busy = signal(false);

  // --- Jedlo ---
  private searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');
  query = signal('');
  private catalogReady = signal(false);
  results = computed(() => { this.catalogReady(); return searchFoods(this.query(), 12); });
  choice = signal<FoodChoice | null>(null);
  amount = signal(100);
  meal = signal<string>(mealByHour());
  portion = computed(() => { const c = this.choice(); return c ? portionOf(c, this.amount()) : null; });
  manual = signal<ReturnType<typeof emptyManual> | null>(null);

  recent = computed(() => recentFoods(this.diary()));
  portionWord = portionWord;

  // --- Cvičenie ---
  readonly activities = ACTIVITIES.map(a => a.name).sort((a, b) => a.localeCompare(b, 'sk'));
  readonly favourites = ['Beh', 'Chôdza', 'Silový tréning', 'Bicykel', STEPS];
  readonly STEPS = STEPS;
  readonly efforts = [{ id: 'low', label: 'Zľahka', k: 0.8 }, { id: 'medium', label: 'Stredne', k: 1 }, { id: 'high', label: 'Naplno', k: 1.25 }];
  activity = signal('Beh');
  minutes = signal(30);
  effort = signal('medium');
  steps = signal(5000);
  burned = computed(() => {
    // rovnaký prepočet ako u trénera: 100 krokov za minútu chôdze
    if (this.activity() === STEPS) return Math.round((ACTIVITIES.find(a => a.name === 'Chôdza')?.met || 3.5) * (this.weight() || 75) * this.steps() / 6000);
    const met = ACTIVITIES.find(a => a.name === this.activity())?.met || 5;
    const k = this.efforts.find(e => e.id === this.effort())?.k || 1;
    return Math.round(met * k * (this.weight() || 75) * this.minutes() / 60);
  });

  // --- Ostatné ---
  newWeight = signal<number | null>(null);
  hours = signal(7.5);
  readonly qualities = [{ id: 'poor', label: 'Slabý' }, { id: 'fair', label: 'Ujde' }, { id: 'good', label: 'Dobrý' }, { id: 'excellent', label: 'Výborný' }];
  quality = signal('good');
  mood = signal(7);
  stress = signal(4);
  note = '';

  onSearchFocus(): void {
    this.lookup.ensureCatalog().then(() => this.catalogReady.set(true));
  }

  pick(food: FoodChoice): void {
    this.choice.set(food);
    this.amount.set(food.amount);
    this.meal.set(mealByHour()); // stránka mohla ostať otvorená od rána
    this.manual.set(null);
  }

  back(): void {
    this.choice.set(null);
    this.manual.set(null);
    setTimeout(() => this.searchBox()?.nativeElement.focus());
  }

  openManual(barcode = ''): void {
    this.choice.set(null);
    this.meal.set(mealByHour());
    this.manual.set({ ...emptyManual(), name: barcode ? '' : this.query(), barcode });
  }

  async scan(): Promise<void> {
    const ref = this.dialog.open<Scanner, unknown, ScanResult>(Scanner, {
      data: { userId: this.userId() }, panelClass: 'scanner-dialog', width: '480px', height: '640px',
      maxWidth: '100vw', maxHeight: '100dvh', autoFocus: false
    });
    const result = await firstValueFrom(ref.afterClosed());
    if (!result) return;
    if (result.food) this.pick(result.food);
    else this.openManual(result.code);
  }

  /** Kalórie z makier, kým ich používateľ nenapíše sám. */
  macrosKcal(): number {
    const m = this.manual();
    return m ? Math.round((m.protein || 0) * 4 + (m.carbs || 0) * 4 + (m.fats || 0) * 9) : 0;
  }

  /** Ručne zadané hodnoty: z obalu sú na 100 g (ďalej sa volí množstvo), inak za celú porciu. */
  async submitManual(): Promise<void> {
    const m = this.manual();
    if (!m) return;
    // nula je platná hodnota (voda, čierna káva), prázdne pole sa doráta z makier
    const kcal = m.kcal ?? (this.macrosKcal() || null);
    if (!m.name.trim() || kcal === null) {
      this.notify.error('Vyplň názov a kalórie.');
      return;
    }
    const values = { kcal: Math.round(kcal), protein: m.protein || 0, carbs: m.carbs || 0, fats: m.fats || 0 };
    const problem = checkFoodValues(values, !!m.barcode);
    if (problem) return this.notify.error(problem);
    if (m.barcode) {
      const name = m.name.trim();
      this.data.saveCustomFood(this.userId(), { name, calories: values.kcal, barcode: m.barcode, per100: values, drink: m.drink })
        .catch(err => console.warn('[jedlo] výrobok sa nepodarilo zapamätať', err));
      this.pick({ name, unit: m.drink ? 'ml' : 'g', drink: m.drink, barcode: m.barcode, ...values, amount: 100 });
      return;
    }
    await this.saveFood({ name: m.name.trim(), unit: 'porcia', drink: m.drink, ...values, amount: 1 }, 1);
  }

  addChoice(): Promise<void> {
    return this.saveFood(this.choice()!, this.amount());
  }

  private async saveFood(food: FoodChoice, amount: number): Promise<void> {
    const values = portionOf(food, amount);
    if (!(amount > 0)) return this.notify.error('Zadaj, koľko si zjedol.');
    const ok = await this.save('food', {
      name: entryName(food, amount), ...values, mealType: this.meal(), category: food.drink ? 'drink' : 'food'
    }, `Zapísané: ${food.name}, ${values.calories} kcal.`);
    if (!ok) return;
    this.choice.set(null);
    this.manual.set(null);
    this.query.set('');
    this.meal.set(mealByHour());
  }

  addExercise(): Promise<unknown> {
    if (this.activity() === STEPS) {
      const steps = Math.round(this.steps());
      if (steps < 100) return Promise.resolve(this.notify.error('Zadaj aspoň 100 krokov.'));
      return this.save('exercise', { type: 'Chôdza', steps, duration: Math.round(steps / 100), intensity: 'medium', caloriesBurned: this.burned() },
        `Zapísané: ${steps.toLocaleString('sk-SK')} krokov.`);
    }
    if (this.minutes() <= 0) return Promise.resolve(this.notify.error('Zadaj, koľko minút si cvičil.'));
    return this.save('exercise', { type: this.activity(), duration: this.minutes(), intensity: this.effort(), caloriesBurned: this.burned() },
      `Zapísané: ${this.activity()}, ${this.minutes()} min.`);
  }

  addWeight(): Promise<unknown> {
    const kg = this.newWeight() ?? this.weight();
    if (!(kg >= 25)) return Promise.resolve(this.notify.error('Zadaj váhu v kilogramoch.'));
    return this.save('weight', { weight: kg }, `Váha ${String(kg).replace('.', ',')} kg je zapísaná.`).then(ok => { if (ok) this.newWeight.set(null); });
  }

  addSleep(): Promise<unknown> {
    if (!(this.hours() >= 0.5 && this.hours() <= 16)) return Promise.resolve(this.notify.error('Zadaj, koľko hodín si spal, od 0,5 do 16.'));
    return this.save('sleep', { hours: this.hours(), quality: this.quality() }, 'Spánok je zapísaný.');
  }

  addMood(): Promise<unknown> {
    return this.save('mood', { score: this.mood(), note: this.note.trim() }, 'Nálada je zapísaná.').then(ok => { if (ok) this.note = ''; });
  }

  addStress(): Promise<unknown> {
    return this.save('stress', { level: this.stress(), source: this.note.trim() }, 'Stres je zapísaný.').then(ok => { if (ok) this.note = ''; });
  }

  private async save(type: EntryType, data: any, message: string): Promise<boolean> {
    if (!this.userId() || this.busy()) return false;
    this.busy.set(true);
    try {
      await firstValueFrom(this.charts.addEntry(this.userId(), type, data));
      this.notify.ok(this.game.withNews(message));
      this.saved.emit();
      return true;
    } catch {
      this.notify.error('Záznam sa nepodarilo uložiť. Skontroluj pripojenie a skús to znova.');
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
