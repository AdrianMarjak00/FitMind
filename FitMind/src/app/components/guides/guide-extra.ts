import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RUN_PLAN, nextWeight } from '../../guides/text';
import { Lang } from '../../moves/words';
import { UI } from './ui-text';

const show = (n: number, lang: Lang): string => lang === 'sk' ? String(n).replace('.', ',') : String(n);

/** Deväť týždňov behu a chôdze ako pásiky, ktorých dĺžka zodpovedá minútam. */
@Component({
  selector: 'app-run-plan',
  standalone: true,
  template: `
    @let t = ui();
    <h2>{{ t.plan }}</h2>
    <div class="weeks" role="group" [attr.aria-label]="t.week">
      @for (w of weeks; track $index) { <button type="button" [class.active]="week() === $index" [attr.aria-pressed]="week() === $index" [attr.aria-label]="t.week + ' ' + ($index + 1)" (click)="week.set($index)">{{ $index + 1 }}</button> }
    </div>
    @for (run of runs(); track $index) {
    @if (runs().length > 1) { <p class="day">{{ $index + 1 }}. {{ t.day }}</p> }
    <ol class="bar">
      @for (part of run; track $index) { <li [class.walk]="part < 0" [style.flex-grow]="abs(part)"><span class="sr">{{ part < 0 ? t.walk : t.run }} </span>{{ num(abs(part)) }}</li> }
    </ol>
    <p class="sum">{{ t.total }} <b>{{ num(sum(run)) }} {{ t.min }}</b></p>
    }
    <p class="legend"><i></i>{{ t.run }} ({{ t.min }}) <i class="walk"></i>{{ t.walk }} ({{ t.min }})</p>
    <p class="by">@if (runs().length === 1) { {{ t.each }} } {{ t.planBy }}</p>
  `,
  styleUrl: './guide-extra.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RunPlan {
  readonly lang = input<Lang>('sk');
  protected readonly ui = computed(() => UI[this.lang()]);
  protected readonly weeks = RUN_PLAN;
  protected readonly week = signal(0);
  protected readonly runs = computed(() => RUN_PLAN[this.week()]);
  protected readonly abs = Math.abs;
  protected num(n: number): string { return show(n, this.lang()); }
  protected sum(run: number[]): number { return run.reduce((s, x) => s + Math.abs(x), 10); }
}

/** Kedy a o koľko pridať na činku. */
@Component({
  selector: 'app-next-weight',
  standalone: true,
  template: `
    @let t = ui();
    <h2>{{ t.weight }}</h2>
    <div class="fields">
      <label>{{ t.kg }}<input type="number" inputmode="decimal" min="1" max="500" step="0.5" [value]="kg()" (input)="kg.set(+$any($event.target).value)"></label>
      <label>{{ t.goal }}<input type="number" inputmode="numeric" min="1" max="50" [value]="goal()" (input)="goal.set(+$any($event.target).value)"></label>
      <label>{{ t.done }}<input type="number" inputmode="numeric" min="0" max="50" [value]="done()" (input)="done.set(+$any($event.target).value)"></label>
    </div>
    <p class="answer" aria-live="polite">
      @let n = next();
      @if (!n) { {{ t.fill }} } @else if (n === 'same') { {{ t.same }} } @else if (n === 'reps') { {{ t.reps }} } @else {
      {{ t.add }} <b>{{ num(n.from) }}@if (n.to > n.from) {&nbsp;–&nbsp;{{ num(n.to) }}}{{ lang() === 'sk' ? ' kg' : '' }}</b>. {{ t.addNote }}
      }
    </p>
  `,
  styleUrl: './guide-extra.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NextWeight {
  readonly lang = input<Lang>('sk');
  protected readonly ui = computed(() => UI[this.lang()]);
  protected readonly kg = signal(40);
  protected readonly goal = signal(12);
  protected readonly done = signal(13);
  protected readonly next = computed(() => this.kg() > 0 && this.goal() > 0 && this.done() > 0 ? nextWeight(this.kg(), this.goal(), this.done()) : null);
  protected num(n: number): string { return show(n, this.lang()); }
}
