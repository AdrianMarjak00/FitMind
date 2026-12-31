import { healthOf } from './health';
import { dayKey, round, toDate } from './text';

export type EntryType = 'food' | 'exercise' | 'mood' | 'stress' | 'sleep' | 'weight';

/** Jedlo, ktoré si tréner zapamätal od používateľa (nie je v databáze). */
export interface CustomFood {
  name: string;
  /** Kalórie na jeden kus / jednu porciu. */
  calories: number;
  /** Výrobok doplnený po skenovaní: číslo z obalu a hodnoty na 100 g/ml. */
  barcode?: string;
  per100?: { kcal: number; protein: number; carbs: number; fats: number };
  serving?: number;
  drink?: boolean;
}

export interface CoachEntries {
  food: any[];
  exercise: any[];
  weight: any[];
  mood: any[];
  sleep: any[];
  stress: any[];
}

/** Krátka pamäť rozhovoru: na čo sa dá nadviazať ďalšou vetou. */
export interface Memory {
  /** posledný zápis bol tanier s jednou spoločnou hmotnosťou, „bolo to 500 g“ mení celý */
  plate?: boolean;
  /** druh poslednej odpovede: "nutrition", "data", "meal"… */
  topic: string;
  /** jedlá, o ktorých bola reč, ako text, ktorý sa dá znova prečítať */
  foods?: string[];
  /** ktorý údaj používateľa zaujímal: kcal, protein, carbs, fats, exercise, weight, sleep, mood, stress */
  metric?: string;
  /** posledná otázka na denník, aby sa dala zopakovať s iným dňom alebo jedlom */
  query?: Query;
  /** predošlá žiadosť o návrh jedla, aby sa dala zúžiť („ryby neznášam, daj niečo iné“) */
  ask?: string;
  /** jedlá, ktoré už navrhol, aby sa neopakovali */
  seen?: string[];
  /** posledné navrhnuté jedlá aj so surovinami („daj mi recept na to prvé“) */
  meals?: Array<{ name: string; type: 'breakfast' | 'lunch' | 'dinner' | 'snack'; kcal: number; protein: number; foods: string[] }>;
  /** predošlá správa bez diakritiky, keď na nej záleží */
  said?: string;
  /** podľa čoho sa poskladal týždenný jedálniček, aby sa dal ukázať jeho deň */
  seed?: number;
  /** záznamy vymazané v predošlej správe, aby sa dali vrátiť */
  removed?: Array<{ type: EntryType; data: any }>;
  /** všetko, čo sa v tomto rozhovore zmazalo, od najnovšieho; „vráť ryžu“ platí aj po ďalších otázkach */
  trash?: Array<Array<{ type: EntryType; data: any }>>;
  /** čo sa v denníku menilo naposledy: mazanie, alebo zápis či oprava */
  last?: 'cut' | 'save';
  /** obmedzenia zapamätané v predošlej správe, aby ich „vymaž to“ zrušilo */
  diets?: string[];
  /** už povedal, že nevidí profil */
  blind?: boolean;
  /** tehotenstvo alebo dojčenie, ktoré pri naliehavej odpovedi ostalo neuložené */
  baby?: Record<string, unknown>;
  /** zdravotné okolnosti povedané v tomto rozhovore (health.ts), platia aj pre ďalšie odpovede */
  health?: string[];
  /** alergia niekoho iného („syn má alergiu na mlieko“), aby platila aj pre „a syr?“ */
  theirs?: string[];
}

/** Otázka na vlastný denník. */
export interface Query {
  metric: 'kcal' | 'protein' | 'carbs' | 'fats' | 'items' | 'exercise' | 'burned' | 'sleep' | 'mood' | 'stress' | 'weight' | 'summary';
  mode: 'day' | 'average' | 'total' | 'max' | 'min';
  daysAgo?: number;
  range?: { from: number; to: number; label: string };
  meal?: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  /** pýtal sa, kedy niečo bolo naposledy */
  last?: boolean;
  /** len jeden druh pohybu: „koľko som spálil na bicykli?“ */
  act?: string;
}

/** Všetko, čo engine o používateľovi vie v momente odpovede. */
export interface CoachContext {
  profile: any | null;
  entries: CoachEntries;
  now: Date;
  /** Či existuje záznam z tohto chatu, ktorý sa dá vrátiť späť. */
  canUndo?: boolean;
  /** Posledný zápis z tohto chatu – aby sa dal prepočítať ("bola to veľká porcia"). */
  lastBatch?: Array<{ type: EntryType; data: any }>;
  /** Čo posledný zápis nahradil, keď to bola oprava. */
  replaced?: Array<{ type: EntryType; data: any }>;
  /** Profil sa nepodarilo načítať: tréner nevidí alergie ani cieľ. */
  profileFailed?: boolean;
  /** O čom bola reč v predošlej odpovedi. */
  memory?: Memory;
  /** Zdravotné okolnosti z tohto rozhovoru vrátane práve písanej správy. */
  health?: string[];
  /** Jedlá, ktoré sa tréner naučil od tohto používateľa. */
  customFoods?: CustomFood[];
  /** Neznáme jedlo z predošlej správy, pri ktorom čakáme na kalórie. */
  pending?: PendingFood;
}

/** Jedlo, ktoré tréner nepoznal a opýtal sa naň. */
export interface PendingFood { name: string; count: number; meal?: 'breakfast' | 'lunch' | 'dinner' | 'snack'; date?: string; }

export const EMPTY_ENTRIES: CoachEntries = {
  food: [], exercise: [], weight: [], mood: [], sleep: [], stress: []
};

const ACTIVITY_MULT: Record<string, number> = {
  sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9
};
const GOAL_ADJUST: Record<string, number> = {
  lose_weight: -500, gain_muscle: 300, maintain: 0, improve_health: 0
};

export const GOAL_SK: Record<string, string> = {
  lose_weight: 'schudnúť', gain_muscle: 'nabrať svaly',
  maintain: 'udržať váhu', improve_health: 'zlepšiť zdravie'
};

export function num(value: any): number {
  const n = typeof value === 'number' ? value : parseFloat(value);
  return isFinite(n) ? n : 0;
}

export function firstName(ctx: CoachContext): string {
  return (ctx.profile?.firstName || '').trim();
}

/** Aktuálna váha – posledný záznam, inak z profilu. */
export function currentWeight(ctx: CoachContext): number {
  const sorted = sortByTime(ctx.entries.weight);
  const last = sorted.length ? num(sorted[sorted.length - 1].weight) : 0;
  return last || num(ctx.profile?.currentWeight);
}

export function bmr(ctx: CoachContext): number {
  const p = ctx.profile || {};
  const w = currentWeight(ctx), h = num(p.height), age = num(p.age);
  if (!w || !h || !age) return 0;
  return 10 * w + 6.25 * h - 5 * age + (p.gender === 'female' ? -161 : 5);
}

export function tdee(ctx: CoachContext): number {
  const base = bmr(ctx);
  return base ? base * (ACTIVITY_MULT[ctx.profile?.activityLevel] || 1.55) : 0;
}

/** Denný kalorický cieľ – z profilu, inak Mifflin-St Jeor + úprava podľa cieľa. */
export function targetCalories(ctx: CoachContext): number {
  const fromProfile = num(ctx.profile?.targetCalories), t = tdee(ctx), spared = careful(ctx) || thinGoal(ctx);
  if (!fromProfile && !t) return 0;
  const target = Math.max(leastCalories(ctx), Math.round(fromProfile || t + (GOAL_ADJUST[ctx.profile?.fitnessGoal] || 0)));
  // do 18 rokov, v tehotenstve a pri podváhe sa z jedla neuberá
  return spared && target < t * 0.95 ? Math.round(t) : target;
}

/** Menej na deň tréner nikdy neodporučí, ani keď si to človek nastaví. */
export const leastCalories = (ctx: CoachContext): number => ctx.profile?.gender === 'male' ? 1500 : 1200;

/** Prečo sa tomuto človeku nemá počítať deficit; null, keď môže. */
export type Careful = 'recovering' | 'pregnant' | 'nursing' | 'eating' | 'minor' | 'thin';
export function careful(ctx: CoachContext): Careful | null {
  const health = healthOf(ctx.profile, ctx.health || ctx.memory?.health), age = num(ctx.profile?.age), b = bmi(ctx);
  return health.has('recovering') ? 'recovering' : health.has('pregnant') ? 'pregnant' : health.has('nursing') ? 'nursing' : health.has('eating') ? 'eating' : age && age < 18 || health.has('minor') ? 'minor' : b && b < 18.5 ? 'thin' : null;
}

/** Cieľová váha z profilu, pri ktorej by bola podváha. */
export function thinGoal(ctx: CoachContext): boolean {
  const goal = num(ctx.profile?.targetWeight), h = num(ctx.profile?.height) / 100;
  return !!goal && !!h && goal / (h * h) < 18.5 && goal < currentWeight(ctx);
}

export function proteinTarget(ctx: CoachContext): number {
  const w = currentWeight(ctx);
  if (!w) return 0;
  const perKg: Record<string, number> = { lose_weight: 1.8, gain_muscle: 2, maintain: 1.4, improve_health: 1.4 };
  return Math.round(w * (perKg[ctx.profile?.fitnessGoal] || 1.4));
}

export function bmi(ctx: CoachContext): number {
  const w = currentWeight(ctx), h = num(ctx.profile?.height);
  return w && h ? round(w / Math.pow(h / 100, 2), 1) : 0;
}

export function bmiLabel(value: number): string {
  if (!value) return '';
  if (value < 18.5) return 'podváha';
  if (value < 25) return 'zdravé pásmo';
  if (value < 30) return 'nadváha';
  return 'obezita';
}

export function sortByTime(entries: any[]): any[] {
  return [...(entries || [])].sort(
    (x, y) => (toDate(x.timestamp)?.getTime() || 0) - (toDate(y.timestamp)?.getTime() || 0)
  );
}

/** Pred koľkými dňami záznam vznikol; bez dátumu je dnešný. */
export function toEntryDay(data: any, now: Date): number {
  const d = toDate(data?.date || data?.timestamp);
  if (!d) return 0;
  const start = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
  return Math.round((start(now) - start(d)) / 86400000);
}

export function onDay(entries: any[], day: Date): any[] {
  const key = dayKey(day);
  return (entries || []).filter(e => {
    const d = toDate(e.timestamp);
    return d ? dayKey(d) === key : false;
  });
}

export function lastDays(entries: any[], days: number, now: Date): any[] {
  const from = new Date(now);
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - (days - 1));
  return (entries || []).filter(e => {
    const d = toDate(e.timestamp);
    return d ? d >= from : false;
  });
}

export interface DayTotals {
  calories: number; protein: number; carbs: number; fats: number;
  burned: number; exerciseMin: number; count: number;
}

export function dayTotals(ctx: CoachContext, day: Date = ctx.now): DayTotals {
  const food = onDay(ctx.entries.food, day);
  const ex = onDay(ctx.entries.exercise, day);
  const sum = (list: any[], key: string) => list.reduce((s, e) => s + num(e[key]), 0);
  return {
    calories: Math.round(sum(food, 'calories')),
    protein: Math.round(sum(food, 'protein')),
    carbs: Math.round(sum(food, 'carbs')),
    fats: Math.round(sum(food, 'fats')),
    burned: Math.round(sum(ex, 'caloriesBurned')),
    exerciseMin: Math.round(sum(ex, 'duration')),
    count: food.length
  };
}

export function average(values: number[]): number {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0;
}
