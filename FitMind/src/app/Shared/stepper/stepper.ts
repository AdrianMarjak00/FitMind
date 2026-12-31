import { Component, input, model } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { parseNumber } from './parse-number';

/** Číslo s tlačidlami − a +. Na telefóne rýchlejšie než klávesnica, no písať sa dá tiež. */
@Component({
  selector: 'app-stepper',
  standalone: true,
  imports: [MatIconModule],
  template: `
    <button type="button" (click)="move(-1)" [disabled]="value() <= min()" [attr.aria-label]="'Ubrať, ' + label()"><mat-icon aria-hidden="true">remove</mat-icon></button>
    <label>
      <span class="visually-hidden">{{ label() }}</span>
      <input type="text" [attr.inputmode]="step() < 1 ? 'decimal' : 'numeric'" autocomplete="off" [size]="4"
        [value]="text()" (blur)="typed($any($event.target))"
        (focus)="$any($event.target).select()" (keydown.enter)="$any($event.target).blur()">
      <span class="unit" aria-hidden="true">{{ unit() }}</span>
    </label>
    <button type="button" (click)="move(1)" [disabled]="value() >= max()" [attr.aria-label]="'Pridať, ' + label()"><mat-icon aria-hidden="true">add</mat-icon></button>
  `,
  styles: [`
    :host { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px; border: 1px solid var(--fm-border); border-radius: var(--fm-radius-md); background: var(--fm-surface-2); }
    :host:focus-within { border-color: var(--fm-border-strong); }
    button { flex: none; display: grid; place-items: center; width: 48px; height: 48px; border: 0; border-radius: var(--fm-radius-sm); background: transparent; color: var(--fm-text); cursor: pointer; transition: background 150ms, transform 150ms; }
    @media (hover: hover) { button:hover { background: var(--fm-border); } }
    button:active { transform: scale(.94); }
    button:disabled { color: var(--fm-faint); cursor: default; transform: none; }
    label { display: flex; align-items: baseline; justify-content: center; gap: 6px; min-width: 0; flex: 1; cursor: text; }
    input { width: 3.2em; min-width: 0; padding: 4px 0; border: 0; outline: 0; background: none; color: var(--fm-text); font: 500 1.75rem/1.1 var(--fm-font); letter-spacing: -.035em; text-align: right; font-variant-numeric: tabular-nums; }
    .unit { color: var(--fm-muted); font-size: 1rem; min-width: 2.2em; }
  `]
})
export class Stepper {
  readonly value = model.required<number>();
  readonly step = input(1);
  readonly min = input(0);
  readonly max = input(9999);
  readonly unit = input('');
  readonly label = input.required<string>();

  text(): string { return String(this.value()).replace('.', ','); }

  move(dir: number): void {
    const s = this.step();
    // zaokrúhli na násobok kroku, aby z 83 g plus dalo 90 a nie 93
    const next = dir > 0 ? Math.floor(this.value() / s + 1e-6) * s + s : Math.ceil(this.value() / s - 1e-6) * s - s;
    this.set(next);
  }

  typed(field: HTMLInputElement): void {
    if (field.value === this.text()) return;
    const n = parseNumber(field.value, this.unit());
    if (n !== null) this.set(n);
    field.value = this.text(); // pole vždy ukáže to, čo sa naozaj uloží
  }

  private set(n: number): void {
    this.value.set(Math.round(Math.min(this.max(), Math.max(this.min(), n)) * 100) / 100);
  }
}
