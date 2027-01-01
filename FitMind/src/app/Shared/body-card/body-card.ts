import { DecimalPipe } from '@angular/common';
import { AfterViewInit, Component, ElementRef, OnDestroy, computed, effect, input, linkedSignal, viewChild } from '@angular/core';
import { bmiLabel } from '../../ai/context';
import { BodyFigure, Sex } from '../../figure/body';

/** Karta Postava: ako sa tvar tela mení medzi dnešnou a cieľovou váhou. */
@Component({
  selector: 'app-body-card',
  standalone: true,
  imports: [DecimalPipe],
  template: `
    <canvas #canvas aria-hidden="true"></canvas>
    <div class="info">
      <h3>Postava</h3>
      <p class="now"><strong>{{ shown() | number:'1.0-1' }} kg</strong> <span>BMI {{ bmi() | number:'1.1-1' }}, {{ label() }}</span></p>

      @if (healthy()) { <p class="healthy">Zdravé pásmo pre tvoju výšku je {{ range() }}.</p> }

      @if (healthy()) {
      <label>
        <span class="visually-hidden">Váha na postave</span>
        <input type="range" [min]="min()" [max]="max()" step="0.5" [value]="shown()" [style.--p]="percent(shown()) + '%'"
          [attr.aria-valuetext]="(shown() | number:'1.0-1') + ' kg'" (input)="picked.set(+$any($event.target).value)">
      </label>
      <div class="ends">
        <button type="button" [class.on]="shown() === weight()" (click)="picked.set(null)">Dnes {{ weight() | number:'1.0-1' }} kg</button>
        @if (hasGoal()) { <button type="button" [class.on]="shown() === goal()" (click)="picked.set(goal())">Cieľ {{ goal() | number:'1.0-1' }} kg</button> }
      </div>
      <p class="note">Potiahni a postava sa mení s každým polkilom. Je to ilustrácia: BMI nerozlíši svaly od tuku a každé telo je iné.</p>
      } @else {
      <p class="note">Je to ilustrácia podľa výšky a váhy: BMI nerozlíši svaly od tuku a každé telo je iné.</p>
      }
    </div>
  `,
  styleUrl: './body-card.scss'
})
export class BodyCard implements AfterViewInit, OnDestroy {
  readonly weight = input.required<number>();
  readonly goal = input(0);
  readonly height = input.required<number>();
  readonly sex = input<Sex>('other');

  /** Zdravé pásmo platí pre dospelých; v tehotenstve či pri poruche príjmu potravy sa neukazuje. */
  readonly healthy = input(true);

  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private figure: BodyFigure | null = null;

  /** Váha vybraná posuvníkom, null = dnešná. Po novom zápise váhy sa vráti na dnešok. */
  picked = linkedSignal<number, number | null>({ source: this.weight, computation: () => null });
  private kilos = (bmi: number) => bmi * (this.height() / 100) ** 2;
  /** Do podváhy posuvník nejde. */
  min = computed(() => Math.floor(Math.min(this.weight(), this.kilos(18.5) + .5) * 2) / 2);
  max = computed(() => Math.ceil(Math.max(this.weight(), this.hasGoal() ? this.goal() : 0, this.kilos(40)) * 2) / 2);
  hasGoal = computed(() => this.goal() > 0 && (this.goal() > this.weight() || this.goal() / (this.height() / 100) ** 2 >= 18.5) && Math.abs(this.goal() - this.weight()) >= 0.5);
  shown = computed(() => this.healthy() ? this.picked() ?? this.weight() : this.weight());
  percent = (kg: number) => (kg - this.min()) / (this.max() - this.min()) * 100;
  bmi = computed(() => this.shown() / (this.height() / 100) ** 2);
  range = computed(() => { const m2 = (this.height() / 100) ** 2; return `${Math.ceil(18.5 * m2)} až ${Math.floor(24.9 * m2)} kg`; });
  label = computed(() => bmiLabel(this.bmi()));

  constructor() {
    // hodnoty treba prečítať vždy: pri prvom behu postava ešte nie je a effect by o zmenách nevedel
    effect(() => { const bmi = this.bmi(), sex = this.sex(); this.figure?.set(bmi, sex); });
  }

  ngAfterViewInit(): void {
    this.figure = new BodyFigure(this.canvas().nativeElement, this.bmi(), this.sex());
  }

  ngOnDestroy(): void {
    this.figure?.destroy();
  }
}
