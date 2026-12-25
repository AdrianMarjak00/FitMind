import { CoachContext, currentWeight, dayTotals, targetCalories } from './context';
import { ActivityItem } from './exercise-db';
import { FoodHit, FoodIndex, customIndex, findFoods } from './food-text';
import { foodGroup } from './history';
import { MEAL_SK_ACC, MealType, ingredientText, parseMenuOptions, suggestMeals } from './meal-planner';
import { mealByHour, parseMealType } from './parse';
import { norm, round } from './text';
import { durations } from './time-text';

/** Odpovede na otázky o potravinách, spálených kalóriách, návrhy jedál a krátky domáci tréning. */

type Nutrient = 'protein' | 'carbs' | 'fats';
const NUTRIENT: Record<Nutrient, string> = { protein: 'bielkoviny', carbs: 'sacharidy', fats: 'tuky' };

/** Na ktorú živinu sa pýta, ak nie na kalórie. */
export function askedNutrient(text: string): Nutrient | null {
  if (/kalori|\bkcal\b/.test(text)) return null;
  if (/bielkovin|protein(?!ov)/.test(text)) return 'protein';
  if (/sacharid|\bcukr/.test(text)) return 'carbs';
  return /\btuk(?:u|ov|y)?\b/.test(text) ? 'fats' : null;
}

/** Potraviny z otázky; "veľké a malé pivo" sú dve množstvá toho istého. */
export function askedFoods(text: string, custom: FoodIndex | null): FoodHit[] {
  const hits = findFoods(text, custom).hits;
  if (hits.length === 1 && /\b(?:velk|vacs)/.test(text) && /\b(?:mal[yaeouiu]|male|mens\w*)\b/.test(text)) {
    const word = norm(hits[0].item.aliases[0]);
    const both = ['velke', 'male'].map(size => findFoods(`${size} ${word}`, custom).hits[0]).filter(Boolean);
    if (both.length === 2 && both[0].grams !== both[1].grams) return both;
  }
  return hits;
}

const isDrink = (h: FoodHit) => h.item.drink ? 'ml' : 'g';

export function nutritionLookup(hits: FoodHit[], nutrient: Nutrient | null = null, offer = true): string {
  const lines: string[] = [], shown = hits.slice(0, 4);
  for (const h of shown) {
    const k = h.item.custom ? h.grams / 100 : h.grams / 100;
    const kcal = Math.round(h.item.kcal * k * h.factor), v = (key: Nutrient) => round(h.item[key] * k, 1);
    if (h.item.custom) { lines.push(`**${h.item.name}**${h.count > 1 ? ` ×${h.count}` : ''}: ${kcal} kcal (podľa toho, čo si mi povedal)`); continue; }
    const others = (['protein', 'carbs', 'fats'] as Nutrient[]).filter(key => key !== nutrient).map(key => `${NUTRIENT[key]} ${v(key)} g`).join(', ');
    if (nutrient) {
      lines.push(`**${h.item.name}** – ${h.grams} ${isDrink(h)}: ${NUTRIENT[nutrient]} **${v(nutrient)} g**`, `  • ${kcal} kcal, ${others}`,
        `  • na 100 ${isDrink(h)}: ${round(h.item[nutrient], 1)} g`);
    } else {
      lines.push(`**${h.item.name}** – ${h.grams} ${isDrink(h)}: ${kcal} kcal`, `  • ${others}`, `  • na 100 ${isDrink(h)}: ${h.item.kcal} kcal`);
    }
  }
  if (shown.length > 1 && new Set(shown.map(h => h.item)).size > 1) {
    const sum = (f: (h: FoodHit) => number) => shown.reduce((t, h) => t + f(h) * h.grams / 100, 0);
    lines.push('', `Spolu **${Math.round(sum(h => h.item.kcal * h.factor))} kcal**, bielkoviny ${round(sum(h => h.item.protein), 1)} g, sacharidy ${round(sum(h => h.item.carbs), 1)} g, tuky ${round(sum(h => h.item.fats), 1)} g.`);
  }
  if (offer) lines.push('', 'Ak si to mal, napíš mi to (napríklad „zapíš to“) a dám ti to do denníka.');
  return lines.join('\n');
}

/** "a čo je lepšie na chudnutie?" – porovnanie dvoch a viac jedál, o ktorých bola reč. */
export function compareFoods(hits: FoodHit[], text: string): string {
  const nutrient = askedNutrient(text), list = hits.slice(0, 4);
  const lines = list.map(h => `  • ${h.item.name}: ${h.item.kcal} kcal a ${round(h.item.protein, 1)} g bielkovín na 100 ${isDrink(h)}`);
  const key = (h: FoodHit) => nutrient ? -h.item[nutrient] : h.item.kcal;
  const sorted = [...list].sort((a, b) => key(a) - key(b)), best = sorted[0], worst = sorted[sorted.length - 1];
  const verdict = nutrient ? `Najviac má **${best.item.name}**.`
    : Math.abs(best.item.kcal - worst.item.kcal) < 15 ? 'Kalóriami sú na tom takmer rovnako, takže rozhoduje množstvo a to, čo ti chutí.'
      : `Na 100 ${isDrink(best)} má menej kalórií **${best.item.name}**, takže z neho zješ väčšiu porciu za rovnaký príjem.`;
  const chicken = /schud|chudn|diet|zhod/.test(text) ? ' Pri chudnutí však rozhoduje množstvo a celý deň, nie jedna potravina, takže do cieľa sa zmestí oboje.' : '';
  return [`⚖️ ${verdict}${chicken}`, '', ...lines].join('\n');
}

export function burnLookup(ctx: CoachContext, item: ActivityItem, text: string): string {
  const weight = currentWeight(ctx) || 75;
  const km = /(\d+(?:\.\d+)?) ?(?:km|kilomet\w*)/.exec(text);
  const minutes = durations(text)[0]?.minutes ?? (km && item.speed ? parseFloat(km[1]) / item.speed * 60 : 30);
  const burned = Math.round(item.met * weight * (minutes / 60));
  return `🔥 ${item.name}, ${Math.round(minutes)} min pri váhe ${weight} kg: približne **${burned} kcal**.\n\nJe to odhad, skutočná hodnota závisí od tempa a kondície.`;
}

/** Suroviny, ktoré používateľ nechce: "bez rýb", "nemám rád tvaroh", "ryby neznášam", "okrem vajec". */
export function excludedFoods(text: string): string[] {
  const names = new Set<string>();
  const add = (part: string) => {
    findFoods(part.replace(/\b(?:bez|okrem|nie|ani)\b/g, ' ')).hits.forEach(h => names.add(h.item.name));
    const group = foodGroup(part);
    if (group) MEAT_FISH.filter(n => group.test(norm(n))).forEach(n => names.add(n));
    if (/vajc|vajec|vajic/.test(part)) names.add('Vajce');
    if (/orech|arasid/.test(part)) ['Orechy', 'Arašidové maslo'].forEach(n => names.add(n));
  };
  const after = /\b(?:bez|okrem|nechcem|neznasam|neoblub\w*|nemam rad|nemam rada|nejem|nemozem jest|nemozem|alergi\w* na|nemam doma|nemam)\s+([a-z ]{3,40})/g;
  const before = /([a-z]+(?: [a-z]+)?) (?:neznasam|nemam rad\w*|nejem|nechcem|nemusim|mi nechut\w*|nemam doma|nemozem)\b/g;
  let m: RegExpExecArray | null;
  while ((m = after.exec(text))) add(m[1]);
  while ((m = before.exec(text))) add(m[1]);
  return Array.from(names);
}
const MEAT_FISH = ['Ryba', 'Losos', 'Tuniak', 'Treska', 'Krevety', 'Kuracie prsia', 'Morčacie mäso', 'Hovädzie mäso', 'Bravčové mäso', 'Mleté mäso', 'Šunka', 'Hovädzí steak', 'Kuracie mäso', 'Slanina'];

export interface Suggestion { text: string; seen: string[]; }

export function mealSuggestion(ctx: CoachContext, text: string, seen: string[] = []): Suggestion {
  const type = parseMealType(text) || mealByHour(ctx.now.getHours());
  const target = targetCalories(ctx);
  const t = dayTotals(ctx);
  const left = target ? target - t.calories : 0;
  const share: Record<MealType, number> = { breakfast: 0.26, lunch: 0.36, dinner: 0.28, snack: 0.11 };
  const cap = /\b(?:do|max|maximalne|okolo|pod) (\d{3,4})(?: ?(?:kcal|kalori\w*|kal))?\b/.exec(text);
  const lighter = /\blahs|\blahk|\bmenej kalori|\bmensi/.test(text) ? 0.7 : 1;
  const budget = cap ? +cap[1] : target ? Math.round(Math.max(150, Math.min(left, target * share[type] * 1.15)) * lighter) : Math.round(500 * lighter);
  const options = parseMenuOptions(text, ctx, excludedFoods(text));
  const meals = suggestMeals(ctx, type, budget, 3, { ...options, avoid: seen });
  const lines = [`🍽️ **Tipy na ${MEAL_SK_ACC[type]}**`];
  if (target) {
    lines.push(left > 0 ? `Dnes ti ostáva ${left} kcal, porcie som nastavil približne na ${budget} kcal.` : 'Dnešný cieľ už máš naplnený, preto sú porcie menšie.');
  }
  lines.push('');
  meals.forEach(meal => {
    lines.push(`**${meal.name}** – ${meal.calories} kcal, bielkoviny ${meal.protein} g`);
    lines.push(`  • ${meal.ingredients.map(ingredientText).join(', ')}`);
  });
  lines.push('', 'Keď si niečo z toho dáš, napíš mi to a zapíšem ti to. Ak ti niečo nesedí, napíš napríklad „bez rýb“ alebo „daj iné“.');
  return { text: lines.join('\n'), seen: [...seen, ...meals.map(m => m.name)] };
}

/** Kruhový tréning bez náčinia na toľko minút, koľko používateľ má. */
export function homeSession(ctx: CoachContext, minutes: number): string {
  const total = Math.max(8, Math.min(60, Math.round(minutes)));
  const rounds = Math.max(1, Math.round((total - 5) / 5));
  const kcal = Math.round(5 * (currentWeight(ctx) || 75) * total / 60);
  return [
    `🏠 **Domáci tréning bez náčinia na ${total} minút**`, '',
    '**Rozcvička, 3 min**', '  • pochod na mieste, krúženie ramien a bokov, 10 pomalých drepov', '',
    `**${rounds} ${rounds === 1 ? 'kolo' : rounds < 5 ? 'kolá' : 'kôl'}, medzi kolami minúta pauzy**`,
    '  • Drepy: 12 – 15×', '  • Kliky (pokojne o stenu alebo na kolenách): 8 – 12×', '  • Výpady: 8× na každú nohu',
    '  • Mostík na zadok: 12 – 15×', '  • Plank: 20 – 40 sekúnd', '',
    '**Na záver 2 min**', '  • ponaťahuj stehná, prsia a chrbát', '',
    `Spáliš približne ${kcal} kcal. Bolieť ťa pri tom nič nemá, ak áno, cvik vynechaj. Keď skončíš, napíš „cvičil som ${total} minút“ a zapíšem to.`
  ].join('\n');
}
