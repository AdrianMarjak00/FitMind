import { CoachContext } from '../ai/context';
import { DayPlan, MenuOptions, buildDayPlan, buildWeekPlan, menuTarget, mondayOf, weekSeed } from '../ai/meal-planner';

// Čo si človek nastavil v jedálničku, čo má nakúpené a čo odcvičil.
// Jedálniček sám sa neukladá, poskladá sa vždy rovnaký z dátumu a nastavení.

export interface MenuPrefs {
  /** jedál denne; 0 = podľa cieľa */
  meals: number;
  diet: 'all' | 'vegetarian' | 'vegan';
  highProtein: boolean;
  noLactose: boolean;
  noGluten: boolean;
  /** deň → koľkokrát si naň vypýtal iný návrh */
  swap: Record<string, number>;
}
type Ticks = Record<string, Record<string, true>>;
export interface PlansState {
  menu: MenuPrefs;
  /** nákup: obdobie → suroviny, ktoré sú v košíku */
  bought: Ticks;
  train: { days: number; /** tréning → hotové cviky */ done: Ticks; /** tréning → minúty zapísané v denníku */ logged: Record<string, number> };
}
/** Zmena na uloženie; null pole zmaže. */
export type PlansPatch = { [key: string]: unknown };

/** To isté, čo spraví databáza pri čiastočnom zápise. */
export function mergePlans(into: any, patch: PlansPatch): any {
  const out = { ...into };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete out[key];
    else out[key] = typeof value === 'object' ? mergePlans(out[key], value as PlansPatch) : value;
  }
  return out;
}

export const emptyPlans = (): PlansState => ({
  menu: { meals: 0, diet: 'all', highProtein: false, noLactose: false, noGluten: false, swap: {} },
  bought: {}, train: { days: 0, done: {}, logged: {} }
});

const obj = (v: unknown): Record<string, any> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, any> : {};
const count = (v: unknown, options: number[]): number => options.includes(Number(v)) ? Number(v) : 0;
const numbers = (v: unknown): Record<string, number> =>
  Object.fromEntries(Object.entries(obj(v)).filter(([, n]) => Number.isFinite(n) && (n as number) > 0)) as Record<string, number>;
const ticks = (v: unknown): Ticks => Object.fromEntries(Object.entries(obj(v)).map(([key, names]) =>
  [key, Object.fromEntries(Object.entries(obj(names)).filter(([, on]) => on === true)) as Record<string, true>]));

/** Z databázy môže prísť hocičo, obrazovka dostane vždy celý a platný tvar. */
export function readPlans(raw: unknown): PlansState {
  const data = obj(raw), menu = obj(data['menu']), train = obj(data['train']);
  return {
    menu: {
      meals: count(menu['meals'], [3, 4, 5]),
      diet: menu['diet'] === 'vegetarian' || menu['diet'] === 'vegan' ? menu['diet'] : 'all',
      highProtein: menu['highProtein'] === true, noLactose: menu['noLactose'] === true, noGluten: menu['noGluten'] === true,
      swap: numbers(menu['swap'])
    },
    bought: ticks(data['bought']),
    train: { days: count(train['days'], [3, 4, 5]), done: ticks(train['done']), logged: numbers(train['logged']) }
  };
}

/** Deň ako kľúč: 2026-12-31 (miestny čas). */
export const dateKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (d: Date, days: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

/** Kľúče staršie ako dva týždne sa pri ďalšom zápise zmažú, aby dokument nerástol. */
export function oldKeys(map: Record<string, unknown>, now: Date): string[] {
  const limit = dateKey(addDays(now, -14));
  return Object.keys(map).filter(key => key.slice(0, 10) < limit);
}

export const mealsPerDay = (ctx: CoachContext, menu: MenuPrefs): number => menu.meals || (menuTarget(ctx) >= 2200 ? 5 : 4);

function options(ctx: CoachContext, menu: MenuPrefs, date: Date): MenuOptions {
  return {
    mealsPerDay: mealsPerDay(ctx, menu), vegetarian: menu.diet === 'vegetarian', vegan: menu.diet === 'vegan',
    highProtein: menu.highProtein, noLactose: menu.noLactose, noGluten: menu.noGluten, seed: weekSeed(date)
  };
}

/** Jedálniček na celý týždeň, do ktorého deň patrí. Rovnaké nastavenia dajú vždy to isté, aj na inom zariadení. */
export function weekMenu(ctx: CoachContext, menu: MenuPrefs, date: Date): Array<{ date: Date; plan: DayPlan }> {
  const opts = options(ctx, menu, date), monday = mondayOf(date);
  return buildWeekPlan(ctx, opts).days.map((plan, i) => {
    const day = addDays(monday, i), swap = menu.swap[dateKey(day)];
    return { date: day, plan: swap ? { ...buildDayPlan(ctx, { ...opts, seed: weekSeed(day) + i * 1009 + swap * 7919 }), day: plan.day } : plan };
  });
}

export const dayMenu = (ctx: CoachContext, menu: MenuPrefs, date: Date): DayPlan =>
  weekMenu(ctx, menu, date)[(date.getDay() + 6) % 7].plan;

/** Druh pohybu a bežná dĺžka, s akou sa tréning z plánu zapíše do denníka. */
export function workoutEntry(name: string): { type: string; minutes: number } {
  if (/kardio/i.test(name)) return { type: 'Beh', minutes: 30 };
  if (/chôdza/i.test(name)) return { type: 'Chôdza', minutes: 25 };
  if (/hiit/i.test(name)) return { type: 'HIIT', minutes: 25 };
  if (/mobilita/i.test(name)) return { type: 'Strečing', minutes: 30 };
  if (/ľahká sila/i.test(name)) return { type: 'Kalistenika', minutes: 20 };
  return { type: 'Silový tréning', minutes: 45 };
}
