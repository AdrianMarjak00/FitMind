import { When } from './clauses';
import { CoachContext, CustomFood, EntryType, Memory, PendingFood } from './context';
import type { MealType } from './meal-planner';

/** Spoločné typy trénera: čo z jednej správy prečítal a čo má aplikácia spraviť. */

export type EngineAction =
  | { kind: 'save'; type: EntryType; data: any; label: string }
  | { kind: 'undo' }
  /** Vymaž jeden starší záznam (nie z posledného zápisu). */
  | { kind: 'remove'; type: EntryType; id: string }
  /** Zapamätaj si nové jedlo, aby ho tréner nabudúce poznal. */
  | { kind: 'learn'; food: CustomFood }
  /** Zapamätaj si, čo človek nesmie alebo nechce jesť (celý nový zoznam do profilu). */
  | { kind: 'diet'; list: string[] }
  /** Dopíš do profilu, čo má platiť aj v ďalších rozhovoroch (tehotenstvo, dojčenie). */
  | { kind: 'profile'; fields: Record<string, unknown> };

export interface EngineResult {
  text: string;
  actions: EngineAction[];
  intent: string;
  /** Engine otázke nerozumel – môže ju prevziať voliteľný LLM. */
  fallback?: boolean;
  /** Odpoveď nadväzuje na predošlý rozhovor, preto ju rozpoznávač zámeru neopravuje. */
  firm?: boolean;
  /** Pri zápise s otázkou: na čo ešte odpovedal. */
  also?: string;
  /** Hodnoty potraviny, na ktorú sa človek výslovne nepýtal. */
  weak?: boolean;
  /** Neznáme jedlo, na ktorého kalórie sa tréner práve opýtal. */
  pending?: PendingFood;
  /** O čom bola reč, aby sa dalo nadviazať („a koľko má bielkovín?“). */
  memory?: Memory;
  /** Čo bolo v denníku pred opravou, aby „vráť späť“ vrátilo pôvodné množstvo. */
  replaced?: Array<{ type: EntryType; data: any }>;
}

// ------------------------------------------------------------
// Čas a typ jedla
// ------------------------------------------------------------

export function parseMealType(text: string): MealType | null {
  if (/ranajk|\brano\b|na lacno|\bsnidan|\bfru?stik/.test(text)) return 'breakfast';
  if (/desiat|olovrant|snack|maskrt|poobede|popoludni/.test(text)) return 'snack';
  if (/\bobed|naobed/.test(text)) return 'lunch';
  if (/\bvecer(?!a som)|vecera\b/.test(text)) return 'dinner';
  return null;
}

export function mealByHour(hour: number): MealType {
  if (hour >= 5 && hour < 10) return 'breakfast';
  if (hour >= 11 && hour < 15) return 'lunch';
  if (hour >= 17 && hour < 22) return 'dinner';
  return 'snack';
}

export const MEAL_SK: Record<MealType, string> = { breakfast: 'raňajky', lunch: 'obed', dinner: 'večera', snack: 'desiata a maškrty' };

export const MEAL_HOUR: Record<MealType, [number, number]> = {
  breakfast: [8, 0], snack: [15, 0], lunch: [12, 30], dinner: [19, 0]
};

/** ISO dátum pre záznam z minulosti; pre "dnes" vráti undefined (uloží sa aktuálny čas). */
export function entryDate(ctx: CoachContext, when: When, meal?: MealType | null): string | undefined {
  if (!when.daysAgo) return undefined;
  const d = new Date(ctx.now);
  d.setDate(d.getDate() - when.daysAgo);
  const [h, min] = meal ? MEAL_HOUR[meal] : [12, 0];
  d.setHours(h, min, 0, 0);
  return d.toISOString();
}

// ------------------------------------------------------------
// Detektory zápisov
// ------------------------------------------------------------

/** Riadok do potvrdenia aj s tým, ku ktorému dňu a jedlu patrí. */
export interface Note { text: string; when: When; meal?: MealType | null; }

export interface Parse {
  work: string;          // text s vymaskovanými už spracovanými časťami
  full: string;          // normalizovaný text tejto časti správy
  whole: string;         // normalizovaná celá správa
  /** používateľ v správe povedal, že niečo jedol, vypil alebo chce zapísať */
  ate: boolean;
  logs: boolean;
  meal: MealType | null;
  actions: EngineAction[];
  notes: Note[];
  tips: string[];        // doplňujúce rady
  question: boolean;
  future: boolean;
  when: When;
  /** deň používateľ naozaj povedal */
  dated: boolean;
  /** len vymenované jedlá bez slovesa: "rožok, šunka a čaj" */
  listing: boolean;
  /** o čom bola reč predtým, na doplnenie vynechaného slova ("10 lekvárových") */
  before: string;
  asks: string[];        // doplňujúce otázky, keď chýba údaj
  estimated?: boolean;   // množstvá jedla sú odhad z opisu, nie z váhy
  pending?: PendingFood;
  fromCatalog?: boolean; // niektoré hodnoty sú z katalógu Open Food Facts
}

export function note(p: Parse, text: string, meal?: MealType | null): void {
  p.notes.push({ text, when: p.when, meal });
}
