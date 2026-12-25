import { CoachContext, currentWeight, leastCalories, targetCalories, tdee } from './context';
import { ASKS } from './clauses';
import { EAT_VERB, FoodHit, LOG_VERB } from './food-text';
import { foodGroup } from './history';
import { norm, round, tokens } from './text';

/**
 * Otázky, ktoré nie sú ani zápis, ani denník: jedlo s limitom kalórií, dve otázky v jednej vete,
 * krátke nadviazanie na predošlú radu a fakty o potravinách („čo má najviac železa?“).
 */

const LIMIT = /\b(do|pod|max|maximalne|najviac|okolo|cca|priblizne|zhruba) (?:asi )?\d{2,4} ?(?:kcal|kalori\w*|kal)\b/;
const MEAL_WORD = /\b(?:ranajk\w*|obed\w*|vecer[aeu]\b|desiat\w*|olovrant\w*|snack\w*|maskrt\w*|jedl\w*|nieco|daco|recept\w*|tip\w*|napad\w*)\b/;
/** "večera do 400 kcal", "niečo pod 300 kcal na desiatu": chce nápad, nič ešte nezjedol. */
export function wantsMeal(full: string, foods: number): boolean {
  const limit = LIMIT.exec(full);
  if (!limit || !MEAL_WORD.test(full) || EAT_VERB.test(full) || LOG_VERB.test(full) || /\b(?:som|sme|bol[aoi]?|mal[aoi]?|dal[ai]?|zapis\w*|uloz\w*|napisan\w*)\b/.test(full) || /\b(?:staci|vela|malo|dost|priemer\w*|denne|den|jedalnic\w*|menu|plan)\b/.test(full)) return false;
  // "obed guláš okolo 600 kcal" je odhad toho, čo mal; "do 600" je hranica
  return /^(?:do|pod|max|najviac)/.test(limit[1]) || !foods;
}

const NEXT = '(?:koľko|kolko|čo|co|kedy|aký|aká|aké|akú|aky|aka|ake|aku|ako|kde|prečo|preco|môžem|mozem|ktorý|ktorá|ktoré|ktory|ktora|ktore)';
/** "Koľko mi ostáva kalórií a čo na večeru?" → dve samostatné otázky, alebo null. */
export function twoAsks(message: string): [string, string] | null {
  const re = new RegExp(`(\\?+\\s+|,?\\s+a\\s+(?:tiež\\s+|zároveň\\s+|ešte\\s+)?)(?=${NEXT}\\s)`, 'giu');
  let m: RegExpExecArray | null;
  while ((m = re.exec(message))) {
    const left = message.slice(0, m.index).trim(), right = message.slice(m.index + m[0].length).replace(/\?+\s*$/, '').trim();
    if (/\?\s*\S/.test(right) || !ASKS.test(norm(left)) && !/\?/.test(m[1])) continue;
    if (tokens(norm(left)).length >= 3 && tokens(norm(right)).length >= 3) return [`${left}?`, `${right}?`];
  }
  return null;
}

// ------------------------------------------------------------
// Nadviazanie na radu
// ------------------------------------------------------------

interface More { topic: RegExp; ask: RegExp; say: (ctx: CoachContext) => string; intent: string; }
const MORE: More[] = [
  { topic: /^senior$/, ask: /\b(?:ako dlho|kolko minut|kolkokrat|ako casto|kolko krat)\b/, intent: 'topic:senior',
    say: () => '⏱️ **Chôdza 20 až 30 minút väčšinu dní**, pokojne rozdelená na dvakrát či trikrát po 10 minút. K tomu dvakrát týždenne 15 až 20 minút sily (vstávanie zo stoličky, kliky o stenu) a pár minút rovnováhy denne.\n\nZačni tým, čo zvládneš bez bolesti, a každý týždeň pridaj 2 až 5 minút. Mierne ťahanie v svaloch je v poriadku. Ak ťa kĺb bolí aj na druhý deň alebo opuchne, uber a ukáž ho lekárovi.' },
  { topic: /^belly$/, ask: /\bda sa\b|\bide to\b|\bmozne\b|\bako (?:teda|potom|na to|sa ho|sa toho)\b|\bco (?:teda|potom|s tym|mam robit)\b/, intent: 'topic:belly',
    say: ctx => `🎯 Len z brucha nie, ale brucho sa ti zmenší spolu s celým telom, takže áno, dá sa to.\n\n  • jedz mierne pod svojou potrebou${targetCalories(ctx) ? `, u teba okolo **${targetCalories(ctx)} kcal** denne` : ''}\n  • bielkoviny ku každému jedlu a 2 – 3× týždenne posilňovanie, aby mizol tuk a nie sval\n  • menej alkoholu, viac spánku a krokov, na pás to býva najviac vidieť\n\nMeraj si raz za dva týždne obvod pása. Prvé centimetre ubudnú často skôr, než sa pohne váha.` },
  { topic: /^(?:lose|belly)$/, ask: /\bbez (?:cvic|pohyb|sport|posil|trening|fitk|behan)\w*|\bneznasam cvic|\bnechcem cvic/, intent: 'topic:lose',
    say: ctx => `👍 Áno, aj bez cvičenia sa dá chudnúť. Rozhoduje to, koľko zješ, pohyb to len uľahčí.\n\n${targetCalories(ctx) ? `  • drž sa okolo **${targetCalories(ctx)} kcal** denne\n` : ''}  • bielkoviny ku každému jedlu, bez tréningu sú ešte dôležitejšie, lebo spolu s tukom ubúda aj sval\n  • choď pešo: 7 000 – 8 000 krokov denne nie je cvičenie a spáli toho dosť\n\nKeď sa ti bude chcieť, dvakrát týždenne 15 minút drepov, klikov a plankov doma udrží svaly. Napíš „cvičenie doma na 15 minút“.` },
  { topic: /^(?:lose|gain)$/, ask: /\bda sa to\b|\bje to (?:realne|mozne)\b/, intent: 'topic:lose',
    say: () => '👍 Áno, dá, len to chce čas. Rátaj s 0,5 až 1 kg týždenne pri chudnutí a s 0,2 až 0,5 kg týždenne pri naberaní.\n\nNajviac rozhoduje, či to vydržíš: malá zmena, ktorú robíš pol roka, porazí prísny plán na tri týždne.' },
  { topic: /^(?:plan|home|muscle)$/, ask: /\bzaciatoc\w*|\blahs\w*|\bjednoduchs\w*|\bslabs\w*|\bnevladz\w*|\bnezvladn\w*|\bnikdy som necvic\w*|\bnedam (?:ani )?klik/, intent: 'plan',
    say: () => '🌱 **Ľahšia verzia pre začiatočníka**\n\n  • drepy: sadaj si na stoličku a vstávaj, 8 – 10×\n  • kliky: opri sa rukami o stenu alebo o stôl, 6 – 8×\n  • výpady: drž sa stoličky a choď len do polovice, 5× na nohu\n  • mostík na zadok: 10×\n  • plank na kolenách: 10 – 20 sekúnd\n\nStačia **2 kolá** a medzi cvikmi si pokojne oddýchni. Cvič 2 až 3× týždenne s dňom voľna medzi tým. Keď zvládneš obe kolá bez zastavenia, pridaj tretie. Ostrá bolesť znamená prestať, zadýchanie a ťažké nohy sú v poriadku.' },
  { topic: /^(?:plan|home|muscle)$/, ask: /\btazs\w*|\bnarocnejs\w*|\bpokrocil\w*|\bprilis lahk\w*|\bje to malo\b/, intent: 'plan',
    say: () => '🔥 **Ťažšia verzia**\n\n  • drepy: s výskokom alebo na jednej nohe pri stene, 10 – 12×\n  • kliky: nohy vyvýšené alebo pomalý spust na 3 sekundy, 10 – 15×\n  • výpady: do chôdze alebo bulharské s nohou na gauči, 10× na nohu\n  • mostík na jednej nohe: 12×\n  • plank so striedavým dvíhaním rúk: 40 – 60 sekúnd\n\n4 až 5 kôl, pauza 45 sekúnd. Skonči, keď sa ti začne kaziť technika, nie až keď nevládzeš.' }
];
/** "a bez cvičenia?", "a pre začiatočníka?", "dá sa to vôbec?" po rade. */
export function moreOn(topic: string, full: string, ctx: CoachContext): { text: string; intent: string } | null {
  if (tokens(full).length > 9) return null;
  const hit = MORE.find(x => x.topic.test(topic) && x.ask.test(full));
  return hit ? { text: hit.say(ctx), intent: hit.intent } : null;
}

// ------------------------------------------------------------
// Fakty o potravinách
// ------------------------------------------------------------

/** Obsah na 100 g sú zaokrúhlené bežné tabuľkové hodnoty, denné dávky podľa EFSA. */
const SOURCES: Array<[RegExp, string]> = [
  [/\bzelez[oau]\b/, '🩸 **Najviac železa majú** (na 100 g):\n  • bravčová pečeň približne 18 mg, kuracia 11 mg\n  • horká čokoláda okolo 12 mg, tekvicové semienka 9 mg\n  • varená šošovica a fazuľa 2 – 3 mg, hovädzie 2 – 3 mg, tofu okolo 3 mg\n\nDenne treba približne 11 mg, ženám pred prechodom 16 mg. Z mäsa sa vstrebe lepšie; k strukovinám pridaj papriku alebo citrón a čaj s kávou si daj až hodinu po jedle.\n\nTabletky so železom ber až po krvnom teste, zbytočné železo škodí. V tehotenstve pečeň vynechaj, má priveľa vitamínu A.'],
  [/\bvapnik\w*|\bkalci\w*/, '🦴 **Najviac vápnika majú** (na 100 g):\n  • mak okolo 1400 mg, parmezán 1200 mg, eidam 700 mg\n  • sardinky s kosťami 380 mg, mandle 270 mg, tofu s vápnikom okolo 350 mg\n  • jogurt a mlieko 120 mg\n\nDospelý potrebuje približne 950 mg denne. Stačí napríklad pohár mlieka, jogurt a dva plátky tvrdého syra; bez mliečnych siahni po obohatených rastlinných nápojoch.'],
  [/\bhorcik\w*|\bmagnezi\w*/, '🌰 **Najviac horčíka majú** (na 100 g):\n  • tekvicové semienka okolo 550 mg, kešu a mandle 270 – 290 mg\n  • horká čokoláda 230 mg, ovsené vločky okolo 140 mg\n  • varená fazuľa a šošovica 35 – 60 mg, banán 27 mg\n\nDenne treba približne 300 mg (ženy) až 350 mg (muži). Hrsť orechov, ovsená kaša a strukoviny to pokryjú aj bez tabletiek.'],
  [/\bdraslik\w*|\bkali[ua]m?\b/, '🥔 **Najviac draslíka majú** (na 100 g):\n  • sušené marhule okolo 1100 mg, pečené zemiaky v šupke 530 mg\n  • avokádo 480 mg, varený špenát 460 mg, fazuľa 400 mg\n  • losos okolo 370 mg, banán 360 mg\n\nDenne treba približne 3500 mg. Pri chorých obličkách alebo liekoch na tlak sa na draslík najprv opýtaj lekára.'],
  [/\bzinok\b|\bzink\w*/, '🥩 **Najviac zinku majú** ustrice, hovädzie mäso (5 – 6 mg na 100 g), tekvicové semienka (7 – 8 mg), tvrdé syry (3 – 4 mg), ovsené vločky (3 – 4 mg) a strukoviny.\n\nDenne treba približne 7 až 16 mg podľa pohlavia a toho, koľko ješ celozrnného a strukovín. Dlhodobé vysoké dávky z tabletiek škodia, bránia vstrebať meď.'],
  [/\bvitamin\w* c\b|\bceck\w*\b/, '🍋 **Najviac vitamínu C majú** (na 100 g):\n  • čierne ríbezle okolo 180 mg, červená paprika 130 mg\n  • kiwi 90 mg, surová brokolica 90 mg, jahody 60 mg, pomaranč 50 mg\n\nDenne stačí 95 až 110 mg, teda jedna paprika alebo dva pomaranče. Varením sa časť stratí, preto jedz niečo aj surové.'],
  [/\bb ?12\b/, '🥚 **Vitamín B12** je len v živočíšnych potravinách: najviac ho má pečeň, potom sardinky, losos, hovädzie, vajcia a mliečne výrobky. Denne treba približne 4 µg.\n\nZ rastlín ho nezískaš, takže pri vegánskej strave ho dopĺňaj vždy. Pri vegetariánskej pomôžu vajcia a mlieko, no krv si občas skontroluj.'],
  [/\bomega\b/, '🐟 **Najviac omega-3 majú** tučné morské ryby: makrela, losos, sleď a sardinky. Stačia dve porcie rýb týždenne.\n\nZ rastlín sú to mleté ľanové semienka, chia a vlašské orechy; telo z nich využije len časť, preto pri strave bez rýb pomôže olej z rias.'],
  [/\bjod\w?\b/, '🧂 **Jód** máme hlavne z jodidovanej soli, morských rýb, mlieka a vajec. Denne treba približne 150 µg. Riasy s ním opatrne, niektoré ho majú toľko, že štítnej žľaze škodia.'],
  [/\bvlaknin\w*/, '🌾 **Najviac vlákniny majú** (na 100 g):\n  • chia a ľanové semienka okolo 30 g, ovsené vločky 10 g\n  • varená šošovica a fazuľa 7 – 8 g, celozrnný chlieb 6 – 7 g, maliny 6 g\n  • hruška 3 g, brokolica 3 g, jablko so šupkou 2 – 3 g\n\nMier aspoň na 25 g denne. Pridávaj ju postupne a k tomu pi viac vody, inak nafukuje.'],
  [/\bbielkovin\w*|\bprotein\w*/, '🥩 **Najviac bielkovín majú** (na 100 g):\n  • tvrdý syr 25 – 35 g, varené kuracie či morčacie prsia okolo 30 g, tuniak 25 g\n  • tofu 12 – 15 g, tvaroh 12 – 18 g, vajcia 13 g\n  • varená šošovica a fazuľa 8 – 9 g, grécky jogurt 6 – 10 g\n\nNa kalórie vychádzajú najlepšie chudé mäso, ryby, nízkotučný tvaroh a vaječné bielky.']
];
const WHERE = /\b(?:co|kde|v com|ktor\w*|ak(?:e|y|a|o|ych)|z coho)\b.*\b(?:najviac|vela|dost|bohat\w*|zdroj\w*|obsahuj\w*|najd\w*|ziska\w*|dopln\w*|je|su|ma|maju)\b|\bzdroj\w*\b/;

/** "čo má najviac železa?", "kde je vápnik?", "zdroje horčíka" */
export function sourcesOf(full: string): string | null {
  if (!WHERE.test(full) || !/\bnajviac\b|\bvela\b|\bzdroj\w*|\bbohat\w*|\bobsahuj\w*|\bkde\b|\bv com\b|\bz coho\b|\bdopln\w*|\bv (?:akom|ktorom|akych|ktorych) jedl/.test(full) || /\b(?:som|mam|mal[ai]?|dnes|vcera|tyzd\w*|recept\w*|na (?:ranajky|obed|veceru|desiatu)|lacn\w*|najlacn\w*|cent\w*|okrem|nepijem|nejem|bez)\b/.test(full)) return null;
  // bez mäsa odpovie téma o rastlinnej strave
  return SOURCES.find(([re, text]) => re.test(full) && !(/\bveg/.test(full) && /tuniak, losos|^🥩 \*\*Najviac bielkovín/.test(text)))?.[1] || null;
}

const HEALTHY = /\b(?:je|su|ci)\b.*\b(?:ne)?zdrav\w*|\b(?:ne)?zdrav\w* (?:je|su)\b|\b(?:pribera|priberie|priberiem|priberam|pribrat|tlstne|stlstn\w*|vykrmi\w*)\b/;
const GOOD = /jablk|banan|hrusk|pomaranc|mandarin|jahod|malin|cucoried|hrozn|kiwi|mango|ananas|slivk|marhul|broskyn|ceresn|melon|grep|zelenin|paradaj|uhork|papri|brokolic|mrkv|karfiol|spenat|cuket|kapust|sosovic|fazul|cicer|hrach|ovsen|pohank|vajce|tvaroh|jogurt|kefir|losos|tuniak|tresk|ryba|kurac|morc|orech|mandl|avokad|zemiak|celozrn|cottage|skyr|tofu/;
/** "je banán zdravý? sused tvrdí, že sa po ňom priberá" */
export function healthyFood(full: string, hits: FoodHit[]): string | null {
  if (hits.length !== 1 || !HEALTHY.test(full) || /\b(?:som|mam|kolko|alebo|ci|kazdy den|zdravsi\w*|lepsi\w*|na (?:noc|veceru)|vecer)\b/.test(full)) return null;
  // „priberá sa z cestovín / z vína?“ má vlastné témy, tu len ovocie a zelenina
  if (!/\bzdrav|\bnezdrav/.test(full) && !/banan|jablk|hrusk|pomaranc|hrozn|mango|melon|jahod|ovoc|zemiak|zelenin/.test(norm(hits[0].item.name))) return null;
  const h = hits[0], name = norm(h.item.name), low = h.item.name.toLowerCase(), kcal = Math.round(h.item.kcal * h.grams / 100), unit = h.item.drink ? 'ml' : 'g';
  const portion = `Bežná porcia (${h.grams} ${unit}) má približne **${kcal} kcal**`, day = 'Priberá sa z toho, čo zješ navyše za celé dni a týždne, nie z jednej potraviny.';
  const treat = [/\bsladk/, /\balkohol/, /\bfast food/].some((_re, i) => foodGroup(['sladke', 'alkohol', 'fast food'][i])?.test(name)) || /vypraz|slanin|klobas|salam|cips|hranol/.test(name);
  if (treat) return `🙂 **${h.item.name}** na každý deň nie je, ale občas nič nepokazí. ${portion}, preto si dopraj menší kus a vychutnaj si ho. ${day}`;
  if (GOOD.test(name)) return `👍 Áno, **${low}** pokojne jedz. ${portion}${h.item.protein * h.grams / 100 >= 8 ? ` a ${round(h.item.protein * h.grams / 100, 0)} g bielkovín` : ''}. ${day}${/orech|mandl|avokad/.test(name) ? '\n\nMá však veľa energie v malom množstve, hrsť denne stačí.' : ''}`;
  return `👌 **${h.item.name}** je v bežnom množstve v poriadku. ${portion}. ${day} Ak ho máš rád, stačí ho započítať do dňa a pridať k nemu zeleninu a bielkoviny.`;
}

/** "ako rýchlo schudnem 10 kíl?": čas pri zdravom tempe */
export function paceNote(ctx: CoachContext, full: string): string {
  const m = /\b(\d{1,2}) ?(?:kg|kil\w*)\b/.exec(full), kg = m ? +m[1] : 0;
  if (kg < 2 || kg > 40 || !/\bschud\w*|\bzhod\w*|\bchudn\w*|\bdole\b/.test(full)) return '';
  const from = Math.round(kg), to = Math.round(kg / 0.5), weight = currentWeight(ctx), low = weight && tdee(ctx) && targetCalories(ctx) <= leastCalories(ctx);
  return `⏳ **${kg} kg zdravo trvá približne ${from} až ${to} týždňov**, rátaj skôr s tým dlhším.${low ? ' Nižší príjem už neskúšaj, radšej pridaj kroky.' : ''}`;
}
