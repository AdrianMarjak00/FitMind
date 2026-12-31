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

      @if (hasGoal()) {
      <label>
        <span class="visually-hidden">Váha na postave, od dnešnej po cieľovú</span>
        <input type="range" min="0" max="100" step="1" [value]="progress()" [style.--p]="progress() + '%'"
          [attr.aria-valuetext]="(shown() | number:'1.0-1') + ' kg'" (input)="progress.set(+$any($event.target).value)">
      </label>
      <div class="ends"><span>Dnes {{ weight() | number:'1.0-1' }} kg</span><span>Cieľ {{ goal() | number:'1.0-1' }} kg</span></div>
      <p class="note">Potiahni a uvidíš cestu k cieľu. Je to ilustrácia: BMI nerozlíši svaly od tuku a každé telo je iné.</p>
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

  /** 0 = dnešná váha, 100 = cieľ. Po novom zápise váhy sa vráti na dnešok. */
  progress = linkedSignal({ source: this.weight, computation: () => 0 });
  /** Cesta do podváhy sa neukazuje. */
  hasGoal = computed(() => this.goal() > 0 && (this.goal() > this.weight() || this.goal() / (this.height() / 100) ** 2 >= 18.5) && Math.abs(this.goal() - this.weight()) >= 0.5);
  shown = computed(() => this.weight() + (this.hasGoal() ? (this.goal() - this.weight()) * this.progress() / 100 : 0));
  bmi = computed(() => this.shown() / (this.height() / 100) ** 2);
  range = computed(() => { const m2 = (this.height() / 100) ** 2; return `${Math.ceil(18.5 * m2)} až ${Math.floor(24.9 * m2)} kg`; });
  label = computed(() => bmiLabel(this.bmi()));

  constructor() {
    effect(() => this.figure?.set(this.bmi(), this.sex()));
  }

  ngAfterViewInit(): void {
    this.figure = new BodyFigure(this.canvas().nativeElement, this.bmi(), this.sex());
  }

  ngOnDestroy(): void {
    this.figure?.destroy();
  }
}
