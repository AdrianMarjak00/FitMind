import { contains } from './allergens';
import { CoachContext } from './context';
import { findFoods } from './food-text';
import { norm, stem } from './text';

/**
 * Čo človek nesmie alebo nechce jesť. Povie to raz („mám celiakiu“, „som vegán“, „mám alergiu na kiwi“),
 * uloží sa to do profilu (dietaryRestrictions) a každý ďalší návrh jedla sa podľa toho vyberá.
 * Okrem známych skupín nižšie môže mať v profile aj „alergia na kiwi“ (nesmie) a „vynechať: tvaroh“ (nechutí mu).
 */
interface Diet {
  id: string;
  /** povedal to o sebe */
  said: RegExp;
  /** spomenul to pri pýtaní jedla, hoci aj o niekom inom */
  here: RegExp;
  /** ako sa to volá v zozname po „alergia na …“ a „nejem …“ */
  what: RegExp;
  /** hľadá sa v profile, kam sa dá písať aj voľným textom */
  stored: RegExp;
  /** suroviny, ktoré sa nesmú objaviť v návrhu */
  has: RegExp;
  /** zložky hotových jedál, pozri allergens.ts */
  parts: string[];
}

const MEAT = /kurac|kuraci|morc|hovadz|bravc|mlete|sunk|slanin|losos|tuniak|ryba|treska|krevet|steak|salam|klobas|kacic|jahnac|divina|kralik/;
const FISH = /losos|tuniak|ryba|treska|pstruh|kapor|makrel|sardin|zubac/;
const DAIRY = /^(?:mlieko|tvaroh|syr\b|mozzarell|cottage|grecky jogurt|biely jogurt|jogurt|maslo|smotan|feta|parmezan|bryndza|proteinovy napoj|ricotta|kefir|puding|zakysan)/;
const EGG = /^vajce/;
const GLUTEN = /chlieb|cestov|kuskus|tortill|musli|ovsen|bulgur|rozok|baget|knackebrot|spaget|seitan|krupic|pseni/;
const NEVER = /$^/;

export const DIETS: Diet[] = [
  { id: 'bez lepku', here: /\bceliak\w*|\bceliat\w*|\bbez lepk\w*|\bbezlepk\w*|\bbezglut\w*/, stored: /lepok|lepk|glut|celiak|celiat/, has: GLUTEN, parts: ['lepok'], what: /^(?:lep(?:ok|ku)|glut|psenic|obilnin|celiak|bezlepk)/,
    said: /\b(?:mam|trpim na|zistili mi|diagnostikovali mi)(?: \w+){0,2} celiaki\w*|\bsom (?:\w+ ){0,2}celiati\w*|\b(?:jem|stravujem sa|drzim) (?:len |iba )?bezlepkov\w*/ },
  { id: 'bez laktózy', here: /\bbez laktoz\w*|\bbezlakt\w*|\blaktozov\w* intoleran\w*|\bintoleranc\w* na (?:laktoz\w*|mlie\w*)/, stored: /lakt/, has: DAIRY, parts: ['mlieko'], what: /^(?:lakt|bezlakt)/,
    said: /\bmam (?:\w+ ){0,2}laktozov\w* intoleranc\w*|\bsom (?:\w+ ){0,2}laktozov\w* intoleran\w*|\bsom (?:\w+ ){0,2}intolerantn\w* na laktoz\w*/ },
  { id: 'bez mlieka', here: /\bbez (?:mliek\w*|mliecn\w*)|\balergi\w* na mlie\w*/, stored: /mliek|mliec/, has: DAIRY, parts: ['mlieko'], what: /^(?:mlie|mliec|kravsk|kazein|srvatk)/, said: NEVER },
  { id: 'vegánska strava', here: /\bvegan\w*/, stored: /vegan/, has: new RegExp(`${MEAT.source}|${DAIRY.source}|${EGG.source}|^med$`), parts: ['maso', 'mlieko', 'vajcia', 'med'], what: /^vegan/,
    said: /\bsom (?:\w+ ){0,2}vegan(?:ka)?\b|\b(?:jem|stravujem sa) (?:len |iba )?vegansky\b/ },
  { id: 'vegetariánska strava', here: /\bvegetarian\w*|\bbez masa\b|\bbezmasit\w*/, stored: /veget/, has: MEAT, parts: ['maso'], what: /^(?:veget|mas[oa]\b)/,
    said: /\bsom (?:\w+ ){0,2}vegetarian(?:ka)?\b|\bnejem (?:vobec |ziadne )?maso\b|\bmaso (?:vobec )?nejem\b/ },
  { id: 'bez arašidov', here: /\bbez arasid\w*|\balergi\w* na arasid\w*/, stored: /arasid|burske/, has: /arasid|musli|granol/, parts: ['arasidy'], what: /^(?:arasid|bursk)/, said: NEVER },
  { id: 'bez orechov', here: /\bbez (?:orech\w*|oriskov)|\balergi\w* na orech\w*/, stored: /\borech|\borisk|mandl|kesu|lieskov/, has: /orech|mandl|kesu|arasid|musli|granol|rastlinne mlieko/, parts: ['orechy'], what: /^(?:orech|orisk|mandl|kesu|pistaci|lieskov|vlassk\w* orech)/, said: NEVER },
  { id: 'bez vajec', here: /\bbez (?:vajec|vajic\w*|vajc\w*)|\balergi\w* na (?:vajec|vajic\w*|vajc\w*)/, stored: /vajc|vajec|vajic/, has: EGG, parts: ['vajcia'], what: /^(?:vajc|vajec|vajic|vajick|bielok)/, said: NEVER },
  { id: 'bez rýb', here: /\bbez ryb\w*|\balergi\w* na ryb\w*/, stored: /\bryb/, has: FISH, parts: ['ryby'], what: /^ryb/, said: NEVER },
  { id: 'bez morských plodov', here: /\bbez (?:morsk\w* plod\w*|kreviet)|\balergi\w* na (?:morsk\w*|krevet\w*)/, stored: /morsk|krevet|korov/, has: /krevet|kalamar|musl/, parts: ['morske'], what: /^(?:morsk|krevet|kreviet|korov|musle|korys)/, said: NEVER },
  { id: 'bez sóje', here: /\bbez soj\w*|\balergi\w* na soj\w*/, stored: /\bsoj/, has: /^tofu|^soj|^tempeh|^edamame|rastlinne mlieko/, parts: ['soja'], what: /^(?:soj|tofu)/, said: NEVER },
  { id: 'bez bravčového', here: /\bbez bravc\w*/, stored: /bravc|halal|kos(?:h|)er/, has: /bravc|sunk|slanin|klobas|mlete/, parts: ['bravcove'], what: /^bravc/, said: NEVER }
];
const byId = (id: string) => DIETS.find(d => d.id === id);

/** Malé písmená bez diakritiky, ale s interpunkciou a na tých istých miestach ako v pôvodnej správe. */
const plain = (text: string): string => Array.from(text).map(c => { const x = c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return x.length === c.length ? x : c; }).join('');

/** Hovorí o niekom inom. */
const NOT_ME = /\b(?:manzel\w*|zena|muz\w*|syn\w*|dcer\w*|deti|dietat\w*|dieta (?:ma|nemoze|nesmie|je)|kamarat\w*|kamos\w*|priatel\w*|frajer\w*|mama|mamka|otec|brat\w*|sestr\w*|segr\w*|koleg\w*|babk\w*|svokr\w*|host\w*|klient\w*|maly|mala ma)\b/;
/** Nie je si tým istý, bolo to kedysi alebo len niekedy. */
const UNSURE = /\b(?:mozno|asi|ci|podozr\w*|co ak|keby|ak by|ako zist\w*|test\w*|chcem byt|chcel\w* by|uvazuj\w*|rozmyslam|stat sa|prejst na|nemam|nie som|nie je|neni|prestal\w*|zabudni|predtym|kedysi|davno|byval\w*|som (?:bol|bola)|(?:bol|bola|mal|mala) som|skoro|takmer|napoly|obcas|niekedy|vacsinou|(?:len|iba) (?:v|vo|cez|na|pocas)|v piatok|cez post|bojim sa|preco|co je|priznak\w*|prejav\w*|ako sa)\b/;
const TODAY = /\b(?:dnes|teraz|zajtra|tento tyzden|na skusku|od dnes|od zajtra|uz \w+ (?:den|dni|tyzden|tyzdne))\b/;

/** Čo v zozname po „alergia na“ už nie je jedlo, ale pokračovanie vety. */
const STOP = /^(?:neznas\w*|nejem|nemam|nemozem|co|som|mam|mas|chcem|chcel\w*|potreb\w*|ale|tak|preto|aky|ake|aka|akych|mozem|mozes|daj\w*|porad\w*|navrhn\w*|dnes|vcera|zajtra|ako|nie|je|su|ci|vies|vieme|prosim|obed\w*|ranajk\w*|vecer\w*|desiat\w*|olovrant\w*|rano|zjed\w*|jed\w*|jem|dal|dala|mal|mala|vypil\w*|pil|pila|cvic\w*|beh\w*|vaz\w*|spal\w*|ktor\w*|kde|kedy|kolko|preco|lebo|pretoze|takze|aby|ze|sa|si|by|ja|to|zapis\w*|zapamat\w*|len|iba|takmer|skoro)\b/;
/** Alergie, ktoré s jedlom nesúvisia. */
const NOT_FOOD = /^(?:pel\w*|prach\w*|rozto\w*|mack\w*|macic\w*|ps[aiy]\w*|srst\w*|penicil\w*|liek\w*|antibio\w*|vcel(?:a|y|u|iu|ie|i (?:bodn|stip|jed)\w*)\b|os[aiyu]\b|osie|bodnut\w*|latex\w*|nikel|nikl\w*|slnk\w*|trav\w*|hliv\w*|plesn\w*|kozmet\w*|parfum\w*|ludi|hlupost\w*|sport\w*|pracu|ibuprofen\w*|aspirin\w*|jod\b|jar|jarn\w*|kon\w*|zviera\w*|chlor\w*|nieco|vselic\w*|vela|vsetk\w*|rozn\w*|potrav\w*|jedl\w*|tip\w*|napad\w*|recept\w*|nejak\w*)/;

interface Told { ids: string[]; /** miesta v správe, kde to zaznelo */ spans: Array<[number, number]>; }

/** „jahody, kiwi a orechy“ → známe skupiny a vlastné potraviny. */
function items(t: string, message: string, from: number, prefix: 'alergia na ' | 'vynechať: ', foodOnly: boolean): { ids: string[]; end: number } {
  const ids: string[] = [], re = /[^,;.!?\n+&]+/g;
  let end = from;
  re.lastIndex = from;
  for (let m = re.exec(t); m && ids.length < 8; m = re.exec(t)) {
    // zoznam pokračuje len čiarkou, bodka ho končí
    if (/[;.!?\n]/.test(t.slice(end, m.index))) break;
    let at = m.index, stop = false;
    for (const piece of m[0].split(/(\s(?:a|aj|i|ani|alebo|tiez|plus)(?=\s))/)) {
      const word = piece.replace(/^\s+/, ''), start = at + piece.length - word.length;
      at += piece.length;
      if (!word || /^(?:a|aj|i|ani|alebo|tiez|plus)$/.test(word)) continue;
      const lead = /^(?:(?:na|aj|tiez|vobec|ziadn\w*|vsetk\w* druhy|vsetky|cerstv\w*|surov\w*|kravsk\w* (?=mlie)|jest|velmi|moc|bohuzial)\s+)*/.exec(word)![0].length, body = word.slice(lead).replace(/\s+$/, '');
      if (!body || STOP.test(body) || NOT_FOOD.test(body)) { stop = !!body && STOP.test(body); if (stop) break; continue; }
      const cut = body.search(/\s(?:co|som|mam|chcem|ale|tak|preto|ake|aky|mozem|daj|porad|navrhni|dnes|ako|prosim|potreb\w*|lebo|pretoze|takze|ze|mi|sa|a|od|uz|neznasam|nejem)\b/), words = (cut > 0 ? body.slice(0, cut) : body).split(/\s+/);
      const known = DIETS.find(d => d.what.test(body)), size = known ? words[0].length : words.slice(0, words.length > 1 && /(?:ne|na|ny|ni|ove|ova|ovy|ske|cke|ske|e|y|a|u)$/.test(words[0]) && words[1].length > 3 ? 2 : 1).join(' ').length;
      const own = message.slice(start + lead, start + lead + size).toLowerCase();
      // po čiarke môže ísť už ďalšia veta: „na laktózu, tip na raňajky?“
      if (!known && m.index > from && body.split(/\s+/).length > 2 && !findFoods(norm(own)).hits.length) { stop = true; break; }
      if (known && !(foodOnly && known.id === 'bez mlieka' && !/^(?:mliec\w* (?:vyrob|vec|jedl|potrav|produkt)|mliecn\w*$)/.test(body))) ids.push(known.id);
      else if (own.length > 2 && (!foodOnly || findFoods(norm(own)).hits.length || ids.length > 0 && body.split(/\s+/).length === 1)) ids.push(prefix + own);
      else if (foodOnly) { stop = true; break; }
      end = start + lead + (cut > 0 ? cut : body.length);
      if (cut > 0 && !/^\s(?:a|aj)\b/.test(body.slice(cut))) { stop = true; break; }
    }
    if (stop) break;
    if (end < m.index) break;
  }
  return { ids, end };
}

const ALLERGY = /\b(?:alergi(?:a|u|e|i|ou|ck[ayeou]\w*)|alergik|precitliven\w*|intoleranc\w*|intolerantn\w*)\s+(?:na\s+)?/g;
const CANNOT = /\b(?:nemozem|nesmiem|nemam|mam zakazan\w*) (?:vobec )?(?:(?:jest|mat|pit) )?/g;
const HARMS = /\b(?:vadi|vadia|skodi|skodia|(?:nerobi|nerobia) (?:mi )?dobre|opucham (?:z|zo|po)|osypem sa (?:z|zo|po)|(?:nafukuje|nafukuju) ma)(?: mi)? /g;
const DISLIKE = /\b(?:neznasam|nemam rad[ay]?|nerad[ay]? jem|nejem|nejedavam|(?:nechuti|nechutia) mi|mi (?:nechuti|nechutia)|nemusim|nemozem vystat|neoblubujem) (?:vobec )?/g;
const DISLIKE_AFTER = /(?:^|[,;.!?] ?|\ba |\bale )([a-z]+(?: [a-z]+)?) (?:(?:vobec|fakt|moc) )?(?:neznasam|nemam rad[ay]?|nejem|nemusim|mi (?:vobec )?(?:nechuti|nechutia|vadi|vadia|skodi|skodia|nerobi dobre|nerobia dobre)|(?:nemozem|nesmiem)(?: jest)?)(?=\s*(?:$|[,;.!?]|\ba\b|\bco\b|\btak\b|\bopuch|\blebo\b))/g;

/** Obmedzenia, ktoré človek povedal o sebe, a kde v správe. */
export function dietsTold(message: string): Told {
  const t = plain(message), ids: string[] = [], spans: Array<[number, number]> = [];
  const add = (list: string[], from: number, to: number) => { if (!list.length) return; list.forEach(d => { if (!ids.includes(d)) ids.push(d); }); spans.push([from, to]); };
  /** začiatok vety, v ktorej to zaznelo */
  const start = (i: number) => Math.max(...['.', ',', ';', '!', '?', '\n'].map(c => t.lastIndexOf(c, i - 1))) + 1;
  const after = (i: number) => { const m = /[.,;!?\n]/.exec(t.slice(i)); return m ? i + m.index : t.length; };

  for (const d of DIETS) {
    const m = d.said.exec(t);
    if (!m) continue;
    const clause = t.slice(start(m.index), after(m.index + m[0].length));
    if (!NOT_ME.test(clause) && !UNSURE.test(clause) && !TODAY.test(clause)) add([d.id], m.index, m.index + m[0].length);
  }
  let m: RegExpExecArray | null;
  REACTS.lastIndex = ALLERGY.lastIndex = CANNOT.lastIndex = HARMS.lastIndex = DISLIKE.lastIndex = DISLIKE_AFTER.lastIndex = 0;
  while ((m = ALLERGY.exec(t))) {
    const from = start(m.index), lead = t.slice(from, m.index), mine = /\b(?:mam|som|trpim|(?:zistili|potvrdili|diagnostikovali|nasli|objavili|vysla|vysli) mi|mi (?:\w+ )?(?:zistil\w*|potvrdil\w*|diagnostikoval\w*|nasl\w*|objavil\w*|vysl\w*)|mne|moja|mojej|moju|objavila sa mi)\b/.exec(lead);
    // "alergia na jahody a kiwi" bez slovesa platí, len keď tým správa začína
    if ((!mine && !/^\s*(?:(?:ahoj|cau|inak|a|este|aj|pozor|mimochodom|silna|tazka)[ ,]*)*$/.test(t.slice(0, m.index))) || NOT_ME.test(lead) || UNSURE.test(lead) || (!mine && (/\?/.test(t) || UNSURE.test(t)))) continue;
    const list = items(t, message, m.index + m[0].length, 'alergia na ', false);
    // na laktózu nie je alergia, ale intolerancia na mlieko je laktóza
    add(/^intoler/.test(m[0]) ? list.ids.map(d => d === 'bez mlieka' ? 'bez laktózy' : d) : list.ids, from + (mine ? mine.index : lead.length), list.end);
  }
  const phrases: Array<[RegExp, 'alergia na ' | 'vynechať: ']> = [[CANNOT, 'vynechať: '], [HARMS, 'vynechať: '], [DISLIKE, 'vynechať: ']];
  for (const [re, prefix] of phrases) while ((m = re.exec(t))) {
    if (re === CANNOT && /^nemam/.test(m[0])) continue;
    const from = start(m.index), clause = t.slice(from, after(m.index));
    if (NOT_ME.test(clause) || UNSURE.test(t.slice(from, m.index)) || TODAY.test(clause)) continue;
    // "škodí proteín obličkám?" sa pýta všeobecne, nehovorí o sebe
    if (/^(?:vad|skod)/.test(m[0]) && !/ mi $/.test(m[0]) && !/\b(?:mi|mne) $/.test(t.slice(from, m.index)) && (/\?/.test(t.slice(m.index)) || /\b(?:oblick|pecen|peceni|zdravi|srdc|detom|dietat|zubom|telu|pleti|chudnut|spank)/.test(clause))) continue;
    const list = items(t, message, m.index + m[0].length, prefix, true);
    // "nejem cukor" je predsavzatie, nie obmedzenie; mlieko pri nafukovaní býva laktóza
    add(list.ids.filter(d => !SWEETS.test(plain(d))).map(d => re === HARMS && /^vynechať: ml|^bez mlieka$/.test(d) ? 'bez laktózy' : d), m.index, list.end);
  }
  while ((m = DISLIKE_AFTER.exec(t))) {
    const at = m.index + m[0].indexOf(m[1]), clause = t.slice(start(at), after(at));
    if (NOT_ME.test(clause) || UNSURE.test(m[1]) || TODAY.test(clause)) continue;
    const list = items(t.slice(0, at + m[1].length), message, at, 'vynechať: ', true);
    add(list.ids.filter(d => !SWEETS.test(plain(d))).map(d => /vadi|skod|dobre/.test(m![0]) && /^vynechať: ml|^bez mlieka$/.test(d) ? 'bez laktózy' : d), at, m.index + m[0].length);
  }
  // "orechy ma vyhadzujú, opúcham z nich", "po jahodách mám vyrážku": telo na to reaguje, berie sa to ako alergia
  while ((m = REACTS.exec(t))) {
    const word = m[1] || m[2], at = m.index + m[0].indexOf(word), clause = t.slice(start(at), after(at));
    if (NOT_ME.test(clause) || UNSURE.test(clause) || /^(?:nich|neho|nej|toho|tom|jedle|jedla|cviceni|treningu|behu|slnku|holeni)$/.test(word)) continue;
    const list = items(t.slice(0, at + word.length), message, at, 'alergia na ', true), tail = /^[ ,;.]*(?:a )?(?:(?:opucham|osypem sa|vysypem sa|svrbi ma\w*|mam vyrazk\w*)(?: \w+)? (?:z|zo|po) (?:nich|neho|nej|toho|tom|nom|nich))?/.exec(t.slice(m.index + m[0].length))![0].length;
    // „po jahodách“ → „alergia na jahody“
    const food = findFoods(word).hits[0]?.item.name.replace(/ \(.*$/, '').toLowerCase().replace(/^(\S+)a$/, '$1u');
    add(list.ids.map(d => food && d.startsWith('alergia na ') ? `alergia na ${food}` : d), Math.min(at, m.index), m.index + m[0].length + tail);
  }
  return { ids: ids.filter(d => !(d === 'vegetariánska strava' && ids.includes('vegánska strava'))), spans };
}
const REACTS = /\b([a-z]+(?: [a-z]+)?) ma (?:vyhadzuj\w*|osypu\w*|vysypu\w*)\b|\b(?:po|z|zo) ([a-z]+(?: [a-z]+)?) (?:(?:vzdy|stale|hned|silno|dost) )*(?:opucham|mi (?:(?:vzdy|stale|hned|zvycajne) )*(?:opuch|napuch)\w*(?: (?:pery|jazyk|tvar|usta|hrdlo|oci))?|sa osyp\w*|sa vysyp\w*|ma vysyp\w*|ma vyhadzuj\w*|mam (?:vyrazk\w*|zihlavk\w*)|dostanem (?:vyrazk\w*|zihlavk\w*))\b/g;
const SWEETS = /cukor|sladk|cokolad|alkohol|pecivo|fast|vyprazan|kolac/;
export const dietsSaid = (message: string): string[] => dietsTold(message).ids;

/** Správa bez oznámenia: „mám alergiu na jahody, čo na raňajky?“ → „čo na raňajky?“ */
export function withoutTold(message: string, told: Told): string {
  let out = message;
  [...told.spans].sort((a, b) => b[0] - a[0]).forEach(([from, to]) => { out = out.slice(0, from) + ' ' + out.slice(to); });
  out = out.replace(/\s+/g, ' ').replace(/^(?:[\s,.;!?-]|(?:a|ale|tak|takže|no|preto|lebo)\s)+/i, '').trim();
  return plain(out).replace(/\b(?:prosim|vies|vedz|len|aby|vedel\w*|zapamataj|pamataj|ze|si|to|ok|inak|mimochodom|ahoj|cau|dobry|den|este|aj|tiez|siln\w*|tazk\w*|velmi|som|mam|na|a|ale|ja|bohuzial|vobec|doktor|lekar|podla|od|detstva|narodenia|rok\w*|uz|z|po|nich|toho|toto|je|mi|zle|opucham|vyrazk\w*|dostanem|dufam|pocitaj|rataj|s|tym|pozor|davaj|daj|alergi\w*|intoleranc\w*|\d+)\b|[^a-z]/g, '').length > 2 ? out : '';
}

/** Obmedzenia, ktoré platia len pre túto odpoveď: "manžel má celiakiu, čo mu uvariť?", "dnes bez orechov". */
export function dietsHere(text: string): string[] {
  return DIETS.filter(d => d.said.test(text) || d.here.test(text)).map(d => d.id);
}

const FREE = '(?:uz|znova|opat|zase)(?: \\w+)? (?:jem|jedavam|mozem|smiem|znasam|mam rad\\w*|mi chut\\w*|mi nevad\\w*|mi vobec nevad\\w*)(?: (?:aj|normalne|vsetko aj|pit|jest))*';
const NOT_ANY = '(?:uz (?:\\w+ )?nie som|nie som(?: uz)?|(?:som )?prestal\\w*(?: som)? (?:byt|s|so)|(?:nie je|neni) pravda,? ze (?:som|mam)|zabudni,?(?: na)?(?: ze (?:som|mam))?|(?:uz )?(?:\\w+ )?nemam(?: uz)?(?: ziadn\\w*)?|(?:zrus|vymaz|zmaz|odstran|vyhod)(?: mi)?)(?: \\w+){0,2}';

/** "už jem lepok", "už nie som vegán", "nemám alergiu na orechy", "zabudni, že som vegán": čo z uloženého tým padá. */
export function dietsDropped(message: string, known: string[]): string[] {
  const t = plain(message).replace(/\s+/g, ' ');
  if (NOT_ME.test(t)) return [];
  if (/\b(?:uz )?jem (?:uz |normalne )?(?:uplne )?vsetko\b(?! co)|\bnemam (?:uz )?ziadn\w* (?:alergi|obmedzen|intoleranc|diet)|\b(?:zrus|vymaz|zmaz|odstran)(?: mi)? (?:vsetky )?(?:moje )?(?:alergie|obmedzenia|diety|intolerancie)\b/.test(t)) return known;
  return known.filter(id => {
    const d = byId(id), word = d ? d.what.source.replace(/^\^/, '') : root(id);
    if (new RegExp(`\\b${FREE} (?:\\w+ )?(?:${word})`).test(t)) return true;
    // "vymaž orechy" je o denníku, preto pri potravine treba aj slovo alergia alebo „bez“
    const kind = /^(?:veg)/.test(id) ? `(?:${word})` : id === 'bez lepku' ? `(?:celiak|celiat|(?:alergi\\w*|intoleranc\\w*) (?:na )?${word}|bez lepk|bezlepk)` : id === 'bez laktózy' ? '(?:laktozov|intoleranc|(?:alergi\\w*) na (?:lakt|mlie)|bez lakt|bezlakt)' : `(?:alergi\\w*|intoleranc\\w*|precitliven\\w*|bez) (?:na )?(?:${word})`;
    return new RegExp(`\\b${NOT_ANY} ?${kind}`).test(t);
  });
}

/** „nie som vegán“, „už nemám žiadne alergie“, keď nič také zapísané nemá */
export const dietDenied = (message: string): boolean => !dietsTold(message).ids.length && !/[?]/.test(message) && dietsDropped(message, DIETS.map(d => d.id)).length > 0;

/** Hneď po „Zapamätal som si“: „vymaž to“, „to nie je pravda“. */
export const TAKES_BACK = /^(?:nie |sorry |prepac |pardon |hej )*(?:to )?(?:vymaz|zmaz|zrus|odstran|zabudni|nezapamatavaj|neukladaj)(?: si)?(?: to| ho| na to| toto)?$|^(?:nie )*(?:to )?(?:nie je|nebola|neni) (?:to )?pravda\b|^(?:nie )*to (?:nemam|neplati|som nepovedal\w*|som nechcel\w*)\b|^(?:nie )+(?:nemam|nie som)$/;

/** Zoznam z profilu; staršie alebo ručne upravené profily tam môžu mať aj obyčajný text. */
const lines = (value: unknown): string[] => (Array.isArray(value) ? value : value ? String(value).split(/[,;\n]/) : []).map(x => String(x ?? '').trim()).filter(Boolean);

/** Čo jeden riadok profilu znamená. Neznámy text („halal“ poznáme, „málo soli“ nie) ostáva, len sa podľa neho nevyberá. */
function meaning(line: string): string[] {
  const t = norm(line);
  if (/^uz nie\b/.test(t)) return [];
  const known = DIETS.filter(d => d.stored.test(t)).map(d => d.id);
  if (known.length) return known;
  const m = /^\s*(alergi\S* na|intoleranc\S* na|precitliven\S* na|vynechať:?|vynechat:?|nejem|bez)\s+(\S.{1,30})$/i.exec(line);
  return m && !NOT_FOOD.test(plain(m[2])) ? [`${/^(?:al|int|pre)/i.test(m[1]) ? 'alergia na ' : 'vynechať: '}${m[2].toLowerCase()}`] : [];
}

/** Všetko, čo sa v návrhoch nesmie objaviť, podľa profilu. */
export function profileDiets(ctx: CoachContext): string[] {
  const own = lines(ctx.profile?.dietaryRestrictions), not = own.map(norm).filter(x => x.startsWith('uz nie')).map(x => x.replace(/^uz nie /, ''));
  const all = new Set([...own.reduce<string[]>((s, x) => s.concat(meaning(x)), []), ...lines(ctx.profile?.medicalConditions).reduce<string[]>((s, x) => s.concat(meaning(x)), []).filter(d => !not.includes(norm(d)))]);
  // poradie ako v zozname skupín, vlastné potraviny na konci
  return [...DIETS.map(d => d.id).filter(d => all.has(d)), ...Array.from(all).filter(d => !byId(d))];
}

/** Nový zoznam do profilu: čo tam človek napísal sám, ostáva; čo je aj v zdravotných údajoch, treba zrušiť výslovne. */
export function savedDiets(ctx: CoachContext, add: string[] = [], drop: string[] = []): string[] {
  const health = lines(ctx.profile?.medicalConditions).reduce<string[]>((s, x) => s.concat(meaning(x)), []), out: string[] = [];
  for (const line of lines(ctx.profile?.dietaryRestrictions)) {
    const means = meaning(line), off = /^už nie:/i.test(line) || /^uz nie /.test(norm(line));
    if (off ? add.some(d => norm(line).endsWith(norm(d))) : means.some(d => drop.includes(d))) { if (!off) out.push(...means.filter(d => !drop.includes(d))); continue; }
    out.push(line);
  }
  const have = out.reduce<string[]>((s, x) => s.concat(meaning(x)), []);
  return Array.from(new Set([...out, ...add.filter(d => !have.includes(d)), ...drop.filter(d => health.includes(d)).map(d => `už nie: ${d}`)]));
}

/** Potravina z „alergia na kiwi“ alebo „vynechať: tvaroh“. */
const own = (id: string) => id.replace(/^(?:alergia na |vynechať: )/, '');
/** Jej začiatok bez koncovky, aby „jahody“ našlo aj „jahodový“. */
function root(id: string): string {
  const word = norm(own(id)).split(' ').pop()!, s = stem(word);
  return (s.length > 4 ? s.replace(/[aeiouy]$/, '') : s.length > 2 ? s : word).replace(/[^a-z0-9]/g, '');
}
const EXTRA: Array<[RegExp, string]> = [[/^sezam/, 'sezam'], [/^horcic/, 'horcica'], [/^zeler/, 'zeler'], [/^paradaj|^rajcin/, 'paradajky'], [/^med$|^medu$/, 'med']];

/** Je surovina v poriadku pre tieto obmedzenia? */
export const fitsDiets = (food: string, diets: string[]): boolean => {
  const name = norm(food);
  return !diets.some(id => { const d = byId(id); return d ? d.has.test(name) : new RegExp(`\\b${root(id)}`).test(name); });
};

const PART_SK: Record<string, string> = { lepok: 'lepok', mlieko: 'mlieko', vajcia: 'vajcia', ryby: 'ryby', morske: 'morské plody', orechy: 'orechy', arasidy: 'arašidy', soja: 'sóju', maso: 'mäso', med: 'med', bravcove: 'bravčové' };
export interface Conflict { food: string; diet: string; part: string; sure: boolean; }

/** Hotové jedlo oproti obmedzeniam: „pizza“ a „bez lepku“ → obsahuje lepok. */
export function conflicts(foods: string[], diets: string[]): Conflict[] {
  const out: Conflict[] = [];
  for (const food of foods) for (const diet of diets) {
    const d = byId(diet), name = norm(food);
    const parts: Array<[string, 'yes' | 'maybe' | null]> = d ? d.parts.map(p => [p === 'maso' && contains(food, 'ryby') === 'yes' ? 'ryby' : p, contains(food, p)] as [string, 'yes' | 'maybe' | null])
      : [[own(diet), new RegExp(`\\b${root(diet)}`).test(name) ? 'yes' : (() => { const e = EXTRA.find(([re]) => re.test(norm(own(diet)))); return e ? contains(food, e[1]) : null; })()]];
    const sure = parts.filter(p => p[1] === 'yes'), hit = sure.length ? sure : parts.filter(p => p[1] === 'maybe');
    if (hit.length) out.push({ food, diet, part: hit.map(p => PART_SK[p[0]] || p[0]).join(' a '), sure: sure.length > 0 });
  }
  return out;
}
/** „jahody“ pri alergii na jahody: netreba vysvetľovať, čo je v tom. */
export const same = (c: Conflict): boolean => norm(c.food).split(' ')[0].slice(0, 4) === norm(c.part).split(' ')[0].slice(0, 4);
/** Alergia alebo choroba, nie chuť či presvedčenie. */
export const isAllergy = (diet: string): boolean => /^(?:bez |alergia na )/.test(diet) && !/bravč/.test(diet);

/** Ako obmedzenie zrušiť: „už jem lepok“. */
export const howToDrop = (diet: string): string => /vegán/.test(diet) ? 'už nie som vegán' : /veget/.test(diet) ? 'už jem mäso' : byId(diet) ? `už môžem ${({ 'bez lepku': 'lepok', 'bez laktózy': 'laktózu', 'bez mlieka': 'mlieko', 'bez orechov': 'orechy', 'bez arašidov': 'arašidy', 'bez vajec': 'vajcia', 'bez rýb': 'ryby', 'bez morských plodov': 'morské plody', 'bez sóje': 'sóju', 'bez bravčového': 'bravčové' } as Record<string, string>)[diet]}` : `už môžem ${own(diet)}`;

/** Potraviny, ktoré sa spomínajú v radách, a ako ich pomenovať. */
const WORDS: Array<[RegExp, string, string]> = [
  [/\btvaroh/, 'tvaroh', 'Tvaroh'], [/\bmlie/, 'mlieko', 'Mlieko'], [/\bjogurt/, 'jogurt', 'Jogurt'],
  [/\bsyr(?:y|om|u|mi)?\b/, 'syr', 'Syr'], [/\bcottage/, 'cottage cheese', 'Cottage cheese'], [/\bskyr/, 'skyr', 'Jogurt'], [/\bkefir/, 'kefír', 'Kefír'], [/\bsmotan/, 'smotana', 'Smotana'], [/\bsrvatk/, 'srvátkový proteín', 'Proteínový nápoj'],
  [/\b(?:vajc|vajec|vajic)/, 'vajcia', 'Vajce'], [/\borech|\bmandl|\bkesu/, 'orechy', 'Orechy'], [/\barasid/, 'arašidy', 'Arašidové maslo'], [/\btofu|\btempeh|\bsoj/, 'sója a tofu', 'Tofu'],
  [/\bchlieb|\bchleb|\bpeciv|\brozok|\brozk/, 'chlieb a pečivo', 'Chlieb'], [/\bcestov/, 'cestoviny', 'Cestoviny (varené)'], [/\bvlock|\bovsen\w* kas/, 'ovsené vločky', 'Ovsené vločky'], [/\bkuskus|\bbulgur/, 'kuskus a bulgur', 'Kuskus'], [/\bmusli/, 'müsli', 'Müsli'],
  [/\blosos/, 'losos', 'Losos'], [/\btuniak/, 'tuniak', 'Tuniak'], [/\bryb[ayu]?\b/, 'ryby', 'Ryba'], [/\bkrevet/, 'krevety', 'Krevety'], [/\bkura\b|\bkurac/, 'kuracie', 'Kuracie prsia'], [/\bmaso\b|\bmasa\b|\bmorc|\bhovadz|\bbravc|\bsunk/, 'mäso', 'Mleté mäso']
];

/** Čo z rady človek podľa profilu nesmie: „tvaroh, jogurt“. */
export function clashes(answer: string, diets: string[]): string[] {
  // sójový jogurt ani bezlaktózové mlieko nie sú mliečne tak, že by vadili
  const text = norm(answer).replace(/\b((?:rastlinn|sojov|mandlov|ovsen|kokosov|ryzov)\w*|bezlaktozov\w*|bezlepkov\w*) (?:mlie\w*|jogurt\w*|napoj\w*|smotan\w*|chlie\w*|chleb\w*|peciv\w*|cestov\w*)/g, '$1');
  const more = diets.filter(d => !byId(d) && new RegExp(`\\b${root(d)}`).test(text)).map(own);
  return diets.length ? Array.from(new Set([...WORDS.filter(([re, , food]) => !fitsDiets(food, diets) && re.test(text)).map(([, label]) => label), ...more])) : [];
}

/** Zdroje bielkovín do vety „pridaj niečo bielkovinové“, len tie, ktoré človek smie. */
export function proteinIdeas(ctx: CoachContext): string {
  const diets = profileDiets(ctx);
  const ok = ([['tvaroh', 'Tvaroh'], ['vajcia', 'Vajce'], ['mäso', 'Mleté mäso'], ['ryby', 'Ryba'], ['tofu', 'Tofu'], ['strukoviny', 'Fazuľa / strukoviny']] as const)
    .filter(([, food]) => fitsDiets(food, diets)).map(([label]) => label).filter((l, _, all) => l !== 'tofu' || all.length < 4);
  return ok.length > 1 ? `${ok.slice(0, -1).join(', ')} alebo ${ok[ok.length - 1]}` : ok[0];
}
