import { FOODS, FoodItem } from './food-db';
import { DRY } from './food-world';
import { ACTIVITIES } from './exercise-db';
import { searchCatalog } from './food-catalog';
import { CustomFood } from './context';
import { MealType } from './meal-planner';
import { isCommon } from './common-words';
import { norm, parseNumber, round, stem, tokens, withinOneEdit } from './text';

/** Číta z vety jedlá a množstvá: "2 krajce chleba s maslom", "veľký tanier guláša", "ryža 150 g". */

// ------------------------------------------------------------
// Indexy aliasov
// ------------------------------------------------------------

export interface AliasEntry<T> { stems: string[]; item: T; /** názov presne tak, ako je napísaný v tabuľke */ words?: string[]; }
export interface Tok { t: string; s: string; i: number; }

export function buildIndex<T extends { aliases: string[] }>(items: T[]): Map<string, AliasEntry<T>[]> {
  const map = new Map<string, AliasEntry<T>[]>();
  for (const item of items) {
    for (const alias of item.aliases) {
      const words = tokens(norm(alias)), stems = words.map(stem);
      if (!stems.length) continue;
      const list = map.get(stems[0]) || [];
      list.push({ stems, item, words });
      map.set(stems[0], list);
    }
  }
  // to isté slovo pri dvoch jedlách patrí tomu, ktoré sa tak naozaj volá: "čučoriedky" nie sú jahody
  const own = (e: AliasEntry<T>) => { const name = (e.item as any).name; return name && stem(tokens(norm(name))[0] || '') === e.stems[0] ? 0 : 1; };
  map.forEach(list => list.sort((x, y) => y.stems.length - x.stems.length || own(x) - own(y)));
  return map;
}

export const FOOD_INDEX = buildIndex(FOODS);
export const ACTIVITY_INDEX = buildIndex(ACTIVITIES);

export function tokenize(text: string): Tok[] {
  const out: Tok[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ t: m[0], s: stem(m[0]), i: m.index });
  return out;
}

export function matchAt<T>(index: Map<string, AliasEntry<T>[]>, toks: Tok[], i: number): AliasEntry<T> | null {
  const list = index.get(toks[i].s);
  if (!list) return null;
  const fits = (e: AliasEntry<T>) => i + e.stems.length <= toks.length && e.stems.every((s, k) => toks[i + k].s === s);
  const first = list.find(fits);
  // "makom" je mak, "maki" je sushi, hoci sa po odrezaní koncovky zhodujú
  if (first?.stems.length === 1 && first.words?.[0] !== toks[i].t) return list.find(e => e.stems.length === 1 && e.words?.[0] === toks[i].t) || first;
  return first || null;
}

export function blank(text: string, start: number, length: number): string {
  return text.slice(0, start) + ' '.repeat(length) + text.slice(start + length);
}

// ------------------------------------------------------------
// Jednotky
// ------------------------------------------------------------

export type Unit =
  | { kind: 'amount'; value: number }   // gramy / mililitre
  | { kind: 'piece'; pack?: boolean } | { kind: 'slice' } | { kind: 'bit' } | { kind: 'portion' };

export const UNITS = new Map<string, Unit>();
/** Bežný bochník chleba v gramoch. */
const LOAF = 800;
export function unit(words: string, u: Unit): void {
  words.split('|').forEach(word => UNITS.set(stem(word), u));
}
unit('g|gram|gramy|gramov', { kind: 'amount', value: 1 });
unit('dkg|dag|deka', { kind: 'amount', value: 10 });
unit('kg|kilo|kila', { kind: 'amount', value: 1000 });
unit('ml|mililitrov', { kind: 'amount', value: 1 });
unit('cl', { kind: 'amount', value: 10 });
unit('dl|dcl|deci|decak', { kind: 'amount', value: 100 });
unit('l|liter|litra|litre|litrov', { kind: 'amount', value: 1000 });
unit('lyzica|lyzice|lyzic|pl', { kind: 'amount', value: 15 });
unit('lyzicka|lyzicky|lyziciek', { kind: 'amount', value: 5 });
unit('odmerka|odmerky|odmerku|odmeriek', { kind: 'piece' });
unit('hrst|hrste', { kind: 'amount', value: 30 });
unit('kocka|kocky|kociek|stvorcek|stvorceky|stvorec|stvorce|stvorcov', { kind: 'amount', value: 8 });
unit('riadok|riadky|riadkov', { kind: 'amount', value: 25 });
unit('pohar|pohare|poharov|salka|salky|hrncek|sklenica|sklenicu', { kind: 'amount', value: 250 });
unit('flasa|flasu|flase|krigel|krigle', { kind: 'amount', value: 500 });
unit('bochnik|bochnika|bochniky|bochnicek', { kind: 'amount', value: LOAF });
unit('poldecak|poldecaky|poldecakov|poldeci|frtan|frtany|frtanov', { kind: 'amount', value: 50 });
unit('stamperlik|stamperliky|stamprlik|stamprla|panak|panaky|panakov', { kind: 'amount', value: 40 });
unit('poharik|poharika|poharek|poharky|poharkov|poharikov', { kind: 'amount', value: 100 });
unit('plechovka|plechovku|plechovky', { kind: 'amount', value: 330 });
unit('ks|kus|kusy|kusov|x|kelimok|kelimky', { kind: 'piece' });
unit('konzerva|konzervu|konzervy|balenie|balicek|balicka|balik|baliky|sacok|sacky|tabulka|tabulku|vanicka|vanicku|vanicky|vrecko|vrecka|vrecusko|vreciek|teglik|tegliky|krabicka|krabicku|krabicky|krabica|krabicu|skatulka|skatulku', { kind: 'piece', pack: true });
unit('libra|libry|libru|libier|lb|lbs', { kind: 'amount', value: 454 });
unit('oz|unca|unce|unci', { kind: 'amount', value: 28 });
unit('platok|platky|platkov|krajec|krajce|krajcov|kolecko|kolecka', { kind: 'slice' });
unit('kusok|kusky|kuskov|kustik|trojuholnik|trojuholniky|rez|rezy|kopcek|kopceky|kopcekov', { kind: 'bit' });
unit('porcia|porciu|porcie|tanier|taniere|miska|misku|misky', { kind: 'portion' });

/** Slová o veľkosti porcie – "veľký tanier", "menšia porcia", "dvojitý burger". */
export const SIZE_STEMS: Record<string, number> = {
  obrovsk: 1.7, kopcovit: 1.6, velk: 1.4, poriadn: 1.4, vacs: 1.3,
  dvojit: 2, polovicn: 0.5, detsk: 0.6, mens: 0.7, drobn: 0.6
};
export const SIZE_EXACT: Record<string, number> = {
  maly: 0.7, male: 0.7, malu: 0.7, mala: 0.7, plny: 1.3, plna: 1.3, plne: 1.3, plnu: 1.3,
  extra: 1.4, mega: 1.7, xxl: 1.7
};
export function sizeOf(tok: Tok | undefined): number | null {
  if (!tok) return null;
  return SIZE_EXACT[tok.t] ?? SIZE_STEMS[tok.s] ?? null;
}

/** Úprava jedla, ktorá mení kalórie. */
export const FRIED_RE = /^(vypraz|vysmaz|smazen|fritovan|obalovan)/;
export const LIGHT_RE = /^(nizkotucn|odtucnen|light|lajt|dietn)/;
export const ALREADY_FRIED = /vypráž|hranolky|langoš|čipsy|placky|nugety|krokety|rezeň/i;

/** Celé balenie, keď ho človek zje naraz a gramy nenapíše. */
const NOT_COOKED = /^(?:such\w*|surov\w*|nevaren\w*|neuvaren\w*|susin\w*)$/;
const BY_NAME = new Map(FOODS.map(f => [f.name, f]));
const PACKS: Record<string, number> = { 'Čipsy': 140, 'Popcorn': 90, 'Orechy': 100, 'Slané tyčinky': 100, 'Ryžový chlebíček': 100, 'Čokoláda': 100, 'Syr eidam': 100, 'Lentilky': 38, 'Salám': 100, 'Gumené cukríky': 100, 'Cukríky': 90, 'Hranolky': 130, 'Tavený syr': 140, 'Keksy': 100, 'Sušienky': 100, 'Cottage cheese': 180, 'Tvaroh': 250, 'Šunka': 100, 'Mozzarella': 125, 'Hrozienka': 100, 'Zmrzlina': 270 };

export interface FoodHit {
  item: FoodItem;
  grams: number;
  /** množstvo povedal v gramoch či mililitroch, nie v kusoch */
  weighed?: boolean;
  /** hmotnosť patrila celému tanieru, nie len tomuto jedlu */
  plate?: boolean;
  /** Násobok kalórií kvôli úprave (vyprážané ×1,3, light ×0,75). */
  factor: number;
  tag: string;
  /** Používateľ uviedol presné množstvo (g, ml, kusy) – nie je to odhad z opisu. */
  explicit: boolean;
  sized: boolean;
  /** Počet kusov, na ktorý sa násobí "po 95 kcal". */
  count: number;
  /** Kde v texte sa jedlo začína a končí. */
  at: number;
  end: number;
  /** Spresnené podľa značky, ktorú používateľ napísal. */
  brand?: boolean;
}

export interface FoodScan { hits: FoodHit[]; quantified: boolean; estimated: boolean; work: string; }

export type FoodIndex = Map<string, AliasEntry<FoodItem>[]>;

/** Jedlá naučené od používateľa ako dočasný index (kcal platí na 1 kus). */
export function customIndex(list?: CustomFood[]): FoodIndex | null {
  if (!list || !list.length) return null;
  return buildIndex(list.map(c => ({
    name: c.name, aliases: [c.name], kcal: c.calories, protein: 0, carbs: 0, fats: 0,
    portion: 100, piece: 100, custom: true
  } as FoodItem)));
}

/** Slová, ktoré sa po odrezaní koncovky zhodujú s jedlom, ale jedlom nie sú ("hrozný deň"). */
export const NEVER_FOOD = new Set(['chrumkam', 'chrumkame', 'chrumkal', 'chrumkala', 'chrumkali', 'kelo', 'tura', 'ture', 'turu', 'kole', 'kolo', 'linia', 'liniu', 'linie', 'makam', 'make', 'makat', 'milo', 'misu', 'misy', 'misa', 'misou', 'pit', 'pitie', 'pitia', 'pitim', 'press', 'sekta', 'sektu', 'zelam', 'cukre', 'cukrov', 'cukry', 'opekacka', 'opekacku', 'opekacke', 'pupaky', 'pupakov', 'desiatku', 'desiatka', 'desiatke', 'desiatej', 'desiatich', 'babka', 'babku', 'babky', 'babke', 'klasom', 'cviky', 'cvikov', 'cvik', 'cvikmi', 'cvikoch', 'plank', 'planku', 'presne', 'presny', 'casto', 'predsa', 'zacinam', 'zaciname', 'teste', 'testy', 'cisty', 'cista', 'ciste', 'rizika', 'riziko', 'rizik', 'budilo', 'turecke', 'turecky', 'kosil', 'kosila', 'jazera', 'jazero', 'jazere', 'mamine', 'mamina', 'spickach', 'hrozi', 'hrozia', 'parku', 'parkom', 'ramena', 'ramien', 'ramenam', 'ramenach', 'ramenami', 'pondelok', 'pondelka', 'utorok', 'utorka', 'streda', 'stredu', 'stredy', 'stvrtok', 'stvrtka', 'piatok', 'piatka', 'sobota', 'sobotu', 'soboty', 'nedela', 'nedelu', 'nedele', 'plnena', 'plneny', 'plnene', 'plnenu', 'prosim', 'prosi', 'prosit', 'lina', 'hrozny', 'hrozne', 'hroznu', 'hroznou', 'hroznym', 'kolegami', 'kolegom', 'kolega', 'kolegovia']);

/** Jednoslovné aliasy na hľadanie s toleranciou preklepu. */
export const SINGLE_ALIASES: Array<{ stem: string; entry: AliasEntry<FoodItem> }> = [];
FOOD_INDEX.forEach(list => list.forEach(entry => {
  if (entry.stems.length === 1 && entry.stems[0].length >= 5) SINGLE_ALIASES.push({ stem: entry.stems[0], entry });
}));

/** Preklep v názve jedla: "banna" → banán, "jogrut" → jogurt. */
export function fuzzyFood(tok: Tok): AliasEntry<FoodItem> | null {
  if (tok.t.length < 5 || tok.s.length < 4 || /^suchard/.test(tok.t) || FILLER.has(tok.t) || UNITS.has(tok.s) || NOT_FOOD.test(tok.t)) return null;
  const found = SINGLE_ALIASES.find(c => c.stem[0] === tok.s[0] && withinOneEdit(tok.s, c.stem));
  return found ? found.entry : null;
}

/** Slovo, po ktorom jedlo nebolo zjedené: "namiesto ryže", "bez chleba", "nie s mliekom". */
const NOT_EATEN = /^(bez|okrem|namiesto|miesto|nie|ani|ziadn\w+|nejedol|nejedla|nemal|nemala)$/;
/** Slovo medzi jedlom a množstvom: "ryža varená 150 g", "kura na prírodno 200 g". */
const BETWEEN = /^(klasik|klasick|classic|original|ultra|varen|pecen|dusen|gril|opek|surov|mrazen|cerstv|vyprazan|udel|uden|celozrn|biel|tmav|hned|na|prirodno|vlastnej|stave|v|nizkotucn|light|zero|ale|asi|cca|tak|spolu|bolo|jej|ho|som|si|mal|mala|mali|dal|dala|celkom|priblizne|okolo|aspon|len|iba|z$|konzerv|plechovk|pohar|zjed|odhryz|takze|teda)/;
const KINDS = /^(lekvarov|bryndzov|tvarohov|makov|slivkov|zemiakov|kapustov|masov|syrov|orechov)\w*(?:ych|ych)$/;
const COUNTED = /\b(piroh|knedl|buch|palacin|sisk|kolac|rozk|tasti?ck|pagac|krok[ei]t)\w*/g;

/** "štvrtinu pizze", "dve tretiny koláča", "tri štvrtiny pizze" */
const FRACTION = /\b(?:(dve|2) tretin\w*|(?:tri|3) stvrtin\w*|(?:jednu |1 )?(tretin|stvrtin|osmin)(?:u|a|ku|ka)(?= [a-z]))\b/g;

/** Prepíše zápis čísel a skratiek tak, aby sa dal čítať po slovách. */
export function prepareFood(input: string, before = ''): string {
  let t = input
    // "o pol ôsmej kaša", "o jedenástej jablko": hodina, nie polovica jedla
    .replace(/\b(?:o|okolo|pred|po|od|do|k) (?:(?:pol|(?:tri ?)?stvrte? na) (?:jednej|jednu|druhej|dve|tretej|tri|stvrtej|styri|piatej|pat|siestej|sest|siedmej|sedem|osmej|osem|deviatej|devat|desiatej|desat|jedenastej|jedenast|dvanastej|dvanast)|(?:jednej|druhej|tretej|stvrtej|piatej|siestej|siedmej|osmej|deviatej|desiatej|jedenastej|dvanastej))\b(?! (?:porci|pizz|kolac|krajc|kus|kav|pol))/g, all => ' '.repeat(all.length))
    .replace(/\b(?:svoj|moj)\w* (?:tretin|stvrtin|polovic|osmin)\w*(?= [a-z])/g, all => 'porciu'.padEnd(all.length))
    // zlomok jedla: "tretinu lasagní", "dve tretiny pizze"; "na tretiny" a "svoju štvrtinu" hovoria o delení
    .replace(FRACTION, (all, two, _w, at: number) => /\b(?:na|v|o|za) $/.test(input.slice(0, at)) ? all : (/^osmin/.test(all) ? '0.125' : /tretin/.test(all) ? (two ? '0.67' : '0.33') : /^(?:tri|3)/.test(all) ? '0.75' : '0.25').padEnd(all.length))
    // "vianočný kapor", "na Vianoce": sviatok, nie vianočka
    .replace(/\b(?:(?:pred|po)?vianocn\w*|vianoc(?:e|iach|iam|ami)?)\b(?! (?:peciv|kolacik|zakusk|cukrov|oblat|punc))/g, all => ' '.repeat(all.length))
    // "koľko ma delí od cieľa": sloveso, nie tyčinka Deli
    .replace(/\bdeli (?=(?:od|ma|nas)\b)/g, all => ' '.repeat(all.length))
    // "na obed do číny", "v číne": podnik, nie jedlo
    .replace(/\b(?:do ciny|v cine|u cinana|k cinanovi)\b/g, all => ' '.repeat(all.length))
    // "grécky jogurt 0%" je odtučnený, "jogurt 3,5% 200 g": percentá tuku nie sú množstvo
    .replace(/\b(jogurt|tvaroh|skyr|syr|mlieko|mlieka|smotan|cottage)(\w* (?:\w+ )?)0(?:\.[0-5])? ?%/g, (all, food, gap) => (food + gap + 'l0').padEnd(all.length))
    .replace(/\b\d+(?:\.\d+)? ?%(?: tuk\w*)?(?= (?:asi |cca |tak )?\d)/g, all => ' '.repeat(all.length))
    // "dva gramy proteínu na kilo", "vysoký príjem proteínu" nie je nápoj
    .replace(/\bvysok\w* (?:\w+ )?protein\w*|\bprotein\w* na (?:kilo|kg)\b|\bgram\w* protein\w*|\bprotein\w* v (?=\d)|\bobsah\w* protein\w*/g, all => ' '.repeat(all.length))
    .replace(/(\d+(?:\.\d+)?) ?kj\b/g, (_m, n) => `${Math.round(parseFloat(n) / 4.184)} kcal`)
    .replace(/\b(\d+|jeden|jedna|jednu|jedno|dva|dve|tri|styri|pat) a pol(?:ka|ku)?\b(?! hodin)/g, (_m, n) => `${parseNumber(n)}.5`)
    // "o 10 pomaranč" (z "o 10:00"): čas, nie desať pomarančov
    .replace(/\bo (\d{1,2}(?:\.\d+)?)(?: (?:hod\w*|h)\b)?(?= (\S+))/g, (all, _n, next) => UNITS.has(stem(next)) || /^(kcal|kalor|kus|viac|menej|g$)/.test(next) ? all : ' '.repeat(all.length))
    .replace(/\b(?:okolo|pred|po|od|do) \d{1,2}(?:\.\d+)? (?:hod\w*|h)\b/g, all => ' '.repeat(all.length))
    // "2 dcl červeného", "pohár bieleho"
    // "pohárik vína, boli to asi dva deci": platí presnejšie množstvo
    .replace(/\b(?:pohar\w*|sklen\w*|kalis\w*) ((?:\w+ )?\w+)(?: ?[,;] ?| )bol[oi]? to (?:(?:asi|cca|tak|okolo) )*((?:\d+(?:\.\d+)?|jeden|dva|dve|tri) ?(?:dcl|dl|deci|ml))\b/g, '$2 $1')
    .replace(/\b((?:dcl|dl|deci|decak\w*|pohar\w*|poharik\w*|flas\w*|liter|litra) )(cerven\w*|biel\w*|ruzov\w*)(?= *(?:$|;| a | k | s | po | na ))/g, '$1$2 vina')
    // "3 kocky horkej", "tabuľka mliečnej"
    .replace(/\b((?:kock\w*|kociek|stvorc\w*|tabulk\w*|riadk\w*|pas\w*) )(horkej|mliecnej|bielej|tmavej|orieskovej)(?! cokolad)/g, '$1$2 cokolady');
  // "10 lekvárových" po zmienke o pirohoch
  t = t.replace(/\S+/g, (w, i: number) => {
    if (!KINDS.test(w) || /^ (?:piroh|knedl|buch|palacin|sisk|kolac|tasti?ck|pagac|sulanc|rozk)/.test(t.slice(i + w.length))) return w;
    const noun = (before + ' ' + t.slice(0, i)).match(COUNTED)?.pop();
    return noun ? `${w} ${noun}` : w;
  });
  return t;
}

/** Malé, bežné a veľké pohárové miery nápojov v ml. */
const POURS: Array<[RegExp, number, number]> = [[/^(Pivo|Nealko pivo|Radler|Kofola|Kola|Coca-Cola|Domáca limonáda|Cider)$/, 300, 500]];

/** Hotové jedlá: "pizza so šunkou", "poke bowl s lososom", "kuracie rizoto" je jedna vec, surovina sa nepridáva zvlášť. */
const COMPLETE = /^(?:Poke bowl|Pizza|Rizoto|Ramen|Sushi|Lasagne|Burrito|Quesadilla|Kebab|Hamburger|Cheeseburger|Sendvič|Bageta|Toast|Hot dog|Pho|Pad thai|Gyros|Zapekané cestoviny|Francúzske zemiaky|Praženica|Omeleta|Obložený chlieb|Chlebíček|Paella|Musaka|Quiche|Čína|Kung pao|Šalát s kuracím)/;
const BREAD = /chlieb|toast|vianočka|bageta/i;
const MEAT_KIND = /^(?:kurac|morcac|hovadz|bravcov|telac|jahnac|kralic|kacac|husac|rybac|rybi)\w*(?:ia|iu|ej|ieho|i|a|u|y|eho|ou|ie|e)$/;
const MEAT_DISH = /\b(?:sunk|natierk|park|klobas|salam|pecen(?!e)|pasteta|mast\b|polievk|vyvar|gulas|perkelt|nuget|burger|karbon|fasirk|sekan|rolad|ragu|rezen|stehn|krid|jatern|tlacenk|slanin|jerky|kebab|gyros)/;
/** Prílohy a nápoje pri hotovom jedle sú naozaj navyše. */
const ASIDE = /^(?:Hranolky|Ryža|Zemiak|Kaša|Šalát|Uhorkový|Kapustový|Cola|Kola|Kofola|Pivo|Chlieb|Rožok|Tatárska|Smotana|Zmrzlina|Šľahačka|Polievka|Opekané|Americké|Knedľa|Vajce)/;

/** Druhý pád: "slaniny", "syra", "vajca", "hranoliek" */
/** Všeobecné jedlo a presnejšie pomenovania toho istého. */
const GENERAL: Array<[RegExp, RegExp]> = [
  [/^(?:Cestoviny|Špagety \(|Špagety$)/, /carbonara|bolognese/i], [/^Polievka$/, /vývar|Kapustnica|Cibuľačka|Boršč|Ramen/i], [/^Orechy$/, /^(?:Kešu|Mandle|Pistácie|Vlašské|Lieskov|Arašidy|Pekan|Makadam|Para)/],
  [/^Čokoládová tyčinka$/, /tyčinka$|^(?:Snickers|Mars|Twix|Bounty|Horalk|Mila|KitKat|Milky|Kofila|Margot|Tatrank|Fidork|Raffaello)/], [/^Corny tyčinka$/, /^Proteínová tyčinka$/], [/^Vajce$/, /^(?:Praženica|Omeleta)$/]
];
function genitive(word: string, name: string): boolean {
  const base = tokens(norm(name)), cut = word.slice(0, -1);
  return /(?:ov|ej|eho|ych|ich)$/.test(word) || /(?:iek|ok|iec)$/.test(word) && base.some(b => /k[ay]$/.test(b)) || /[ye]$/.test(word) && base.includes(cut + 'a') || /a$/.test(word) && base.some(b => b === cut || b === cut + 'o' || b === cut + 'e' || b.replace(/e(?=[^aeiouy]$)/, '') === cut);
}

export function findFoods(input: string, custom: FoodIndex | null = null): FoodScan {
  const work = prepareFood(input);
  const toks = tokenize(work);
  // "pečeň na cibuľke" je jedlo, "pečený" je úprava; "mám chorú pečeň" ani jedno
  if (!/\b(?:chor|tucn|stukovat|zapal|cirh|bol|bolest|poskod|steatoz|testy|hodnot|zdrav|lieky|zatazu)\w*/.test(work)) toks.forEach((x, i) => { if (x.t === 'pecen' || /^pecen[ei]$/.test(x.t) && UNITS.has(toks[i - 1]?.s) && (!toks[i + 1] || /^(?:;|a|s|so|na)$/.test(toks[i + 1].t))) x.s = stem('pecienka'); });
  // "pol balenia gnocchi, celé má 500 g"
  const whole = /\b(?:cel[eya]|cele balenie|balenie|baleni|vrecko|konzerva|teglik)(?: \w+){0,2} (?:ma|mal[aoi]?|vazi\w*|je|bol[ao]?) (\d+) ?(g|gram\w*|ml|kg|l)\b/.exec(work);
  const pack = whole ? +whole[1] * (/^(kg|l)$/.test(whole[2]) ? 1000 : 1) : 0;
  const hits: FoodHit[] = [];
  const used = new Set<number>();
  let quantified = false, without = -9;
  let out = work;
  // "kurča s ryžou, asi pol kila to malo celé": váha celého taniera sa na konci rozdelí
  const total = /\b(\d+(?:\.\d+)?|pol) ?(kil\w*|kg|dkg|deka|g|gram\w*) (?:to |toho )?(?:mal\w*|bol\w*|vazil\w*) (?:to )?(?:cel\w*|spolu|dokopy|vsetko)\b/.exec(work);
  if (total) toks.forEach((x, k) => { if (x.i >= total.index && x.i < total.index + total[0].length) used.add(k); });
  if (whole) toks.forEach((t, k) => { if (t.i >= whole.index && t.i < whole.index + whole[0].length) used.add(k); });

  for (let i = 0; i < toks.length; i++) {
    if (used.has(i)) continue;
    const before = toks.slice(Math.max(0, i - 3), i).map(t => t.t);
    const foodContext = before.some(t => parseNumber(t) !== null || UNITS.has(stem(t)) || EAT_VERB.test(t)) &&
      !/^(s|so|k|ku|pri|od|u)$/.test(before[before.length - 1] || '');
    const hit = (custom && matchAt(custom, toks, i)) || matchAt(FOOD_INDEX, toks, i) ||
      (foodContext ? fuzzyFood(toks[i]) : null);
    // "plnené" samo jedlo nie je, "plnené papriky" áno
    if (!hit || NEVER_FOOD.has(toks[i].t) && hit.stems.length === 1) continue;
    const len = hit.stems.length;
    // "dve poldeci vodky", "panák rumu": miera, nie ďalší alkohol
    if (len === 1 && hit.item.name === 'Tvrdý alkohol' && UNITS.has(toks[i].s)) {
      const spirit = [1, 2].map(k => i + k < toks.length && toks[i + k].t !== ';' ? matchAt(FOOD_INDEX, toks, i + k) : null).find(Boolean);
      if (spirit && spirit.item.drink) continue;
    }
    // "dva taniere kuracieho rizota": prívlastok hotového jedla, nie mäso navyše
    const main = len === 1 && i + 1 < toks.length && /^(?:Kuracie prsia|Hovädzie mäso|Bravčové mäso|Morčacie mäso)$/.test(hit.item.name) && /(?:e|eho|ej|i|ov[aey]|ovu)$/.test(toks[i].t) ? matchAt(FOOD_INDEX, toks, i + 1) : null;
    // "kuracej šunky", "morčacia šunka", "kuracia nátierka": druh, nie mäso navyše
    const kind = len === 1 && i + 1 < toks.length && MEAT_KIND.test(toks[i].t) ? matchAt(FOOD_INDEX, toks, i + 1) : null;
    if (kind && MEAT_DISH.test(norm(kind.item.name)) || main && COMPLETE.test(main.item.name) || /^(?:kurca|kura)$/.test(toks[i].t) && /^(?:kung|kari|curry)$/.test(toks[i + 1]?.t || '') && matchAt(FOOD_INDEX, toks, i + 1)) { out = blank(out, toks[i].i, toks[i].t.length); continue; }
    // "120 g cestovín (vážené suché)": suché majú na 100 g viac než dvojnásobok
    const dry = DRY[hit.item.name] && toks.slice(Math.max(0, i - 2), i + len + 5).some((t, k, l) => NOT_COOKED.test(t.t) && !l.slice(Math.min(k, i - Math.max(0, i - 2)), k).some(x => x.t === 'a'));
    const item = dry && !hit.item.custom ? BY_NAME.get(DRY[hit.item.name]) || hit.item : hit.item;

    // "s tým mliekom" – odkaz na jedlo, ktoré už bolo zapísané; "k tomu pivo" je pridané
    if (i >= 2 && /^(s|so)$/.test(toks[i - 2].t) && /^(tym|tou|tej|tymi|tymto|touto)$/.test(toks[i - 1].t)) {
      for (let k = i - 2; k < i + len; k++) { used.add(k); }
      i += len - 1;
      continue;
    }
    // "praženica z troch vajec", "šalát z paradajok": surovina jedla, ktoré už je zapísané
    let z = i - 1;
    while (z > 0 && z > i - 4 && (parseNumber(toks[z].t) !== null || UNITS.has(toks[z].s) || /(?:ych|eho|ej|ich)$/.test(toks[z].t))) z--;
    const dish = hits[hits.length - 1];
    if (dish && /^(?:z|zo)$/.test(toks[z]?.t || '') && !/;/.test(work.slice(dish.end, toks[z].i)) && tokens(work.slice(dish.end, toks[z].i)).length <= 2 && !dish.item.drink) {
      const eggs = item.name === 'Vajce' && /^(?:Praženica|Omeleta)$/.test(dish.item.name) ? parseNumber(toks[z + 1].t) : null;
      if (eggs && !dish.explicit) { dish.grams = Math.round(eggs * 60); dish.sized = true; quantified = true; }
      for (let k = z; k < i + len; k++) used.add(k);
      i += len - 1;
      continue;
    }
    // "pizza so šunkou", "poke bowl s lososom": surovina je už započítaná
    const inside = !item.drink && !item.custom && dish && COMPLETE.test(dish.item.name) && !ASIDE.test(item.name) && /^ (?:s|so|z|zo) (?:[a-z]+(?:ym|ou|ymi|im) )?$/.test(work.slice(dish.end, toks[i].i));
    if (inside) { for (let k = i - 1; k < i + len; k++) used.add(k); i += len - 1; continue; }
    // "namiesto ryže", "nie s mliekom", "bez chleba"
    const gone = NOT_EATEN.test(toks[i - 1]?.t || '') || (NOT_EATEN.test(toks[i - 2]?.t || '') && /^(s|so|na|tej|toho|tych|varen\w*|biel\w*)$/.test(toks[i - 1].t)
      // "mal som namiesto toho losos": „toho“ je to predtým, losos zjedol
      && !(toks[i - 1].t === 'toho' && /^(?:na)?miesto$/.test(toks[i - 2].t) && !genitive(toks[i + len - 1].t, item.name)));
    // "burger bez syra a slaniny": „bez“ platí aj pre ďalšie jedlo v druhom páde, "bez syra a hranolky" už nie
    const still = !gone && (without === i - 2 || toks[i - 3]?.t === 'bez') && /^(?:a|ani|i)$/.test(toks[i - 1]?.t || '') && genitive(toks[i + len - 1].t, item.name);
    // "len s vodou" nie je nápoj navyše
    const water = item.name === 'Voda' && /^(s|so|vo|v|na|do|z|zo)$/.test(toks[i - 1]?.t || '');
    if (gone || water || still) {
      if (still || toks[i - 1]?.t === 'bez' || toks[i - 2]?.t === 'bez') without = i + len - 1;
      for (let k = i; k < i + len; k++) { used.add(k); out = blank(out, toks[k].i, toks[k].t.length); }
      i += len - 1;
      continue;
    }
    // "segedín s haluškami", "halušky s kuracím": múčna príloha, nie bryndzové
    const plain = len === 1 && item.name === 'Bryndzové halušky' && (dish && /^(?:s|so)$/.test(toks[i - 1]?.t || '') && !/\bbryndz|\bslanin/.test(work) || /^(?:s|so)$/.test(toks[i + 1]?.t || '') && /^(?:kur|mas|smot|hub|vajc|vajic|syr|zelen|omack|spenat|tvaroh|sunk)/.test(toks[i + 2]?.t || '') && !/\bbryndz/.test(work));
    if (plain) return findFoods(`${work.slice(0, toks[i].i)}halusky ako priloha${work.slice(toks[i].i + toks[i].t.length)}`, custom);
    let grams: number | null = null;
    let explicit = false;
    let size = 1;
    let sized = false;
    let count = 1;
    let weighed = false;
    let pieces = false;
    let vessel = false;
    const at = toks[i].i;

    const free = (k: number) => k >= 0 && k < toks.length && !used.has(k);
    const takeSize = (k: number): boolean => {
      const value = free(k) ? sizeOf(toks[k]) : null;
      if (value === null) return false;
      // "som mala 2 palacinky", "mala pizzu": sloveso, nie malá pizza
      if (toks[k].t === 'mala' && (/^(som|si|sme|ja|dnes|vcera|rano|vecer)$/.test(toks[k - 1]?.t || '') || parseNumber(toks[k + 1]?.t) !== null || !/a$/.test(toks[k + 1]?.t || ''))) return false;
      size *= value; sized = true; used.add(k);
      return true;
    };
    const resolve = (count: number, un: Unit | undefined): number => {
      if (item.custom) return un && un.kind === 'amount' ? 100 : count * 100;
      if (!un) return count * (item.piece ?? item.portion);
      if (un.kind === 'piece' && pack) return count * pack;
      if (un.kind === 'amount') return count * un.value;
      if (un.kind === 'piece' && un.pack && PACKS[item.name]) return count * PACKS[item.name];
      if (un.kind === 'piece') return count * (item.piece ?? item.slice ?? item.portion);
      if (un.kind === 'slice') return count * (item.slice ?? item.piece ?? 25);
      if (un.kind === 'bit') return count * (item.slice ?? item.piece ?? item.portion * 0.4);
      return count * item.portion;
    };

    let j = i - 1;
    // "150 g varenej ryže", "2 domáce buchty": prívlastok medzi množstvom a jedlom
    for (let skip = 0; skip < 2 && free(j) && j > 0 && sizeOf(toks[j]) === null && !UNITS.has(toks[j].s) && parseNumber(toks[j].t) === null &&
      (COOKING_RE.test(toks[j].t) || FRIED_RE.test(toks[j].t) || LIGHT_RE.test(toks[j].t) || /^\w{3,}(?:eho|ej|ych|ymi|emu|ovy|ova|ove|ovu)$/.test(toks[j].t)); skip++) j--;
    if (takeSize(j)) j--;                       // "veľká pizza"

    const u = free(j) ? UNITS.get(toks[j].s) : undefined;
    if (u) {
      used.add(j);
      let k = j - 1;
      if (takeSize(k)) k--;                     // "veľký tanier polievky"
      const n = free(k) ? parseNumber(toks[k].t) : null;
      if (n !== null) { used.add(k); takeSize(k - 1); }
      if (u.kind !== 'amount') count = n ?? 1;
      grams = resolve(n ?? 1, u);
      // hrsť hrozna či malín váži viac než hrsť orechov
      if (/^hrst/.test(toks[j].t) && !item.drink && item.kcal < 100 && item.carbs > 3) grams = Math.round(grams * 2.5);
      // "pohár mlieka 200 ml": presné číslo platí viac než pohár
      vessel = u.kind === 'amount' && !/^(?:g|gram|kg|kil|ml|mililitr|cl|dl|dcl|dkg|dag|dek|l|liter|litr)\w*$/.test(toks[j].t);
      weighed = u.kind === 'amount' && !vessel; pieces = !weighed;
      explicit = u.kind === 'amount' || n !== null;
      quantified = true;
    } else {
      let n = free(j) ? parseNumber(toks[j].t) : null;
      // "21.12 kapor" je dátum, nie 21,12 kapra
      if (n !== null && !Number.isInteger(n) && (n > 20 || /^\d{1,2}\.(?:0[1-9]|1[0-2])$/.test(toks[j].t))) { used.add(j); n = null; }
      if (n !== null && toks[j].t === 'par' && (item.piece ?? 100) < 25) {
        // "pár hranoliek", "pár mandlí": hrsť, nie presne dva kusy
        grams = Math.round(item.portion * 0.4);
        used.add(j); sized = true; quantified = true;
      } else if (n !== null && item.drink && !item.custom && /^0\.\d+$|^1\.5$/.test(toks[j].t)) {
        // "0,3 kola", "0,5 piva": litre, nie zlomok pohára
        grams = Math.round(n * 1000); used.add(j); explicit = true; quantified = true; weighed = true;
      } else if (n !== null) {
        // "polovica hraniek" je pol porcie, nie pol hranolky; "pol chleba" je pol bochníka
        const part = n < 1 && !item.custom && !item.drink, heap = part && (item.piece ?? 100) < 25 && (toks[j].t !== 'pol' || /(?:ov|iek|iel)$/.test(toks[i + len - 1].t));
        const loaf = part && /^(?:chleba|chlieb|chlebika)$/.test(toks[i].t) && !/^(?:s|so)$/.test(toks[i + len]?.t || '');
        grams = heap ? item.portion * n : loaf ? LOAF * n : resolve(n, undefined);
        count = n;
        used.add(j);
        pieces = true;
        takeSize(j - 1);
        explicit = !loaf; if (loaf) sized = true;
        quantified = true;
      }
    }

    // množstvo až za jedlom: "ryža 200 g"; gramy za kusmi ich spresnia: "celé balenie čipsov, 150 g"
    if (grams === null || (pieces && !item.custom)) {
      let k = i + len;
      for (let skip = 0; skip < 4 && k < toks.length && BETWEEN.test(toks[k].t) && !matchAt(FOOD_INDEX, toks, k); skip++) k++;
      if (toks[k]?.t === 'l0') k++;
      // "cícer z konzrevy 100g": preklep v slove za predložkou množstvo neoddelí
      if (/^(?:z|zo|s|so|v|vo)$/.test(toks[k - 1]?.t || '') && k > i + len && /^[a-z]{4,}$/.test(toks[k]?.t || '') && parseNumber(toks[k + 1]?.t) !== null && !matchAt(FOOD_INDEX, toks, k)) k++;
      const weight = (q: number) => free(q) && parseNumber(toks[q].t) !== null && UNITS.get(toks[q + 1]?.s)?.kind === 'amount';
      // "ryžu basmati 70 g", "rezeň prírodný 180 g": prívlastok za jedlom
      for (let skip = 0; skip < 2 && grams === null && /^[a-z]{4,}[yaeiu]$/.test(toks[k]?.t || '') && !EAT_VERB.test(toks[k].t) && !UNITS.has(toks[k].s) && !matchAt(FOOD_INDEX, toks, k) && (weight(k + 1) || !skip && weight(k + 2)); skip++) k++;
      // "čipsy, celé balenie 150 g", "zvyšok lasagní, takže asi 200 g"
      let q = toks[k]?.t === ';' ? k + 1 : k;
      while (q < k + 6 && /^(?:takze|teda|to|bolo|bol|bola|cel[eyau]|balenie|balik|balicek|vrecko|sacok|asi|cca|tak|spolu|okolo|priblizne|dokopy|mal[aoi]?|vazil\w*)$/.test(toks[q]?.t || '')) q++;
      if (q > k && weight(q)) k = q;
      if (toks[k]?.t === ';' && parseNumber(toks[k + 1]?.t) !== null) k++;
      const n = k < toks.length ? parseNumber(toks[k].t) : null;
      const un = k + 1 < toks.length ? UNITS.get(toks[k + 1].s) : undefined;
      // "bryndzový chlieb s cibuľkou, 3 krajce": krajce sú chlieb, nie cibuľa
      const loafer = n !== null && un?.kind === 'slice' && /^kraj/.test(toks[k + 1].t) && !BREAD.test(item.name) ? hits.filter(h => BREAD.test(h.item.name) && !h.explicit).pop() : undefined;
      // "kofola 0,3", "pivo 0,5": pri nápoji sú to litre
      if (pieces && count > 1 && n !== null && !un && item.drink && free(k) && /^0\.\d+$/.test(toks[k].t)) { grams = Math.round(count * n * 1000); used.add(k); explicit = true; weighed = true; }
      else if (grams === null && n !== null && !un && item.drink && free(k) && /^0\.\d+$|^1\.5$/.test(toks[k].t)) { grams = Math.round(n * 1000); used.add(k); explicit = true; quantified = true; weighed = true; }
      else if (loafer && free(k)) { loafer.grams = Math.round(n! * (loafer.item.slice ?? loafer.item.piece ?? 50)); loafer.count = n!; loafer.explicit = true; used.add(k); used.add(k + 1); quantified = true; }
      else if (n !== null && un && free(k) && (grams === null || un.kind === 'amount')) {
        // "syr 100 g šunky": množstvo patrí ďalšiemu jedlu, ak to nemá vlastné za sebou
        const f = k + 2, next = f < toks.length && matchAt(FOOD_INDEX, toks, f);
        const nextOwn = next && parseNumber(toks[f + next.stems.length]?.t) !== null;
        // "losos na masle 200 g", "zemiaky s maslom 250 g": váha patrí jedlu, tuk je len drobnosť pri ňom
        if ((!next || nextOwn) && un.kind === 'amount' && item.fats >= 75 && n * un.value > 40 && dish && !dish.explicit && !dish.item.drink && /^ (?:s|so|na|v|vo) (?:[a-z]+ )?$/.test(work.slice(dish.end, at))) {
          dish.grams = n * un.value; dish.explicit = dish.weighed = true; quantified = true;
          used.add(k); used.add(k + 1);
        } else if (!next || nextOwn) {
          if (un.kind !== 'amount') count = n;
          // "2 jogurty 150 g" sú dva po 150 g, "2 rožky, 90 g" je to spolu
          const each = grams !== null && count > 1 && un.kind === 'amount' && Math.abs(n * un.value - (item.piece ?? item.portion)) < (item.piece ?? item.portion) * 0.35;
          grams = resolve(n, un) * (each ? count : 1);
          weighed = un.kind === 'amount';
          used.add(k); used.add(k + 1);
          explicit = true;
          quantified = true;
        }
      } else if (grams === null && n !== null && !un && k === i + len && Number.isInteger(n) && n <= 12 && item.piece && (!toks[k + 1] || /^(;|a|x)$/.test(toks[k + 1].t))) {
        // "vajcia 3, chlieb 2"
        grams = resolve(n, undefined); count = n; used.add(k); explicit = true; quantified = true;
      } else if (grams === null && n !== null && !un && k === i + len && Number.isInteger(n) && n >= (item.piece ? 50 : 30) && n >= item.portion * 0.25 && n <= Math.max(500, item.portion * 3) && !item.custom && (!toks[k + 1] || /^(?:;|a)$/.test(toks[k + 1].t))) {
        // "tvaroh 250": pri jedle bez jednotky sú to gramy
        grams = n; used.add(k); explicit = true; quantified = true; weighed = true;
      }
    }

    if (grams === null) {
      const withWord = i > 0 && /^(s|so)$/.test(toks[i - 1].t);
      grams = withWord && item.side ? item.side : item.portion;
    }
    const pour = item.drink && sized && (size === 0.7 || size === 1.4) ? POURS.find(([re]) => re.test(item.name)) : undefined;
    if (pour && (!explicit || count * (item.piece ?? item.portion) === grams)) { grams = count * (size < 1 ? pour[1] : pour[2]); explicit = true; }
    else grams = Math.round(grams * size);
    if (sized) quantified = true;

    // spôsob úpravy v okolí jedla: "vyprážaný", "nízkotučný"
    let factor = 1;
    let tag = '';
    const around = [i - 2, i - 1, i + len, i + len + 1]
      .filter(k => k >= 0 && k < toks.length && !(k >= i && k < i + len))
      .map(k => toks[k].t);
    if (around.some(t => FRIED_RE.test(t)) && !ALREADY_FRIED.test(item.name)) { factor = 1.3; tag = ', vyprážané'; }
    else if (around.some(t => LIGHT_RE.test(t)) || !/\b0 ?%/.test(item.name) && (toks[i + len]?.t === 'l0' || toks[i + len + 1]?.t === 'l0' && !matchAt(FOOD_INDEX, toks, i + len))) { factor = 0.75; tag = ', light'; }

    // "oreo sušienky", "deli tyčinku" – dve slová pre to isté jedlo zapíš len raz
    const same = hits.find(h => h.item === item);
    const between = same ? work.slice(same.end, at) : '';
    const again = /\b(este|dalsi\w*|druh\w*|potom|neskor|znova|zas)\b/.test(between);
    const duplicate = same && !again && !explicit && !sized && (used.has(i - 1) || between.trim() === '' || /^(?: [a-z]+)+ $/.test(between) && !/\b(?:a|aj|i|s|so|plus|k|na|vecer|rano|obed|som)\b/.test(between) && !hits.some(h => h.at > same!.at) || between.trim() === ';' && work.slice(same.at, same.end) !== work.slice(at, toks[i + len - 1].i + toks[i + len - 1].t.length));
    const hit2: FoodHit = { item, grams, factor, tag, explicit, sized, count, weighed, at, end: toks[i + len - 1].i + toks[i + len - 1].t.length };
    // "nealko birell pol litra", "sushi, 8 kusov maki": to isté jedlo, platí údaj s množstvom
    if (same && !again && !same.explicit && !same.sized && (explicit || sized)) hits[hits.indexOf(same)] = { ...hit2, at: same.at };
    else if (!duplicate && grams > 0 && grams <= 5000) hits.push(hit2);
    for (let k = i; k < i + len; k++) {
      used.add(k);
      out = blank(out, toks[k].i, toks[k].t.length);
    }
    i += len - 1;
  }

  // "ovsená kaša, 45 g vločiek, 150 ml mlieka", "smoothie z banánu, jahôd a mlieka": rátajú sa suroviny, nie aj hotové jedlo
  const mixed = hits.findIndex(h => !h.explicit && (/^Ovsená kaša/.test(h.item.name) && hits.some(x => /^Ovsené vločky/.test(x.item.name) && x.explicit) ||
    /^Smoothie/.test(h.item.name) && /^ (?:z|zo) /.test(work.slice(h.end)) && hits.filter(x => x.at > h.at).length > 1));
  if (mixed >= 0) hits.splice(mixed, 1);

  // "cestoviny carbonara", "polievku vývar", "tyčinku corny": všeobecné slovo a hneď vedľa presný názov je jedno jedlo
  for (let k = hits.length - 1; k > 0; k--) {
    const [a, b] = [hits[k - 1], hits[k]];
    if (!a.end || !b.end || work.slice(a.end, b.at).trim()) continue;
    const wide = GENERAL.some(([g, s]) => g.test(a.item.name) && s.test(b.item.name)) ? a : GENERAL.some(([g, s]) => g.test(b.item.name) && s.test(a.item.name)) ? b : null;
    if (!wide) continue;
    const exact = wide === a ? b : a;
    if (wide.explicit && !exact.explicit) { exact.grams = wide.weighed || !wide.count ? wide.grams : Math.round(wide.count * (wide.item.name === 'Vajce' ? 60 : exact.item.piece && exact.item.piece > 20 ? exact.item.piece : exact.item.portion)); exact.count = wide.count; exact.explicit = true; exact.weighed = wide.weighed; }
    exact.at = a.at; exact.end = b.end;
    hits.splice(hits.indexOf(wide), 1);
  }

  // "cestoviny s mletým mäsom 400 g": pri priveľkom čísle ide o celý tanier, nie o 400 g samotného mäsa
  for (let k = 1; k < hits.length; k++) {
    const [a, b] = [hits[k - 1], hits[k]];
    if (a.explicit || a.sized || !b.explicit || !b.weighed || a.item.drink || b.item.drink || a.item.custom || b.item.custom || !a.end || !/^ (?:s|so) (?:\w+ )?$/.test(work.slice(a.end, b.at)) || b.grams < b.item.portion * 1.5) continue;
    const side = b.item.side || b.item.portion, whole = b.grams, mine = Math.round(whole * a.item.portion / (a.item.portion + side) / 5) * 5;
    a.grams = mine; b.grams = whole - mine; a.explicit = true; b.plate = true;
  }

  // veľkosť porcie povedaná mimo jedla: "guláš, veľká porcia", "trochu ryže", "dve porcie"
  let global = 1;
  if (/dve porcie|dvojnasob|nasup|\bdupl/.test(work)) global = 2;
  else if (/pol porcie|polovic\w* porci|len polovic|iba polovic/.test(work)) global = 0.5;
  else if (/(velk|poriadn|obrovsk|vacs)\w* porci|bolo toho vela|vela toho|poriadne som sa najedol/.test(work)) global = 1.4;
  else if (/\b(?:mal[ueyi]|malej|mens\w*) porci|\bmala porcia|bolo toho malo|len trochu|iba trochu/.test(work)) global = 0.7;
  else if (/\b(trochu|trosku|trosicku|ochutnal\w*|par hryzov|zopar hryzov)\b/.test(work)) global = 0.4;
  // „suchý rohlík a trochu čaju“: trochu patrí len k čaju
  const bit = global === 0.4 && hits.length > 1 ? /\btro(?:chu|sku|sicku) /.exec(work) : null, few = bit ? hits.find(h => h.at >= bit.index && h.at - bit.index < bit[0].length + 12) : undefined;
  if (global !== 1) {
    hits.forEach(h => {
      if ((!few || h === few) && !h.explicit && !h.sized) { h.grams = Math.round(h.grams * global); h.sized = true; }
    });
    quantified = true;
  }

  // "pizzu sme si rozdelili na polovicu", "delili sme sa traja": moja je len časť
  const shared = /\b(?:rozdel|podel|del)il\w*\b[^;]*?(?:\b(?:na |v )?(tri|troch|traja|tretin\w*|styri|styroch|stvrtin\w*)\b)?|\b(?:napoly|na (?:pol|polovic\w*|polku) (?:s|so)|na polovicu|pol na pol)\b|\b(?:zjed\w*|dal\w*|mal\w*) (?:som |si |z toho |z nej |z neho )*(?:len |iba )?polovic\w*(?: z (?:nej|neho|toho|nich))?(?= *(?:$|;))/.exec(work);
  // "set napoly s kolegyňou, ja som mal 8 ks": moje kusy sú už moje
  const own = shared && /\bja som (?:si )?(?:mal|dal|zjed)\w* \d+ ?(?:ks|kus\w*)\b/.test(work.slice(shared.index));
  if (shared && !own && hits.length) {
    const people = /\b(?:tri|troch|traja|tretin\w*)\b/.test(work) ? 3 : /\b(?:styri|styroch|stvrtin\w*)\b/.test(work) ? 4 : 2;
    const from = work.lastIndexOf(';', shared.index) + 1, next = work.indexOf(';', shared.index), to = next < 0 ? work.length : next;
    const inside = hits.filter(h => h.at >= from && h.at < to), mine = inside.length ? inside : hits.filter(h => h.at < from).slice(-1);
    // "veľkú pizzu napoly a k tomu každý jedno pivo": delí sa len to, čo je pred slovom "napoly"
    const before = mine.filter(h => h.at < shared.index), each = work.search(/\bkazd\w*\b/);
    (/^(?:napoly|na |pol na)/.test(shared[0]) && before.length ? before : mine).filter(h => each < 0 || h.at < each)
      .forEach(h => { if (!h.weighed && h.count >= 1) { h.grams = Math.round(h.grams / people); h.sized = true; } });
    quantified = true;
  }

  const open = hits.filter(h => !h.weighed && !h.item.drink);
  if (total && open.length) {
    const all = (parseNumber(total[1]) ?? 0) * (/^k/.test(total[2]) ? 1000 : /^d/.test(total[2]) ? 10 : 1), sum = open.reduce((s, h) => s + h.grams, 0);
    if (all >= 100 && all <= 2500) { open.forEach(h => { h.grams = Math.round(h.grams * all / sum); h.explicit = h.weighed = true; }); quantified = true; }
  }

  // množstvá priradené rozpoznaným jedlám už nepatria k ničomu neznámemu
  used.forEach(k => { out = blank(out, toks[k].i, toks[k].t.length); });

  return { hits, quantified, estimated: hits.some(h => !h.explicit && !h.item.custom), work: out };
}

export function foodEntry(hit: FoodHit, meal: MealType, date?: string): any {
  if (hit.item.custom) {
    const count = round(hit.grams / 100, 2);
    return {
      name: count === 1 ? hit.item.name : `${hit.item.name} ×${String(count).replace('.', ',')}`,
      calories: Math.round(hit.item.kcal * count), protein: 0, carbs: 0, fats: 0,
      mealType: meal, category: 'food', date
    };
  }
  const k = hit.grams / 100;
  const calories = Math.round(hit.item.kcal * k * hit.factor);
  const extraFat = (calories - hit.item.kcal * k) / 9;
  return {
    name: `${hit.item.name}${hit.tag} (${hit.grams} ${hit.item.drink ? 'ml' : 'g'})`,
    calories,
    protein: round(hit.item.protein * k, 1),
    carbs: round(hit.item.carbs * k, 1),
    fats: round(Math.max(0, hit.item.fats * k + extraFat), 1),
    mealType: meal,
    category: hit.item.drink ? 'drink' : 'food',
    date
  };
}

export const EAT_VERB = /\b(zjedol|zjedla|jedol|jedla|zjedli|vypil|vypila|pil som|pila som|ranajkoval\w*|obedoval\w*|veceral\w*|desiatoval\w*|olovrantoval\w*|papal\w*|zhltol|zhltla|dojedol|dojedla|najedol|najedla|schrumal\w*|vyjed(?:ol|la)|dopil|dopila|spucoval\w*|sprasknul\w*|spraskal\w*|natrepal\w*|zblajzol|zblajzla|do mna sup|padl[aoi] (?:mi )?(?:pri|za|do))\b/;
export const LOG_VERB = /\b(mal som|mala som|mal som si|som si dal\w*|som mal|som mala|som si daval\w*|dal som si|dala som si|daval\w* som si|zapis|zapisat|pridaj|pridat|zaznamenaj|zaznac|uloz|dnes som mal\w*|bolo na|bol na|bola na|dopln|doplnit|dopis|dopisat|pripis|pripisat|zaloguj|zalogovat|zarataj|zapocitaj|nahod|prihod|hod mi tam|hod tam)\b/;

export const FILLER = new Set(('som si sa mi ma to ten ta tu tam a aj i s so z zo na v vo do po pri k ku od pre len iba este uz dnes vcera rano vecer potom ' +
  'zjedol zjedla jedol jedla mal mala dal dala vypil vypila bol bola bolo dobre velmi trochu trosku pol nieco nejaky nejaku nejake ' +
  'ranajky obed veceru veceri desiatu olovrant tanier porcia porciu misku kus kusok velky velku velke maly malu male ' +
  'prosim prosim ta dakujem diky vsetko celkom fakt naozaj konecne akurat prave super potom teraz hned znova opat stale vobec zase aspon asi tak cca ' +
  'priblizne okolo ale lebo pretoze takze ked kde aby bez okrem namiesto vlastne nakoniec skoro uplne cele cely cela celu jeho jej moj moja moje svoj ' +
  'jem pijem dam davam davala daval beriem ahoj cau hej ano jasne okay toho tej tom tym tych tie tieto nic neviem viem chcel chcela viac menej vela malo ' +
  'nejaka nejakej nejakeho taky taka take ten isty druhy prvy ozaj spolu dokopy boli sme mame mam jesm jsem jeden jedna jedno boli by').split(' '));

/** Koľko slov v texte ostalo nerozpoznaných (po vymaskovaní známych jedál). */
export function unknownWords(work: string): number {
  return tokens(work).filter(t => t.length >= 4 && !FILLER.has(t) && !/^\d/.test(t) &&
    !UNITS.has(stem(t)) && !FRIED_RE.test(t) && !COOKING_RE.test(t) && !/^(zapek|pecen|varen|dusen|grilovan|domac|cerstv|special|babkin|mamin)/.test(t)).length;
}

/** Slová z otázok typu "koľko kalórií má…", ktoré nie sú názvom jedla. */
export const LOOKUP_WORDS = /^(kolko|ake|aky|aka|aku|maju|obsahuj|bielkovin|protein|sacharid|tuk|cukr|hodnot|nutricn|zlozen|gram|porci|kusok|kus)/;

/** Spôsob prípravy ("na grile", "pečené") nie je názov jedla. */
export const COOKING_RE = /^(gril|ugril|pecen|upecen|pecie|varen|uvaren|dusen|uduse|opekan|opecen|zapekan|zapecen|surov|cerstv|domac|tepl|studen|rozmrazen|natvrd|namakk|natrhan|nakrajan|instantn)/;

export const NOT_FOOD = /^(z?vracia|vyvracia|hodin|minut|sekund|dn|den|tyzd|mesiac|rok|krat|raz|kg|km|kcal|kalori|percent|eur|krok|seri|opakovan)/;

export function isContentWord(t: string): boolean {
  return t.length >= 3 && /^[a-z]/.test(t) && !FILLER.has(t) && !isCommon(t) && parseNumber(t) === null &&
    !UNITS.has(stem(t)) && SIZE_EXACT[t] === undefined && SIZE_STEMS[stem(t)] === undefined &&
    !NOT_FOOD.test(t) && !FRIED_RE.test(t) && !EAT_VERB.test(t) && !COOKING_RE.test(t);
}

export interface UnknownItem {
  token: string;
  /** Slovo a až dve nasledujúce slová – na hľadanie v katalógu ("tatranku lieskovoorieskovu"). */
  words: string[];
  count: number;
  unit: boolean;
  /** Presné množstvo v g / ml, ak ho používateľ uviedol. */
  grams?: number;
}

export function followingWords(t: string[], from: number): string[] {
  const words: string[] = [];
  for (let k = from; k < t.length && words.length < 3; k++) {
    if (!isContentWord(t[k])) break;
    words.push(t[k]);
  }
  return words;
}

/** Nerozpoznané položky, pri ktorých používateľ uviedol množstvo: "46 g tribitku", "kofila 1 ks". */
export function unknownItems(work: string): UnknownItem[] {
  const t = tokens(work);
  const out: UnknownItem[] = [];
  for (let i = 0; i < t.length; i++) {
    const n = parseNumber(t[i]);
    if (n !== null) {
      let j = i + 1;
      const u = j < t.length ? UNITS.get(stem(t[j])) : undefined;
      if (u) j++;
      if (j < t.length && isContentWord(t[j])) {
        const words = followingWords(t, j);
        out.push({
          token: t[j], words, count: u && u.kind === 'amount' ? 1 : n, unit: !!u,
          grams: u && u.kind === 'amount' ? n * u.value : undefined
        });
        i = j + words.length - 1;
      }
    } else if (isContentWord(t[i]) && i + 2 < t.length && parseNumber(t[i + 1]) !== null &&
               UNITS.get(stem(t[i + 2]))?.kind === 'piece') {
      out.push({ token: t[i], words: [t[i]], count: parseNumber(t[i + 1]) as number, unit: true });
      i += 2;
    }
  }
  return out;
}

/** Hľadá v katalógu od najkonkrétnejšej po najvšeobecnejšiu kombináciu slov. */
export function catalogFind(words: string[]): FoodItem | null {
  const clean = words.filter(isContentWord);
  if (!clean.length) return null;
  const all = searchCatalog(clean.slice(0, 4));
  if (all || clean.length === 1) return all;
  // jedno slovo navyše ("monte čokoládové") nevadí, keď zvyšok tvorí názov
  return searchCatalog(clean.slice(0, Math.max(1, Math.min(3, clean.length - 1))));
}

export function catalogHit(item: FoodItem, count: number, grams?: number): FoodHit {
  return {
    item, grams: Math.round(grams ?? count * (item.piece ?? item.portion)),
    factor: 1, tag: '', explicit: grams !== undefined, sized: false, count, at: 0, end: 0
  };
}

/** Nájde slovo v pôvodnej správe (s diakritikou) podľa jeho normalizovanej podoby. */
export function originalWord(original: string, token: string): string {
  const word = original.split(/\s+/).map(w => w.replace(/[.,!?:;()"„“]+/g, '')).find(w => norm(w) === token) || token;
  return word[0].toUpperCase() + word.slice(1);
}

/** Názov zapísaného jedla bez množstva: "Rožok (86 g)" → "Rožok", "Kebab ×2" → "Kebab". */
export const baseName = (name: string) => String(name || '').replace(/ ?\([^)]*\)$/, '').replace(/ ×[\d,.]+$/, '').replace(/, (vyprážané|light)$/, '');
