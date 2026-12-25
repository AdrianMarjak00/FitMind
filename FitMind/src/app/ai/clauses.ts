import { norm } from './text';

/**
 * Rozdelí správu na časti, ktoré patria k sebe: ku ktorému dňu a jedlu, či ide
 * o mňa alebo o niekoho iného, či sa to stalo, alebo je to len plán či zápor.
 *
 * „Na raňajky rožok, na obed guláš a včera večer pizza“ sú tri časti.
 * „Manžel zjedol pizzu, ja len šalát“ sú dve a prvá sa nezapisuje.
 */

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface When { daysAgo: number; label: string; }

export interface Segment {
  /** normalizovaný text; hranice viet a čiarky sú samostatné „;“ */
  text: string;
  /** pôvodný text s diakritikou */
  raw: string;
  when: When;
  /** používateľ deň naozaj povedal */
  dated: boolean;
  meal: Meal | null;
  /** nič nezapisovať: zápor, niekto iný, len kúpené či uvarené */
  skip: '' | 'negated' | 'other' | 'cooked' | 'habit';
  question: boolean;
  future: boolean;
}

const TODAY: When = { daysAgo: 0, label: 'dnes' };
const WEEKDAYS: Array<[RegExp, string]> = [
  [/\b(?:v|cez|minulu|tuto) nedel[uai]\b/, 'v nedeľu'], [/\b(?:v|cez|minuly) pondel(?:ok|ka)\b/, 'v pondelok'],
  [/\b(?:v|cez|minuly) utor(?:ok|ka)\b/, 'v utorok'], [/\b(?:v|cez|minulu) stred[uay]\b/, 'v stredu'],
  [/\b(?:vo?|cez|minuly) stvrt(?:ok|ka)\b/, 'vo štvrtok'], [/\b(?:v|cez|minuly) piat(?:ok|ka)\b/, 'v piatok'],
  [/\b(?:v|cez|minulu) sobot[uay]\b/, 'v sobotu']
];
const MONTHS = ['januar', 'februar', 'marec|marca', 'april', 'maj', 'jun', 'jul', 'august', 'september|septembra', 'oktober|oktobra', 'november|novembra', 'december|decembra'];
export const NUMBER_IN_DAYS = /\bpred (\d+|jednym|dvoma|dvomi|troma|tromi|styrmi|piatimi|siestimi)? ?(?:dnami|dnom)\b/;
const DAY_WORDS: Record<string, number> = { jednym: 1, dvoma: 2, dvomi: 2, troma: 3, tromi: 3, styrmi: 4, piatimi: 5, siestimi: 6 };

/** Deň, o ktorom text hovorí, alebo null, keď ho nespomína. */
export function findWhen(text: string, now: Date, raw = text): When | null {
  if (/\bpredvcer/.test(text)) return { daysAgo: 2, label: 'predvčerom' };
  if (/\bvcera|\bvcerajs|\bvceraj/.test(text)) return { daysAgo: 1, label: 'včera' };
  const ago = NUMBER_IN_DAYS.exec(text);
  if (ago) {
    const n = ago[1] ? DAY_WORDS[ago[1]] || +ago[1] : 1;
    if (n > 0 && n <= 60) return dated(n, now);
  }
  if (/\bpred tyzdnom\b/.test(text)) return dated(7, now);
  for (let d = 0; d < 7; d++) {
    if (!WEEKDAYS[d][0].test(text)) continue;
    const back = (now.getDay() - d + 7) % 7 || 7;
    return { daysAgo: back, label: WEEKDAYS[d][1] };
  }
  const date = /(?:^|[^\d.,])(\d{1,2})\. ?(\d{1,2})\.(?!\d{1,2}\b)/.exec(raw);
  const word = new RegExp(`\\b(\\d{1,2})\\.? (?:${MONTHS.map(m => `(${m})`).join('|')})\\b`).exec(text);
  const day = date ? +date[1] : word ? +word[1] : 0;
  const month = date ? +date[2] : word ? word.slice(2).findIndex(Boolean) + 1 : 0;
  if (day && day <= 31 && month && month <= 12) {
    const then = new Date(now.getFullYear(), month - 1, day), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (then > today) then.setFullYear(then.getFullYear() - 1);
    const back = Math.round((+today - +then) / 86400000);
    if (back <= 60) return back ? dated(back, now) : TODAY;
  }
  if (/\b(dnes|dneska|teraz|prave)\b/.test(text)) return TODAY;
  return null;
}

function dated(daysAgo: number, now: Date): When {
  if (daysAgo === 1) return { daysAgo, label: 'včera' };
  if (daysAgo === 2) return { daysAgo, label: 'predvčerom' };
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
  return { daysAgo, label: `${d.getDate()}. ${d.getMonth() + 1}.` };
}

export function findMeal(text: string): Meal | null {
  // "po obede", "pred večerou" je maškrta medzi jedlami, nie obed
  if (/\b(po|pred|medzi) (obed\w*|vecer\w+|ranajk\w+)\b/.test(text)) return 'snack';
  if (/ranajk|\bfru?stik\w*|\bfristik\w*|\brano\b|na lacno|\bdoobed/.test(text)) return /\bdoobed/.test(text) && !/ranajk|\bfru?stik|\bfristik|\brano\b/.test(text) ? 'snack' : 'breakfast';
  if (/desiat(?!k)|olovrant|snack|maskrt|poobed|popoludni|svacin/.test(text)) return 'snack';
  if (/\bobed|naobed|na obid|\bobid\b/.test(text)) return 'lunch';
  if (/\bvecer(?!nic)|vecera\b|\bveceru\b/.test(text)) return 'dinner';
  return null;
}

/** Slová, ktorými sa začína nové jedlo dňa. Píšu sa s diakritikou aj bez nej. */
const MEAL_START = /(?:na|k|ku)\s+(?:fr[uúiý]?[sš]tik\p{L}*|raňajk\p{L}*|ranajk\p{L}*|obedu?|desiat\p{L}*|olovrant\p{L}*|večer\p{L}+|vecer\p{L}+)(?!\p{L})|(?:raňajky|ranajky|obed|večera|vecera|desiata|olovrant)\s*[:\-–]|(?:ráno|rano|večer|vecer|poobede|doobeda|naobed)(?!\p{L})/iu;
const DAY_START = /(?:včera|vcera|dneska|dnes|predvčerom|predvcerom|zajtra)(?!\p{L})/iu;
const JOIN = /^(?:\s|,|a|aj|i|plus|potom|ale|tak|no)*$/i;

/** Rozdelí vetu pred každým novým jedlom dňa, prípadne za ním, keď sa píše až po jedle ("rožok na raňajky"). */
function splitMeals(sentence: string): string[] {
  const marks: Array<{ at: number; end: number }> = [];
  // "ráno čaj obed polievka večera nič": bez čiarok aj predložiek sa delí, len keď sú tu aspoň dve jedlá dňa
  const plain = norm(sentence), named = new Set((plain.match(/\b(?:ranajky|rano|desiata|obed|olovrant|vecera|vecer)\b/g) || []).map(w => w.slice(0, 3)));
  const loose = named.size > 1 && !/\b(?:po|pred|medzi|bez|alebo|ci|moj|moja|moje) (?:ranajky|desiata|obed|olovrant|vecera)\b/.test(plain);
  const START = loose ? `${MEAL_START.source}|(?:raňajky|ranajky|desiata|obed|olovrant|večera|vecera)(?!\\p{L})` : MEAL_START.source;
  // spätný pohľad (?<!…) staršie iPhony nepoznajú, preto sa znak pred slovom odráta
  const re = new RegExp(`(^|[^\\p{L}])(?:(?:(?:${DAY_START.source})\\s+)?(?:${START})|(?:${DAY_START.source}))`, 'giu');
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence))) marks.push({ at: m.index + m[1].length, end: m.index + m[0].length });
  if (!marks.length) return [sentence];
  const head = sentence.slice(0, marks[0].at), tail = sentence.slice(marks[marks.length - 1].end);
  const bare = (s: string) => !/\p{L}{3,}/u.test(s.replace(/\p{L}+/gu, w => /^(?:som|si|dal\p{L}*|mal\p{L}*|bol\p{L}*|potom|len|iba|ešte|este)$/iu.test(w) ? '' : w));
  // píše sa jedlo najprv: "rožok na raňajky, guláš na obed"
  if (!bare(head) && bare(tail)) {
    const out: string[] = [];
    let from = 0;
    for (const mark of marks) { out.push(sentence.slice(from, mark.end)); from = mark.end; }
    if (from < sentence.length) out[out.length - 1] += sentence.slice(from);
    return out;
  }
  const out: string[] = [];
  let from = 0;
  for (const mark of marks) {
    const part = sentence.slice(from, mark.at);
    // "nálada dnes tak 4": samotné slovo ešte nie je myšlienka
    if (/^\s*(?:(?:a|moja|môj|moj) )?(?:nálad|nalad|stres|váh|vah|spán|span|krok)\p{L}*\s*$/iu.test(part)) continue;
    if (!JOIN.test(part.replace(/\p{L}+/gu, w => JOIN.test(w) ? '' : 'x'))) { out.push(part); from = mark.at; }
  }
  out.push(sentence.slice(from));
  return out;
}

const OTHERS = 'manzel|manzelka|zena|muz|frajer|frajerka|priatel|priatelka|partner|partnerka|syn|dcera|dcerka|synak|maly|mala|deti|decka|dieta|brat|sestra|segra|mama|mamka|mami|otec|oco|ocko|tato|tatko|rodicia|kolega|kolegyna|kolegovia|kamarat|kamaratka|kamosi|kamos|kamoska|babka|babicka|dedko|dedo|svokra|svokor|pes|macka|sused|susedka|sef|spolubyvajuci|spolubyvajuca|trener|trenerka|on|ona|oni';
/** Niekto iný ako podmet: "manžel zjedol", nie "s manželom" ani "od mamy". */
const OTHER_RE = new RegExp(`(?:^|; |\\ba |\\bale |\\bno )(?:dnes |vcera |rano |vecer |poobede |na \\w+ )*(?:(?:moj|moja|moje|nas|nasa|nase) )?(?:${OTHERS}) (?!som\\b)(?:\\w+ ){0,3}?\\w+(?:l|la|li|lo|je|uje|ju|a|i)\\b`);
/** "ja", "som", "sme" – hovorím už o sebe. */
const ME_RE = /\b(som|sme|ja|mne|vazim|citim|mam|dam|davam|jem|pijem|zapis|pridaj)\b/;

const EAT = /\b(zjedol|zjedla|jedol|jedla|zjedli|vypil|vypila|pil|pila|ranajkoval\w*|obedoval\w*|veceral\w*|desiatoval\w*|olovrantoval\w*|papal\w*|zhltol|zhltla|dojedol|dojedla|najedol|najedla|ochutnal\w*|dal|dala|mal|mala|zobol|zobla|zobkal\w*|schrumal\w*|chrumal\w*)\b/;
const COOKED = /\b(zabalil\w*|nachystal\w*|doniesol|doniesla|priniesol|priniesla|spravil\w*|kupil\w*|nakupil\w*|uvaril\w*|navaril\w*|upiekol|upiekla|napiekol|napiekla|varil\w*|piekol|piekla|pripravil\w*|objednal\w*|vyhodil\w*|zmrazil\w*|odlozil\w*|daroval\w*|dostal\w*|nakrajal\w*)\b/;
/** "kúpila som si kebab" cestou mestom je už aj zjedený kebab, nie nákup */
const READY = /\b(?:som|sme) si (?:\w+ ){0,3}?(?:kup|objedn)\w*(?= ).*|\b(?:kup|objedn)\w* (?:som|sme) si\b.*/;
const TO_GO = /\b(?:kebab|gyros|burger\w*|hamburger\w*|cheeseburger\w*|hranolk\w*|hot ?dog\w*|langos\w*|pizz\w*|baget\w*|sendvic\w*|toast\w*|croissant\w*|sisk[auy]|trdelnik\w*|zmrzlin\w*|kav[auy]|kavu|kavicku|latte|capp?u\w*|limonad\w*|sushi|wrap\w*|zemlu|zemla|menu|palacink\w*|parok v rozku|kremes\w*|kolac\w*|donut\w*)\b/;
/** "nejedol som", "nedal som si", "vynechal som raňajky" */
const NEGATED = /\bne(?:jed|zjed|mal|dal|pil|vypil|cvic|trenov|beh|bezal|bol|isiel|isla|siel|sla|sportov|stihol|stihla|ranajk|obed|vecer|spal|posil|plav|bicykl|mam\b|dam\b|jem\b|pijem\b|cvicim\b|citim\b|vazim\b)\w*|\bvynechal\w*|\bvratil\w*\b(?! (?:som )?sa\b)|\bposlal\w* (?:som )?spat|\bnechal\w*\b(?! (?:som )?si\b)|\bodmietol|\bodmietla|\bodolal\w*|\bziadn\w+ (?:pohyb|cvicen|trening|sport)/;
/** nedojedené sa zapíše, len menej */
const PARTLY = /\bnedojed\w*|\bnedopil\w*/;

/** kedysi dávno, nie dnes */
const HABIT = /\b(kedysi|vlani|v lete|na jar|v mladosti|na strednej|na vysokej|minul\w* (?:rok\w*|leto|zimu)|pred (?:rokom|rokmi|mesiacom|mesiacmi|dovolenkou)|zvykol som|zvykla som|zvyknem|predtym som chodil\w*|ako (?:dieta|mlady|mlada))\b/;
/** "skoro som zjedol", "chcel som si dať": napokon sa to nestalo */
const ALMOST = /\b(skoro som|takmer som|chcel som|chcela som|som chcel|som chcela|planoval\w* som|myslel\w* som si ze|mal\w* som (?:v plane|chut)|rozmyslal\w* som)\b/;
const PLAN = /\b(chcem|chcel\w* by som|chcela by som|idem (?:si |sa |dnes |teraz |este |ist |zajtra )*\w+(?:at|it|et|ut|st)|pojdem|planujem|zajtra|pozajtra|mal\w* by som|chystam sa|rozmyslam|mam ist|oplati sa|mozem|idem si dat|dam|dame|zjem|vypijem|budem|budeme|buduci|dal\w* by som|mam chut|mal\w* chut|radsej by som|keby)\b/;
export const ASKS = /^(?:a |ale |no |tak |prosim |ahoj |cau |este |hej |alebo |teda |potom |povedz mi )*((?:o|za|na|do) kolko|kolko|kelo|ako|co|aky|aka|ake|aku|akym|preco|naco|kedy|kde|kam|kto|ktor\w*|mozem|smiem|je |su |da sa|oplati|poradis|vies|navrhni|odporuc|porad|zostav|ukaz|povedz|zhrn(?!ut)|vypis|pripomen|chcem vediet|treba|mal\w* by som|mam (?:radsej|si|ist|jest)|vysvetli|porovnaj|spocitaj|vypocitaj)/;

/** Otázka schovaná vo vete: "neviem si spomenúť, čo som jedla v nedeľu", "zaujíma ma, koľko…" */
export const INSIDE = /\b(?:neviem(?: si)?(?: uz)?(?: spomenut| vybavit)?|nepamatam(?: si)?|nespomeniem si|nespominam si|pozri(?: sa)?(?: mi)?|zisti(?: mi)?|zaujima ma|zaujimalo by ma|chcem vediet|chcel\w* by som vediet|napis mi|rada by som vedela|rad by som vedel)\b[^;]{0,12}?;? ?(?:,)? ?(?:co|kolko|kedy|ako|ci|aky|aka|ake) \w+/;

/** Miesta, kde sa veta naozaj končí: nie v čísle, dátume ani skratke. */
function sentences(message: string): Array<{ raw: string; question: boolean }> {
  const out: Array<{ raw: string; question: boolean }> = [];
  const re = /[?!;\n]+|\.{2,}|…|\.(?=\s|$)/g;
  let from = 0, m: RegExpExecArray | null;
  while ((m = re.exec(message))) {
    // bodka za číslom alebo skratkou vetu nekončí, pokiaľ nie je úplne posledná
    if (m[0] === '.' && m.index < message.length - 1 && /(?:\d|[\d\s](?:hod|min|cca|napr|resp|atď|atd|ks|st|sv))$/i.test(message.slice(0, m.index))) continue;
    const raw = message.slice(from, m.index).trim();
    if (raw) out.push({ raw, question: m[0].includes('?') });
    else if (out.length && m[0].includes('?')) out[out.length - 1].question = true;
    from = m.index + m[0].length;
  }
  const rest = message.slice(from).trim();
  if (rest) out.push({ raw: rest, question: false });
  return out;
}

/** Slovo, ktorým sa začína nová myšlienka: "ale", "len", "takže". */
const TURN = /^(?:ale|len|iba|lebo|pretože|pretoze|takže|takze|zato|no|tak)$/iu;

/** Rozdelí časť vety na čiarkach, zátvorkách, spojkách a pred "a ja som…". */
function clausesOf(part: string): string[] {
  const out: string[] = [];
  let from = 0;
  const cut = (at: number, skip = 0) => { out.push(part.slice(from, at)); from = at + skip; };
  const re = /\p{L}+|,|[()]|\s[–-]\s/gu;
  let m: RegExpExecArray | null, verb = false;
  while ((m = re.exec(part))) {
    const w = m[0], rest = part.slice(m.index + w.length);
    if (w === ',') {
      // desatinná čiarka: "82,4"
      if (/\d$/.test(part.slice(0, m.index)) && /^\d/.test(rest)) continue;
      cut(m.index, 1); verb = false;
    } else if (/^[()]$/.test(w) || /^\s/.test(w)) { cut(m.index, w.length); verb = false; }
    else if (TURN.test(w) && m.index > from && !(/^tak$/i.test(w) && /^\s*\d/.test(rest))) { cut(m.index); verb = false; }
    else if (/^a$/i.test(w) && verb && /^\s(?:\S+\s){0,4}(?:som|sme|ja)(?:\s|$)/i.test(rest)) { cut(m.index); verb = false; }
    else if (/^(?:som|sme|\p{L}{2,}(?:[aeiyouáéíýóúô]l|la|li|lo))$/iu.test(w)) verb = true;
  }
  out.push(part.slice(from));
  return out.filter(c => /[\p{L}\d]/u.test(c));
}

export function segment(message: string, now: Date): Segment[] {
  const out: Segment[] = [];
  // "objednal som si burger, zjedol som pol": čo naozaj zjedol, hovorí iná veta
  const eaten = /\b(?:zjed\w*|nechal\w*|nedojed\w*|nezjed\w*|dojed\w*)\b/.test(norm(message));
  let when: When = TODAY, wasDated = false, meal: Meal | null = null;

  for (const sentence of sentences(message)) {
    const first = out.length;
    const whole = norm(sentence.raw);
    const asks = sentence.question || ASKS.test(whole) || INSIDE.test(whole);
    let state: Pick<Segment, 'skip' | 'future'> = { skip: '', future: false };
    let question = asks;

    for (const part of splitMeals(sentence.raw)) {
      const partText = norm(part), partWhen = findWhen(partText, now, part), partMeal = findMeal(partText);
      if (partWhen) { when = partWhen; wasDated = true; if (!partMeal && partWhen.daysAgo !== out[out.length - 1]?.when.daysAgo) meal = null; }
      if (partMeal) meal = partMeal;
      // "desiatu som vynechala, na olovrant jogurt": nové jedlo dňa už vynechané nie je
      if (partMeal && (state.skip === 'negated' || state.skip === 'cooked')) state = { skip: '', future: false };

      // čiarky a "ale" môžu zmeniť, o kom a o čom sa hovorí
      const clauses = clausesOf(part);
      // "v piatok 83,6 kg, v nedeľu 83,5": každý deň má vlastný údaj
      const days = clauses.map(c => findWhen(norm(c), now, c)), several = new Set(days.filter(Boolean).map(d => d!.daysAgo)).size > 1;
      for (const [i, raw] of clauses.entries()) {
        const text = norm(raw);
        if (!text) continue;
        if (several && days[i]) when = days[i]!;
        const me = ME_RE.test(text), eats = EAT.test(text), other = (OTHER_RE.test(text) || !/\bspolu\b|\bkcal|kalori|\bnapisan|\buveden/.test(text) && /\b(?:mali|ponukali|priniesli|nukali|doniesli)\b/.test(text)) && !/\b(som|sme)\b/.test(text);
        const negated = NEGATED.test(text) && !PARTLY.test(text) && !/\bokrem\b/.test(text);
        const plan = PLAN.test(text) && !(/\bzajtra\b/.test(text) === false && /\bdal\w* som si\b|\bzjed\w+ som\b/.test(text));
        const bought = !eaten && READY.test(text) && TO_GO.test(text) && !/\b(?:domov|na neskor|na zajtra|do mraznick\w*|do chladnick\w*|lidl\w*|tesc\w*|kaufland\w*|bill[ae]|coop\w*|zasob\w*)\b/.test(text);
        const cooked = COOKED.test(text) && !bought && !eats && !findMeal(text) && !/\ba (zjed|vypil)/.test(text);
        const almost = ALMOST.test(text) && !/\bnakoniec\b.*\b(?:som|zjedol|zjedla)\b/.test(text);
        if (other) state = { skip: 'other', future: false };
        else if (HABIT.test(text) && !/\b(?:dnes|dneska|vcera|predvcerom)\b/.test(text)) state = { skip: 'habit', future: false };
        else if (almost) state = { skip: 'negated', future: false };
        else if (negated) state = { skip: 'negated', future: false };
        else if (plan) state = { skip: '', future: true };
        else if (cooked) state = { skip: 'cooked', future: false };
        else if (me || eats || bought || /^(?:ja|mne|len|iba|zato|okrem)\b/.test(text)) {
          state = { skip: '', future: false };
          if (asks && !sentence.question && eats && !ASKS.test(text)) question = false;
        }
        const last = out[out.length - 1];
        const same = last && last.when.daysAgo === when.daysAgo && last.meal === meal && last.skip === state.skip &&
          last.future === state.future && last.question === question;
        if (same) { last.text += ' ; ' + text; last.raw += ', ' + raw.trim(); }
        else out.push({ text, raw: raw.trim(), when, dated: wasDated, meal, question, ...state });
      }
    }
    // "nakrájala som paradajky… a všetko zjedla"
    if (/\b(?:vsetko|to|cele|hned|potom|nasledne)(?: som)?(?: to| cele| vsetko)? (?:zjed|spapal|zhlt|sni?ed)|\bzjed\w+ (?:som )?(?:to|vsetko|cele)\b/.test(whole)) {
      out.slice(first).forEach(s => { if (s.skip === 'cooked') s.skip = ''; });
    }
  }
  return out;
}
