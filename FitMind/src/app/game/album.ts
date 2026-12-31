// Zbierka: 36 jedál, ktoré sa nájdu tým, že si ich človek zapíše. Odmeňuje pestrosť, nikdy nie menej jedla.
// `id` je uložené v databáze používateľov: nepremenúvať, nové pridávať.
import { norm } from '../ai/text';

export interface Food { id: string; name: string; tip: string; match: RegExp; }
export interface Page { id: string; name: string; foods: Food[]; }

const f = (id: string, name: string, tip: string, match: RegExp): Food => ({ id, name, tip, match });

export const ALBUM: Page[] = [
  { id: 'veg', name: 'Zelenina', foods: [
    f('mrkva', 'Mrkva', 'Surová na chrúmanie alebo do polievky.', /\b(mrkv|karotk)/),
    f('paradajka', 'Paradajka', 'Na chlebe, v šaláte alebo v omáčke.', /\b(paradaj|rajcin|rajciak)/),
    f('brokolica', 'Brokolica a karfiol', 'Pečené v rúre s trochou syra.', /\b(brokolic|karfiol)/),
    f('uhorka', 'Uhorka', 'Čerstvá aj kyslá.', /\buhor/),
    f('paprika', 'Paprika', 'Čerstvá k chlebu alebo plnená.', /\b(plnen\w+ paprik|paprik(a|y|u|ou|ami)?\b|kapia)/),
    f('kapusta', 'Kapusta', 'Kyslá, dusená alebo v šaláte.', /\b(kapust|kel(u|om)?\b|coleslaw)/)
  ] },
  { id: 'fruit', name: 'Ovocie', foods: [
    f('jablko', 'Jablko', 'Celé do ruky alebo nastrúhané do kaše.', /\bjabl(k|c)(o|a|u|om|ami|ach)?\b/),
    f('hruska', 'Hruška', 'Mäkká k tvarohu, tvrdšia do šalátu.', /\bhrus(k|iek)(a|y|u|ou|ami)?\b/),
    f('banan', 'Banán', 'Do kaše alebo na cestu.', /\bbanan(y|u|a|om|ov|mi)?\b/),
    f('bobule', 'Bobuľové ovocie', 'Jahody, maliny, čučoriedky, aj mrazené.', /\b(jahod(a|y|u|ami|ach)?|malin(a|y|ami)?|cucoried\w*|cernic(a|e|ami)?|ribezl\w*|egres\w*|bobulove ovocie)\b/),
    f('citrusy', 'Citrusy', 'Pomaranč, mandarínka alebo grep.', /\b(pomaranc(e|a|om|ov)?|mandarin\w*|citrus\w*|klementin\w*|grep(y|u)?|grapefruit\w*)\b/),
    f('kostkove', 'Slivky a marhule', 'Slivka, marhuľa, broskyňa či nektárinka.', /\b(sliv(k|iek)(a|y|u|ami)?|marhul(a|e|u|ami)?|broskyn(a|e|u|ami)?|broskyn|nektarin\w*)\b/)
  ] },
  { id: 'protein', name: 'Bielkoviny', foods: [
    f('hydina', 'Hydina', 'Kura alebo morka.', /\b(kurac|kura\b|kurca|hydin|slepac|morcac|mork)/),
    f('ryba', 'Ryba', 'Losos, tuniak, pstruh aj sardinky.', /\b(ryb(a|y|u|ou|ie|aci|acia)\b|losos|tuniak|tresk|pstruh|kapor|kapra|makrel|sardin)/),
    f('vajce', 'Vajce', 'Praženica, omeleta alebo natvrdo.', /\b(vajc|vajic|vajec|prazenic|omelet)/),
    f('hovadzie', 'Hovädzie', 'Steak, burger alebo vývar.', /\b(hovadz|telac|steak|biftek)/),
    f('tvaroh', 'Tvaroh', 'So sladkým aj s pažítkou.', /\b(tvaroh|cottage)/),
    f('jogurt', 'Jogurt a kefír', 'Biely jogurt, skyr, kefír alebo acidko.', /\b(jogurt|kefir|skyr|acidko|cmar)/)
  ] },
  { id: 'beans', name: 'Strukoviny a orechy', foods: [
    f('sosovica', 'Šošovica', 'Polievka alebo prívarok.', /\bsosovic/),
    f('fazula', 'Fazuľa', 'Fazuľová polievka alebo chilli.', /\b(fazul(?!k)|chill?i con)/),
    f('hrach', 'Hrach a hrášok', 'Hrachová kaša alebo hrášok k ryži.', /\b(hrach|hrasok|hrask)/),
    f('cicer', 'Cícer', 'Hummus, falafel alebo do kari.', /\b(cicer|hummus|humus\b|falafel)/),
    f('orechy', 'Orechy', 'Hrsť vlašských, mandlí alebo kešu.', /\b(orech|orie[sc]k|mandl(e|i|ami)\b|kesu|pistaci|arasidy)/),
    f('semienka', 'Semienka', 'Slnečnicové, tekvicové, chia či ľanové.', /\b(semien|chia|slnecnic(a|e)\b)/)
  ] },
  { id: 'side', name: 'Prílohy a obilniny', foods: [
    f('zemiaky', 'Zemiaky', 'Varené, pečené alebo kaša.', /\b(zemiak|batat)/),
    f('ryza', 'Ryža', 'K mäsu alebo ryžový nákyp.', /\b(ryz(a|e|i|u|ou)\b|ryzov|rizot)/),
    f('cestoviny', 'Cestoviny', 'Špagety, lasagne aj rezance.', /\b(cestovin|spaget|penne|makaron|lasagn|rezanc|tortellin|tagliatel|fusilli|tarhon)/),
    f('chlieb', 'Chlieb a pečivo', 'Kváskový, celozrnný alebo rožok.', /\b(chlieb|chleb|rozok|rozk|zeml|baget|kaiserk|toast)/),
    f('vlocky', 'Ovsené vločky', 'Kaša, müsli alebo granola.', /\b(ovsen|vlock|granol|musli|muesli)/),
    f('pohanka', 'Pohánka a kuskus', 'Aj bulgur, quinoa alebo krúpy.', /\b(pohank|kuskus|bulgur|quinoa|krupy)/)
  ] },
  { id: 'classic', name: 'Slovenská klasika', foods: [
    f('halusky', 'Halušky', 'Bryndzové alebo s kapustou.', /\bhalus/),
    f('kapustnica', 'Kapustnica', 'Každá rodina má svoju.', /\bkapustnic/),
    f('gulas', 'Guláš', 'Ideálny do veľkého Hrnca.', /\bgulas/),
    f('lokse', 'Lokše', 'S husacou masťou alebo s makom.', /\bloks/),
    f('pirohy', 'Pirohy', 'Bryndzové, tvarohové alebo slivkové.', /\bpiroh/),
    f('knedla', 'Knedľa', 'K omáčke alebo ovocná.', /\bknedl/)
  ] }
];

export const FOODS: Food[] = ALBUM.flatMap(p => p.foods);
export const FRESH = new Set(ALBUM.filter(p => p.id === 'veg' || p.id === 'fruit').flatMap(p => p.foods.map(x => x.id)));
export const BEANS = new Set(['sosovica', 'fazula', 'hrach', 'cicer']);

/** Čipsy s príchuťou papriky ani jablkový džús sa ako paprika a jablko nerátajú. */
const FAKE = /\b(cips\w*|lupienk\w*|prichut\w*|dzus\w*|sirup\w*|limonad\w*|cukrik\w*|zuvack\w*|nanuk\w*|mlet\w+ paprik\w*|kecup\w*|(?:paprik|orech|jogurt)ov\w+ (?:keks|tycin|cokolad)\w*)/;

/** Ktoré jedlá zo zbierky sú v názve záznamu. */
export function foodsIn(name: string): string[] {
  const text = norm(name).replace(/\bbez \w+/g, ' ');
  return FAKE.test(text) ? [] : FOODS.filter(x => x.match.test(text)).map(x => x.id);
}

/** Suroviny hrnca. „Jablká a hrušky“ je jedna surovina, ráta sa len prvá z nich. */
export function foodsInPot(names: string[]): string[] {
  return [...new Set(names.flatMap(n => foodsIn(n.split(/,| a | alebo /)[0])))];
}
