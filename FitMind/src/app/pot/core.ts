// Jadro „jeden hrniec, viac tanierov“: čo je v hrnci, na koľko dielov sa delí a čo z toho má jeden tanier.
// Vracia čísla a kódy, nikdy nie vety. Texty sú v text.ts.
import { CORNMEAL, Group, INGREDIENTS, MILK } from './foods';
import { Lang, PotItem, plain } from './parse';

/** Čím sa delí. Poradie je natrvalo, číslo je v odkazoch. */
export const UNITS = ['ladle', 'piece', 'box', 'gram', 'cup'] as const;
export type ShareUnit = typeof UNITS[number];

export interface Pot {
  title: string;
  items: Array<Pick<PotItem, 'id' | 'grams'>>;
  unit: ShareUnit;
  /** Na koľko dielov je celý hrniec (naberačiek, kúskov, krabičiek, gramov). */
  parts: number;
  /** Dni od 1. 1. 2026 podľa miestneho času kuchára. */
  cooked: number;
  /** Kuchár posiela tanier bez kalórií. */
  quiet: boolean;
  /** Niečo v hrnci sa nedalo zrátať. */
  partial: boolean;
}

export interface Macros { kcal: number; protein: number; carbs: number; fats: number; }

export function totals(items: Pot['items']): Macros {
  const sum = { kcal: 0, protein: 0, carbs: 0, fats: 0 };
  for (const { id, grams } of items) {
    const f = INGREDIENTS[id], k = grams / 100;
    sum.kcal += f.kcal * k; sum.protein += f.protein * k; sum.carbs += f.carbs * k; sum.fats += f.fats * k;
  }
  return sum;
}

/**
 * Hmotnosť hotového jedla: z vody a vývaru sa varením asi sedmina vyparí, ostatné ostáva v hrnci.
 * Ryža, cestoviny a strukoviny nasajú vodu; čo nepokryje tekutina v recepte, dostali z vody, ktorú kuchár nenapísal.
 */
export function cookedGrams(items: Pot['items']): number {
  let sum = 0, soak = 0, liquid = 0;
  for (const { id, grams } of items) {
    const { group, swell } = INGREDIENTS[id], kept = grams * (group === 'w' ? 0.85 : 1);
    sum += kept;
    if (group === 'w' || id === MILK) liquid += kept;
    if (swell && swell >= 2 && id !== CORNMEAL) soak += grams * (swell - 1);
  }
  return Math.round(sum + Math.max(0, soak - liquid));
}

/** Jedna naberačka 150 ml, americká šálka 240 ml. */
export const PART_GRAMS: Partial<Record<ShareUnit, number>> = { ladle: 150, cup: 240 };

const SPOONED = /polievk|gulas|kari\b|privarok|soup|stew|chili|curry/;
const SLICED = /lasagn|kolac|babovk|bublanin|pizz|zapecen|zapekan|francuzsk|bucht|strudl|zavin|\btort(?:a|y|e|u|ou|icka)\b|musak|nakyp|rezy|kysn|slany kolac|cake|\bpies?\b|casserole|brownie|cornbread|meatloaf|quiche|\bbars?\b|frittata/;

export function suggestParts(title: string, items: Pot['items'], lang: Lang): { unit: ShareUnit; parts: number } {
  if (SLICED.test(plain(title)) && !SPOONED.test(plain(title))) return { unit: 'piece', parts: Math.min(16, Math.max(4, 2 * Math.round(totals(items).kcal / 700))) };
  const unit = lang === 'sk' ? 'ladle' : 'cup';
  return { unit, parts: partsFor(unit, items) };
}

/** Rozumný počet dielov po prepnutí na inú jednotku. */
export function partsFor(unit: ShareUnit, items: Pot['items']): number {
  const grams = cookedGrams(items);
  switch (unit) {
    case 'gram': return Math.max(50, Math.round(grams / 50) * 50);
    case 'piece': return Math.min(16, Math.max(4, 2 * Math.round(totals(items).kcal / 700)));
    case 'box': return Math.min(20, Math.max(1, Math.round(grams / 450)));
    default: return Math.max(1, Math.round(grams / PART_GRAMS[unit]!));
  }
}

/** O koľko sa mení tanier jedným ťuknutím a s čím sa začína. */
export const STEP: Record<ShareUnit, number> = { ladle: 0.5, piece: 0.5, box: 0.5, gram: 50, cup: 0.5 };
export function firstShare(pot: Pick<Pot, 'unit' | 'parts'>): number {
  const usual: Record<ShareUnit, number> = { ladle: 2, piece: 1, box: 1, gram: 350, cup: 1.5 };
  return Math.min(pot.parts, usual[pot.unit]);
}

/** Čo má na tanieri ten, kto si nabral `n` dielov. */
export function plate(pot: Pick<Pot, 'items' | 'parts'>, n: number): Macros & { share: number; grams: number } {
  const share = Math.min(1, Math.max(0, n / pot.parts));
  const t = totals(pot.items);
  return {
    share, grams: cookedGrams(pot.items) * share,
    kcal: t.kcal * share, protein: t.protein * share, carbs: t.carbs * share, fats: t.fats * share
  };
}

/** Skupiny jedla v hrnci po uvarení, v gramoch. Voda a dochutenie sú „omáčka“ (w). */
export function groups(items: Pot['items']): Record<'m' | 'v' | 's' | 'd' | 'f' | 'w', number> {
  const out = { m: 0, v: 0, s: 0, d: 0, f: 0, w: 0 };
  const as: Record<Group, keyof typeof out> = { m: 'm', v: 'v', s: 's', d: 'd', f: 'f', x: 's', w: 'w', o: 'w' };
  for (const { id, grams } of items) {
    const f = INGREDIENTS[id];
    const swollen = grams * (f.swell ?? 1);
    out[as[f.group]] += f.group === 'w' ? grams * 0.85 : swollen;
    // ryža a cestoviny vodu vsiaknu, v omáčke potom chýba
    if (f.swell) out.w -= swollen - grams;
  }
  out.w = Math.max(0, out.w);
  return out;
}

export interface Hands { palm: number; veg: number; side: number; dairy: number; thumb: number; }

/** Tanier bez čísel: dlane mäsa, hrste zeleniny a prílohy, päste mliečneho, palce tuku. Zaokrúhlené na polovice. */
export function hands(pot: Pick<Pot, 'items' | 'parts'>, n: number): Hands {
  const g = groups(pot.items), k = Math.min(1, n / pot.parts);
  // palec tuku je 14 g čistého tuku; orechy či kokosové mlieko ho majú len časť
  const fat = pot.items.reduce((s, { id, grams }) => s + (INGREDIENTS[id].group === 'f' ? grams * INGREDIENTS[id].fats / 100 : 0), 0);
  const half = (x: number) => Math.round(x * 2) / 2;
  return { palm: half(g.m * k / 100), veg: half(g.v * k / 80), side: half(g.s * k / 100), dairy: half(g.d * k / 150), thumb: half(fat * k / 14) };
}

/** Tuk na smaženie sa v recepte zabúda najčastejšie. Opýtame sa, keď je v hrnci čo smažiť a tuk chýba. */
export function fatMissing(items: Pot['items']): boolean {
  const has = (g: Group) => items.some(i => INGREDIENTS[i.id].group === g && i.grams > 0);
  return items.length >= 2 && !has('f') && (has('m') || has('v'));
}

const DAY = 86400000, EPOCH = Date.UTC(2026, 0, 1);
export const dayNumber = (d: Date): number => Math.max(0, Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / DAY));
export const dayDate = (n: number): Date => { const d = new Date(EPOCH + n * DAY); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
