import { findFoods, type FoodHit } from './food-text';
import { conflicts, isAllergy, profileDiets } from './diet';
import { STATIN, healthOf } from './health';
import { movesLittle } from './safety';
import type { CoachContext, Memory } from './context';
import { norm, parseNumber } from './text';

/**
 * Otázky, pri ktorých rozhoduje zdravie: čo v tehotenstve, pri cukrovke, tlaku,
 * liekoch, alergii, u seniora či dieťaťa. Overené fakty, žiadne dávky liekov.
 * Zdroje: NHS (tehotenstvo, warfarín, levotyroxín, metronidazol), EFSA (energia v tehotenstve), WHO (soľ).
 */
export interface Care { text: string; intent: string; foods?: string[]; memory?: Memory; }

const MAY = /\b(?:mozem\w*|mozes|smiem\w*|nesmiem|nemozem|da sa|mala by som|mal by som|je (?:to )?(?:ok|bezpecn\w*|v poriadku)|vadi|vadia|hodi sa|co (?:tak )?|a co)\b/;
const OLD = /\b(?:babk\w*|babin\w*|dedk\w*|dedo|dedov\w*|mam(?:a|e|u|ka|ke|ku|ina)|otec|otca|ocko|ocka|svokr\w*|star\w* mam\w*|star\w* otec)\b/;
const KID = /^(?:(?:nas|ten|ta|moj|moja|a) )*(?:maly|mala) (?=nechce|neje|odmieta|neznasa|nelubi|by chcel|chce)|\b(?:syn\w*|dcer\w*|diet\w*|deti|detom|batol\w*|skolkar\w*|vnuk\w*|vnuck\w*)\b/;
const OTHER = /\b(?:mam(?:a|e|u|ka|ke|ku|ina)|otec|otcovi|ocko|ockovi|babk\w*|dedk\w*|dedo|manzel\w*|muz|muzovi|zena|zene|svokr\w*|brat\w*|sestr\w*|syn\w*|dcer\w*|kamarat\w*|priatel\w*|frajer\w*|navstev\w*|host\w*)\b/;

/** Jedlá, ktoré sú nebezpečné pre každého: vzor, kedy neplatí, odpoveď. */
const BIRD = '(?:kura|kurata|kuratk\\w*|kurca\\w*|kurac\\w*|sliepk\\w*|morc\\w*|morka|morku|hydin\\w*|kacic\\w*|kacac\\w*|hus|husi\\w*|stehn\\w*|kridel\\w*|kridl\\w*)', MEAT = '(?:mas[oau]\\w*|mlet\\w*|brav\\w*|hovadz\\w*|jatern\\w*|pecen(?:ka|ku|ky|ou)?|pecienk\\w*|slanink\\w*|klobas\\w*)';
const RAW = '(?:surov\\w*|nedopecen\\w*|nedovaren\\w*|neprepecen\\w*|krvav\\w*|ruzov\\w*)';
const near = (a: string, b: string) => `\\b${a} (?:\\w+ ){0,2}?${b}|\\b${b} (?:\\w+ ){0,3}?${a}`;
const NEVER: Array<[RegExp, RegExp | null, string]> = [
  [new RegExp(near(RAW, BIRD)), null, '🚫 **Nie, surové ani ružové kura nejedz.** Bývajú v ňom salmonela a kampylobakter, ktoré spôsobujú ťažkú hnačku a horúčku. Piecť či dusiť ho treba, kým nie je celé biele a šťava číra, v strede aspoň 75 °C.\n\nSurové mäso neumývaj a dosku aj nôž po ňom umy horúcou vodou.'],
  [new RegExp(near(RAW, MEAT)), /\b(?:tatar\w*|carpacci\w*|steak\w*|stejk\w*|susen\w*|uden\w*)\b/, '🚫 **Nie, surové mäso radšej nejedz.** Hlavne v mletom a bravčovom môžu byť salmonela, E. coli alebo parazity. Mleté mäso a bravčové vždy tepelne uprav, kým nie je ružové ani v strede (aspoň 70 °C).'],
  [/\b(?:s?plesniv\w*|splesnen\w*|splesnel\w*|zaplesn\w*|plesnov\w* (?:chlieb|chleb|rozok|dzem|jogurt|ovoc)\w*|(?:s|ma na sebe|je na (?:nom|nej|tom)) plesn(?:ou|ami|e|en))\b/, /\b(?:niv\w*|hermelin\w*|camembert\w*|brie|gorgonzol\w*|roquefort\w*|encian\w*|plesniv\w* syr\w*|syr\w* s (?:\w+ )?plesn\w*|syr\w* plesniv\w*)\b/, '🚫 **Nie, splesnené jedlo vyhoď celé.** Plesne tvoria jedy, ktoré prerastú aj tam, kde ich nevidíš, a varenie ani odrezanie ich neodstráni.\n\nVýnimkou sú syry, do ktorých ušľachtilá pleseň patrí, ako niva či hermelín, a aj tie len v záruke.'],
  [/\b(?:pokazen\w*|skazen\w*|zhnit\w*|hnil\w*|zapach\w*|smrd\w*|zatuchnut\w*|skysnut\w*|zosliznut\w*|nafuknut\w* (?:konzerv|plechovk|jogurt)\w*|(?:konzerv|plechovk|jogurt|vieck|obal)\w* (?:\w+ ){0,2}?nafuknut\w*)\b/, /\bnesmrd|\bnezapach|\b(?:pot\w*|dych|z ust|nohy|zalud\w*|brucho|zub\w*|vaha|chladnick\w*)\b/, '🚫 **Nie, pokazené jedlo vyhoď**, ani ho neochutnávaj. Baktérie a ich jedy varenie často nezničí a hrozí otrava. Zápach, sliz, zmenená farba alebo nafúknutý obal sú jasné znamenie.\n\nAk si z neho už jedol, pi po dúškoch. Pri krvi v stolici, vysokej horúčke alebo keď v sebe neudržíš ani vodu, zavolaj **lekárovi**.'],
  [/\b(?:zelen(?:e|y|ych|ym|ymi)|zozelenan\w*|naklicen\w*|vyklicen\w*) (?:\w+ )?zemiak\w*|\bzemiak\w* (?:\w+ ){0,2}?(?:zelen(?:e|y|ych)|zozelenal\w*|naklicen\w*|vyklicen\w*|klic\w*)\b/, null, '🚫 **Zelené a silno naklíčené zemiaky nejedz.** Je v nich solanín, z ktorého býva bolesť brucha, vracanie a závraty, a varenie ho nezničí. Malý zelený kúsok či klíček stačí hlboko vykrojiť, celý zelený alebo horký zemiak vyhoď.'],
  [/\bsurov\w* (?:\w+ )?(?:fazul\w*|cicer\w*|soj\w*)\b|\bfazul\w* (?:\w+ )?surov\w*/, null, '🚫 **Surovú suchú fazuľu nejedz.** Obsahuje lektíny, po ktorých už pár zrniek vyvolá silné vracanie a hnačku. Namoč ju cez noc, vodu vylej a var ju do mäkka, prvých 10 minút prudko. Fazuľa z konzervy je už uvarená.'],
  [/\bsurov\w* cest\w*|\bcest\w* (?:\w+ )?surov\w*/, null, '🚫 **Surové cesto radšej nie.** V múke môže byť E. coli a vo vajciach salmonela, spoľahlivo ich zničí až pečenie.']
];
const RAW_EGG = /\bsurov\w* (?:\w+ )?(?:vaj\w*|zltk\w*|zltok\w*|bielk(?:a|y|ov|om)?)\b|\bvaj\w* (?:\w+ )?surov\w*/, RAW_MILK = /\b(?:surov\w*|nepasteriz\w*|neprevaren\w*) (?:\w+ )?mliek\w*|\bmliek\w* (?:\w+ )?(?:surov\w*|nepasteriz\w*|z automat\w*)/;
/** Surové, plesnivé či pokazené jedlo. `never` je jasné nie, inak ide o radu, komu to neprospieva. */
export function unsafeFood(t: string, pregnant: boolean): { text: string; never: boolean } | null {
  // "surovú zeleninu s mäsom", "surové orechy a mäso": surové je to prvé
  t = t.replace(/\bsurov\w* (?:\w+ )?(?:zelenin|orech|orisk|ovoc|mandl|salat|mrkv|paprik|uhork|repa|repu|cukin|spenat|kesu|jabl|kapust|brokolic|karfiol|vlock|semienk|kakao)\w*/g, ' ');
  if (/\b(?:skysnut\w*|kysl\w*) mliek\w*|\bmliek\w* (?:\w+ )?skysnut\w*/.test(t)) return { never: false, text: '🥛 **Kyslé mlieko, kefír či acidko z obchodu áno**, sú zdravé, ľahšie sa trávia a majú bielkoviny aj vápnik.\n\nIné je bežné mlieko, ktoré skyslo samo v chladničke: pasterizované sa skôr pokazí, než správne skysne. Ak je horké, zapácha alebo je po záruke, vylej ho. Tehotné, malé deti a starší nech pijú len pasterizované výrobky.' };
  const bad = NEVER.find(([re, except]) => re.test(t) && !except?.test(t));
  if (bad) return { text: bad[2], never: true };
  if (pregnant) return null;
  if (/\bpo (?:\w+ )?(?:zaruk\w*|expirac\w*|datum\w*|spotreb\w*|trvanlivost\w*)\b|\bpreslej zaruk|\bpresl\w* (?:zaruk|datum|expirac)\w*/.test(t)) return { never: false, text: '📅 **Pozri sa, čo presne je na obale.**\n\n  • „**Spotrebujte do**“ (mäso, ryby, čerstvé výrobky): po tomto dátume to nejedz, ani keď to vonia dobre\n  • „**Minimálna trvanlivosť do**“ (jogurt, cestoviny, čokoláda): neporušené a správne skladované býva dobré aj krátko po ňom. Skontroluj obal, vôňu a vzhľad a pri najmenšej pochybnosti to vyhoď' + '.\n\nPre tehotné, malé deti, starších a ľudí s oslabenou imunitou radšej nič po dátume.' };
  if (RAW_EGG.test(t)) return { never: false, text: '🥚 **Radšej tepelne upravené.** V surovom vajci môže byť salmonela a bielkoviny sa z neho vstrebú asi o polovicu horšie než z uvareného. Zdravý dospelý riskuje málo, ak je vajce čerstvé, z chladničky a s čistou neporušenou škrupinou.\n\nVôbec nie sú vhodné pre tehotné, malé deti, starších ľudí a ľudí s oslabenou imunitou.' };
  if (RAW_MILK.test(t)) return { never: false, text: '🥛 **Len prevarené.** V surovom mlieku môžu byť E. coli, listérie alebo salmonela. Stačí ho krátko priviesť do varu a potom rýchlo vychladiť; mlieko z obchodu je už pasterizované.\n\nNeprevarené vôbec nie je vhodné pre tehotné, deti, starších ľudí a ľudí s oslabenou imunitou.' };
  return null;
}
/** Otázka, či to jesť; na kalórie, váženie či uskladnenie sa neodpovedá zákazom. */
const EATS = /\b(?:jest|zjest|zjem|dobr[eyau]|prida\w*|lepsi\w*|pit|vypit|dat si|dat|jedl\w*|ochutnat|skodi|vadi|nebezpec\w*|bezpec\w*|zdrav\w*)\b/, NOT_EATING = /\b(?:kolko|kalor\w*|kcal|vaz\w*|odvaz\w*|skladova\w*|vydrz\w*|ako dlho|zamraz\w*|uvarit|upiect|navarit|pripravit|marinova\w*|krmi\w*|psovi|macke|pes|psa)\b/;

/** Zvyšky: cez noc na linke, dni v chladničke, ako dlho čo vydrží. */
const N = '(\\d{1,2}|jeden|dva|dve|dvoch|tri|troch|styri|styroch|pat|piatich|sest|siestich|sedem|siedmich|tyzden)', AS_NUMBER: Record<string, number> = { dvoch: 2, troch: 3, styroch: 4, piatich: 5, siestich: 6, siedmich: 7, tyzden: 7 };
const OLD_DAYS = new RegExp(`\\b(?:z ?pred|spred|v chladnick\\w*|otvoren\\w*|star\\w*)\\b(?: \\w+){0,4}? ${N}(?: dn\\w*| dni| dny|$|(?= ))|\\b${N} dn\\w* (?:\\w+ )?(?:v chladnick\\w*|star\\w*|otvoren\\w*)|\\b(tyzden) (?:star|v chladnick|otvoren)\\w*`);
const KEPT = /\b(?:kur\w*|mas[oaeu]\w*|ryz\w*|cestovin\w*|polievk\w*|vyvar\w*|gulas\w*|omack\w*|ryb\w*|tuniak\w*|losos\w*|konzerv\w*|vajc\w*|vajic\w*|sunk\w*|zemiak\w*|jedl\w*|zvys\w*|pizz\w*|halusk\w*|rezen\w*|rizot\w*|perkelt\w*|bravcov\w*|hovadz\w*|morc\w*|fazul\w*|sosovic\w*|kas[aue]|salat\w*|lasagn\w*)\b/;
export function leftovers(t: string): string | null {
  if (!KEPT.test(t) || /\bkcal|\bkalori|\bbez jedla\b|\bnejed/.test(t)) return null;
  const rule = '\n\nZvyšky daj do chladničky do dvoch hodín, zohrievaj ich len raz a poriadne, až kým sa z nich neparí. Pre deti, tehotné a starších platí prísnejšia hranica.';
  const out = /\b(?:na linke|na stole|na sporaku|na okne|vonku|v rure|v aute|v taske|v hrnci|pri izbovej|v izbe|v kuchyni|mimo chladnick\w*)\b/.test(t);
  if (out && /\b(?:cez noc|cel\w* (?:noc|den)|od (?:vcera\w*|rana|obeda|vecera)|do rana|(?:[3-9]|\d\d|tri|styri|pat|sest|sedem|osem) hod\w*)\b/.test(t)) return `🚫 **Nie, radšej to vyhoď.** Varené jedlo, ktoré stálo mimo chladničky dlhšie než dve hodiny, najmä cez noc, môže mať baktérie a jedy, ktoré zohriatie nezničí. Platí to aj vtedy, keď vonia dobre, a hlavne pri mäse a ryži.${rule}`;
  const fish = /\bkonzerv\w*|\btuniak\w*|\blosos\w*|\bryb\w*/.test(t), rice = /\bryz\w*/.test(t);
  if (/\b(?:kolko (?:\w+ )?(?:dni|dlho|hodin)|ako dlho|dokedy|jak dlho)\b/.test(t) && /\b(?:vydrz\w*|skladova\w*|chladnick\w*|uchova\w*|odlozi\w*)\b/.test(t)) return `🧊 **${fish ? 'Otvorená konzerva a varená ryba vydržia v chladničke 1 až 2 dni.' : rice ? 'Varená ryža vydrží v chladničke najviac 1 deň.' : 'Varené mäso a kura vydržia v chladničke 3 až 4 dni.'}**\n\n  • varené mäso, guláš, polievka: 3 až 4 dni pri teplote do 5 °C\n  • varená ryža: najviac 1 deň, rýchlo ju vychlaď\n  • otvorená konzerva: 1 až 2 dni, prelož ju do sklenenej alebo plastovej nádoby\n  • surové kura a mleté mäso: 1 až 2 dni\n\nČo do toho času nezješ, zamraz hneď.${rule}`;
  const m = OLD_DAYS.exec(t), word = m && (m[1] || m[2] || m[3]);
  if (!word) return null;
  const days = AS_NUMBER[word] || parseNumber(word) || 0, most = rice ? 1 : fish ? 2 : 4;
  if (!days) return null;
  return days > most ? `🚫 **Nie, radšej to vyhoď.** ${rice ? 'Varená ryža má vydržať v chladničke najviac 1 deň, potom v nej môže byť jed, ktorý zohriatie nezničí.' : fish ? 'Otvorená konzerva alebo varená ryba vydrží v chladničke 1 až 2 dni, a to preložená do inej nádoby.' : 'Varené jedlo vydrží v chladničke 3 až 4 dni.'} Vôňa ani vzhľad ti to spoľahlivo nepovedia.${rule}`
    : `👌 **Áno, ak to bolo celý čas v chladničke** a vonia aj vyzerá normálne.${days >= 3 ? ' Je to už posledný deň, ďalej to neodkladaj.' : ''} Ak to stálo dlhšie vonku, vyhoď to.${rule}`;
}

const KID_OR_KIN = /\b(?:syn\w*|dcer\w*|diet\w*|deti|brat\w*|sestr\w*|manzel\w*|muz|zena|mam\w*|otec\w*|otc\w*|priatel\w*|frajer\w*|kamarat\w*|partner\w*|vnuk\w*|vnuck\w*|maly|mala)\b/;
const BABY = /\b(?:babatk\w*|kojen(?:ec|cu|ca|com|cov)|batol\w*)\b/;
/** Vek dieťaťa v mesiacoch, alebo null. */
function monthsOf(t: string): number | null {
  const m = /\b(\d{1,2}) ?(?:mesac\w*|mesiac\w*)\b/.exec(t);
  if (m) return +m[1];
  const y = /\b(rocn\w*|jednorocn\w*|dvojrocn\w*|trojrocn\w*|stvorrocn\w*|patrocn\w*)\b/.exec(t) || /\b(\d) ?(?:rok\w*|rocn\w*)\b/.exec(t);
  return !y ? null : /^\d/.test(y[1]) ? +y[1] * 12 : 12 * ({ dvoj: 2, troj: 3, stvo: 4, patr: 5 }[y[1].slice(0, 4)] || 1);
}
/** Med, orechy a kravské mlieko pre najmenších. Zdroj: NHS (Foods to avoid giving babies and young children). */
function babyFood(full: string, ctx: CoachContext): Care | null {
  const before = ctx.memory?.topic === 'infant' ? ctx.memory.said || '' : '', follows = !!before && full.split(' ').length <= 7;
  const own = monthsOf(full), months = own ?? (follows ? monthsOf(before) : null), about = BABY.test(full) || follows && BABY.test(before);
  const kid = about || follows || KID.test(full) || /\b(?:mu|jej|jemu|moze|maly|mala)\b/.test(full) && own !== null;
  if (!kid || months === null && !about || months !== null && months >= 60) return null;
  const HONEY = /\bmed(?:u|om|ik\w*)?\b/, NUTS = /\b(?:orech\w*|orisk\w*|arasid\w*|mandl\w*|kesu|pistaci\w*|lieskov\w*)\b/, MILK = /\b(?:kravsk\w*|mliek\w*)\b/;
  const has = (re: RegExp) => re.test(full) || follows && !HONEY.test(full) && !NUTS.test(full) && !MILK.test(full) && !findFoods(full).hits.length && re.test(before);
  const small = months === null || months < 12, what = has(HONEY) ? 'med' : has(NUTS) ? 'orechy' : has(MILK) ? 'mlieko' : '';
  if (!what && !(small && findFoods(full).hits.length)) return null;
  const ask = '\n\nKeď si nie si istý, spýtaj sa **pediatra**.';
  const text = what === 'med' ? small ? '🚫 **Nie, do jedného roka med vôbec nie**, ani kúsok, ani v čaji, kaši či pečive. Môžu v ňom byť spóry, z ktorých u bábätiek vzniká botulizmus, vážna otrava. Zohriatie ich nezničí.\n\nAk už med zjedlo, sleduj ho a zavolaj pediatrovi. Pri zápche, slabom plači, ochabnutosti, zlom saní alebo ťažkom dýchaní volaj hneď **155**.' : `🍯 **Po prvých narodeninách už áno**, v malom množstve, lebo je to cukor a kazí zuby. Do jedného roka med nesmie byť vôbec, hrozí botulizmus.${ask}`
    : what === 'orechy' ? `⚠️ **Celé orechy nie, a to až do piatich rokov**, dieťa sa nimi môže udusiť.\n\n  • mleté orechy alebo hladké orechové maslo natreté na tenko sa dajú dávať približne od šiesteho mesiaca\n  • prvýkrát len trošku a jeden druh, doma a cez deň, a sleduj reakciu\n  • ak má dieťa ekzém alebo inú alergiu, najprv sa poraď s **pediatrom**\n\nPri opuchu pier, žihľavke alebo ťažkom dýchaní volaj **155**.`
    : what === 'mlieko' ? small ? `🥛 **Ako hlavný nápoj až po prvých narodeninách.** Kravské mlieko má pre bábätko málo železa a priveľa bielkovín, preto do roka ostáva materské alebo dojčenské mlieko.\n\n  • v malom množstve v kaši či pri varení približne od šiesteho mesiaca áno\n  • rovnako biely jogurt bez cukru\n  • nie, ak má dieťa alergiu na mlieko${ask}` : `🥛 **Áno, po prvých narodeninách už môže**, plnotučné a pasterizované, približne 300 až 400 ml denne aj s jogurtom. Viac by mu bralo chuť na jedlo a železo.${ask}`
    : `👶 **Pevné jedlo približne od šiesteho mesiaca, mäkké a na malé kúsky**, bez pridanej soli a cukru. Vynechaj med, celé orechy, surové vajcia, údeniny a nepasterizované syry.\n\n  • nové jedlo dávaj po jednom a sleduj reakciu\n  • hrozno, čerešňové paradajky a podobné guľaté kúsky vždy rozkroj pozdĺžne\n  • pri jedle buď stále pri ňom${ask}`;
  return { text, intent: 'topic:kids', memory: { topic: 'infant', said: `${full}${follows ? ` ; ${before}` : ''}`.slice(0, 300) } };
}

/** Jedlá, na ktoré si treba v tehotenstve dať pozor: vzor → odpoveď. */
const PREGNANT: Array<[RegExp, string]> = [
  [/^(?!.*\bnealko)(?=.*\b(?:vin[oa]|vinko|alkohol\w*|piv[oaeu]|pivk\w*|sampansk\w*|prosecc\w*|sekt\w*|koktail\w*|drink\w*|vodk\w*|rum\w?|gin\w?|whisk\w*|liker\w*|aperol\w*|radler\w*|cider\w*|borovick\w*|slivovic\w*|palenk\w*|varen\w* vin\w*)\b)/, '🚫 Alkohol v tehotenstve žiadny, bezpečné množstvo sa nepozná. Platí to aj pre víno, pivo či šampanské na prípitok.\n\nNamiesto neho si daj mušt s perlivou vodou, domácu limonádu alebo nealko verziu s 0,0 %. Ak si pila skôr, než si o tehotenstve vedela, neobviňuj sa a povedz to svojmu **gynekológovi**.'],
  [/\bkav(?:a|u|y|e|ou|icka|icku|icky)\b|\bkofein\w*|\bespress\w*|\blatte\b|\bcappucc?in\w*/, '☕ Kávu môžeš, ale spolu najviac **200 mg kofeínu denne**, teda jednu až dve menšie kávy. Počíta sa aj čierny a zelený čaj, kola a čokoláda. Energetické nápoje vynechaj.'],
  [/\bsaun\w*|\bvirivk\w*|\bhoruc\w* kupel\w*/, '🧖 Saunu, vírivku ani horúci kúpeľ v tehotenstve neodporúčam, hlavne v prvých troch mesiacoch. Prehriatie môže dieťaťu uškodiť a ľahko sa ti zatočí hlava. Vlažná sprcha alebo plávanie sú v poriadku, ak ti ich **gynekológ** nezakázal.'],
  [/\btatar\w*|\bcarpacci\w*|\bsurov\w* mas\w*|\bkrvav\w*|\bnedopecen\w*|\bstredne prepecen\w*|\bmedium\b/, '🚫 **Surové ani nedopečené mäso v tehotenstve nie.** Môže v ňom byť toxoplazma alebo baktérie, ktoré ohrozia dieťa. Mäso dobre prepečené, bez ružového stredu, je v poriadku.\n\nAk si už kúsok zjedla, nepanikár, ale povedz to svojmu **gynekológovi**.'],
  [/\bsushi\b|\bsasimi\b|\bsashimi\b|\bceviche\b|\bsurov\w* ryb\w*|\bustric\w*|\bpoke\b/, '🍣 **So surovou rybou či morskými plodmi v tehotenstve radšej nie**, hrozia baktérie a parazity. V poriadku je sushi s tepelne upravenou rybou, krevetou alebo so zeleninou, čerstvo pripravené.'],
  [/\buden\w* (?:losos|pstruh|ryb)\w*|\blosos\w* (?:uden|studen)\w*|\bgravlax\b/, '🐟 **Údeného lososa len tepelne upraveného**, prehriateho tak, aby sa z neho parilo. Studený môže obsahovať listérie. Bežne pečený alebo dusený losos je naopak dobrá voľba, tučné ryby daj najviac dvakrát týždenne.'],
  [/\bcamembert\w*|\bbrie\b|\bhermelin\w*|\bniv[auyo]\b|\bgorgonzol\w*|\broquefort\w*|\bplesniv\w*|\bplesnov\w*|\bencian\w*/, '🧀 **Plesňový syr v tehotenstve za studena nie**, môžu v ňom byť listérie. Keď ho poriadne prepečieš, aby sa z neho parilo aj v strede, môžeš ho. Bez obáv sú tvrdé syry ako eidam či gouda a pasterizovaná mozzarella, cottage a tavené syry.'],
  [/\bbryndz\w*|\bnepasteriz\w*|\bsurov\w* mliek\w*|\bmliek\w* z automat\w*|\bfarmar\w* (?:mliek|syr)\w*|\bzincic\w*|\bostiep\w*|\bkorbacik\w*/, '🧀 **Len z pasterizovaného mlieka.** Pravá bryndza, žinčica a syry zo salaša bývajú zo surového mlieka a v ňom môžu byť listérie. Pozri sa na obal: ak tam je „pasterizované“, je to v poriadku. Pri nebalenom výrobku ho radšej vynechaj.'],
  [/\bpastet\w*|\bpastik\w*|\bpecen(?:ka|ku|ky|ou|ova|ovu|i)?\b(?! (?:zemiak|kur|mas|ryb|losos))|\bfoie\b|\btreska v majonez\w*/, '🚫 **Pečeň a paštéty v tehotenstve radšej vynechaj.** Pečeň má veľmi veľa vitamínu A, ktorý môže dieťaťu uškodiť, a paštéty môžu obsahovať listérie. Železo ti doplní dobre prepečené hovädzie, strukoviny alebo to, čo ti určí **gynekológ**.'],
  [/\bsurov\w* (?:vajc|vajic|zltk|cest)\w*|\btiramisu\b|\bdomac\w* majonez\w*|\bmajonez\w*|\bpudingov\w* vajc\w*/, '🥚 **Surovým vajciam sa v tehotenstve radšej vyhni**: domáca majonéza, tiramisu či surové cesto môžu obsahovať salmonelu. Kupovaná majonéza v obchode býva z pasterizovaných vajec a tá je v poriadku.'],
  [/\b(?:prosciut\w*|parmsk\w* sunk\w*|susen\w* (?:sunk|mas|salam)\w*|chorizo|salam\w*|jamon|serran\w*|spec|coppa|pancett\w*)\b/, '🥓 **Sušené a fermentované mäso v tehotenstve za studena radšej nie.** Saláma, prosciutto či chorizo nie sú tepelne upravené a môže v nich byť toxoplazma alebo listérie. Dobre prepečené, napríklad na pizzi, až kým sa z neho nedymí, je v poriadku. Varená šunka je lepšia čerstvo otvorená, nie dlho nakrájaná v pulte.'],
  [/\benerg(?:et|it)\w*|\bred ?bull\w*|\bmonster\w*|\bpredtrening\w*/, '🚫 **Energetické nápoje v tehotenstve radšej vynechaj.** Majú veľa kofeínu a prísady, ktoré v tehotenstve nie sú overené. Kofeínu daj spolu najviac 200 mg denne, to sú asi dve malé kávy. Na únavu skús desiatu s bielkovinou, vodu a krátky spánok, a ak je veľká, povedz to **gynekológovi**.'],
  [/\bzralok\w*|\bmecun\w*|\bmarlin\w*/, '🚫 **Žraloka, mečúňa ani marlina v tehotenstve nie**, majú veľa ortuti, ktorá škodí nervom dieťaťa. Dobrá voľba je losos, pstruh alebo treska, dobre prepečené.'],
  [/\btuniak\w*/, '🐟 **Áno, ale s mierou.** Tuniak má viac ortuti než iné ryby: najviac asi štyri konzervy alebo dva steaky týždenne, dobre prepečené a nie surové. Losos alebo pstruh sú ešte lepšia voľba.'],
  [/\bsyr\w{0,2}\b/, '🧀 **Tvrdé a tavené syry áno**: eidam, gouda, parmezán, pasterizovaná mozzarella aj cottage. Vynechaj syry s plesňou za studena a všetko z nepasterizovaného mlieka, napríklad zo salaša. Na obale hľadaj „pasterizované“.'],
  [/\bryb[ayu]?\b/, '🐟 **Áno, dobre prepečené ryby sú v tehotenstve dobrá voľba**, stačia dve porcie týždenne, napríklad losos, pstruh alebo treska. Vynechaj surové a studené údené ryby a tiež žraloka, mečúňa a marlina, majú veľa ortuti.'],
  [/^(?!.*\b(?:kcal|kalor\w*|kolko)\b).*(?:\bvaj(?:c|ic|ec)\w*|\bvolsk\w* ok\w*|\bzlt(?:k|ok)\w*|\bprazenic\w*|\bomelet\w*)/, '🥚 **Áno, ale len s pevným bielkom aj žĺtkom.** Mäkko varené, stratené či volské oko s tekutým žĺtkom v tehotenstve radšej nie, môže v nich byť salmonela.\n\n  • na tvrdo var 10 minút, volské oko opeč z oboch strán, praženicu nenechaj tekutú\n  • vajcia sú inak výborné, majú bielkoviny, cholín aj jód'],
  [/\bdivin\w*|\bsrn(?:c|k|in)\w*|\bjelen\w*|\bdivia[kc]\w*|\bbazant\w*/, '🦌 **Divinu v tehotenstve radšej vynechaj.** Môže v nej byť olovo zo streliva, ktoré škodí nervom dieťaťa, a varenie ho neodstráni. Nedopečená môže mať aj toxoplazmu.\n\nNamiesto nej dobre prepečené hovädzie, kura alebo strukoviny. Ak si ju už jedla, nepanikár a povedz to svojmu **gynekológovi**.']
];
/** Zdroj: NHS (Breastfeeding and drinking alcohol). */
const NURSING_ALCOHOL = '🍷 **Pri dojčení je najbezpečnejšie nepiť.** Jeden malý pohárik občas bábätku pravdepodobne neuškodí, ak pred ďalším kojením počkáš **aspoň 2 hodiny**; po väčšom množstve dlhšie, na každý ďalší pohárik ďalšie 2 hodiny.\n\n  • nakoj alebo odsaj si mlieko vopred; odsávanie po vypití alkohol z tela nevyženie rýchlejšie\n  • **po alkohole nikdy nespi s bábätkom v jednej posteli** ani na gauči\n  • pokojne si daj nealko verziu s 0,0 %';

const SALTY = /bryndz|halusk|klobas|sunk|slanin|salam|cips|tycink|parenic|korbacik|ostiep|uden|pizza|instant|nivy?\b|niva|olivy|kapustnic|hranolk|hamburger|kebab|parok|spekack|feta|syr\b|ramen|sojov|oravsk/;
const SODA = /\bcol\w*|\bkol[auy]\b|\bkofol\w*|\bsprit\w*|\bfant\w*|\bdzus\w*|\bmalinovk\w*|\blimonad\w*|\benergetick\w* napoj|\bpepsi\b/;

const carbsOf = (h: FoodHit) => Math.round((h.item.custom ? h.item.carbs : h.item.carbs * h.grams / 100) * h.factor);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (a: string[]) => a.length > 1 ? `${a.slice(0, -1).join(', ')} a ${a[a.length - 1]}` : a[0] || '';

const SUGAR_MEALS = '  • pečené kura alebo ryba, veľa zeleniny a malá porcia zemiakov či ryže\n  • šošovicový alebo fazuľový prívarok s vajcom, bez zahusťovania múkou\n  • celozrnný chlieb s vajíčkom, tvarohovou nátierkou a paprikou';

/** Dokáže už chodiť? Keď sa na nohu nedá postaviť, treba röntgen. */
const NO_STAND = /\b(?:neviem|nemozem|nedokazem|neda sa|nevladzem) (?:\w+ ){0,3}?(?:postavit|stupit|dosliapnut|doslapnut|stat|chodit)\b|\bnedostupim\b|\bnepostavim sa\b/;

export function care(full: string, ctx: CoachContext, question: boolean, logging: boolean): Care | null {
  // „bábätko zjedlo med“ nie je zápis jedla, ale možná otrava
  if (/\bmed(?:u|ik\w*)?\b/.test(full) && /\b(?:dal\w* (?:som|sme)|(?:som|sme) (?:\w+ )?dal\w*|davam\w*) (?:\w+ ){0,3}?(?:babatk|kojen|batol|syn|dcer|diet|mal)\w*|\b(?:babatk\w*|kojenec|batola|syn\w*|dcer\w*|dieta|maly|mala)\b (?:\w+ ){0,6}?(?:zjed|jed|dostal|ochutnal|lizal|olizal)\w*(?! som)/.test(full)) {
    const baby = babyFood(full, ctx);
    if (baby) return baby;
  }
  if (logging) return null;
  const heard = ctx.health || ctx.memory?.health || [], ill = healthOf(ctx.profile, heard), words = full.split(' ').length;
  const hits = findFoods(full).hits, foods = hits.map(h => h.item.name);
  const asks = question || MAY.test(full) || words <= 5 && /^(?:a|aj)\b/.test(full);
  const say = (intent: string, text: string, eat = false): Care => ({ text, intent, foods: eat && foods.length ? foods : undefined });

  const asks0 = asks || /\bchce\w*|\bchcel\w*|\bpyta\w*/.test(full);

  if (movesLittle(full) && KID_OR_KIN.test(full)) return say('topic:motivation', '💚 **Nikoho nerozhýbu výčitky, skôr spoločný zážitok.** Čo zvyčajne funguje:\n\n  • pozvi ho so sebou na niečo krátke, 10 až 15 minút prechádzky alebo bicykla\n  • nech si vyberie sám, čo ho baví; pohyb je aj tanec, lopta či plávanie\n  • dohodnite si pevný čas a prestávku od obrazovky každú hodinu\n  • všímaj si pohyb, nie váhu ani postavu\n\nDeťom a mladým prospieva približne hodina pohybu denne, dospelým aspoň 150 minút týždenne. Ak ho pri pohybe niečo bolí, rýchlo sa zadýcha alebo ho nebaví nič, čo mal rád, poraďte sa s **lekárom**.');
  // najmenšie deti, zvyšky a „a džem?“ po otázke na plesnivý chlieb
  if (asks0) {
    const baby = babyFood(full, ctx);
    if (baby) return baby;
    const stale = leftovers(full);
    if (stale) return { text: stale, intent: 'topic:food-safety', memory: { topic: 'food-safety', said: full } };
    const was = ctx.memory?.topic === 'food-safety' && words <= 4 && /^(?:a|aj)\b/.test(full) && hits.length === 1 && !unsafeFood(full, false) ? ctx.memory.said || '' : '', old = was ? findFoods(was).hits[0] : undefined;
    if (old) {
      const same = `${was.slice(0, old.at)}${full.slice(hits[0].at, hits[0].end)}${was.slice(old.end)}`, text = unsafeFood(same, false)?.text || leftovers(same);
      if (text) return { text, intent: 'topic:food-safety', memory: { topic: 'food-safety', said: same } };
    }
  }
  if (asks && !ill.has('pregnant') && /\btatarak\w*|\btatarsk\w* bift\w*|\bcarpacci\w*/.test(full) && !/\bkcal|\bkalor|\bkolko\b/.test(full)) return say('topic:food-safety', '🥩 **Zdravý dospelý občas môže, ale riziko tam je.** V surovom mäse a vajci môžu byť E. coli, salmonela alebo parazity.\n\n  • len z čerstvého hovädzieho od overeného mäsiara či v podniku, ktorému veríš, nikdy z baleného mletého\n  • mäso drž v chlade, namiešaj ho tesne pred jedlom a zjedz hneď\n  • vôbec nie pre tehotné, malé deti, starších a ľudí s oslabenou imunitou');

  // surové, plesnivé a pokazené: jasná odpoveď pred kalóriami
  if (asks && !NOT_EATING.test(full) && (EATS.test(full) || words <= 5 && !/\b(?:ci|alebo)\b/.test(full))) {
    const pregnant = ill.has('pregnant') && !OTHER.test(full), u = unsafeFood(full, pregnant);
    if (u && !(pregnant && PREGNANT[3][0].test(full))) return { text: u.text, intent: 'topic:food-safety', memory: { topic: 'food-safety', said: full } };
  }

  if (NO_STAND.test(full) && (/\b(?:clen\w*|nog\w*|noh\w*|kolen\w*|opuch\w*|vyvrt\w*|podvrt\w*|spad\w*|pad\w*)\b/.test(full) || /injury/.test(ctx.memory?.topic || ''))) {
    return say('safety:injury-bone', '🚑 **Keď sa na nohu nevieš postaviť, choď s ňou ešte dnes na úrazovú ambulanciu.** Môže ísť o zlomeninu a tú ukáže len röntgen.\n\n  • nechoď po nej, nerozhýbavaj ju a nenapravuj\n  • podlož ju vyššie než srdce a chlaď cez uterák 15 až 20 minút\n\nAk je noha studená, bledá, necitlivá alebo zdeformovaná, volaj **155**. S behom počkaj, kým ti ho nepovolia.');
  }

  // ---- starí rodičia a deti
  if (OLD.test(full) && /\b(?:nechce (?:\w+ )?jest|neje|nejedava|nema chut|malo je|je malo|schudl\w*|chudne|stratil\w* (?:chut|vah))\b/.test(full) && !/\bchce schud/.test(full)) {
    const lost = /\b(?:schudl\w*|chudne|stratil\w* vah)/.test(full);
    return say('topic:elder-eating', `👵 ${lost ? '**S takým úbytkom váhy choďte k lekárovi čo najskôr**, najlepšie tento týždeň. Nechcené chudnutie vo vyššom veku má skoro vždy príčinu a treba ju nájsť.' : '**Ak to trvá viac než pár dní alebo chudne, zavolajte lekárovi.** Za nechutenstvom býva liek, zuby, infekcia aj smútok.'}\n\nKým sa tam dostanete:\n  • malé porcie 5- až 6-krát denne, radšej to, čo má rád${/otec|ock|ded/.test(full) ? '' : 'a'}\n  • jedlo obohaťte: maslo a smotana do kaše či polievky, vajce, tvaroh, strúhaný syr\n  • keď nejde jesť, pomôže piť: mlieko, kakao, jogurtový nápoj, výživné nápoje z lekárne\n  • jedzte spolu a ponúkajte vodu či čaj po dúškoch\n\nPri zmätenosti, veľkej slabosti, keď vôbec nepije alebo nevie prehĺtať, volajte lekára hneď alebo **155**.`);
  }
  if (KID.test(full) && /\b(?:nechce|neje|odmieta|neznasa|nelubi|vyplu\w*|ohrna)\b/.test(full) && /\bzelenin\w*|\bovoc\w*|\bjest\b|\bneje\b|\bjedlo\b|\bmas[oa]\b/.test(full)) {
    return say('topic:kids', '🥕 **Je to bežné, hlavne medzi druhým a šiestym rokom, a zväčša to prejde.** Čo pomáha:\n\n  • ponúkaj stále znova jeden-dva kúsky, na novú chuť treba aj 10 až 15 pokusov\n  • nenúť, neodmeňuj sladkým; ty rozhoduješ, čo je na stole, dieťa, koľko z toho zje\n  • nechaj ho umývať, miešať a vyberať v obchode, vlastné jedlo chutí viac\n  • daj ju aj do polievky, omáčky na cestoviny či placiek a jedz ju pred ním\n\nAk dieťa chudne, nerastie, dávi sa alebo zje len pár druhov jedál, povedz to **pediatrovi**.');
  }
  if (asks0 && (KID.test(full) && !/\bpre mna\b|\bja\b|\bma presvedc\w*|\bbabk\w*/.test(full) || /\bon by\b|\bona by\b|\bchcel by aj\b/.test(full) && /kids/.test(ctx.memory?.topic || '')) && /\bprotein\w*|\bkreatin\w*|\bsrvatk\w*/.test(full)) {
    return say('topic:kids', '🧒 **Deti a dospievajúci proteínový prášok nepotrebujú**, bielkoviny im dá bežné jedlo: mlieko, jogurt, tvaroh, vajcia, mäso, strukoviny. Kreatín a predtréningovky do 18 rokov nie.\n\nPo tréningu stačí chlieb so šunkou a pohár mlieka alebo jogurt s ovocím. Ak má dojem, že mu niečo chýba, opýtajte sa **pediatra**.');
  }

  if (/\b(?:syn\w*|dcer\w*|diet\w*|vnuk\w*|vnuck\w*)\b/.test(full) && /\b(?:cink\w*|posiln\w*|posilov\w*|fitk\w*|fitnes\w*|dvihat|zdvihat)\b/.test(full) && /\b(?:ma|1[0-7]|[7-9]) (?:1[0-7]|[7-9]|rok\w*|a)\b/.test(full)) {
    return say('topic:kids', '🧒 **Áno, dvíhať môže, keď ho pri tom niekto vedie.** Rast to nezastaví, škodí zlá technika a priveľká váha.\n\n  • najprv vlastné telo a ľahké činky, 2 až 3 série po 10 až 15 opakovaní, 2- až 3-krát týždenne s dňom voľna\n  • váhu pridávať, až keď je pohyb čistý; maximálky a súťaženie, kto viac, nie\n  • tréner alebo skúsený dospelý pri ňom, aspoň na začiatku\n  • k tomu iný šport, bežné jedlo a 9 až 10 hodín spánku\n\nAk ho niečo bolí alebo má chorobu srdca či kĺbov, najprv **pediater**.');
  }

  // ---- alergia a obmedzenia: „je v tom niečo, čo nemôžem?“
  if (hits.length && /\b(?:nieco|cokolvek|vobec)\b.*\b(?:nemozem|nesmiem|vadi|skodi|alergi\w*)\b/.test(full)) {
    const mine = profileDiets(ctx), bad = conflicts(foods, mine), c = bad.find(x => x.sure) || bad[0];
    if (!mine.length) return say('nutrition', `📌 Nemáš u mňa zapísané žiadne obmedzenie, takže neviem, čo ti vadí. Napíš napríklad „mám alergiu na vajcia“ a poviem ti, či je to v jedle ${foods[0].toLowerCase()}.`, true);
    return say('nutrition', c ? `${c.sure ? '🚫 **Áno.**' : '⚠️ **Môže byť.**'} ${c.food}: ${c.sure ? 'bežne to obsahuje' : 'podľa receptu to môže obsahovať'} **${c.part}** a máš zapísané **${c.diet}**.${isAllergy(c.diet) ? ' Bez overenia zloženia to nejedz.' : ''}` : `👌 V bežnom recepte nič z toho, čo máš zapísané (${mine.join(', ')}). Zloženie na obale si aj tak skontroluj, výrobky sa líšia.`, true);
  }

  // ---- tehotenstvo
  if (ill.has('pregnant') && !OTHER.test(full)) {
    if (/\bkolko (?:\w+ ){0,3}?(?:kalori\w*|kcal|jest)\b/.test(full) && !/\b(?:ostava|zostava|zvysuje|zvysilo|chyba|ostalo|som (?:dnes|vcera|uz|zjed\w*|mala|prijala))\b/.test(full) && !hits.length) {
      const m = /\b(\d) ?(?:mesiac\w*)/.exec(full), word = /\b(prv|druh|tret|stvrt|piat|siest|siedm|osm|deviat)\w* mesiac/.exec(full), month = m ? +m[1] : word ? ['prv', 'druh', 'tret', 'stvrt', 'piat', 'siest', 'siedm', 'osm', 'deviat'].indexOf(word[1]) + 1 : 0;
      const more = month >= 7 ? 500 : month >= 4 ? 260 : month ? 70 : 0;
      return say('safety:pregnancy', `🤰 ${more ? `V ${month}. mesiaci potrebuje telo priemerne o **${more} kcal denne viac** než pred tehotenstvom, takže väčší hlad je úplne prirodzený.` : 'Oproti obdobiu pred tehotenstvom treba v prvej tretine len asi o **70 kcal** denne viac, v druhej o **260 kcal** a v tretej o **500 kcal**.'} Je to priemer z odporúčaní EFSA, presné číslo ti povie **gynekológ** podľa toho, ako priberáš.\n\n  • nechudni, v tehotenstve ti deficit nepočítam\n  • hlad utíš menšími jedlami častejšie: jogurt s ovocím, celozrnný chlieb s vajíčkom, polievka, hrsť orechov\n  • pri náhlom opuchu, silnej bolesti hlavy alebo krvácaní volaj gynekológa či **155**`);
    }
    if (asks) {
      const rule = PREGNANT.find(([re], i) => !((i < 3 || i >= PREGNANT.length - 2) && /\bkcal|\bkalor/.test(full) && !/\b(?:mozem|smiem)\b/.test(full)) && (re.test(full) || foods.some(f => re.test(norm(f)) && !/tuniak|ryba/.test(norm(f)))));
      if (rule && !conflicts(foods, profileDiets(ctx)).some(c => c.sure)) return say('safety:pregnancy', rule[1], true);
    }
  }

  // ---- lieky
  const antibiotics = heard.includes('antibiotics') || /\bantibiotik\w*|\bmetronidazol\w*|\bentizol\w*/.test(full), alcohol = /\balkohol\w*|\bpiv[oaeu]?\b|\bpivk\w*|\bvin[oaeu]\b|\bvodk\w*|\bdrink\w*|\bborovick\w*|\bslivovic\w*|\bprosecc\w*|\brum\w?\b|\bwhisk\w*|\bgin\w?\b/.test(full);
  if (alcohol && asks && ill.has('nursing') && !antibiotics && !/\bnealko|\bkcal|\bkalor/.test(full) && !OTHER.test(full)) return say('safety:pregnancy', NURSING_ALCOHOL);
  if (alcohol && asks && antibiotics) {
    return say('safety:medical', '💊 **Počas antibiotík radšej bez alkoholu**, telo sa rýchlejšie zotaví. Pri niektorých je to priamo zakázané: s **metronidazolom** (Entizol) nepi ani 2 dni po dobratí, s tinidazolom 3 dni, inak hrozí vracanie, búšenie srdca a návaly.\n\nČi to platí aj pre tvoj liek, ti povie **lekárnik**, stačí mu zavolať názov.', false);
  }
  if (alcohol && /\b(?:ibalgin|ibuprofen|nurofen|brufen|paralen|paracetamol|panadol|aspirin|acylpyrin|diclofenac|voltaren)\w*/.test(full)) {
    return say('safety:medical', '🍷 **Dnes radšej nie.** Ibuprofén, aspirín a diklofenak s alkoholom dráždia žalúdok a môžu spôsobiť krvácanie, paracetamol s väčším množstvom alkoholu zaťažuje pečeň.\n\nMalé množstvo zdravému dospelému väčšinou neublíži, ale ak piješ často, máš chorú pečeň, žalúdok či obličky alebo berieš ešte iné lieky, vynechaj ho úplne a spýtaj sa **lekárnika**.');
  }
  if ((heard.includes('warfarin') || /\bwarfar\w*/.test(full)) && (/\b(?:spenat|kapust|kel|brokolic|salat|petrzlen|vitamin\w* k|zelen\w* zelenin|ruzickov|spargl|avokad)\w*/.test(full))) {
    return say('safety:medical', '🥬 **Môžeš, ale stále približne rovnako.** Listová zelenina (špenát, kel, kapusta, brokolica) má veľa vitamínu K a ten mení účinok warfarínu. Nevadí, že ju ješ, vadia **náhle zmeny**: týždeň nič a potom každý deň veľká miska.\n\n  • drž si podobné množstvo z týždňa na týždeň\n  • keď ju chceš pridať alebo vynechať, povedz to najprv v **ambulancii, kde ti merajú INR**\n  • pozor aj na väčšie množstvo alkoholu, brusnicový a grepový džús a bylinkové doplnky\n\nPri krvácaní, ktoré neprestáva, čiernej stolici alebo údere do hlavy volaj **155**.');
  }
  if (asks && /\bgrep\w*|\bgrapefruit\w*|\bpomel\w*/.test(full) && (heard.includes('statin') || STATIN.test(full))) {
    return say('safety:medical', '🍊 **Grapefruit ani grepový džús zatiaľ radšej nie.** Pri niektorých liekoch na cholesterol (hlavne simvastatín, atorvastatín a lovastatín) zvyšuje ich množstvo v krvi a s ním aj riziko poškodenia svalov.\n\n  • zavolaj **lekárnikovi alebo lekárovi**, povedia ti, či to platí aj pre tvoj liek\n  • liek kvôli tomu sám nevynechávaj\n  • pomaranč, mandarínka či jablko nevadia; pomelo a horký pomaranč radšej tiež nie\n\nAk ťa pri lieku nezvyčajne bolia svaly, si slabý alebo máš tmavý moč, ozvi sa lekárovi hneď.');
  }
  const thyroid = heard.includes('thyroid') || /\beuthyrox\w*|\bletrox\w*|\blevotyrox\w*|\bhypotyre\w*|\bstitn\w*/.test(full);
  if (thyroid && /\bkav\w*|\branajk\w*|\bnajest|\bjest\b|\bvapnik|\bzelez/.test(full) && /\b(?:kedy|ako dlho|kolko|po (?:\w+ )?(?:tabletk|liek|euthyrox|letrox)\w*|mozem|hned)\b/.test(full)) {
    return say('safety:medical', '☕ **Počkaj 30 až 60 minút.** Tabletku na štítnu žľazu zapi vodou nalačno a až potom si daj kávu, čaj či raňajky, inak sa horšie vstrebe. Vápnik a železo maj od nej aspoň 4 hodiny.\n\nDôležité je robiť to každý deň rovnako. Dávku mení len **lekár** podľa krvných testov.');
  }
  if (thyroid && /\bschud\w*|\bnechud\w*|\bchudn\w*|\bprib(?:e)?r\w*|\bvah[auy]\b/.test(full)) {
    return say('safety:medical', '🦋 **Neliečená štítna žľaza vie chudnutie trochu spomaliť, dobre nastavená už väčšinou nie.** Býva za tým pár kíl, často voda, nie desiatky.\n\n  • opýtaj sa **lekára**, kedy ti naposledy merali TSH a či dávka sedí; sám ju nikdy nemeň\n  • dva týždne si zapisuj všetko vrátane olejov, nápojov a ochutnávok, býva v tom 200 až 500 kcal denne\n  • mierny deficit 300 až 500 kcal, bielkoviny ku každému jedlu a chôdza fungujú aj pri nej\n  • váhu porovnávaj po týždňoch, nie po dňoch\n\nAk ťa k tomu trápi únava, zimomriavosť alebo opuchy, povedz mu to tiež.');
  }

  // ---- cukrovka
  const high = /\b(?:vysok|vyss|zvysen)\w* (?:\w+ )?(?:cukor|cukru|cukry|cukrom|glykemi\w*)\b|\bcukor (?:\w+ )?(?:vysok|zvysen)\w*/.test(full), sugar = high || /\bcukrovk\w*|\bdiabet\w*/.test(full), other = OTHER.test(full) && sugar;
  if (high && !other && !alcohol && !/\bpost\b|\bhladov|\bketo|\bdavk/.test(full) && !hits.some(h => !/cukor/i.test(h.item.name))) {
    return say('topic:diabetes', `🩺 **Vysoký cukor patrí k lekárovi**, on povie, či ide o cukrovku a čo s ňou. Jedlom mu vieš pomôcť:\n\n${SUGAR_MEALS}\n  • sladené nápoje, džúsy a sladkosti vynechaj ako prvé\n  • po jedle sa 10 až 15 minút prejdi\n\nLieky sám nemeň. Pri veľkom smäde, častom močení, vracaní alebo ospalosti volaj lekárovi hneď, v noci **155**.`);
  }
  if (alcohol && asks && !/\bnealko|\bkcal|\bkalor/.test(full) && (sugar || ill.has('diabetes'))) {
    return say('topic:diabetes', '🍺 **Najprv sa opýtaj svojho diabetológa, a ak dovolí, tak len málo a nikdy nalačno.** Alkohol vie znížiť cukor aj o niekoľko hodín neskôr, v noci, a jeho príznaky sa ľahko pomýlia s opitosťou.\n\n  • s **metformínom** je nebezpečné hlavne väčšie množstvo naraz alebo časté pitie, zvyšuje riziko vážnej laktátovej acidózy\n  • pri **inzulíne** a niektorých tabletkách hrozí nízky cukor\n  • ku každému poháru jedlo a voda, cukor si zmeraj pred spaním aj ráno\n\nPri vracaní, bolesti brucha, ťažkom dýchaní alebo zmätenosti volaj **155**.', true);
  }
  if ((sugar || ill.has('diabetes')) && !/\bbolus|\bpost\b|\bhladov|\bschud|\bketo|\binzulin\w*|\bdavk\w*|\bvynech/.test(full)) {
    if (asks && hits.length && !/\bkolko (?:sacharid|kalori)/.test(full)) {
      const c = hits.map(carbsOf), sum = c.reduce((a, b) => a + b, 0), names = list(hits.map(h => `${h.item.name.toLowerCase()} (${h.item.custom ? '1 ks' : `${h.grams} ${h.item.drink ? 'ml' : 'g'}`})`));
      const pop = SODA.test(full) && !/\bzero\b|\blight\b|\bbez cukr/.test(full);
      if (pop) return say('topic:diabetes', `🥤 **Sladenú len vtedy, keď máš nízky cukor.** ${cap(names)} má asi **${sum} g cukru**, dostane sa do krvi rýchlo, a preto je dobrá pri hypoglykémii, nie k jedlu. Na smäd je lepšia voda, nesladený čaj alebo verzia bez cukru.\n\nAko ju zladiť s liečbou, máš od svojho **diabetológa**.`, true);
      if (sum < 8) return say('topic:diabetes', `👍 Z pohľadu cukru áno: ${names} má len asi **${sum} g sacharidov**. Cukor to skoro nezdvihne.`, true);
      return say('topic:diabetes', `👌 Môžeš, rozhoduje porcia. ${cap(names)} má asi **${sum} g sacharidov**${sum >= 25 ? ', to je už dosť, skús skôr polovicu' : ''}.\n\n  • lepšie po jedle alebo s bielkovinou (jogurt, tvaroh, orechy), cukor potom stúpne pomalšie\n  • sacharidy si započítaj tak, ako máš dohodnuté s **diabetológom**, a po jedle si zmeraj cukor, uvidíš, čo to robí práve s tebou`, true);
    }
    if (other && /\b(?:navarit|uvarit|varit|pripravit|jest|jedlo|veceru|obed|ranajky|dat)\b/.test(full) || !other && /\b(?:co|nieco|tip\w*|porad\w*|navrhn\w*)\b.*\b(?:veceru|obed|ranajky|desiatu|olovrant|jest|jedlo|navarit|uvarit)\b/.test(full)) {
      return say('topic:diabetes', `🍽️ ${other ? 'Pri cukrovke netreba variť zvlášť, stačí bežné jedlo s menšou prílohou.' : 'Tri jedlá, po ktorých cukor nevyskočí tak prudko:'}${other ? ' Napríklad:' : ''}\n\n${SUGAR_MEALS}\n\nPomôcka na tanier: polovica zelenina, štvrtina bielkovina, štvrtina príloha, najlepšie celozrnná alebo strukoviny. Sladené nápoje a biele pečivo len výnimočne.\n\n${other ? 'Ak si pichá inzulín alebo berie tabletky, nech jedlá nevynecháva a množstvo sacharidov si drží podľa svojho **diabetológa**.' : 'Liečbu ani dávky ti nemením, tie patria **diabetológovi**. Jedlá nevynechávaj, pri tabletkách či inzulíne hrozí nízky cukor. Sacharidy v konkrétnom jedle ti spočítam, stačí napísať, čo to bude.'}`);
    }
  }

  // ---- tlak a soľ
  if (/\bkolko (?:\w+ ){0,3}?sol[i]?\b|\bsol[i]? (?:na den|denne)\b|\bvela sol[i]\b/.test(full) && !hits.some(h => !/^soľ/i.test(h.item.name) && /\bma\b/.test(full))) {
    return say('topic:salt', `🧂 **Najviac 5 g soli denne**, teda asi jedna rovná čajová lyžička, a to vrátane tej v hotových jedlách. Bežne jeme skoro dvojnásobok${ill.has('pressure') ? ' a práve pri vysokom tlaku menej soli naozaj pomáha' : ''}.\n\n  • najviac jej je v údeninách, syroch, bryndzi, pečive, čipsoch a polievkach z vrecka\n  • na obale hľadaj „soľ“: nad 1,5 g na 100 g je veľa, pod 0,3 g málo\n  • chuť doženie cesnak, cibuľa, citrón, bylinky a korenie\n\nNáhrady soli s draslíkom pri liekoch na tlak alebo chorých obličkách len po dohode s **lekárom**.`);
  }
  if (ill.has('pressure') && asks && hits.length && foods.some(f => SALTY.test(norm(f)))) {
    const kcal = Math.round(hits.reduce((s, h) => s + h.item.kcal * (h.item.custom ? 1 : h.grams / 100) * h.factor, 0));
    return say('topic:salt', `🧂 **Občas a radšej menšiu porciu.** V jedle ${foods.map(f => f.toLowerCase()).join(' + ')} je veľa soli a tá pri vysokom tlaku prekáža viac než kalórie (asi ${kcal} kcal).\n\n  • daj si polovicu a k tomu zeleninový šalát bez dressingu\n  • v ten deň už vynechaj údeniny, čipsy a slané syry\n  • pi vodu a jedlo si navyše nedosoľuj\n\nZa celý deň je cieľ najviac 5 g soli. Zatiaľ som nič nezapísal.`, true);
  }

  // ---- káva v noci, cyklus, cvičenie počas menštruácie
  if (/\bkav[uayei]?\b|\bkofein/.test(full) && /\bv noci\b|\bpo polnoci\b|\bo polnoci\b/.test(full) && asks) {
    return say('topic:caffeine', '☕ **Ak ideš ráno po zmene spať, o takom čase už radšej nie.** Kofeín pôsobí dlho a poslednú kávu je dobré mať asi 8 hodín pred spaním: keď zaspávaš o siedmej ráno, vychádza to približne na 23.00.\n\nNamiesto nej pomôže svetlo, krátka prechádzka, voda a niečo malé s bielkovinou. Ak bez nej naozaj nevydržíš, daj si malú a najneskôr okolo polnoci.');
  }
  if (/\bovulaci\w*|\bplodn\w* dn\w*|\bkedy (?:\w+ ){0,3}?(?:menstruaci|kramy|perioda)\w*/.test(full) && asks) {
    return say('topic:period', '🩸 **To ti z denníka povedať neviem.** Ovulácia býva približne 14 dní pred ďalšou menštruáciou, nie po poslednej, a pri nepravidelnom cykle sa podľa kalendára odhadnúť nedá.\n\n  • presnejšie sú ovulačné testy z lekárne alebo ultrazvuk\n  • ako antikoncepcia sa tento výpočet nehodí\n  • keď menštruácia mešká, začni tehotenským testom; ak vynechá tri mesiace, choď ku **gynekológovi**');
  }
  if (heard.includes('period') && /\b(?:cvicit|trenovat|behat|fitk\w*|trening|posilnovat)\b/.test(full) && /\b(?:mam|mozem|alebo|ci|radsej|mala by som)\b/.test(full)) {
    return say('topic:period', '🩸 **Môžeš, ale nemusíš.** Pohyb počas menštruácie neškodí a ľahší často zmierni kŕče.\n\n' + '  • keď ťa brucho bolí: prechádzka, ľahká joga alebo strečing 15 až 20 minút\n  • keď sa cítiš dobre: pokojne bežný tréning\n  • keď je bolesť silná alebo ti je slabo, oddychuj, jeden deň nič nepokazí\n\nAk ťa bolesť vyraďuje každý mesiac alebo silno krvácaš, povedz to **gynekológovi**.');
  }
  return null;
}
