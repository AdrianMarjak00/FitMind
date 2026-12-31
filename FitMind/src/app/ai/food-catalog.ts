import { FoodItem } from './food-db';
import { norm, stem, tokens } from './text';

/**
 * Veľký katalóg potravín zo slovenských a českých obchodov (Open Food Facts,
 * licencia ODbL). Súbor public/data/foods.json vytvára skript
 * scripts/build-food-catalog.mjs; aplikácia ho načíta raz a engine v ňom
 * hľadá jedlá, ktoré nepozná jeho vlastná databáza (food-db.ts).
 *
 * Modul je čistý TypeScript – katalóg mu podá aplikácia cez loadCatalog().
 */

export interface CatalogFile {
  source?: string;
  license?: string;
  generated?: string;
  fields?: string[];
  items: Array<[string, string, number, number, number, number, number, number, number]>;
}

interface Entry {
  item: FoodItem;
  stems: string[];
  /** Slová bez odrezaných koncoviek – "milka" sa tak nepomýli s "milk". */
  words: Set<string>;
  brandStems: Set<string>;
  /** " slovo slovo" – na hľadanie počas písania podľa začiatkov slov. */
  hay: string;
  popularity: number;
}

let entries: Entry[] = [];
const byStem = new Map<string, number[]>();
const byPrefix = new Map<string, number[]>();
let generated = '';

const PREFIX = 5;
/** Slová, ktoré sú v názvoch produktov všade a nič neodlišujú. */
const NOISE = new Set([
  'bio', 'light', 'zero', 'max', 'mini', 'maxi', 'mix', 'classic', 'original', 'premium', 'extra', 'super',
  'balenie', 'kusy', 'kus', 'gram', 'with', 'and', 'the', 'pre', 'pro', 'bez', 'pri', 'nad', 'pod', 'mit', 'und'
]);

function push(map: Map<string, number[]>, key: string, id: number): void {
  const list = map.get(key);
  if (list) { if (list[list.length - 1] !== id) list.push(id); } else map.set(key, [id]);
}

function wordsOf(text: string): string[] {
  // "Lay's" → "lays", aby sa dalo nájsť tak, ako to ľudia píšu
  const plain = text.replace(/['’`]/g, '');
  return Array.from(new Set(tokens(norm(plain)).filter(t => t.length >= 3 && /[a-z]/.test(t))));
}

function stemsOf(text: string): string[] {
  return Array.from(new Set(wordsOf(text).map(stem)));
}

/** Načíta katalóg (pri opakovanom volaní ho nahradí). Vráti počet potravín. */
export function loadCatalog(file: CatalogFile): number {
  entries = [];
  byStem.clear();
  byPrefix.clear();
  generated = file.generated || '';
  for (const row of file.items || []) {
    const [label, maker, kcal, protein, carbs, fats, serving, drink, scans] = row;
    // "Jogurt z" od "activia": odseknutá predložka a značka s malým písmenom z databázy
    const name = String(label || '').replace(/[\s,]+(?:z|zo|s|so|ze|se|v|na|a|i|with|and|und|mit)$/i, ''), brand = String(maker || '').replace(/^\p{Ll}/u, c => c.toUpperCase());
    if (!name || !(kcal >= 0)) continue;
    const isDrink = drink === 1;
    const portion = serving > 0 ? serving : (isDrink ? 250 : 100);
    const item: FoodItem = {
      name: brand && !norm(name).includes(norm(brand)) ? `${name}, ${brand}` : name,
      aliases: [],
      kcal, protein, carbs, fats,
      portion,
      piece: serving > 0 && !isDrink ? serving : undefined,
      drink: isDrink,
      catalog: true
    };
    const stems = stemsOf(`${name} ${brand}`).filter(s => !NOISE.has(s));
    if (!stems.length) continue;
    const id = entries.length;
    entries.push({
      item, stems,
      words: new Set(wordsOf(`${name} ${brand}`)),
      brandStems: new Set(brand ? stemsOf(brand) : []),
      hay: ' ' + tokens(norm(`${name} ${brand}`.replace(/['’`]/g, ''))).join(' '),
      popularity: Math.log10((scans || 0) + 1)
    });
    for (const s of stems) {
      push(byStem, s, id);
      if (s.length >= PREFIX) push(byPrefix, s.slice(0, PREFIX), id);
    }
  }
  return entries.length;
}

export function catalogSize(): number {
  return entries.length;
}

/**
 * Hľadanie počas písania: každé napísané slovo musí byť začiatkom niektorého
 * slova v názve alebo značke. Vracia viac výsledkov, najznámejšie prvé.
 */
export function listCatalog(words: string[], limit = 20): FoodItem[] {
  const parts = words.map(w => ' ' + norm(w.replace(/['’`]/g, ''))).filter(w => w.length > 1);
  if (!parts.length) return [];
  const found: Array<{ id: number; score: number }> = [];
  for (let id = 0; id < entries.length; id++) {
    const e = entries[id];
    if (!parts.every(p => e.hay.includes(p))) continue;
    const whole = parts.filter(p => (e.hay + ' ').includes(p + ' ')).length;
    const starts = e.hay.startsWith(parts[0]) ? 1 : 0;
    found.push({ id, score: whole * 2 + starts * 1.5 + e.popularity - e.hay.length / 60 });
  }
  return found.sort((a, b) => b.score - a.score).slice(0, limit).map(f => entries[f.id].item);
}

export function catalogDate(): string {
  return generated;
}

/** Kandidáti pre jedno slovo – presná zhoda kmeňa alebo spoločný začiatok dlhšieho slova. */
function candidates(s: string): number[] {
  const exact = byStem.get(s) || [];
  if (s.length < PREFIX) return exact;
  const loose = (byPrefix.get(s.slice(0, PREFIX)) || []).filter(id =>
    entries[id].stems.some(t => t !== s && t.length >= PREFIX && (t.startsWith(s) || s.startsWith(t))));
  return exact.length ? Array.from(new Set([...exact, ...loose])) : loose;
}

/** To isté slovo v inom páde: "relaxu" a "relax", ale nie "prosím" a "proso". */
function sameWord(query: string, words: Set<string>): boolean {
  if (words.has(query)) return true;
  for (const w of words) {
    if (Math.abs(w.length - query.length) > 2) continue;
    let k = 0;
    while (k < w.length && k < query.length && w[k] === query[k]) k++;
    if (k >= 4 && k >= Math.max(w.length, query.length) - 2 && k >= query.length - 1) return true;
  }
  return false;
}

/**
 * Značka pri bežnom jedle: "activia jogurt", "tvaroh milko". Vráti konkrétny
 * výrobok, len ak má slovo v názve alebo sedí aj značka aj druh jedla a
 * kalórie sú v rozumnej blízkosti bežného jedla.
 */
export function refineByBrand(extra: string[], food: FoodItem, foodWord: string): FoodItem | null {
  const near = (item: FoodItem | null) => item && !!item.drink === !!food.drink && item.kcal <= food.kcal * 2.2 + 15 && item.kcal >= food.kcal / 2.2 - 15 ? item : null;
  // "kakaové termixy", "ovocný jogurt": prídavné meno je príchuť, nie značka
  const word = extra.find(w => w.length >= 4 && !NOISE.has(stem(w)) && !/(?:ov|sk|ck|n)(?:y|a|e|u|ej|eho|ych|ymi|ou)$|(?:ac|dz|ic|c)(?:i|ia|ie|iu|ieho|iemu|ej|ich|im|ou|imi)$/.test(w));
  if (!word) return null;
  const both = near(searchCatalog([word, foodWord]));
  if (both && entries.some(e => e.item === both && e.brandStems.has(stem(word)))) return both;
  const alone = near(searchCatalog([word]));
  return alone && norm(alone.name).split(/ /)[0].startsWith(stem(word)) ? alone : null;
}

/**
 * Nájde potravinu podľa slov zo správy (už normalizovaných, bez slovies a čísel).
 * Sedieť musia všetky slová (pri štyroch aspoň tri). Jediné slovo stačí len
 * vtedy, keď je to značka alebo podstatná časť názvu, inak by sa náhodný
 * výrobok zapísal namiesto slova, ktoré tréner nepozná.
 */
export function searchCatalog(words: string[]): FoodItem | null {
  if (!entries.length) return null;
  const queryWords = words.map(w => norm(w.replace(/['’`]/g, ''))).filter(w => w.length >= 3);
  const queryStems = Array.from(new Set(queryWords.map(stem))).filter(s => !NOISE.has(s)).slice(0, 4);
  if (!queryStems.length) return null;

  const first = candidates(queryStems[0]);
  // príliš všeobecné slovo (napr. "jogurt") – to má riešiť vlastná databáza alebo otázka
  if (!first.length || (first.length > 600 && queryStems.length === 1)) return null;

  const matchSets = queryStems.slice(1).map(s => new Set(candidates(s)));
  let best: { id: number; score: number } | null = null;
  for (const id of first) {
    const extra = matchSets.reduce((n, set) => n + (set.has(id) ? 1 : 0), 0);
    const matched = 1 + extra;
    if (matched < Math.min(3, queryStems.length)) continue;
    const e = entries[id];
    const coverage = matched / e.stems.length;
    if (queryStems.length === 1) {
      const word = queryWords.find(w => stem(w) === queryStems[0]) || queryWords[0];
      if (word.length < 4 || !sameWord(word, e.words)) continue;
      if (!e.brandStems.has(queryStems[0]) && coverage < 0.3) continue;
    }
    const exactWords = queryWords.filter(w => e.words.has(w)).length;
    const brandHit = queryStems.some(s => e.brandStems.has(s)) ? 1 : 0;
    const score = matched * 10 + coverage * 6 + exactWords * 4 + brandHit * 2 + e.popularity;
    if (!best || score > best.score) best = { id, score };
  }
  return best ? entries[best.id].item : null;
}
