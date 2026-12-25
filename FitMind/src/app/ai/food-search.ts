import { FOODS, FoodItem } from './food-db';
import { listCatalog } from './food-catalog';
import { norm, tokens } from './text';

/**
 * Hľadanie jedla počas písania pre panel pridávania. Najprv bežné jedlá
 * z vlastnej databázy, potom výrobky z obchodov (Open Food Facts).
 */

/** Jedlo pripravené na zápis: hodnoty na 100 g/ml, alebo na jednu porciu. */
export interface FoodChoice {
  name: string;
  /** 'g' a 'ml' = hodnoty sú na 100; 'porcia' = hodnoty sú na jednu porciu */
  unit: 'g' | 'ml' | 'porcia';
  kcal: number;
  protein: number;
  carbs: number;
  fats: number;
  /** Predvyplnené množstvo v jednotke `unit`. */
  amount: number;
  /** Hmotnosť jedného kusu, ak sa dá počítať na kusy. */
  piece?: number;
  drink?: boolean;
  barcode?: string;
}

export interface Portion { calories: number; protein: number; carbs: number; fats: number; }

const r1 = (n: number) => Math.round(n * 10) / 10;

export function portionOf(food: FoodChoice, amount: number): Portion {
  const k = food.unit === 'porcia' ? amount : amount / 100;
  return {
    calories: Math.round(food.kcal * k),
    protein: r1(food.protein * k), carbs: r1(food.carbs * k), fats: r1(food.fats * k)
  };
}

export function toChoice(item: FoodItem): FoodChoice {
  return {
    name: item.name, unit: item.drink ? 'ml' : 'g',
    kcal: item.kcal, protein: item.protein, carbs: item.carbs, fats: item.fats,
    amount: item.piece || item.portion, piece: item.piece, drink: item.drink
  };
}

/** Názov do denníka v rovnakom tvare, aký píše tréner: "Horalky (50 g)". */
export function entryName(food: FoodChoice, amount: number): string {
  if (food.unit !== 'porcia') return `${food.name} (${Math.round(amount)} ${food.unit})`;
  return amount === 1 ? food.name : `${food.name} (${String(amount).replace('.', ',')} porcie)`;
}

const INDEX = FOODS.map(item => ({
  item,
  // aliasy držia aj české a poľské názvy, preto sa hľadá aj v nich
  hays: [norm(item.name), ...item.aliases.map(norm)].map(a => ' ' + a)
}));

export function searchFoods(query: string, limit = 20): FoodChoice[] {
  const words = tokens(norm(query)).filter(w => /[a-z0-9]/.test(w));
  if (!words.length || words.join('').length < 2) return [];
  const parts = words.map(w => ' ' + w);

  const own = INDEX
    .map(({ item, hays }) => {
      let score = 0;
      hays.forEach((hay, i) => {
        if (!parts.every(p => hay.includes(p))) return;
        const s = (hay.startsWith(parts[0]) ? 2 : 0) + ((hay + ' ').includes(parts[parts.length - 1] + ' ') ? 2 : 0) + (i === 0 ? 1 : 0) - hay.length / 100;
        score = Math.max(score, 1 + s);
      });
      return { item, score };
    })
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.ceil(limit / 2))
    .map(r => r.item);

  const seen = new Set(own.map(i => norm(i.name)));
  const shop = listCatalog(words, limit).filter(i => !seen.has(norm(i.name)));
  return [...own, ...shop].slice(0, limit).map(toChoice);
}
