import { Injectable, Provider } from '@angular/core';
import { DateAdapter, MAT_DATE_FORMATS, MAT_NATIVE_DATE_FORMATS, NativeDateAdapter } from '@angular/material/core';
import { MatDatepickerIntl } from '@angular/material/datepicker';
import { parseSkDate } from './parse';

/** Pôvodný adaptér čítal dátum po americky (mesiac pred dňom). */
@Injectable()
export class SkDateAdapter extends NativeDateAdapter {
  override parse(value: any): Date | null {
    if (typeof value !== 'string') return super.parse(value);
    if (!value.trim()) return null;
    return parseSkDate(value) || this.invalid();
  }

  override getFirstDayOfWeek(): number { return 1; }
}

@Injectable()
export class SkDatepickerIntl extends MatDatepickerIntl {
  override calendarLabel = 'Kalendár';
  override openCalendarLabel = 'Otvoriť kalendár';
  override closeCalendarLabel = 'Zavrieť kalendár';
  override prevMonthLabel = 'Predošlý mesiac';
  override nextMonthLabel = 'Ďalší mesiac';
  override prevYearLabel = 'Predošlý rok';
  override nextYearLabel = 'Ďalší rok';
  override prevMultiYearLabel = 'Predošlých 24 rokov';
  override nextMultiYearLabel = 'Ďalších 24 rokov';
  override switchToMonthViewLabel = 'Vybrať deň';
  override switchToMultiYearViewLabel = 'Vybrať mesiac a rok';
  override formatYearRangeLabel(start: string, end: string): string { return `${start} až ${end}`; }
}

/** Slovenský kalendár pre jeden komponent (do jeho `providers`). */
export const SK_DATE_PROVIDERS: Provider[] = [
  { provide: DateAdapter, useClass: SkDateAdapter },
  { provide: MAT_DATE_FORMATS, useValue: MAT_NATIVE_DATE_FORMATS },
  { provide: MatDatepickerIntl, useClass: SkDatepickerIntl }
];
