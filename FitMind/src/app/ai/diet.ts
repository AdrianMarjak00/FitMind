import { CoachContext } from './context';
import { norm } from './text';

/**
 * Čo človek nesmie alebo nechce jesť. Povie to raz („mám celiakiu“, „som vegán“, „som alergická na orechy“),
 * uloží sa to do profilu (dietaryRestrictions) a každý ďalší návrh jedla sa podľa toho vyberá.
 */
interface Diet {
  id: string;
  /** povedal to o sebe */
  said: RegExp;
  /** spomenul to pri pýtaní jedla, hoci aj o niekom inom */
  here: RegExp;
  /** ako sa to volá, keď to chce zrušiť: "už jem lepok" */
  back: RegExp;
  /** hľadá sa v profile, kam sa dá písať aj voľným textom */
  stored: RegExp;
  /** suroviny, ktoré sa nesmú objaviť v návrhu */
  has: RegExp;
}

const MEAT = /kurac|kuraci|morc|hovadz|bravc|mlete|sunk|slanin|losos|tuniak|ryba|treska|krevet|steak|salam|klobas|kacic|jahnac|divina|kralik/;
const FISH = /losos|tuniak|ryba|treska|pstruh|kapor|makrel|sardin|zubac/;
const DAIRY = /^(?:mlieko|tvaroh|syr\b|mozzarell|cottage|grecky jogurt|biely jogurt|jogurt|maslo|smotan|feta|parmezan|bryndza|proteinovy napoj|ricotta|kefir|puding|zakysan)/;
const EGG = /^vajce/;
const GLUTEN = /chlieb|cestov|kuskus|tortill|musli|ovsen|bulgur|rozok|baget|knackebrot|spaget|seitan|krupic|pseni/;

/** "mám alergiu na …", "som alergická na …", "nesmiem …" */
const cannot = (what: string) => new RegExp(`\\b(?:mam|som|trpim)\\b(?: \\w+){0,2} (?:alergi\\w*|intoleranc\\w*|precitliven\\w*) (?:na )?(?:\\w+ (?:a |aj |alebo )?){0,3}?(?:${what})|\\b(?:nemozem|nesmiem)\\b(?: \\w+){0,2} (?:${what})`);
const again = (what: string) => new RegExp(`\\b(?:uz|znova|opat|zase) (?:\\w+ )?(?:jem|mozem|smiem|znasam|nemam alergiu na|nemam)\\b(?: \\w+){0,2} (?:${what})`);

export const DIETS: Diet[] = [
  { id: 'bez lepku', here: /\bceliak\w*|\bceliat\w*|\bbez lepk\w*|\bbezlepk\w*|\bbezglut\w*/, stored: /lepok|lepk|glut|celiak|celiat/, has: GLUTEN, back: again('lepok|celiaki\\w*|psenic\\w*|bezlepkovo'),
    said: new RegExp(`${cannot('lep(?:ok|ku)|glut\\w*|psenic\\w*').source}|\\b(?:mam|trpim na|zistili mi|diagnostikovali mi)(?: \\w+){0,2} celiaki\\w*|\\bsom (?:\\w+ ){0,2}celiati\\w*|\\b(?:neznasam|nejem) lepok|\\b(?:jem|stravujem sa|drzim) (?:len |iba )?bezlepkov\\w*`) },
  { id: 'bez laktózy', here: /\bbez (?:laktoz\w*|mliek\w*|mliecn\w*)|\bbezlakt\w*|\blaktozov\w* intolerant\w*|\bintoleranc\w* na (?:laktoz\w*|mlie\w*)|\balergi\w* na mlie\w*/, stored: /lakt|mliek|mliec/, has: DAIRY, back: again('laktoz\\w*|mlie\\w*'),
    said: new RegExp(`${cannot('laktoz\\w*|mlie\\w*|kravsk\\w*').source}|\\bmam (?:\\w+ ){0,2}laktozov\\w* intoleranc\\w*|\\bsom (?:\\w+ ){0,2}laktozov\\w* intolerantn\\w*|\\b(?:neznasam|nejem) (?:laktoz\\w*|mliecne)`) },
  { id: 'vegánska strava', here: /\bvegan\w*/, stored: /vegan/, has: new RegExp(`${MEAT.source}|${DAIRY.source}|${EGG.source}|^med$`), back: /\buz nie som vegan\w*/,
    said: /\bsom (?:\w+ ){0,2}vegan(?:ka)?\b|\b(?:jem|stravujem sa) (?:len |iba )?vegansky\b/ },
  { id: 'vegetariánska strava', here: /\bvegetarian\w*|\bbez masa\b|\bbezmasit\w*/, stored: /veget/, has: MEAT, back: /\buz nie som veget\w*|\b(?:uz|znova|opat|zase) (?:\w+ )?jem maso\b/,
    said: /\bsom (?:\w+ ){0,2}vegetarian(?:ka)?\b|\bnejem (?:vobec |ziadne )?maso\b|\bmaso (?:vobec )?nejem\b/ },
  { id: 'bez orechov', here: /\bbez (?:orech\w*|oriskov)|\balergi\w* na orech\w*/, stored: /orech|mandl/, has: /orech|mandl|kesu|arasid|rastlinne mlieko/, back: again('orech\\w*'), said: cannot('orech\\w*|orisk\\w*|mandl\\w*|kesu\\w*') },
  { id: 'bez arašidov', here: /\bbez arasid\w*|\balergi\w* na arasid\w*/, stored: /arasid/, has: /arasid/, back: again('arasid\\w*'), said: cannot('arasid\\w*') },
  { id: 'bez vajec', here: /\bbez (?:vajec|vajic\w*|vajc\w*)|\balergi\w* na (?:vajec|vajic\w*|vajc\w*)/, stored: /vajc|vajec|vajic/, has: EGG, back: again('vajc\\w*|vajic\\w*'), said: cannot('vajc\\w*|vajic\\w*|vajec') },
  { id: 'bez rýb', here: /\bbez ryb\w*|\balergi\w* na ryb\w*/, stored: /\bryb/, has: FISH, back: again('ryb\\w*'), said: cannot('ryb\\w*') },
  { id: 'bez morských plodov', here: /\bbez (?:morsk\w* plod\w*|kreviet)|\balergi\w* na (?:morsk\w*|krevet\w*)/, stored: /morsk|krevet|korov/, has: /krevet|kalamar|musl/, back: again('morsk\\w*|krevet\\w*'), said: cannot('morsk\\w* plod\\w*|krevet\\w*|korovc\\w*') },
  { id: 'bez sóje', here: /\bbez soj\w*|\balergi\w* na soj\w*/, stored: /\bsoj/, has: /^tofu|^soj|^tempeh|^edamame|rastlinne mlieko/, back: again('soj\\w*'), said: cannot('soj\\w*') }
];

/** Hovorí o niekom inom alebo si tým nie je istý. */
const NOT_ME = /\b(?:manzel\w*|zena|muz|syn\w*|dcer\w*|deti|dieta|kamarat\w*|kamos\w*|priatel\w*|frajer\w*|mama|mamka|otec|brat\w*|sestr\w*|segr\w*|koleg\w*|babk\w*|svokr\w*|host\w*|klient\w*)\b(?: \w+){0,3} (?:ma|maju|je|su|neje|nejedia|nemoze|nemozu|nesmie|neznasa|trpi)\b/;
const UNSURE = /\b(?:mozno|asi|ci|podozr\w*|co ak|keby|ak by|ako zist\w*|test\w*|chcem byt|chcel\w* by|uvazuj\w*|rozmyslam|dnes|teraz|zajtra|tento tyzden|na skusku|stat sa|prejst na|nemam|nie som)\b/;

/** Obmedzenia, ktoré človek v správe povedal o sebe. */
export function dietsSaid(text: string): string[] {
  if (NOT_ME.test(text)) return [];
  return DIETS.filter(d => d.said.test(text) && !d.back.test(text) && !UNSURE.test(before(text, d.said))).map(d => d.id);
}

/** Časť vety, v ktorej to zaznelo: "som vegán, čo mám dnes na večeru?" je isté, "dnes nejem mäso" nie. */
function before(text: string, said: RegExp): string {
  return text.split(/[.,;!?]+/).find(part => said.test(part)) || text;
}

/** Obmedzenia, ktoré platia len pre túto odpoveď: "manžel má celiakiu, čo mu uvariť?", "dnes bez orechov". */
export function dietsHere(text: string): string[] {
  return DIETS.filter(d => !d.back.test(text) && (d.said.test(text) || d.here.test(text))).map(d => d.id);
}

/** "už jem lepok", "už nie som vegán" */
export const dietsDropped = (text: string): string[] => DIETS.filter(d => d.back.test(text)).map(d => d.id);

/** Všetko, čo sa v návrhoch nesmie objaviť, podľa profilu. */
export function profileDiets(ctx: CoachContext): string[] {
  const own = (ctx.profile?.dietaryRestrictions || []).map((x: any) => norm(String(x))), health = (ctx.profile?.medicalConditions || []).map((x: any) => norm(String(x)));
  const raw = [...own.filter((x: string) => !x.startsWith('uz nie')), ...health].join(' ; ');
  return raw ? DIETS.filter(d => d.stored.test(raw) && !own.includes(norm(`už nie: ${d.id}`))).map(d => d.id) : [];
}

/** Nový zoznam do profilu. Čo je napísané aj v zdravotných údajoch, treba zrušiť výslovne. */
export const withoutDiets = (ctx: CoachContext, gone: string[]): string[] => {
  const health = norm((ctx.profile?.medicalConditions || []).join(' ; '));
  return [...profileDiets(ctx).filter(d => !gone.includes(d)), ...DIETS.filter(d => gone.includes(d.id) && health && d.stored.test(health)).map(d => `už nie: ${d.id}`)];
};

/** Je surovina v poriadku pre tieto obmedzenia? */
export const fitsDiets = (food: string, diets: string[]): boolean => {
  const name = norm(food);
  return !DIETS.some(d => diets.includes(d.id) && d.has.test(name));
};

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
  return diets.length ? WORDS.filter(([re, , food]) => !fitsDiets(food, diets) && re.test(text)).map(([, label]) => label) : [];
}

/** Zdroje bielkovín do vety „pridaj niečo bielkovinové“, len tie, ktoré človek smie. */
export function proteinIdeas(ctx: CoachContext): string {
  const diets = profileDiets(ctx);
  const ok = ([['tvaroh', 'Tvaroh'], ['vajcia', 'Vajce'], ['mäso', 'Mleté mäso'], ['ryby', 'Ryba'], ['tofu', 'Tofu'], ['strukoviny', 'Fazuľa / strukoviny']] as const)
    .filter(([, food]) => fitsDiets(food, diets)).map(([label]) => label).filter((l, _, all) => l !== 'tofu' || all.length < 4);
  return ok.length > 1 ? `${ok.slice(0, -1).join(', ')} alebo ${ok[ok.length - 1]}` : ok[0];
}
