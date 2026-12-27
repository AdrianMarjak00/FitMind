import { norm } from './text';

/**
 * Rozdelí správu na časti, ktoré patria k sebe: ku ktorému dňu a jedlu, či ide
 * o mňa alebo o niekoho iného, či sa to stalo, alebo je to len plán či zápor.
 *
 * „Na raňajky rožok, na obed guláš a včera večer pizza“ sú tri časti.
 * „Manžel zjedol pizzu, ja len šalát“ sú dve a prvá sa nezapisuje.
 */

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface When { daysAgo: number; label: string; /** deň pomenovaný bez predložky: "piatok: pizza" (0 je nedeľa) */ day?: number; }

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
/** „v stredu minulý týždeň“, „minulý týždeň v stredu“: deň z predošlého týždňa, nie posledná streda */
const DAY_FORMS = ['nedel[uaei]', 'pondel(?:ok|ka|ku)', 'utor(?:ok|ka|ku)', 'stred[uaye]', 'stvrt(?:ok|ka|ku)', 'piat(?:ok|ka|ku)', 'sobot[uaye]'];
const LAST_WEEK = new RegExp(`\\b(${DAY_FORMS.join('|')}) (?:(?:v|este|z|zo|cez) )?minul\\w* tyzd\\w*|\\bminul\\w* tyzd\\w* (?:(?:som|v|vo|za|cez|este) )*(${DAY_FORMS.join('|')})\\b`);
const WEEKDAYS: Array<[RegExp, string]> = [
  [/\b(?:v|cez|za|minulu|tuto) nedel[uai]\b/, 'v nedeľu'], [/\b(?:v|cez|za|minuly) pondel(?:ok|ka)\b/, 'v pondelok'],
  [/\b(?:v|cez|za|minuly) utor(?:ok|ka)\b/, 'v utorok'], [/\b(?:v|cez|za|minulu) stred[uay]\b/, 'v stredu'],
  [/\b(?:vo?|cez|za|minuly) stvrt(?:ok|ka)\b/, 'vo štvrtok'], [/\b(?:v|cez|za|minuly) piat(?:ok|ka)\b/, 'v piatok'],
  [/\b(?:v|cez|za|minulu) sobot[uay]\b/, 'v sobotu']
];
const MONTHS = ['januara?', 'februara?', 'marec|marca', 'aprila?', 'maja?', 'juna?', 'jula?', 'augusta?', 'september|septembra', 'oktober|oktobra', 'november|novembra', 'december|decembra'];
export const NUMBER_IN_DAYS = /\bpred (\d+|jednym|dvoma|dvomi|troma|tromi|styrmi|piatimi|siestimi)? ?(?:dnami|dnom)\b/;
const DAY_WORDS: Record<string, number> = { jednym: 1, dvoma: 2, dvomi: 2, troma: 3, tromi: 3, styrmi: 4, piatimi: 5, siestimi: 6 };

/** Dni písané bez predložky ako nadpis: "sobota 4 pivá, nedeľa 2 klobásky". */
const BARE_DAYS: Array<[RegExp, string]> = [
  [/^(?:nedela|nedelu)$/, 'v nedeľu'], [/^pondelok$/, 'v pondelok'], [/^utorok$/, 'v utorok'], [/^(?:streda|stredu)$/, 'v stredu'],
  [/^stvrtok$/, 'vo štvrtok'], [/^piatok$/, 'v piatok'], [/^(?:sobota|sobotu)$/, 'v sobotu']
];
/** Deň spomenutý kdekoľvek aj bez predložky: „porovnaj mi pondelok a utorok“. */
export function anyDay(text: string, now: Date): When | null {
  const word = text.split(' ').find(w => BARE_DAYS.some(([re]) => re.test(w)));
  if (!word) return null;
  const d = BARE_DAYS.findIndex(([re]) => re.test(word));
  return { daysAgo: (now.getDay() - d + 7) % 7 || 7, label: BARE_DAYS[d][1] };
}
function bareDay(text: string, now: Date): When | null {
  const m = /^(?:(?:a|aj|este|potom|vikend|no|tak|;) )*(\w+)(?=$| (?!je\b|bude\b|bola\b|bol\b|rano sa\b|az\b|a (?:streda|stvrtok|piatok|sobota|nedela)\b))/.exec(text);
  const d = m ? BARE_DAYS.findIndex(([re]) => re.test(m[1])) : -1;
  if (d < 0) return null;
  const back = (now.getDay() - d + 7) % 7;
  return { daysAgo: back, label: back ? BARE_DAYS[d][1] : 'dnes', day: d };
}

/** Dátum s bodkou za dňom aj mesiacom, aj s rokom: "14.12.", "3. 12. 2026" */
const DATE = /(^|[^\d.,])(\d{1,2})\. ?(\d{1,2})\.(?!\d{1,2}\b)(?: ?20\d\d\b)?/g;

/** Mesiace aj s diakritikou, ako ich ľudia píšu za číslom dňa: "15. decembra" */
export const MONTH_WORDS = 'janu[aá]ra?|febru[aá]ra?|marec|marca|apr[ií]la?|m[aá]ja?|j[uú]na?|j[uú]la?|augusta?|septembra?|okt[oó]bra?|okt[oó]ber|septembe?r|november|novembra|december|decembra';
const LONG_DATE = new RegExp(`(^|[^\\d.,])(\\d{1,2}\\.? (?:${MONTH_WORDS}))(?!\\p{L})(?: 20\\d\\d\\b)?`, 'giu');

/** Text bez dátumov z posledných týždňov. "Spal som 7.5." ostáva, máj to vtedy nie je. */
export const withoutDates = (raw: string, now: Date): string => raw.replace(DATE, (all, lead) => findWhen('', now, all) ? `${lead} ` : all).replace(LONG_DATE, (all, lead, date) => findWhen(norm(date), now) ? `${lead} ` : all);

/** Deň, o ktorom text hovorí, alebo null, keď ho nespomína. */
export function findWhen(text: string, now: Date, raw = text): When | null {
  if (/\bpredvcer/.test(text)) return { daysAgo: 2, label: 'predvčerom' };
  const past = LAST_WEEK.exec(text);
  if (past) {
    const d = DAY_FORMS.findIndex(f => new RegExp(`^${f}$`).test(past[1] || past[2]));
    return dated((now.getDay() + 6) % 7 + 7 - (d + 6) % 7, now);
  }
  if (/\bvcera|\bvcerajs|\bvceraj/.test(text)) return { daysAgo: 1, label: 'včera' };
  const ago = NUMBER_IN_DAYS.exec(text);
  if (ago) {
    const n = ago[1] ? DAY_WORDS[ago[1]] || +ago[1] : 1;
    if (n > 0 && n <= 60) return dated(n, now);
  }
  if (/\bpred tyzdnom\b/.test(text)) return dated(7, now);
  // "v pondelok 14.12.": dátum je presnejší než deň v týždni
  const date = /(?:^|[^\d.,])(\d{1,2})\. ?(\d{1,2})\.(?!\d{1,2}\b)/.exec(raw);
  const word = new RegExp(`\\b(\\d{1,2})\\.? (?:${MONTHS.map(m => `(${m})`).join('|')})\\b`).exec(raw === text ? text : norm(raw));
  const day = date ? +date[1] : word ? +word[1] : 0;
  const month = date ? +date[2] : word ? word.slice(2).findIndex(Boolean) + 1 : 0;
  if (day && day <= 31 && month && month <= 12) {
    const then = new Date(now.getFullYear(), month - 1, day), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (then > today) then.setFullYear(then.getFullYear() - 1);
    const back = Math.round((+today - +then) / 86400000);
    if (back <= 60) return back ? dated(back, now) : TODAY;
  }
  for (let d = 0; d < 7; d++) {
    if (!WEEKDAYS[d][0].test(text)) continue;
    const back = (now.getDay() - d + 7) % 7 || 7;
    return { daysAgo: back, label: WEEKDAYS[d][1] };
  }
  if (/\b(dnes|dneska|teraz|prave)\b/.test(text)) return TODAY;
  return bareDay(text, now);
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
  if (/ranajk|ranajok|\bfru?stik\w*|\bfristik\w*|\brano\b|na lacno|\bdoobed/.test(text)) return /\bdoobed/.test(text) && !/ranajk|ranajok|\bfru?stik|\bfristik|\brano\b/.test(text) ? 'snack' : 'breakfast';
  if (/desiat(?!k)|olovrant|snack|maskrt|poobed|popoludni|svacin/.test(text)) return 'snack';
  if (/\bobed|naobed|na obid|\bobid\b/.test(text)) return 'lunch';
  if (/\bvecer(?!nic)|vecera\b|\bveceru\b/.test(text)) return 'dinner';
  return null;
}

/** Slová, ktorými sa začína nové jedlo dňa. Píšu sa s diakritikou aj bez nej. */
const MEAL_START = /(?:na|k|ku)\s+(?:fr[uúiý]?[sš]tik\p{L}*|raňajk\p{L}*|ranajk\p{L}*|obedu?|desiat\p{L}*|olovrant\p{L}*|večer\p{L}+|vecer\p{L}+)(?!\p{L})|(?:raňajky|ranajky|obed|večera|vecera|desiata|olovrant)\s*[:\-–]|(?:ráno|rano|večer|vecer|poobede|doobeda|naobed)(?!\p{L})/iu;
const DAY_START = /(?:včera|vcera|dneska|dnes|predvčerom|predvcerom|zajtra)(?!\p{L})/iu;
const NAMED_DAY = /(?:v\s+|vo\s+)?(?:pondelok|utorok|stred[au]|štvrtok|stvrtok|piatok|sobot[au]|nede[ľl][au])(?!\p{L})/iu;
const JOIN = /^(?:\s|,|a|aj|i|plus|potom|ale|tak|no)*$/i;

/** Rozdelí vetu pred každým novým jedlom dňa, prípadne za ním, keď sa píše až po jedle ("rožok na raňajky"). */
function splitMeals(sentence: string): string[] {
  let marks: Array<{ at: number; end: number; day: boolean }> = [];
  // "ráno čaj obed polievka večera nič": bez čiarok aj predložiek sa delí, len keď sú tu aspoň dve jedlá dňa
  const plain = norm(sentence), named = new Set((plain.match(/\b(?:ranajky|rano|desiata|obed|olovrant|vecera|vecer)\b/g) || []).map(w => w.slice(0, 3)));
  const loose = named.size > 1 && !/\b(?:po|pred|medzi|bez|alebo|ci|moj|moja|moje) (?:ranajky|desiata|obed|olovrant|vecera)\b/.test(plain);
  const START = loose ? `${MEAL_START.source}|(?:raňajky|ranajky|desiata|obed|olovrant|večera|vecera)(?!\\p{L})` : MEAL_START.source;
  // spätný pohľad (?<!…) staršie iPhony nepoznajú, preto sa znak pred slovom odráta
  // "sobota 4 pivá, nedeľa 2 klobásky": veta sa dňom začína a menuje ich viac
  const listed = (plain.match(/\b(?:pondelok|utorok|streda|stredu|stvrtok|piatok|sobota|sobotu|nedela|nedelu|vcera|dnes)\b/g) || []).length > 1 && (/(?:pondelok|utorok|streda|štvrtok|stvrtok|piatok|sobota|nede[ľl]a)\s*[:\-–].*(?:pondelok|utorok|streda|štvrtok|stvrtok|piatok|sobota|nede[ľl]a)\s*[:\-–]/i.test(sentence) || /^(?:a |v |vo |tak |no )*(?:pondelok|utorok|streda|stredu|stvrtok|piatok|sobota|sobotu|nedela|nedelu)\b/.test(plain)) && !/\b(?:alebo|ci|oproti|az|do)\b/.test(plain);
  const DAY = listed ? `(?:${DAY_START.source})|(?:${NAMED_DAY.source})` : DAY_START.source;
  const re = new RegExp(`(^|[^\\p{L}])(?:(?:(?:${DAY})\\s+)?(?:${START})|(?:${DAY}))`, 'giu');
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence))) marks.push({ at: m.index + m[1].length, end: m.index + m[0].length, day: !findMeal(norm(m[0])) });
  if (!marks.length) return [sentence];
  const bare = (s: string) => !/\p{L}{3,}/u.test(s.replace(/\p{L}+/gu, w => /^(?:som|si|dal\p{L}*|mal\p{L}*|bol\p{L}*|potom|len|iba|ešte|este)$/iu.test(w) ? '' : w));
  // "dnes som jedla rezeň na obed a jogurt na večeru": deň na začiatku na poradí nič nemení
  const meals = marks.filter(x => !x.day);
  if (!listed && meals.length && meals.length < marks.length && marks[0].day && bare(sentence.slice(0, marks[0].at)) && marks.every((x, i) => x.day || !!i && !bare(sentence.slice(marks[i - 1].end, x.at)))) marks = meals;
  const head = sentence.slice(0, marks[0].at), tail = sentence.slice(marks[marks.length - 1].end);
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
    // "pondelok večer 3 pivá": deň patrí k jedlu za ním
    if (/^(?:a |v |vo |este )*(?:pondelok|utorok|streda|stredu|stvrtok|piatok|sobota|sobotu|nedela|nedelu)$/.test(norm(part))) continue;
    // "deti dnes behali", "muž včera zjedol": podmet patrí k tomu, čo nasleduje
    if (SUBJECT.test(norm(part))) continue;
    // "ryžu som dnes nejedla", "behal som včera 30 minút": pomocné sloveso a deň patria k tomu istému jedlu či pohybu
    if (/\b(?:som|sme)(?: si| sa)?$/.test(norm(part))) continue;
    if (!JOIN.test(part.replace(/\p{L}+/gu, w => JOIN.test(w) ? '' : 'x'))) { out.push(part); from = mark.at; }
  }
  out.push(sentence.slice(from));
  return out;
}

export const OTHERS = 'manzel|manzelka|zena|muz|frajer|frajerka|priatel|priatelka|partner|partnerka|syn|dcera|dcerka|synak|deti|decka|dieta|brat|sestra|segra|mama|mamka|mami|otec|oco|ocko|tato|tatko|rodicia|kolega|kolegyna|kolegovia|kamarat|kamaratka|kamosi|kamos|kamoska|babka|babicka|dedko|dedo|svokra|svokor|starka|stara mama|stary otec|sefka|svagrova|teta|ujo|stryko|bratranec|sesternica|spoluziak|spoluziacka|polovicka|tchan|tchyna|pes|macka|sused|susedka|suseda|svagor|svagrina|vnuk|vnucka|vnucata|decko|mladsi|starsia|starsi|snubenec|snubenica|sef|spolubyvajuci|spolubyvajuca|trener|trenerka|on|ona|oni';
const SUBJECT = new RegExp(`^(?:(?:a|ale|no|moj|moja|moje|nas|nasa|nase) )*(?:${OTHERS}|maly|mala)$`);
/** "… a manžel guláš", "… a syn si dal rezeň": od tejto spojky je reč o niekom inom */
const NOW_OTHER = new RegExp(`^(?:(?:moj|moja|nas|nasa) )?(?:${OTHERS.replace('polovicka|', '').replace('mami|', '')}) (?!(?:som|sme|mi|ma|nam|nas|a|s|so|ja|spolu)\\b)\\w`);
/** "malý zjedol pol rožka", ale nie "a malá káva" */
const THEIRS = new RegExp(`\\b(?:zjed\\w*|vypil\\w*|dojed\\w*|spapal\\w*|mal|mala|dal si|dala si) (?:mi |to |ho |ju |cel\\w* )?(?:(?:moj|moja|nas|nasa) )?(?:${OTHERS})\\b`);
/** "kamoška ma prehovorila na zumbu": išli sme spolu */
const DRAGGED = /\b(?:ma|nas|mna) (?:\w+ )?(?:prehovoril|vytiahl|zavolal|presvedcil|pozval|zobral|vzal|donutil|nahovoril|nalakal)\w*/;
const LITTLE_RE = /(?:^|; |\ba |\bale )(?:(?:nas|nasa|ten|ta) )?(?:maly|mala|mlady|mlada) (?:(?:mi|si|dnes|vcera|zas|len|sa) )*(?:zjed|jed|vypil|pil|mal|dostal|dojed|chcel|nechcel|bol|behal|cvic|spal|papal|dal)\w*\b(?! som\b)/;
/** "behali po ihrisku", "zjedli celú pizzu" bez "sme" hovorí o iných */
const THEY = /\b(?:behali|cvicili|hrali|plavali|bicyklovali|tancovali|zjedli|jedli|vypili|pili)\b/;
/** Niekto iný ako podmet: "manžel zjedol", nie "s manželom" ani "od mamy". */
const OTHER_RE = new RegExp(`(?:^|; |\\ba |\\bale |\\bno )(?:dnes |vcera |rano |vecer |poobede |na \\w+ )*(?:(?:moj|moja|moje|nas|nasa|nase) )?(?:(?:${OTHERS}) (?!som\\b)(?:\\w+ ){0,3}?\\w+(?:l|la|li|lo|je|uje|ju|a|i)|(?:maly|mala|mali) (?:sa |si |uz |toho )*(?:zjed|napil|vypil|jedol|jedl|papal|spapal)\\w*)\\b`);
/** "ja", "som", "sme" – hovorím už o sebe. */
const ME_RE = /\b(som|sme|ja|mne|vazim|citim|mam|dam|davam|jem|pijem|zapis|pridaj)\b/;

const EAT = /\b(zjedol|zjedla|jedol|jedla|zjedli|vypil|vypila|pil|pila|ranajkoval\w*|obedoval\w*|veceral\w*|desiatoval\w*|olovrantoval\w*|papal\w*|zhltol|zhltla|dojedol|dojedla|najedol|najedla|ochutnal\w*|dal|dala|mal|mala|zobol|zobla|zobkal\w*|schrumal\w*|chrumal\w*|je vo mne|su vo mne|skoncil\w* vo mne|padl[aoi]? mi do zaludka)\b/;
const COOKED = /\b(robil\w*(?= som (?:\w+ )?(?:det\w*|dec\w*|muz\w*|manz\w*|rodin\w*)\b)|zabalil\w*|nachystal\w*|doniesol|doniesla|priniesol|priniesla|spravil\w*|kupil\w*|nakupil\w*|uvaril\w*|navaril\w*|upiekol|upiekla|napiekol|napiekla|varil\w*|piekol|piekla|piekli|upiekli|napiekli|pripravil\w*|objednal\w*|vyhodil\w*|zmrazil\w*|odlozil\w*|daroval\w*|dostal\w*|nakrajal\w*)\b/;
/** "kúpila som si kebab" cestou mestom je už aj zjedený kebab, nie nákup */
const READY = /\b(?:som|sme) si (?:\w+ ){0,3}?(?:kup|objedn)\w*(?= ).*|\b(?:kup|objedn)\w* (?:som|sme) si\b.*/;
const TO_GO = /\b(?:kebab|gyros|burger\w*|hamburger\w*|cheeseburger\w*|hranolk\w*|hot ?dog\w*|langos\w*|pizz\w*|baget\w*|sendvic\w*|toast\w*|croissant\w*|sisk[auy]|trdelnik\w*|zmrzlin\w*|kav[auy]|kavu|kavicku|latte|capp?u\w*|limonad\w*|sushi|wrap\w*|zemlu|zemla|menu|palacink\w*|parok v rozku|kremes\w*|kolac\w*|donut\w*)\b/;
/** "nejedol som", "nedal som si", "vynechal som raňajky" */
const NEGATED = /\bne(?:jed|zjed|mal|dal|pil|vypil|cvic|trenov|beh|bezal|bol|isiel|isla|siel|sla|sportov|stihol|stihla|ranajk|obed|vecer|spal|posil|plav|bicykl|mam\b|dam\b|jem\b|pijem\b|cvicim\b|citim (?:sa|stres|ziadn)|vazim\b)\w*|\bvynechal\w*|\bvratil\w*\b(?! (?:som )?sa\b)|\bposlal\w* (?:som )?spat|\bnechal\w*\b(?! (?:som )?si\b)|\bodmietol|\bodmietla|\bodolal\w*|\bziadn\w+ (?:pohyb|cvicen|trening|sport)/;
/** nedojedené sa zapíše, len menej */
const PARTLY = /\bnedojed\w*|\bnedopil\w*/;

/** kedysi dávno, nie dnes */
const HABIT = /\b(denne(?! menu)|tyzdenne|kazdy (?:den|vecer|vikend|tyzden)|kazde rano|jedavam|jedavame|dlhodobo|zvycajne|kedysi|vlani|v lete|na jar|v mladosti|na strednej|na vysokej|minul\w* (?:rok\w*|leto|zimu)|pred (?:rokom|rokmi|mesiacom|mesiacmi|dovolenkou)|zvykol som|zvykla som|zvyknem|predtym som chodil\w*|ako (?:dieta|mlady|mlada))\b/;
/** "skoro som zjedol", "chcel som si dať": napokon sa to nestalo */
const ALMOST = /\b(skoro som|takmer som|chcel som|chcela som|som chcel|som chcela|mal\w* som (?:(?:dnes|vcera|rano|vecer|este|potom) )*(?:ist|cvicit|zacvicit|odcvicit|behat|bezat|trenovat|plavat|bicyklovat|posilovat|hrat|jest|zjest|vypit|makat)|(?:cvicil|zacvicil|trenoval|behal|bezal|isiel|posiloval|plaval|bicykloval|hral|odcvicil)a? by som|(?:isla|sla|siel) by som|planoval\w* som|myslel\w* som si ze|mal\w* som (?:v plane|chut)|rozmyslal\w* som)\b/;
const PLAN = /\b(chcem|chcel\w* by som|chcela by som|idem (?:si |sa |dnes |teraz |este |ist |zajtra )*\w+(?:at|it|et|ut|st)|pojdem|planujem|zajtra|pozajtra|mal\w* by som|chystam sa|rozmyslam|mam ist|oplati sa|mozem|idem si dat|dam|dame|zjem|vypijem|budem|budeme|bude|budu|buduci|doprajem|doprajeme|pripravim|skusim|nalozim|(?:rad|rada|najradsej) by som|(?:ked|ak) budem|nas caka|caka nas|ma caka|idem (?:do|na|si|s)|ideme (?:do|na|si|s)|pojdeme|dame si|urobim|spravim|uvarim|upeciem|objednam|caka ma|v plane|chysta\w*|dal\w* by som|mam chut|mal\w* chut|radsej by som|keby)\b/;
export const ASKS = /^(?:a |ale |no |tak |tu |mi |ze |prosim |prosim ta |ahoj |cau |este |hej |alebo |teda |potom |takze |lebo |pocuj |vies co |proste |akoze |dobry den |povedz mi )*(uved\b|rozpis\b|vymenuj|zrataj|odhadni|skontroluj|poskladaj|vymysli|najdi|v ktor\w+|z ktor\w+|zhodnot|vyhodnot|prepocitaj|pozri(?:te)?\b|hladam|staci|mam sa \w+(?:at|it|iet|ut)\b|(?:o|za|na|do) kolko|kolko\w*|kelo|ak(?:o|y|a|e|u|ym|ou|eho|ej|ych|i)\b|co\b|preco|naco|kedy|kde|kam\b|kto\b|ktor\w*|mozem|smiem|je |su |da sa|oplati|poradis|vies|navrhni|odporuc|porad(?!a|y|u|e)|zostav|ukaz|povedz|zhrn(?!ut)|vypis|pripomen|chcem vediet|treba|mal\w* by som|mam (?:radsej|si|ist|jest)|vysvetli|porovnaj|spocitaj|vypocitaj)/;

/** Opytovacie slovo až na konci: "takže na 78 budem asi kedy", "mal som včera pivo alebo nie". */
export const ASKS_LAST = /\w (?:kedy|kolko|preco|kde|ako|kolkokrat|alebo nie|ci nie|alebo (?:vobec |uplne )?nic|alebo ako|alebo co|co s tym|co s nimi|co z toho|co robit|co mam robit|(?:navarit|uvarit|spravit) co|kolko (?:kcal|spali\w*|spalim|som spalil\w*|to spali|to je|to ma|to robi))$/;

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
    // "pizzu som mal 12.12.": posledná bodka patrí k dátumu
    if (m[0] === '.' && /(?:^|[^\d.,])\d{1,2}\. ?\d{1,2}$/.test(message.slice(0, m.index))) continue;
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
/** "neskôr ešte dva plátky chleba", "v stredu mám hodinu tenisu" */
const LATER_ON = /^(?:este )?(?:neskor|o (?:hodinu|hodinku|pol ?hodinu|chvilu|\d+ (?:min|hod)\w*))\b|\b(?:v|vo|cez|po|o) (?:pondelok|utorok|stredu|stvrtok|piatok|sobotu|nedelu|vikend|praci|robote|skole|hodinu|\w+ej)\b(?:.*\b)?(?:mam|mame)\b.*\b(?:trening|hodinu|hodinku|lekciu|zapas|futbal|tenis|jogu|pilates|plavanie|squash|gym|beh|legday)\b/;
const PAST_ME = /\b(?:som|sme)\b|\w(?:al|ala|il|ila|el|ela|ol|la|li)\b/;
const TURN = /^(?:ale|len|iba|lebo|pretože|pretoze|takže|takze|zato|no|tak|kým|kym|keďže|kedze)$/iu;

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
    else if (/^ja$/i.test(w) && m.index > from && /^\s+(?:som|sme)\s/i.test(rest)) { cut(m.index); verb = false; }
    // "mal som halušky a syn si dal rezeň", "muž mal pivo a ja víno"
    else if (/^a$/i.test(w) && m.index > from && (NOW_OTHER.test(norm(rest)) && /\b(?:som|sme|si|ja)\b/.test(norm(part.slice(from, m.index))) || /^\s+ja\s/i.test(rest) && (OTHER_RE.test(norm(part.slice(from, m.index))) || THEIRS.test(norm(part.slice(from, m.index)))))) { cut(m.index); verb = false; }
    // "zjedol som tri štvrtiny pizze a zvyšok bude na zajtra"
    else if (/^a$/i.test(w) && m.index > from && /^(?:zvys\w*|ostatok|druh\w* (?:polk|polovic)\w*) (?:bud|si |som |sme |je |ide |nech|dal|zjed|dojed|mam )/.test(norm(rest))) { cut(m.index); verb = false; }
    else if (/^a$/i.test(w) && verb && /^\s(?:\S+\s){0,4}(?:som|sme|ja)(?:\s|$)/i.test(rest)) { cut(m.index); verb = false; }
    else if (/^(?:som|sme|\p{L}{2,}(?:[aeiyouáéíýóúô]l|la|li|lo))$/iu.test(w)) verb = true;
  }
  out.push(part.slice(from));
  return out.filter(c => /[\p{L}\d]/u.test(c));
}

/** "dala som malému kašu": nakŕmila niekoho iného. */
const TO_WHOM = '(?:malemu|malej|synovi|synceku|dcere|dcerke|detom|deckam|dietatu|manzelovi|manzelke|muzovi|zene|frajerovi|frajerke|priatelovi|priatelke|psovi|psikovi|macke|mame|otcovi|ockovi|babke|dedkovi|vnukovi|vnucke|bratovi|sestre|kolegovi|kolegyni|kamaratovi|kamaratke|kamosovi|kamoske|susedovi|susede)';
const FED = new RegExp(`\\bdal\\w* (?:som |sme )(?:\\w+ ){0,2}?${TO_WHOM}\\b|\\b(?:som|sme) (?:\\w+ )?dal\\w* (?:\\w+ )?${TO_WHOM}\\b|^(?:(?:a|ale|no|dnes|rano|vecer|vcera) )*${TO_WHOM} (?:som|sme) (?:\\w+ ){0,2}?(?:dal|uvaril|navaril|spravil|urobil|pripravil|kupil|namazal|nachystal|zabalil)\\w*`);

export function segment(input: string, now: Date): Segment[] {
  // "dala som malému kašu a sebe bagetu": druhá časť je moja
  const message = input.replace(/\s+a\s+(?:pre\s+)?(?:sebe|seba)\s+/giu, ', dala som si ');
  const out: Segment[] = [];
  // "objednal som si burger, zjedol som pol": čo naozaj zjedol, hovorí iná veta
  const eaten = /\b(?:zjed\w*|nechal\w*|nedojed\w*|nezjed\w*|dojed\w*)\b/.test(norm(message));
  let when: When = TODAY, wasDated = false, meal: Meal | null = null;

  for (const sentence of sentences(message)) {
    const first = out.length;
    const whole = norm(sentence.raw);
    const asks = sentence.question || ASKS.test(whole) || INSIDE.test(whole) || ASKS_LAST.test(whole);
    // "babka si k obedu dala držkovú a chlieb": celá veta je o nej
    const theirs = (OTHER_RE.test(whole) || THEIRS.test(whole)) && !DRAGGED.test(whole) && !/\b(?:som|sme|ja|mne|mi|ma|mam|mame|nas|nam|spolu|vsetci)\b/.test(whole);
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
        // "v pondelok 14.12. kapor": dátum už je prečítaný, nesmie z neho byť 14,12 kapra
        const text = norm(withoutDates(raw, now));
        let said = text;
        if (!text) continue;
        if (several && days[i]) when = days[i]!;
        const me = ME_RE.test(text), eats = EAT.test(text), other = (FED.test(text) || /^(?:a|ale|no) /.test(text) && NOW_OTHER.test(text.replace(/^(?:a|ale|no) /, '')) || OTHER_RE.test(text) || THEIRS.test(text) || LITTLE_RE.test(text) || !/\bspolu\b|\bkcal|kalori|\bnapisan|\buveden/.test(text) && /\b(?:mali|ponukali|priniesli|nukali|doniesli)\b/.test(text) || THEY.test(text) && !/\b(?:sme|spolu)\b/.test(whole)) && (!/\b(som|sme)\b/.test(text) || FED.test(text)) && !DRAGGED.test(text) && !/\b(?:mi|mne)\b.*\d ?krok/.test(text);
        const negated = NEGATED.test(text) && !PARTLY.test(text) && !/\bokrem\b/.test(text);
        // "bude to asi 300 g" je odhad množstva, nie plán
        const plan = LATER_ON.test(text) && !PAST_ME.test(text) || PLAN.test(text.replace(/\bto (?:asi |tak )?bude\b|\bbude to\b/g, ' ')) && !(/\bzajtra\b/.test(text) === false && /\bdal\w* som si\b|\bzjed\w+ som\b/.test(text));
        const bought = !eaten && READY.test(text) && TO_GO.test(text) && !/\b(?:schoval\w*|odlozil\w*|dam si|az po|neskor)\b/.test(whole) && !/\b(?:domov|na neskor|na zajtra|do mraznick\w*|do chladnick\w*|lidl\w*|tesc\w*|kaufland\w*|bill[ae]|coop\w*|zasob\w*)\b/.test(text);
        const cooked = COOKED.test(text) && !/\b(?:klik|drep|brus|zhyb|plank|trening|seri|km\b|okruh|tabat)\w*/.test(text) && !bought && !eats && !findMeal(text) && !/\ba (zjed|vypil)/.test(text);
        const almost = ALMOST.test(text) && !/\bnakoniec\b.*\b(?:som|zjedol|zjedla)\b/.test(text);
        // "vnuk mi dal hodinky a tie mi narátali 6200 krokov": moje kroky
        if (/\b(?:narata|namera|ukaza|napocita|natika|spocita)l\w*\b.*\d ?krok/.test(text)) state = { skip: '', future: false };
        else if (other || theirs) state = { skip: 'other', future: false };
        // "šéf nadával, nálada pod psa": nálada je moja
        else if (state.skip === 'other' && /^(?:a |ale |no |takze )*(?:nalad\w*|stres\w*|vah\w*|spanok)\b/.test(text) && !/\b(?:jeho|jej|ich)\b/.test(text)) state = { skip: '', future: false };
        else if (HABIT.test(text) && !/\b(?:dnes|dneska|vcera|predvcerom)\b/.test(text)) state = { skip: 'habit', future: false };
        else if (almost) state = { skip: 'negated', future: false };
        else if (negated) state = { skip: 'negated', future: false };
        else if (plan) state = { skip: '', future: true };
        else if (cooked) state = { skip: 'cooked', future: false };
        // "dcéra raňajkovala iba kávu": veta sa rozdelila, hovorí sa stále o nej
        else if (state.skip === 'other' && !me && (/^(?:len|iba)\b/.test(text) && !/^(?:len|iba) (?:ja|mne)\b/.test(text) || /^(?:(?:a|aj|potom|este|dnes|rano|vecer) )*(?:zjed|vypil|spapal|dojed|mal|dal|jed|pil)(?:ol|la|a)?\b(?! (?:\w+ )?s(?:om|me)\b)/.test(text))) { /* ostáva */ }
        // "večer si dám iba mlieko": plán pokračuje aj za slovkom "iba"
        else if (state.future && /^(?:len|iba)\b/.test(text) && !me && !eats) { /* ostáva */ }
        // "nemal som kašu, ale praženicu": druhá polovica sa stala
        else if (state.skip === 'negated' && /^(?:ale|len|iba) (?!(?:ani|nie|bez|az|zajtra|potom)\b)/.test(text) && !me && !eats && /\bne(?:mal|jed|zjed|dal|pil|vypil)\w*/.test(out[out.length - 1]?.text || '') && !ASKS.test(text)) { state = { skip: '', future: false }; said = `mal som ${text.replace(/^(?:ale|len|iba) (?:len |iba |radsej |aj )?/, '')}`; }
        else if (me || eats || bought || /^(?:ja|mne|len|iba|zato|okrem)\b/.test(text)) {
          state = { skip: '', future: false };
          // "koľko som | dnes vypila": opytovacie slovo ostalo v predošlej časti
          if (asks && !sentence.question && eats && !ASKS.test(text) && !/\b(?:kolko\w*|co|ak[yeau]|kedy)(?: (?:som|sme|si|sa|mi|to|vlastne))*$/.test(out[out.length - 1]?.text || '')) question = false;
        }
        // "mám slabé ramená, tak mi povedz nejaké cviky": otázka je až v ďalšej časti vety
        if (i > 0 && !question && !eats && ASKS.test(text)) question = true;
        const last = out[out.length - 1];
        const same = last && last.when.daysAgo === when.daysAgo && last.meal === meal && last.skip === state.skip &&
          last.future === state.future && last.question === question;
        if (same) { last.text += ' ; ' + said; last.raw += ', ' + raw.trim(); }
        else out.push({ text: said, raw: raw.trim(), when, dated: wasDated, meal, question, ...state });
      }
    }
    // "zobral som si krabičku s kuraťom, ale nestihol som to zjesť"
    if (/\b(?:nestihol|nestihla|nemohol|nemohla|zabudol|zabudla|nemal\w* cas)(?: som)?(?: si)?(?: to| ho| ju| ich)?(?: uz| ani)? (?:zjest|vypit)\b|\bnezjed(?:ol|la) (?:som )?(?:to|ho|ju|ich)\b(?! (?:cel|vsetk|do konca))|\b(?:to|ho|ju|ich) (?:som )?(?:nakoniec )?nezjed(?:ol|la)\b(?! (?:cel|vsetk|do konca))/.test(whole)) {
      out.slice(first).forEach(s => { if (!s.skip) s.skip = 'negated'; });
    }
    // "nakrájala som paradajky… a všetko zjedla"
    if (/\b(?:vsetko|to|cele|hned|potom|nasledne)(?: som)?(?: to| cele| vsetko)? (?:zjed|spapal|zhlt|sni?ed)|\bzjed\w+ (?:som )?(?:to|vsetko|cele)\b/.test(whole)) {
      out.slice(first).forEach(s => { if (s.skip === 'cooked') s.skip = ''; });
    }
  }
  // "piatok: pizza, sobota: guláš" v piatok: dni idú za sebou, prvý je minulý piatok
  for (let i = out.length - 2; i >= 0; i--) {
    const a = out[i].when, b = out[i + 1].when;
    if (a.day !== undefined && b.day !== undefined && a.day !== b.day && a.daysAgo < b.daysAgo) out[i].when = { ...a, daysAgo: a.daysAgo + 7, label: BARE_DAYS[a.day][1] };
  }
  return out;
}
