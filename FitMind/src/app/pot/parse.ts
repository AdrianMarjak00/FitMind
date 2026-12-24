// Prečíta, čo išlo do hrnca, z obyčajnej vety po slovensky alebo po anglicky.
// Zvláda aj nadiktovaný text bez čiarok a oba zápisy: "3 cibule" aj "cibuľa 3 ks".
import { stem } from '../ai/text';
import {
  CANNED_BEANS, CANNED_TOMATOES, DRY_BEANS, EGGS, GARLIC, GINGER, Group, INGREDIENTS, PASTA, PEPPER, SALT, SPICES, TOMATOES, TOMATO_PASTE
} from './foods';

export type Lang = 'sk' | 'en';

export interface PotItem {
  /** Číslo riadku v INGREDIENTS. */
  id: number;
  grams: number;
  /** false = množstvo je náš odhad, v zozname sa označí. */
  sure: boolean;
}

export interface Parsed { title: string; items: PotItem[]; unknown: string[]; }

type Unit = ['g' | 'ml' | 'piece' | 'pack', number];

const UNITS: Record<Lang, Record<string, Unit>> = {
  sk: {
    g: ['g', 1], gram: ['g', 1], dkg: ['g', 10], dag: ['g', 10], deka: ['g', 10], kg: ['g', 1000], kilo: ['g', 1000], kilogram: ['g', 1000], kil: ['g', 1000],
    ml: ['ml', 1], dl: ['ml', 100], dcl: ['ml', 100], deci: ['ml', 100], l: ['ml', 1000], liter: ['ml', 1000], litr: ['ml', 1000], litrov: ['ml', 1000],
    pl: ['ml', 15], lyzic: ['ml', 15], polievkov: ['ml', 15], cl: ['ml', 5], lyzick: ['ml', 5], cajov: ['ml', 5],
    hrnc: ['ml', 250], hrncek: ['ml', 250], hrnck: ['ml', 250], salk: ['ml', 250], pohar: ['ml', 250],
    hrst: ['g', 30], stipk: ['g', 1], strucik: ['g', 4], struck: ['g', 4], zvazk: ['g', 60], zvazok: ['g', 60],
    plechovk: ['pack', 400], konzerv: ['pack', 400], baleni: ['pack', 500], balen: ['pack', 500], balik: ['pack', 500], balic: ['pack', 500],
    kock: ['pack', 250], kelimok: ['pack', 200], kelimk: ['pack', 200], sacok: ['pack', 400], sack: ['pack', 400], vreck: ['pack', 400],
    platk: ['piece', 1], platok: ['piece', 1], ks: ['piece', 1], kus: ['piece', 1], kusk: ['piece', 1], kusok: ['piece', 1], hlav: ['piece', 1], hlavk: ['piece', 1],
  },
  en: {
    g: ['g', 1], gram: ['g', 1], kg: ['g', 1000], kilo: ['g', 1000], oz: ['g', 28.35], ounce: ['g', 28.35], lb: ['g', 453.6], pound: ['g', 453.6],
    ml: ['ml', 1], l: ['ml', 1000], liter: ['ml', 1000], litre: ['ml', 1000], cup: ['ml', 237], quart: ['ml', 946], qt: ['ml', 946], pint: ['ml', 473], gallon: ['ml', 3785],
    tbsp: ['ml', 15], tb: ['ml', 15], tablespoon: ['ml', 15], tbs: ['ml', 15], tsp: ['ml', 5], teaspoon: ['ml', 5],
    can: ['pack', 411], jar: ['pack', 680], box: ['pack', 454], bag: ['pack', 340], package: ['pack', 340], packet: ['g', 28], pkg: ['pack', 340], block: ['pack', 226], tub: ['pack', 226],
    stick: ['g', 113], clove: ['g', 4], pinch: ['g', 1], dash: ['g', 1], bunch: ['g', 60], handful: ['g', 30],
    slice: ['piece', 1], strip: ['piece', 1], stalk: ['piece', 1], rib: ['piece', 1], head: ['piece', 1], piece: ['piece', 1], link: ['piece', 1],
  }
};

const NUMBERS: Record<Lang, Record<string, number>> = {
  sk: { pol: 0.5, polku: 0.5, polka: 0.5, polovica: 0.5, stvrt: 0.25, stvrtka: 0.25, poltora: 1.5, jeden: 1, jedna: 1, jedno: 1, jednu: 1, jedneho: 1, jednej: 1, dva: 2, dve: 2, dvoch: 2, par: 2, tri: 3, troch: 3, styri: 4, styroch: 4, pat: 5, sest: 6, sedem: 7, osem: 8, devat: 9, desat: 10, dvanast: 12 },
  en: { half: 0.5, quarter: 0.25, a: 1, an: 1, one: 1, two: 2, couple: 2, three: 3, few: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, dozen: 12 }
};

/** Veľkosť kusa a slová, ktoré o surovine nič nemenia ("nadrobno nakrájaná", "to taste"). */
const SIZES: Record<Lang, Array<[RegExp, number]>> = {
  sk: [[/\b(velk|vacs)\w*/, 1.4], [/\b(mal|mens)(a|e|y|u|ej|ych|ie|ia|i)\b/, 0.7]],
  en: [[/\b(large|big|jumbo)\b/, 1.4], [/\bsmall\b/, 0.7]]
};
const FILLER: Record<Lang, Set<string>> = {
  sk: new Set('nakrajane nakrajana nakrajany nakrajanej nastruhana nastruhane nastruhany nasekana nasekany nasekane ocistene ocistena podla chuti trochu trosku nadrobno nahrubo na drobno kocky platky troska vsetko este potom dal dala som uvaril uvarila bez kosti koze cerstva cerstve cerstvy a aj plus z zo do tak asi cca priblizne'.split(' ')),
  en: new Set('diced chopped minced sliced peeled cubed drained rinsed shredded grated crushed melted softened cooked uncooked to taste optional large small medium fresh finely roughly thinly and or plus some for serving garnish divided beaten trimmed boneless skinless about approximately cut into chunks pieces cubes of the then i also added'.split(' '))
};

const STARTS: Record<Lang, RegExp> = {
  sk: /^(?:dnes\s+)?(?:(?:na|u)?(?:varil|robil)[ai]?|spravil[ai]?|urobil[ai]?|upiek(?:ol|la)|piek(?:ol|la))\s+(?:som|sme)?\s*([^,;:\n\d]{2,40}?)\s*(?::|,|\s(?:z|zo|s|so)\s)/i,
  en: /^(?:today\s+)?(?:i\s+|we\s+)?(?:made|cooked|baked)\s+(?:an?\s+|some\s+)?([^,;:\n\d]{2,40}?)\s*(?::|,|\s(?:with|from|using|out of)\s)/i
};

const FRACTIONS: Record<string, string> = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅛': '1/8' };

export const plain = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const IRREGULAR: Record<string, string> = { cukr: 'cukor', spagiet: 'spaget', stehien: 'stehn', mrkiev: 'mrkv', rebier: 'rebr', masiel: 'masl', kuriec: 'kurc', kurat: 'kur', kuriat: 'kur', ceresn: 'ceresn', visien: 'visn', marhul: 'marhul', krup: 'krup', tortill: 'tortill' };

function rootSk(word: string): string {
  if (word in IRREGULAR) return IRREGULAR[word];
  let s = stem(word);
  if (s.length > 4 && s.endsWith('i')) s = s.slice(0, -1);
  return IRREGULAR[s] ?? s;
}

function rootEn(word: string): string {
  if (word === 'leaves') return 'leaf';
  if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.length > 4 && /(?:oes|ches|shes|sses|xes)$/.test(word)) return word.slice(0, -2);
  return word.length > 2 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

const root = (word: string, lang: Lang): string => lang === 'sk' ? rootSk(word) : rootEn(word);

interface Alias { id: number; roots: string[]; /** Celé slovo, pri viacslovných názvoch prázdne. */ word: string; }

function index(lang: Lang): Alias[] {
  return INGREDIENTS
    .flatMap((food, id) => (lang === 'sk' ? food.skAlias : food.enAlias).split('|').map(a => ({ id, roots: plain(a).split(' ').map(w => root(w, lang)), word: a.includes(' ') ? '' : plain(a) })))
    .sort((a, b) => b.roots.length - a.roots.length || b.roots.join('').length - a.roots.join('').length);
}
const cache: Partial<Record<Lang, Alias[]>> = {};
const aliases = (lang: Lang): Alias[] => cache[lang] ??= index(lang);

/** Jeden preklep: vynechané, pridané, vymenené alebo prehodené písmeno. */
function nearly(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1)
    || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

function findFood(names: string[], lang: Lang): { id: number; exact: boolean } | null {
  const all = aliases(lang), roots = names.map(w => root(w, lang));
  const at = (alias: Alias) => roots.some((_, k) => alias.roots.every((r, j) => roots[k + j] === r));
  const hit = all.find(at);
  if (hit) return { id: hit.id, exact: true };
  // koncovka, ktorú skracovanie slov nepozná: "eidamu", "ementálu"
  const ending = lang === 'sk' && all.find(a => a.word.length >= 4 && names.some(n => n.startsWith(a.word) && n.length - a.word.length <= 2));
  if (ending) return { id: ending.id, exact: true };
  for (const [i, r] of roots.entries()) {
    if (r.length < 5 || FILLER[lang].has(names[i])) continue;
    const close = all.find(a => a.roots.length === 1 && a.roots[0].length >= 4 && nearly(a.roots[0], r));
    if (close) return { id: close.id, exact: false };
  }
  return null;
}

interface Token { text: string; num?: number; unit?: Unit; }

function tokenize(part: string, lang: Lang): Token[] {
  const words = part.split(/[^a-z0-9./]+/).map(w => w.replace(/^\.+|\.+$/g, '')).filter(Boolean);
  const out: Token[] = [];
  words.forEach((w, i) => {
    let num: number | undefined;
    if (/^\d+(\.\d+)?$/.test(w)) num = +w;
    else if (/^\d+\/[1-9]\d*$/.test(w)) { const [a, b] = w.split('/'); num = +a / +b; }
    else if (w in NUMBERS[lang]) num = NUMBERS[lang][w];
    // "pol" a "štvrť" násobia nasledujúce slovo, členy "a/an" platia len pred slovom, ktoré nie je číslo
    if (num !== undefined && lang === 'en' && (w === 'a' || w === 'an') && (words[i + 1] ?? '') in NUMBERS.en) return;
    const prev = out[out.length - 1];
    if (num !== undefined && prev?.num !== undefined && !prev.unit) {
      prev.num = num < 1 && prev.num >= 1 ? prev.num + num : prev.num * (num || 1);
      return;
    }
    if (num !== undefined) { out.push({ text: w, num }); return; }
    const unit = UNITS[lang][w] ?? UNITS[lang][root(w, lang)];
    if (unit) { out.push({ text: w, unit }); return; }
    out.push({ text: w });
  });
  return out;
}

const isAmount = (t: Token): boolean => t.num !== undefined || !!t.unit;

/** Rozdelí text bez čiarok. first = množstvo stojí pred surovinou ("3 cibule 2 mrkvy"), inak za ňou ("cibuľa 3 mrkva 2"). */
function split(tokens: Token[], amountFirst: boolean): Token[][] {
  const out: Token[][] = [];
  let cur: Token[] = [];
  tokens.forEach((t, i) => {
    const prev = tokens[i - 1];
    if (cur.length && prev && (amountFirst ? isAmount(t) && !isAmount(prev) : !isAmount(t) && isAmount(prev))) { out.push(cur); cur = []; }
    cur.push(t);
  });
  if (cur.length) out.push(cur);
  return out;
}

/** Gramy, keď kuchár množstvo nenapísal. V zozname je to označené ako odhad. */
const USUAL: Record<Group, number> = { m: 500, v: 100, s: 250, d: 200, f: 28, x: 50, w: 1000, o: 5 };

type Read = { item?: PotItem; unknown?: string; amount: boolean };

function read(tokens: Token[], source: string, inner: string, lang: Lang, forced?: number): Read {
  const nums = tokens.filter(t => t.num !== undefined);
  const amount = tokens.some(isAmount);
  const names = tokens.filter(t => !isAmount(t)).map(t => t.text);
  const text = names.join(' ');
  const food = forced === undefined ? findFood(names, lang) : { id: forced, exact: true };
  if (!food) {
    const left = names.filter(w => w.length > 2 && !FILLER[lang].has(w));
    return left.length ? { unknown: source, amount } : { amount };
  }

  let id = food.id;
  const units = tokens.filter(t => t.unit).map(t => t.unit!);
  const unit = units.find(u => u[0] === 'pack') ?? units.find(u => u[0] !== 'piece') ?? units[0];
  const count = nums.length ? nums[0].num! : null;
  if (unit?.[0] === 'ml' && unit[1] <= 15 && id === PEPPER) id = SPICES;   // lyžica papriky je mletá paprika
  const can = unit?.[0] === 'pack' && unit[1] === UNITS[lang][lang === 'sk' ? 'plechovk' : 'can'][1];
  if (can) {
    if (id === DRY_BEANS) id = CANNED_BEANS;
    if (id === TOMATOES) id = CANNED_TOMATOES;
  }
  if (lang === 'en' && id === PEPPER && !amount && text.startsWith('pepper')) id = SALT;   // "salt and pepper"
  const f = INGREDIENTS[id];
  const n = count ?? 1;
  let grams: number, sure = food.exact;

  const label = /(\d+(?:\.\d+)?)\s*(g|oz|ounces?|ml|lbs?|kg)\b/.exec(inner);
  if (label) {
    const u = UNITS[lang][label[2]] ?? UNITS[lang][root(label[2], lang)] ?? ['g', 1];
    grams = +label[1] * u[1] * (unit && unit[0] !== 'pack' && unit[0] !== 'piece' ? 1 : n);
  } else if (count === null && !unit) {
    grams = id === GARLIC || id === GINGER ? 10 : id === EGGS ? (/\b(vajce|vajicko|egg)\b/.test(text) ? 55 : 110) : f.group === 'v' && f.piece && f.piece >= 40 && f.piece <= 400 ? f.piece : USUAL[f.group];
  } else if (!unit) {
    const size = SIZES[lang].find(([re]) => re.test(text))?.[1] ?? 1;
    grams = n * (f.piece ?? 100) * size;
    if (!f.piece || id === PASTA) sure = false;
  } else if (unit[0] === 'g') {
    grams = n * unit[1];
  } else if (unit[0] === 'ml') {
    grams = unit[1] === 237 && f.cup ? n * f.cup : unit[1] >= 200 && f.cup ? n * unit[1] / 237 * f.cup : n * unit[1] * (f.spoon ?? 15) / 15;
  } else if (unit[0] === 'pack') {
    // hmotnosť obalu: "2 x 400 g", "2 plechovky 400 ml", ale aj "28 oz can" (jedna plechovka, nie 28)
    const weight = units.find(u => u[0] === 'g' || u[0] === 'ml' && [1, 100, 1000].includes(u[1]));
    grams = weight ? n * (nums[1]?.num ?? 1) * weight[1] : n * (f.piece && f.piece >= 100 && f.group !== 'v' || f.piece === 400 || f.piece === 140 ? f.piece! : can && f.group === 'm' ? 180 : unit[1]);
    if (!weight) sure = false;
  } else {
    grams = n * (id === GARLIC && /\b(hlav|head)/.test(source) ? 45 : f.piece ?? 50);
    if (!f.piece) sure = false;
  }
  // liter "pretlaku" je paradajková omáčka, zahustený pretlak sa dáva po lyžiciach
  if (id === TOMATO_PASTE && grams > 300) { id = CANNED_TOMATOES; sure = false; }
  if (!amount) sure = id === SALT || id === SPICES;
  return { item: { id, grams: Math.min(30000, Math.max(0, Math.round(grams))), sure }, amount };
}

export function parsePot(input: string, lang: Lang): Parsed {
  let text = String(input ?? '').slice(0, 3000).replace(/[½¼¾⅓⅔⅛]/g, c => ` ${FRACTIONS[c]} `);
  let title = '';
  const named = /^\s*([^:\n]{2,60}):/.exec(text);
  const lines = text.trim().split('\n');
  const said = STARTS[lang].exec(text.trim());
  if (said) { title = said[1].trim(); text = text.trim().slice(said[0].length); }
  else if (named && !/\d/.test(named[1])) { title = named[1].trim(); text = text.slice(named[0].length); }
  else if (lines.length > 2 && !/\d/.test(lines[0]) && lines[0].trim().length <= 60 && !lines[0].includes(',')) { title = lines[0].trim(); text = lines.slice(1).join('\n'); }

  text = plain(text.replace(/(\d)\s*T\b/g, '$1 tbsp').replace(/\bhalf\s*(?:and|&|-and-)\s*half\b/gi, 'light cream'))
    .replace(/(\d),(\d{3})(?=\s*(?:g|ml)\b)/g, '$1$2').replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d) (\d{3})(?=\s*(?:g|ml)\b)/g, '$1$2')
    .replace(/(\d+(?:\.\d+)?)\s*(?:-|–|az|to)\s*(\d+(?:\.\d+)?)/g, (_, a, b) => String((+a + +b) / 2))
    .replace(/(\d)\s*x\s+(?=[a-z])/g, '$1 ').replace(/(\d)\s*x\s*(?=\d)/g, '$1 x ')
    .replace(/(\d)([a-z])/g, '$1 $2').replace(/-/g, ' ')
    .replace(lang === 'sk' ? /(\S+) a (pol|stvrt)\b/g : /(\S+) and (?:a |an )?(half|quarter)\b/g, (all, a, b) => {
      const whole = /^\d+(\.\d+)?$/.test(a) ? +a : NUMBERS[lang][a];
      return whole === undefined || whole < 1 ? all : String(whole + NUMBERS[lang][b]);
    })
    .replace(lang === 'sk' ? /\bzaprazk\w* z\b/g : /\broux (?:of|from|with)\b/g, ',');

  const items: PotItem[] = [], unknown: string[] = [];
  const parts = text.split(lang === 'sk' ? /[,;\n•+*]|\.\s| (?:a|aj|plus) (?=\S)/ : /[,;\n•+*]|\.\s| (?:and|plus) (?=\S)/).map(p => p.trim()).filter(Boolean).slice(0, 60);
  for (const part of parts) {
    const inner = (/\(([^)]*)\)/.exec(part) ?? ['', ''])[1];
    const tokens = tokenize(part.replace(/\([^)]*\)?/g, ' '), lang);
    if (!tokens.length) continue;
    const ways = [split(tokens, true), split(tokens, false)].map(groups =>
      groups.map(g => read(g, groups.length === 1 ? part.replace(/\s+/g, ' ') : g.map(t => t.text).join(' '), inner, lang)));
    // lepší je ten spôsob, pri ktorom má surovina svoje množstvo a nič neostane bez suroviny
    const score = (rs: Read[]) => rs.reduce((s, r) => s + (r.item ? (r.amount || INGREDIENTS[r.item.id].kcal === 0 ? 2 : 0) : r.unknown ? -1 : r.amount ? -2 : 0), 0);
    const [first, last] = ways.map(score);
    const best = first > last || first === last && isAmount(tokens[0]) ? ways[0] : ways[1];
    for (const r of best) {
      if (r.item) items.push(r.item);
      else if (r.unknown && unknown.length < 12) unknown.push(r.unknown);
    }
  }

  // tá istá surovina dvakrát je jeden riadok
  const merged: PotItem[] = [];
  for (const it of items) {
    const same = merged.find(m => m.id === it.id);
    if (same) { same.grams = Math.min(30000, same.grams + it.grams); same.sure &&= it.sure; } else merged.push({ ...it });
  }
  return { title: title.charAt(0).toUpperCase() + title.slice(1), items: merged.slice(0, 40), unknown };
}

/** Neznámu surovinu používateľ priradil k riadku tabuľky; množstvo sa berie z toho, čo napísal. */
export function readAs(source: string, id: number, lang: Lang): PotItem {
  return { ...read(tokenize(plain(source), lang), source, '', lang, id).item!, id };
}
