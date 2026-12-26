import { Injectable } from '@angular/core';
import { Observable, from } from 'rxjs';
import { map } from 'rxjs/operators';
import { EntryType, num, sortByTime } from '../ai/context';
import { dayKey, toDate } from '../ai/text';
import { FitDataService } from './fit-data.service';

export interface ChartData {
  chart_type: string;
  data: any;
  days: number;
}

export interface StatsData {
  calories: any;
  exercise: any;
  sleep?: any;
  mood_trend?: any[];
  stress_trend?: any[];
  weight_trend?: any[];
}

/** Koľko záznamov sa číta naraz: aj 90 dní po dvadsať jedál, aby grafy, počty aj export sedeli. */
export const ENTRY_LIMIT = 2000;

const r1 = (value: number) => Math.round(value * 10) / 10;

/**
 * Štatistiky a záznamy pre Tabuľky. Počítajú sa v zariadení z dát
 * vo Firestore (predtým ich vracal Python backend na Renderi).
 */
@Injectable({ providedIn: 'root' })
export class ChartsService {
  constructor(private data: FitDataService) { }

  getStats(userId: string, days: number = 30): Observable<StatsData> {
    return from(Promise.all([this.calories(userId, days), this.exercise(userId, days)])).pipe(
      map(([calories, exercise]) => ({ calories, exercise }))
    );
  }

  getChartData(userId: string, chartType: string, days: number = 30, until: Date | null = null): Observable<ChartData> {
    return from(this.chart(userId, chartType, days, until)).pipe(
      map(data => ({ chart_type: chartType, data, days }))
    );
  }

  getEntries(userId: string, entryType: string, days: number = 30, limit: number = ENTRY_LIMIT, until: Date | null = null): Observable<any> {
    return from(this.data.getEntries(userId, entryType as EntryType, days, limit, until));
  }

  addEntry(userId: string, entryType: string, data: any): Observable<any> {
    return from(this.data.addEntry(userId, entryType as EntryType, data)).pipe(
      map(id => ({ status: 'ok', id }))
    );
  }

  deleteEntry(userId: string, entryType: string, entryId: string): Observable<any> {
    return from(this.data.deleteEntry(userId, entryType as EntryType, entryId)).pipe(
      map(() => ({ status: 'ok' }))
    );
  }

  // ---------------- Výpočty ----------------

  private async chart(userId: string, chartType: string, days: number, until: Date | null): Promise<any> {
    switch (chartType) {
      case 'calories': return this.calories(userId, days, until);
      case 'exercise': return this.exercise(userId, days, until);
      case 'mood': return { trend: await this.trend(userId, 'mood', days, until, e => ({ score: num(e.score), note: e.note || '' })) };
      case 'stress': return { trend: await this.trend(userId, 'stress', days, until, e => ({ level: num(e.level), source: e.source || '' })) };
      case 'sleep': return { trend: await this.trend(userId, 'sleep', days, until, e => ({ hours: num(e.hours), quality: e.quality || '' })) };
      case 'weight': return { trend: await this.trend(userId, 'weight', days, until, e => ({ weight: num(e.weight) })) };
      default: return {};
    }
  }

  private async calories(userId: string, days: number, until: Date | null = null): Promise<any> {
    const entries = await this.data.getEntries(userId, 'food', days, ENTRY_LIMIT, until);
    const byMeal: Record<string, number> = {};
    const byCategory: Record<string, number> = { food: 0, drink: 0 };
    const byDay: Record<string, number> = {};
    let total = 0, protein = 0;
    for (const e of entries) {
      const kcal = num(e.calories);
      total += kcal;
      protein += num(e.protein);
      const when = toDate(e.timestamp);
      if (when) byDay[dayKey(when)] = (byDay[dayKey(when)] || 0) + kcal;
      const meal = e.mealType || 'other';
      byMeal[meal] = (byMeal[meal] || 0) + kcal;
      const category = e.category || 'food';
      byCategory[category] = (byCategory[category] || 0) + kcal;
    }
    const round = (obj: Record<string, number>) =>
      Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, r1(v)]));
    return {
      total: r1(total),
      average: days > 0 ? r1(total / days) : 0,
      protein: Math.round(protein),
      by_day: round(byDay),
      by_meal: round(byMeal),
      by_category: round(byCategory),
      count: entries.length
    };
  }

  private async exercise(userId: string, days: number, until: Date | null = null): Promise<any> {
    const entries = await this.data.getEntries(userId, 'exercise', days, ENTRY_LIMIT, until);
    const byType: Record<string, number> = {};
    let minutes = 0, burned = 0;
    for (const e of entries) {
      const duration = num(e.duration);
      minutes += duration;
      burned += num(e.caloriesBurned);
      const type = e.type || 'other';
      byType[type] = (byType[type] || 0) + duration;
    }
    return {
      total_minutes: r1(minutes),
      total_calories: r1(burned),
      by_type: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, r1(v)])),
      count: entries.length
    };
  }

  private async trend(userId: string, type: EntryType, days: number, until: Date | null, pickFields: (e: any) => any): Promise<any[]> {
    const entries = await this.data.getEntries(userId, type, days, ENTRY_LIMIT, until);
    return sortByTime(entries).map(e => ({ date: e.timestamp, ...pickFields(e) }));
  }
}
