import { EntryType } from '../ai/context';

/** Vymyslený používateľ ukážky. Čísla sedia s ukážkami na úvodnej stránke. */
export const DEMO_UID = 'demo';
export const DEMO_PROFILE = {
  userId: DEMO_UID,
  email: 'ukazka@fit-mind.sk',
  firstName: 'Jakub',
  lastName: 'Ukážkový',
  age: 31,
  gender: 'male',
  height: 183,
  currentWeight: 81.5,
  targetWeight: 76,
  fitnessGoal: 'lose_weight',
  activityLevel: 'moderate',
  targetCalories: 2330
};

type Meal = [name: string, kcal: number, protein: number, carbs: number, fats: number, category?: 'drink'];

const BREAKFAST: Meal[] = [
  ['Ovsená kaša s banánom', 410, 14, 68, 9], ['Praženica z 3 vajec s chlebom', 455, 27, 31, 24],
  ['Grécky jogurt s müsli', 365, 22, 44, 10], ['Chlieb so šunkou a syrom', 390, 24, 39, 15]
];
const SNACK: Meal[] = [
  ['Jablko a orechy', 236, 6, 25, 14], ['Tvaroh s medom', 215, 24, 21, 4], ['Banán', 105, 1, 27, 0], ['Skyr', 130, 22, 8, 0]
];
const LUNCH: Meal[] = [
  ['Kuracie prsia s ryžou', 620, 52, 71, 11], ['Guláš s knedľou', 876, 48, 82, 36],
  ['Losos so zemiakmi', 710, 46, 52, 33], ['Šošovicová polievka a chlieb', 540, 27, 84, 9], ['Bryndzové halušky', 790, 28, 88, 34]
];
const DINNER: Meal[] = [
  ['Tuniakový šalát', 430, 39, 18, 21], ['Cestoviny s morčacím mäsom', 640, 41, 78, 16],
  ['Omeleta so zeleninou', 420, 29, 12, 28], ['Tortilla s kuracím', 560, 38, 52, 20]
];
const WORKOUTS: Array<[string, number, string, number]> = [
  ['cardio', 30, 'medium', 402], ['strength', 50, 'high', 340], ['flexibility', 15, 'low', 45], ['cardio', 45, 'medium', 330]
];

export type DemoEntries = Record<EntryType, any[]>;

/** 90 dní denníka končiacich dneškom. Rovnaký dátum dá vždy rovnaké údaje. */
export function buildDemoEntries(now = new Date()): DemoEntries {
  const out: DemoEntries = { food: [], exercise: [], mood: [], stress: [], sleep: [], weight: [] };
  let id = 0;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <T>(list: T[], n: number): T => list[n % list.length];

  for (let back = 89; back >= 0; back--) {
    const at = (h: number, m: number) => {
      const d = new Date(now);
      d.setDate(d.getDate() - back);
      d.setHours(h, m, 0, 0);
      return d;
    };
    const add = (type: EntryType, when: Date, data: object, always = false) => {
      if (when > now) {
        if (!always) return;           // dnešok, na ktorý ešte neprišla rada
        when = now;
      }
      out[type].push({ id: `demo-${id++}`, ...data, timestamp: when.toISOString() });
    };
    const food = (mealType: string, when: Date, meal: Meal, always = false) => {
      const [name, calories, protein, carbs, fats, category] = meal;
      add('food', when, { name, calories, protein, carbs, fats, mealType, category: category || 'food' }, always);
    };

    if (back < 35) {
      food('breakfast', at(7, 15), back ? pick(BREAKFAST, back) : BREAKFAST[0], true);
      food('breakfast', at(7, 20), ['Káva s mliekom', 60, 3, 5, 3, 'drink'], true);
      food('snack', at(10, 20), back ? pick(SNACK, back * 3 + 1) : SNACK[0]);
      food('lunch', at(12, 40), back ? pick(LUNCH, back * 2 + 1) : LUNCH[0]);
      if (back) food('dinner', at(18, 50), pick(DINNER, back + 2));
      if (back % 4 === 2) food('snack', at(16, 10), ['Kofola 0,5 l', 160, 0, 40, 0, 'drink']);
      if (back % 5 === 3) food('snack', at(20, 30), ['3Bit', 244, 3, 27, 13]);
      if (back === 0) add('exercise', at(7, 40), { type: 'cardio', duration: 30, intensity: 'medium', caloriesBurned: 402 }, true);
      else if (back % 7 !== 0 && back % 2 === 0) {
        const [type, duration, intensity, caloriesBurned] = pick(WORKOUTS, back / 2);
        add('exercise', at(17, 30), { type, duration, intensity, caloriesBurned });
      }
      const slept = Math.round((6.6 + rnd() * 1.7) * 2) / 2, hours = back ? slept : 7.5;
      add('sleep', at(7, 5), { hours, quality: hours >= 7 ? 'good' : 'fair' }, true);
      add('mood', at(back ? 20 : 7, back ? 30 : 6), { score: back ? 6 + Math.round(rnd() * 3) : 8, note: '' }, true);
      if (back % 2 === 0) add('stress', at(back ? 20 : 7, back ? 31 : 7), { level: back ? 2 + Math.round(rnd() * 4) : 3, source: 'práca' }, true);
    }
    if (back % 4 === 0) {
      const trend = 81.5 + back * 0.047 + (back ? (rnd() - 0.5) * 0.7 : 0);
      add('weight', at(7, 6), { weight: Math.round(trend * 10) / 10 }, true);
    }
  }
  return out;
}
