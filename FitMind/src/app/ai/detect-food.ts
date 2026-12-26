import { CoachContext } from './context';
import {
  COOKING_RE, EAT_VERB, FRIED_RE, FoodHit, LIGHT_RE, UNITS, blank, catalogFind, catalogHit, customIndex, findFoods, foodEntry, isContentWord,
  originalWord, prepareFood, unknownItems
} from './food-text';
import { refineByBrand } from './food-catalog';
import { Parse, entryDate, mealByHour, note } from './parse';
import { norm, parseNumber, round, stem, tokens } from './text';

/** Číta zjedené jedlo a pitie: čo tréner pozná, čo nájde v katalógu a na čo sa musí opýtať. */

/** Odhad pre jedlo, ktoré nie je v databáze – podľa toho, o aký typ jedla ide. */
const GUESSES: Array<{ match: RegExp; type: string; kcal: number; p: number; c: number; f: number }> = [
  { match: /polievk|vyvar|boršč|borsc/, type: 'polievka', kcal: 180, p: 9, c: 18, f: 7 },
  { match: /privar|kasa|kase|kasu/, type: 'prívarok alebo kaša', kcal: 330, p: 13, c: 42, f: 10 },
  { match: /salat/, type: 'šalát', kcal: 280, p: 10, c: 15, f: 19 },
  { match: /pizz/, type: 'pizza', kcal: 850, p: 35, c: 105, f: 30 },
  { match: /cestovin|spaget|rezanc|penne|lasag|noky|gnocch|tagliat|fusill/, type: 'cestovinové jedlo', kcal: 620, p: 24, c: 78, f: 22 },
  { match: /rizot|ryz/, type: 'jedlo s ryžou', kcal: 520, p: 26, c: 65, f: 15 },
  { match: /burger|sendvic|baget|toast|wrap|tortill|hot ?dog|panini|chlebic/, type: 'sendvič alebo burger', kcal: 480, p: 22, c: 45, f: 22 },
  { match: /kolac|zakus|tort|buchta|strudl|dezert|susien|kremes|palacink|lievanc|sisk|donut|muffin|brownie/, type: 'dezert', kcal: 360, p: 6, c: 48, f: 16 },
  { match: /smoothie|shake|koktail|koktejl|napoj|limonad/, type: 'nápoj', kcal: 180, p: 3, c: 36, f: 2 },
  { match: /mas|rezen|steak|stehn|kridel|rebr|pecen|gulas|perkelt|paprikas|ragu|rolad|katuv|placka|soté|sote|plnen/, type: 'mäsité hlavné jedlo', kcal: 620, p: 38, c: 45, f: 30 },
  { match: /ryb|losos|tresk|pstruh|kapor|zubac/, type: 'rybie jedlo', kcal: 480, p: 35, c: 35, f: 22 },
  { match: /zemiak|knedl|halusk|pirohy|strapack|placky/, type: 'múčne alebo zemiakové jedlo', kcal: 580, p: 16, c: 80, f: 20 },
  { match: /tycink|keks|cukrik|cokolad|sladkost|zmrzlin|nanuk/, type: 'sladkosť', kcal: 230, p: 3, c: 30, f: 11 },
  { match: /baklazan|cuket|zelenin|karfiol|brokolic|spenat|hrib|sampin|tekvic|kapust|fazulk|sparg/, type: 'zeleninové jedlo', kcal: 320, p: 10, c: 28, f: 18 }
];

export function askCalories(name: string, count: number): string {
  return `„${name}“ ešte nepoznám. Koľko to má kalórií${count > 1 ? ' na jeden kus' : ''}? ` +
    'Napíš mi len číslo (napríklad „240“) a nabudúce si to už budem pamätať.';
}

/** Z pôvodnej správy vytiahne názov jedla bez slovies a čísel. */
function dishName(original: string): string {
  const name = original
    .replace(/(?:\b[1-9][.,\s]\d{3}|\d+(?:[.,]\d+)?)\s*(kcal|kal\w*)/gi, ' ')
    .replace(/^\s*(dnes|včera|vcera|predvčerom)?\s*(na\s+(raňajky|ranajky|obed|večeru|veceru|desiatu|olovrant)\s+)?(som\s+)?(si\s+)?(zjedol|zjedla|jedol|jedla|mal|mala|dal|dala|vypil|vypila|zapíš|zapis|pridaj)?(\s+som)?(\s+si)?(\s+mi)?/i, ' ')
    .replace(/\b(na\s+(raňajky|ranajky|obed|večeru|veceru|desiatu|olovrant))\b/gi, ' ')
    .replace(/[.,!?:;()]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return name ? name[0].toUpperCase() + name.slice(1) : 'Jedlo';
}

/** Bežné slová, ktoré v opise jedla nie sú jeho názvom. */
const NOT_DISH = /^(?:pocuj\w*|hanb\w*|umier\w*|minul\w*|chrumkam|chrumkal\w*|skoric\w*|korenin\w*|koreni\w*|bazalk\w*|oregan\w*|petrzlen\w*|kurkum\w*|vanilk[ayu]|vanilkou|odhryz\w*|plech\w*|svoj\w*|bench\w*|benc\w*|drep\w*|mrtv\w*|zhyb\w*|klik[yov]*|squat\w*|deadlift\w*|celiak\w*|celiat\w*|alergi\w*|intoleranc\w*|intolerant\w*|prestat|prestal\w*|odolat|odolal\w*|pauz\w*|prestavk\w*|kupel\w*|sprch\w*|oddych\w*|voln\w*|ciel\w*|predsavzat\w*|saun\w*|masaz\w*|rande|stretnut\w*|skusk\w*|problem\w*|naladu|cas|casu|chvilk\w*|spanok|sprav\w*|telefon\w*|liek\w*|tablet\w*|vitamin\w*|chut\w*|dobr\w*|vyborn\w*|skvel\w*|hladn\w*|sladk\w*|slan\w*|horuc\w*|tepl\w*|studen\w*|doma|domov|prac\w*|skol\w*|restaur\w*|jedaln\w*|obchod\w*|kantin\w*|bufet\w*|kaviarn\w*|mest\w*|akci\w*|oslav\w*|narodenin\w*|svadb\w*|navstev\w*|vianoc\w*|sviatk\w*|obal\w*|etiket\w*|napisan\w*|jedalnic\w*|hlad\w*|hladn\w*|najest\w*|plny|plna|kalor\w*|bielkov\w*|kamo\w*|kolega\w*|kolegy\w*|rodin\w*|manzel\w*|priatel\w*|frajer\w*|babk\w*|mam[aeuyo]\w*|kancelari\w*|zmen[aeuy]|cest[aeuy]|rychl\w*|pomal\w*|zdrav\w*|nezdrav\w*|normaln\w*|obycajn\w*|klasick\w*|domac\w*|cerstv\w*|vela|nic|ziad\w*|jedl[aoeu]?|jedlom|jedal|obed\w*|vecer\w*|ranajk\w*|desiat\w*|olovrant\w*|snack\w*|hodin\w*|den|dni|noc\w*|raz|krat|menu|happy|mekac\w*|mcdonald\w*|kfc|bistr\w*|kuchyn\w*|tanier\w*|zvysok|zvysk\w*|chvil\w*|okrem|spolu|trening\w*|cvicen\w*|telk\w*|televiz\w*|film\w*|kin[ao]\w*|hodink\w*|vah[auey]|vod[aouy])$/;
const VERB = /^(?:(?!salat|granat|muskat|biskvit|rakyt)\w{2,}[aeiy]t|\w{2,}(?:[aeiyou]l[aoi]?|[aei]me|[aei]te|ujem?|uju|avam|ieval\w*)|som|sme|bol|bola|bolo|mam|mame|idem|viem|neviem|isla|sla|siel|isiel|nasla|niesla|mohl\w*|sadla|spadla|prisla|prisiel|odisla|presla|dosla|zasla|chce|chcem|citim|myslim|priznam|dufam)$/;

/** "Minulý", "hlbokého", "umieram": prídavné meno ani sloveso samo jedlom nie je. */
const TRAIT_WORD = /(?:ý|ého|ému|ých|ými|ím|iem|ujem|ejší|ejšia|ejšie|(?:^|[^l])ám)$/i;
// ani zvratné sloveso ("vraciam sa", "trasú sa mi") nie je jedlo
const nameless = (words: string[], original: string) => words.every(w => TRAIT_WORD.test(originalWord(original, w)) || ` ${norm(original)} `.includes(` ${w} sa `));

/** Časti vety bez rozpoznaného jedla, ktoré vyzerajú ako názov jedla. */
function unknownDishes(text: string, hits: FoodHit[], ate: boolean): string[][] {
  const out: string[][] = [];
  const re = /[^;]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let from = m.index;
    for (const part of m[0].split(/( a | aj | plus | i | potom | k tomu )/)) {
      const start = from, end = from + part.length;
      from = end;
      if (hits.some(h => h.at >= start && h.at < end)) continue;
      // "v práci", "u mamy", "od babky", "na cestu", "s kamoškou" hovorí o okolnostiach
      const clean = part.replace(/\b(?:v|vo|u|od|pri|pre|cez|kvoli|z|zo|do|k|ku|za|pod|nad|medzi|pred|po|na|s|so) (?:\w+(?:ej|om|ych|ym|ou|im) )?\w+/g, all => EAT_VERB.test(all) ? all : ' ');
      const all = tokens(clean);
      if (all.some(w => VERB.test(w) && !EAT_VERB.test(w) && !/^(som|sme|mam|mal|mala|mali|dal|dala|bol|bola|bolo)$/.test(w))) continue;
      const words = all.filter(w => isContentWord(w) && !NOT_DISH.test(w) && !VERB.test(w));
      if (words.length && words.length <= 5 && (ate || words.length <= 3) && words.some(w => w.length >= 4)) out.push(words);
    }
  }
  return out;
}

/** Slová, ktoré môžu byť názvom jedla. */
export const dishWords = (text: string) => tokens(text).filter(w => isContentWord(w) && w.length >= 4 && !NOT_DISH.test(w) && !VERB.test(w));

const SHOP = /\b(?:v|vo|z|zo) (?:bill\w*|lidl\w*|tesc\w*|kaufland\w*|coop\w*|penny|terne|terna|fresh\w*|albert\w*|jednot\w*|krajn\w*|metre|metra|potravin\w*|obchod\w*)\b/g;
/** Slová tesne vedľa jedla v tej istej časti vety, možno značka. */
function beside(text: string, h: FoodHit, hits: FoodHit[]): string[] {
  if (h.item.catalog || h.item.custom || !h.end) return [];
  const split = /;| (?:a|aj|s|so|k|ku|plus|i|na|v|vo|z|zo|do|bez|potom) /;
  // slová pri inom jedle a pred číslom patria tomu druhému: "skyr vanilkový 140 g, hrsť čučoriedok"
  const from = Math.max(0, ...hits.filter(x => x !== h && x.end && x.end <= h.at).map(x => x.end));
  const to = Math.min(text.length, ...hits.filter(x => x !== h && x.end && x.at >= h.end).map(x => x.at));
  // "kúpila som si v Bille bagetu": obchod je miesto, nie značka
  const before = (text.slice(from, h.at).replace(SHOP, ' ; ').split(split).pop() || '').replace(/^.*\d\S*(?: (?:g|ml|kg|l|dcl|dkg|ks|x)\b)?/, ''), after = text.slice(h.end, to).replace(SHOP, ' ; ').split(split)[0];
  return tokens(`${before} ${after}`.replace(/\b(?:od|znack\w*|firmy)\b/g, ' ')).filter(w => isContentWord(w) && !NOT_DISH.test(w) && !VERB.test(w)).slice(0, 2);
}

interface Kcal { index: number; length: number; value: number; each: boolean; per100: boolean; total: boolean; }

/** Kalórie, ktoré používateľ sám uviedol: "po 95 kcal", "420 kcal na 100 g", "spolu 800 kcal". */
function readKcal(p: Parse): Kcal[] {
  const out: Kcal[] = [];
  const re = /\b((?:po|kazd\w*|jed[ea]n\w*|jedno|spolu|dokopy|celkovo|to bolo|vsetko) )?((?:ma |mal[aoi]? |je |asi |cca |okolo |tak |priblizne )*)(\d+(?:\.\d+)?) *(?:kcal|kalori\w*|kal)\b(?: *(na|v|za) (?:(100|sto) *(?:g|gram\w*|ml)\b|(kus|jeden|jednu|ks)\w*))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(p.work))) {
    const before = p.work.slice(Math.max(0, m.index - 18), m.index);
    const per = /\b(?:na|v) (?:100|sto) *(?:g|gram\w*|ml)\b(?: (?:ma|je|mal[aoi]?|to|bolo))* *$/.exec(before);
    const from = per ? m.index - (before.length - per.index) : m.index, end = m.index + m[0].length;
    out.push({
      index: from, length: end - from, value: parseFloat(m[3]), per100: !!m[5] || !!per,
      each: /^(po|kazd|jed)/.test(m[1] || '') || !!m[6], total: /^(spolu|dokopy|celkovo|vsetko)/.test(m[1] || '')
    });
  }
  out.forEach(k => { p.work = blank(p.work, k.index, k.length); });
  return out;
}

function setKcal(entry: any, value: number): void {
  const scale = entry.calories > 0 ? value / entry.calories : 1;
  entry.calories = Math.round(value);
  (['protein', 'carbs', 'fats'] as const).forEach(key => entry[key] = round(entry[key] * scale, 1));
}

export function detectFood(p: Parse, ctx: CoachContext, original: string): void {
  p.work = prepareFood(p.work, p.before);
  const kcals = readKcal(p);
  const explicitKcal = kcals.length ? kcals[0].value : null;

  const scan = findFoods(p.work, customIndex(ctx.customFoods));
  const hits = scan.hits;
  // "guláš som zjedol dvakrát"
  const times = hits.length === 1 && !hits[0].explicit && !hits[0].sized && p.ate ? /\b(dva|tri)krat\b(?! (?:za|do|v|den|tyz|mes|roc|viac|tolko|menej|tak|vacs))/.exec(p.full) : null;
  if (times) { hits[0].grams = (hits[0].grams || hits[0].item.portion) * (times[1] === 'dva' ? 2 : 3); hits[0].sized = true; }
  const mealWord = p.meal;
  const hasVerb = p.ate || p.logs;
  const lookup = /\b(kolko|ake|aka|aku|ma|maju|obsahuj\w*)\b.*\b(kalori\w*|kcal|bielkovin|protein\w*|sacharid\w*|tuk\w*|cukr\w*|hodnot\w*)\b/.test(p.full) && !hasVerb && !mealWord && !(kcals.length && !p.question);
  const wantsLog = !p.future && !lookup && !p.question && (hasVerb || !!mealWord || scan.quantified || explicitKcal !== null || p.listing
    // "včera rožok" áno, "minulú nedeľu som svokre naservírovala prsia" nie
    || p.dated && p.when.daysAgo > 0 && tokens(p.full).length <= 6 + hits.length * 2 && !/\b(?:kup|var|uvar|navar|piek|upiek|napiek|naserv|pripravo|pripravi|objedna|darova|priniesl|doniesl)\w*l[aio]?\b/.test(p.full));

  const meal = mealWord || mealByHour(ctx.now.getHours());
  const date = entryDate(ctx, p.when, meal);
  const save = (h: FoodHit, kcal?: number) => {
    const e = foodEntry(h, meal, date);
    if (kcal !== undefined) setKcal(e, kcal);
    p.actions.push({ kind: 'save', type: 'food', label: e.name, data: e });
    note(p, `${e.category === 'drink' ? '🥤' : '🍽️'} ${e.name} – ${e.calories} kcal` + (e.protein >= 1 ? `, bielkoviny ${Math.round(e.protein)} g` : ''), meal);
  };

  // jedna značka patrí jednému jedlu: "jogurt Activia jahoda" je jeden jogurt, jahoda je príchuť
  const branded = new Set<string>(), flavours = new Set<FoodHit>();
  if (wantsLog) hits.forEach((h, i) => {
    if (flavours.has(h)) return;
    const words = beside(p.work, h, hits).filter(w => !branded.has(w));
    const exact = words.length ? refineByBrand(words, h.item, tokens(p.work.slice(h.at, h.end))[0]) : null;
    if (!exact) return;
    const next = hits[i + 1], gap = next && next.end ? tokens(p.work.slice(h.end, next.at)) : [];
    if (next && !next.explicit && !next.sized && gap.length && gap.every(w => words.includes(w)) && next.item.kcal < 100 && !next.item.drink && h.item.kcal < 150) flavours.add(next);
    words.forEach(w => branded.add(w));
    h.item = exact;
    h.brand = true;
    if (!h.explicit) h.grams = Math.round(exact.piece ?? exact.portion);
    words.forEach(w => { scan.work = scan.work.replace(new RegExp('\\b' + w + '\\b'), ' '.repeat(w.length)); });
    p.fromCatalog = true;
  });

  if (flavours.size) hits.splice(0, hits.length, ...hits.filter(h => !flavours.has(h)));

  // položka s množstvom, ktorú nepoznám → nezahodiť ju potichu, ale opýtať sa
  const strong = p.ate || hits.length > 0 || /\b(dal\w* som si|som si dal\w*|dam si|davam si)\b/.test(p.full);
  const unknown = wantsLog && explicitKcal === null
    ? unknownItems(scan.work).filter(u => (strong || u.unit) && !NOT_DISH.test(u.token) && !VERB.test(u.token) && (u.unit || !nameless(u.words, original)))
    : [];
  // najprv sa pozri do katalógu produktov, až potom sa pýtaj
  for (let k = unknown.length - 1; k >= 0; k--) {
    const found = catalogFind(unknown[k].words);
    if (!found) continue;
    hits.push(catalogHit(found, unknown[k].count, unknown[k].grams));
    unknown[k].words.forEach(w => { scan.work = scan.work.replace(new RegExp('\\b' + w + '\\b'), ' '.repeat(w.length)); });
    p.fromCatalog = true;
    unknown.splice(k, 1);
  }

  // jedlá bez množstva, ktoré v databáze nie sú: "rožok, bibimbap a čaj"
  const guesses: Array<{ words: string[]; guess: typeof GUESSES[number] }> = [];
  if (wantsLog && !unknown.length && explicitKcal === null && (hits.length > 0 || p.ate)) {
    const taken = new Set(hits.filter(h => h.item.catalog).flatMap(h => tokens(h.item.name)));
    // "v jedálni zas málo mäsa" je sťažnosť, nie jedlo
    for (const words of unknownDishes(scan.work.replace(/\b(?:zas\w* |opat )?(?:malo|primalo|vela|privela) (?:mas\w*|omack\w*|zelenin\w*|syra)\b/g, w => ' '.repeat(w.length)), hits, p.ate)) {
      if (words.every(w => taken.has(w))) continue;
      const found = catalogFind(words);
      if (found) { hits.push(catalogHit(found, 1)); p.fromCatalog = true; p.estimated = true; continue; }
      const guess = GUESSES.find(g => g.match.test(words.join(' ')));
      if (guess && hits.length) { guesses.push({ words, guess }); continue; }
      if (hits.length && words.length <= 2 && !p.pending && !nameless(words, original)) unknown.push({ token: words[words.length - 1], words, count: 1, unit: false });
    }
  }
  if (unknown.length) {
    const name = originalWord(original, unknown[0].token);
    p.pending = { name, count: unknown[0].count, meal, date };
    p.asks.push(askCalories(name, unknown[0].count));
    if (!hits.length) return;
  }

  // "baklažánový nákyp s paradajkou": rozpoznaná je len drobnosť z neznámeho hlavného jedla
  const side = hits.length > 0 && hits.every(h => !h.explicit && !h.item.custom && /\b(?:s|so|na|vo|v) (?:\w+ )?$/.test(p.work.slice(0, h.at) + (p.work[h.at - 1] === ' ' ? '' : ' '))) ? tokens(scan.work.slice(0, hits[0].at)).filter(w => isContentWord(w) && !NOT_DISH.test(w) && !VERB.test(w) && w.length >= 4) : [];
  const unknownMain = !unknown.length && side.length > 0 && p.ate && explicitKcal === null &&
    hits.reduce((sum, h) => sum + h.item.kcal * h.grams / 100, 0) < 150;

  if (hits.length && wantsLog && !unknownMain) {
    // "5 kg ryže", "-100 g ryže": také niečo sa radšej opýta, než zapíše
    const odd = hits.find(h => h.explicit && (h.grams > (h.item.drink ? 6000 : 3000) || h.item.kcal * h.grams / 100 * h.factor > 4000)) || (explicitKcal !== null && explicitKcal > 6000 ? hits[0] : undefined), minus = /(?:^|\s)[-−–]\d+(?:[.,]\d+)?\s?(?:g|gram\p{L}*|kg|ml|dcl|dl|l|ks|kus\p{L}*|\p{L}{4,})(?!\p{L})/u.exec(original) && !/\d\s?[-−–]\d/.test(original) && !/[:;,]\s*[-−–]\d/.test(original) && /(?:^|\s)(?:som|si|sme|zjed\p{L}*|mal\p{L}*|zapíš|zapis|pridaj|dal\p{L}*)\s+[-−–]\d|^\s*[-−–]\d/iu.test(original);
    if (odd || minus) {
      const h = odd || hits[0], many = explicitKcal !== null && explicitKcal > 6000;
      if (many) {
        p.asks.push(`🤔 Naozaj **${explicitKcal} kcal** (${h.item.name.toLowerCase()})? To je veľa na jedno jedlo, preto som to zatiaľ nezapísal. Napíš mi to ešte raz aj s názvom jedla, napríklad „${h.item.name.toLowerCase()} 650 kcal“.`);
        return;
      }
      const size = h.grams >= 1000 ? `${String(round(h.grams / 1000, 2)).replace('.', ',')} ${h.item.drink ? 'l' : 'kg'}` : `${h.grams} ${h.item.drink ? 'ml' : 'g'}`;
      p.asks.push(odd ? `🤔 Naozaj **${size}** (${h.item.name.toLowerCase()})? To je približne ${Math.round(h.item.kcal * h.grams / 100)} kcal, preto som to zatiaľ nezapísal. Napíš mi množstvo ešte raz, napríklad „${h.item.drink ? '500 ml' : '300 g'}“ aj s názvom jedla. Ak to bolo na viackrát, pošli mi porcie zvlášť.`
        : `🤔 Množstvo so znamienkom mínus neviem zapísať. Koľko to bolo? Napíš napríklad „200 g ryže“. Ak chceš zápis zmazať, napíš, ktoré jedlo mám vymazať.`);
      return;
    }
    // ku ktorému jedlu patrí ktorý údaj o kalóriách
    const own = new Map<FoodHit, number>();
    const total = kcals.find(k => k.total);
    for (const k of kcals) {
      if (k.total && hits.length > 1) continue;
      const placed = hits.filter(h => h.end || hits.length === 1);
      const target = placed.filter(h => h.at <= k.index).sort((a, b) => b.at - a.at)[0] || placed[0];
      if (!target || own.has(target)) continue;
      own.set(target, k.per100 ? k.value * target.grams / 100 : k.each ? k.value * target.count : k.value);
    }
    p.work = scan.work;
    const from = p.actions.length;
    for (const h of hits) save(h, own.get(h));
    for (const { words, guess } of guesses) saveGuess(p, words.map(w => originalWord(original, w).toLowerCase()).join(' '), guess, 1, meal, date);
    if (total && hits.length > 1) {
      const entries = p.actions.slice(from).map(a => (a as any).data), sum = entries.reduce((s, e) => s + e.calories, 0);
      entries.forEach((e, i) => { setKcal(e, total.value * e.calories / Math.max(1, sum)); p.notes[p.notes.length - entries.length + i].text = `${e.category === 'drink' ? '🥤' : '🍽️'} ${e.name} – ${e.calories} kcal`; });
    } else if (scan.estimated && !kcals.length) p.estimated = true;
    return;
  }

  // neznáme jedlo s uvedenými kalóriami: "zjedol som langoš 600 kcal"
  if (!hits.length && explicitKcal !== null && explicitKcal > 0 && explicitKcal < 6000 && wantsLog) {
    if (p.actions.some(a => a.kind === 'save' && a.type === 'exercise') && !p.ate) return;
    // "hodinky hlásia 720 kcal", "denne 3 jedlá, 2000 kcal" nie je jedlo
    if (/\b(?:hodink\w*|naram\w*|garmin\w*|appk\w*|aplikaci\w*|tvrdi\w*|hlasi\w*|denne|limit\w*|ciel\w*|spalil\w*|spalen\w*|vypal\w*|strav\w*|cim|naplnim|vymysli\w*|porad(?:te|is|il\w*)?)\b|\bnieco\b.*\bdo \d/.test(p.full)) return;
    const label = dishName(original);
    const count = kcals[0].each ? parseNumber(tokens(p.work).find(w => parseNumber(w) !== null)) ?? 1 : 1;
    const amount = /(\d+(?:\.\d+)?) ?(g|ml)\b/.exec(p.work);
    const calories = Math.round(kcals[0].per100 ? explicitKcal * (amount ? +amount[1] : 100) / 100 : explicitKcal * count);
    const data = { name: label, calories, protein: 0, carbs: 0, fats: 0, mealType: meal, category: 'food', date };
    p.actions.push({ kind: 'save', type: 'food', label, data });
    note(p, `🍽️ ${label} – ${data.calories} kcal`, meal);
    if (label.split(' ').length <= 3 && !/^(Jedlo|Obed|Večera|Raňajky|Desiata|Olovrant)/.test(label) && !kcals[0].per100) {
      p.actions.push({ kind: 'learn', food: { name: label, calories: Math.round(calories / count) } });
      p.tips.push(`Zapamätal som si: ${label} = ${Math.round(calories / count)} kcal. Nabudúce stačí napísať názov.`);
    }
    return;
  }

  // jedlo mimo databázy: odhadni ho podľa typu, nech používateľ nemusí nič počítať
  if ((!hits.length || unknownMain) && p.ate && !p.question && !p.future && (unknownMain || !p.actions.some(a => a.kind === 'save' && a.type !== 'food'))) {
    const dishes = unknownDishes(scan.work, [], true), words = unknownMain ? side : dishes[0] || [];
    if (!words.length) return;
    const fromCatalog = catalogFind(words);
    if (fromCatalog) {
      p.fromCatalog = true;
      p.estimated = true;
      // "activia jogurt" – značka spresňuje všeobecné slovo, nie je to ďalšie jedlo
      const separate = /\b(a|aj|plus|potom|navyse|k tomu)\b|;/.test(p.work);
      for (const h of [...(hits.length === 1 && !separate ? [] : hits), catalogHit(fromCatalog, 1)]) save(h);
      return;
    }
    const guess = GUESSES.find(g => g.match.test(words.join(' '))) || GUESSES.find(g => g.match.test(p.work));
    if (!guess && !unknownMain) {
      // neznáme jedlo bez opory: radšej sa opýtať, než si vymyslieť číslo
      const name = words.map((w, i) => i ? originalWord(original, w).toLowerCase() : originalWord(original, w)).join(' ');
      p.pending = { name, count: 1, meal, date };
      p.asks.push(askCalories(name, 1));
      return;
    }
    let size = 1;
    if (/dve porcie|dvojit|dvojnasob/.test(p.work)) size = 2;
    else if (/velk|poriadn|obrovsk|vela/.test(p.work)) size = 1.4;
    else if (/pol porcie|polovic/.test(p.work)) size = 0.5;
    else if (/\bmal[yaeu]\b|mens|trochu|kusok/.test(p.work)) size = 0.7;
    // z celej vety názov jedla nebude
    const said = dishName(original), short = said.split(' ').length <= 5 ? said : words.map((w, i) => i ? originalWord(original, w).toLowerCase() : originalWord(original, w)).join(' ');
    saveGuess(p, short, guess || { type: 'bežné hlavné jedlo', kcal: 600, p: 28, c: 60, f: 25 }, size, meal, date);
  }
}

function saveGuess(p: Parse, name: string, base: { type: string; kcal: number; p: number; c: number; f: number }, size: number, meal: any, date?: string): void {
  const label = name ? name[0].toUpperCase() + name.slice(1) : 'Jedlo';
  const data = {
    name: `${label} (odhad)`,
    calories: Math.round(base.kcal * size),
    protein: Math.round(base.p * size), carbs: Math.round(base.c * size), fats: Math.round(base.f * size),
    mealType: meal, category: base.type === 'nápoj' ? 'drink' : 'food', date
  };
  p.actions.push({ kind: 'save', type: 'food', label: data.name, data });
  note(p, `🍽️ ${label} – približne ${data.calories} kcal`, meal);
  p.tips.push(`„${label}“ v databáze nemám, preto som ho odhadol ako ${base.type} v bežnej porcii. ` +
    'Ak poznáš presnejšie číslo, napíš napríklad „malo to 450 kcal“ a opravím to.');
}
