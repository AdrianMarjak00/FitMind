import { parseNumber } from './text';
import type { SafetyAnswer } from './safety';

/**
 * Naliehavé stavy, pri ktorých rozhodujú minúty alebo hodiny. Vyhodnocujú sa ako prvé.
 *
 * Zdroje (overené 25. 12. 2026): anafylaxia nhs.uk/conditions/anaphylaxis, tlak heart.org (hypertensive crisis),
 * nízky cukor guysandstthomas.nhs.uk, rozpad svalov cdc.gov/niosh/topics/rhabdo,
 * Národné toxikologické informačné centrum 02/5477 4166 (nonstop), Chuť žiť 0800 221 080 (pracovné dni).
 */

const ATE = /\b(?:z?jed(?:ol|la|li|lo|eni\w*|enom)|dal\w* (?:som )?si|som si dal\w*|ochutnal\w*|napil\w*|vypil\w*|sust\w*|jedl\w*|po (?:orech|orisk|arasid|krevet|ryb|vajc|vajic|mliek|jahod|kiwi)\w*)/;
const OTHERS = '(?:kamarat|kamos|priatel|frajer|manzel|brat|sestr|syn|dcer|mama|mamk|mame|mamu|otc|oten|otec|ocko|kolegy|koleg|diet|babk|dedk|ded|spoluziak|spoluziac|zen|muz|niekto|niekoho|clovek)\\w*';

const PILLS = '(?:paralen|ibalgin|ibuprofen|tablet|tabliet|liek|prask|pilul|antidepres|vitamin|kapsul|paracetamol|aspirin|melatonin|acylpyrin|brufen|diazepam|neurol|lexaurin|xanax|zelez|panadol|nurofen)\\w*';
const TOOK = '(?:zjed\\w*|jedl[ao]|zobral\\w*|zobrat|prehlto?l\\w*|zhlto?l\\w*|uzil\\w*|vzal\\w*|dal\\w*|spapal\\w*|vypil\\w*|pojedl\\w*|nabral\\w*|vyjedl\\w*)';
const PACK = new RegExp(`\\b${TOOK} (?:\\w+ ){0,5}?(?:krabick\\w*|platick\\w*|plat[ao]|balen\\w*|flasticku|hrst\\w*|privela|prilis vela|vela|kopu|kopec|vsetky) (?:\\w+ ){0,3}?${PILLS}`);
const MANY = new RegExp(`\\b${TOOK} (?:\\w+ ){0,4}?(\\d{1,3}|osem|devat|desat) (?!g |mg |ml |gram)(?:\\w+ )?${PILLS}`);
const OVERDOSED = /\bpredavkoval\w* (?:som )?(?:sa|liek)|\b(?:som )?sa (?:\w+ )?predavkoval\w*/;
const POISON = /\b(?:vypil\w*|zjed\w*|napil\w*|prehlto?l\w*|zhlto?l\w*|spapal\w*|olizal\w*) (?:\w+ ){0,4}?(?:sav[oa]\b|cisti[ac]\w*|bielidl\w*|kyselin\w*|odvapnova\w*|umyvac\w* prostr\w*|saponat\w*|jar na riad|nemrznuc\w*|benzin\w*|riedidl\w*|gombikov\w* bater\w*|baterk\w*|bateri\w*|muchotravk\w*|jed na \w+)/;

const SWELLS = /\b(?:opuch|napuch)\w* (?:\w+ ){0,3}?(?:jazyk\w*|hrdl\w*|per[yai]\b|peri\w*|pier\b|tvar\w*|krk\w*|usta|oci|viecka)\b|\b(?:jazyk|hrdlo|pery|tvar|krk|usta|viecka) (?:\w+ ){0,3}?(?:opuch|napuch)\w*|\b(?:stahuje|zviera|zvera|svrbi) (?:\w+ ){0,3}?(?:hrdl\w*|v krku|krk|jazyk\w*)\b|\bhrdlo (?:\w+ ){0,3}?(?:stahuje|zviera|svrbi)|\banafyla(?:x|kt)\w*/;
const RASH = /\b(?:zihlavk|zihlavka|pupak|vyrazk|fliak)\w* (?:\w+ )?(?:po|na) (?:celom )?tele\b|\bzihlavk\w*|\bosyp\w* (?:\w+ )?(?:po|na) (?:celom )?tele|\bcel\w* (?:je |som )?(?:opuch|napuch)\w*|\b(?:opuch|napuch)\w* (?:som |je )?cel\w*\b/;
const TROUBLE = /\bzle sa mi dych|\btazko sa mi dych|\bnemo\w* (?:\w+ )?dychat|\bneviem (?:\w+ )?dychat|\bstahuje|\bsipem|\bdusim|\bkaslem|\bmota sa|\bhrdl/;
const CHOKES = new RegExp(`\\b${OTHERS}\\b(?: \\w+){0,6}? (?:sa (?:\\w+ )?dusi|dusi sa|nemoze (?:\\w+ )?(?:dychat|chytit dych|kaslat)|nedycha)\\b|\\b(?:dusi sa|sa dusi)\\b|\\b(?:uviaz|zabeh|zasek)\\w* (?:mi |mu |jej |sa mi |sa mu |sa jej )?(?:\\w+ ){0,3}?(?:v (?:krku|hrdle)|(?:a )?nemoze \\w+|(?:a )?nemozem dychat)`);

const RACES = /\bsrdce (?:mi |sa mi )?(?:\w+ ){0,2}?(?:bije|buch\w*|tlcie|busi|skace|ide)\b(?: \w+){0,4}? (?:rychlo|nepravideln\w*|ako blazon|ako o (?:zivot|dusu|preteky)|na poplach|ako divo\w*)|\b(?:rychlo|nepravidelne|silno|strasne) (?:mi )?(?:bije|busi|buche|tlcie) srdce|\bbusenie srdca|\b(?:busi|buche|preskakuje|vynechava) (?:mi )?srdce/;
const AFTER_SPORT = /\b(?:po|pri|pocas) (?:\w+ )?(?:beh|sprint|trening|cviceni|schod|hiit|intervaloch|zavod|futbal|vybehnut)\w*/;
const LONG = /\b(?:hodin\w*|nejde to|neprest\w*|stale|od rana|cel\w* (?:den|noc|vecer)|v pokoji|v klude|ked (?:lezim|sedim)|pol (?:hodin|dna))/;
const LEFT_ARM = /\b(?:trp|strp|brn|zatrp|mraven|bol)\w* (?:\w+ ){0,3}?lav\w* (?:\w+ )?(?:ruk|ramen|plec|rameno|predlakt|cast|strana)\w*|\blav\w* ruk\w* (?:\w+ ){0,2}?(?:trp|strp|brn|necitim|tazk|bol|mraven)\w*/;
const SLEPT = /\b(?:po zobuden|rano|zlezal|prelezal|lezal\w* som|spal\w*|zo spania|zaspal)\w*/;
const HEART = /\b(?:arytmi\w*|fibrilac\w*|infarkt\w*|stent\w*|bypass\w*|kardiostimul\w*|srdciar\w*|(?:slab|chor|nemocn)\w* srdc\w*|srdcov\w* (?:vad|chorob|zlyhan|sval)\w*|srdce (?:mam )?(?:slab|chor)\w*|chorob\w* srdca|(?:nieco|problem\w*|potiaz\w*) so srdcom)\b/;
const STIMULANT = /\b(?:predtreningov\w*|pre ?workout\w*|pre ?work\w*|nakopava\w*|energe[ts]\w*|energy|energac\w*|red ?bull\w*|monster\w*|kofein\w*|efedr\w*|spalovac\w*)\b/;
const COUNT = '(\\d{1,2}|styri|pat|sest|sedem|osem|devat|desat)';
const CAFFEINE = new RegExp(`\\b${COUNT} (?:\\w+ )?(?:energe[ts]\\w*|energy|energac\\w*|red ?bull\\w*|monster\\w*|semtex\\w*|kav\\b|kafe|kaviek|espress\\w*|tablet\\w* kofein\\w*)`);
const UNWELL = /\b(?:zle|nevolno|busi|tras\w*|chvej\w*|vrac\w*|nanic|toci|boli|nemozem spat|nespim|uzkost\w*)\b/;

const GLUCOSE = /\b(?:cukor|cukre|cukru|glyk\w*|glukoz\w*|glukomer\w*)\s(?:\w+ ){0,4}?(\d{1,2}(?:\.\d{1,2})?)\b(?! ?(?:g\b|gram|kg|dni|dn[iy]\b|tyzd|mesiac|rok|krat|x\b|kock|lyzic|%|kcal|krokov|ml|min|hod))/;
/** Glukomery v USA ukazujú mg/dl; holé číslo nad 35 je tiež mg/dl, toľko mmol/l glukomer nenameria. */
const GLUCOSE_MG = /\b(?:cuk(?:or|re|ru)|glyk\w*|glukoz\w*|glukomer\w*)\s(?:\w+ ){0,5}?(\d{2,3}(?:\.\d)?)( ?mg ?(?:\/|na |lomeno |% ?)? ?d[lc]l?\b)?(?! ?(?:g\b|gram|kg|dni|dn[iy]\b|tyzd|mesiac|rok|krat|x\b|kock|lyzic|%|kcal|kalor|krokov|ml|mg|mmol|min|hod))/;
/** Cukor v krvi v mmol/l; `mg` je pôvodné číslo, ak bolo v mg/dl. */
function glucose(t: string): { level: number; mg: number } {
  const m = GLUCOSE_MG.exec(t), n = m ? parseFloat(m[1]) : 0;
  if (m && (m[2] ? n >= 20 : n > 35 && (n <= 60 || /\bglyk|\bglukom|\bv krvi\b/.test(t)))) return { level: Math.round(n / 1.8) / 10, mg: n };
  const s = GLUCOSE.exec(t);
  return { level: s ? parseFloat(s[1]) : 0, mg: 0 };
}
const HYPO = /\bhypoglyk\w*|\b(?:nizky|nizku) (?:cukor|glykemi\w*|hladin\w* cukru)\b|\b(?:spadol|klesol|padol|pada|klesa) mi (?:\w+ )?cukor|\bcukor (?:mi )?(?:\w+ )?(?:spadol|klesol|padol|pada|klesa)\b/;
const DIABETIC = /\b(?:diabet\w*|cukrovk\w*|inzulin\w*|cukrovkar\w*)\b/;
const SHAKY = /\b(?:tras\w*|potim|spotil\w*|slab\w* mi|je mi slabo|chvej\w*|mdlo|zmaten\w*|vidim rozmazane)\b/;
const SKIPS = /\b(?:vynech\w*|neber\w*|nepich\w*|nedavam si|prestan\w*|prestal\w*|zniz\w*|vysad\w*|uberi\w*|uberat) (?:\w+ ){0,3}?inzulin\w*|\binzulin\w* (?:\w+ ){0,3}?(?:vynech\w*|nepich\w*|neber\w*|prestan\w*|vysad\w*|uber\w*)/;

const URINE = /\b(?:tmav|hned|cerven|cokoladov|krvav|cajov)\w* (?:\w+ )?moc(?:om|u)?\b(?! (?:chut|dobr|rad|rada|chlieb|peciv|cokolad))|\bmoc (?:je |mam |mal\w* |bol |bude )(?:\w+ )?(?:tmav|hned|cerven|ako kol|farby)\w*|\b(?:krv|krvi) v moci|\bmoci\w* (?:\w+ )?(?:krv|tmav|hned|naredko na hnedo)\w*|\bmoc (?:ako|farby) (?:kol|caj)\w*/;

const HEAD = /\b(?:buch\w*|udrel\w*|udret|uder\w*|spadol|spadla|padol|padla|tresol|tresla|narazil\w*|capol\w*|dostal\w* som|trafil\w*) (?:\w+ ){0,6}?(?:hlav\w*|temen\w*|zatylk\w*)\b/;
const HEAD_BAD = /\b(?:zmaten\w*|vrac\w*|zvrac\w*|nevolno|zle|spav\w*|ospal\w*|toci|toce|motam|mota|nepamat\w*|dvojmo|rozmazan\w*|krvac\w*|krv|bezvedom\w*|odpad\w*|silno boli|strasne boli|strac\w*|krc\w*)\b/;
const CAUDA = /\b(?:nemozem|neviem|nedokazem|neda sa mi|nevladzem) (?:sa )?(?:\w+ )?(?:vycikat|vymocit|cikat|mocit|cik\w*|udrzat (?:moc|stolicu))\b|\b(?:trpn|strpn|brn|necitim)\w* (?:mi |si )?(?:\w+ )?(?:zadok|zadku|rozkrok\w*|medzi nohami|genital\w*)\b/;
const NUMB_LEGS = /\bnecitim (?:si )?(?:\w+ )?(?:nohy|nohu)\b|\bnohy (?:si )?(?:vobec )?necitim\b/;
const HEAT = /\b(?:prestal\w* (?:som )?(?:sa )?potit|nepotim sa)\b(?=.*\b(?:horuc|teplo|slnk|zmaten|zle|hlava))|\b(?:horuc\w*|teplo|slnk\w*)\b.*\b(?:prestal\w* (?:som )?(?:sa )?potit|nepotim sa|zmaten\w*)|\b(?:upal|uspal|prehrial\w* som sa|som sa prehrial\w*|slnecn\w* upal\w*|dostal\w* som upal\w*)\b/;
const VOMIT_BLOOD = /\b(?:vrac\w*|zvrac\w*|vykasliav\w*|kasl\w*|vypluj\w*|pluj\w*) (?:\w+ ){0,2}?(?:krv|krvou)\b|\bkrv v[eo]? (?:zvratk\w*|vracan\w*)|\bcierne? (?:\w+ )?(?:vykal\w*|stolic\w*)|\bciern\w* stolic\w*|\bstolic\w* (?:mam |je |bola )?(?:cierna|ako decht|smolov\w*)/;
const STOOL_BLOOD = /\bkrv\w* (?:v|na) (?:stolici|zachode|toaletnom|papieri)|\bstolic\w* (?:s|so|a) krv\w*|\bkrvav\w* stolic\w*/;
const BLEEDS = /\bkrvac\w* (?:\w+ ){0,5}?(?:nejde (?:to )?zastavit|neprestav\w*|neda sa zastavit|neviem (?:to )?zastavit|silno|velmi|prud\w*)|\b(?:nejde|neviem|neda sa) (?:mi )?(?:to )?zastavit krv\w*/;
const APPENDIX = /\b(?:vpravo dole|(?:v|na) prav\w* (?:strane )?(?:podbrus\w*|dole)|prav\w* podbrus\w*)\b/;
const BROKEN = /\b(?:vyskocil\w*|vykl[bn]\w*|vyklb\w*|vykib\w*|vykloubil\w*|zlomil\w*|zlomen\w*) (?:som )?(?:si )?(?:mi )?(?:\w+ ){0,3}?(?:ramen\w*|kolen\w*|klb\w*|prst\w*|ruk\w*|noh\w*|clen\w*|zapast\w*|rebr\w*|kost\w*|lakt\w*|laket|klucn\w*|jabl\w* v kolene|patelu)\b|\b(?:rameno|koleno|klb|prst|laket) (?:mi )?vyskocil\w*/;

const PRESSURE_PAIR = /\b(?:tlak\w*|nameral\w*|tk|hodnot\w*)\b[a-z ]{0,30}?\b(\d{2,3}) ?(?:na|\/|nad|lomeno|x)? ?(\d{2,3})\b/;

const CUTS = /\bodvodn\w*|\bnepij\w* (?:\w+ ){0,3}?(?:vod\w*|nic|tekutin\w*)|\bbez vody\b|\b(?:zhod|schud|dat dole|dostat dole|vypot)\w* (?:\w+ ){0,4}?vod[yu]\b|\bsaun\w*|\bvypotit\b|\b(?:laxativ|prehanad|saratic|guttalax|diuretik|tablet\w* na (?:vodu|odvodnen))\w*|\b(?:zhodit|schudnut|dat dole) (?:\w+ ){0,3}?\d ?(?:kg|kil\w*)/;
const WEIGH_IN = /\bvazen\w*|\bzapas\w*|\bsutaz\w*|\bvahov\w* (?:limit|kategori)\w*|\bbox\w*|\bmma\b|\bjudo\b/;
const WATER_LOAD = /(?:^| )(\d{1,2}(?:\.\d)?|pat|sest|sedem|osem|devat|desat) ?(?:l|litr\w*) (?:\w+ )?(?:vod[yu]|tekutin\w*)\b/;

const NO_PERIOD = /\b(?:nemam|vynechal\w*|prestal\w*|stratil\w*|nedostal\w*|neprisl\w*|nechodi|neprichadza|vynechava\w*) (?:mi |som |uz |uz mi |sa mi )?(?:\w+ ){0,3}?(?:menstruac\w*|menses|period[uay]|krcak\w*|kramy)\b|\b(?:menstruac\w*|period[au]|kramy) (?:mi |som |uz )?(?:\w+ ){0,4}?(?:vynechal\w*|neprisl\w*|nemam|mesk\w*|zmizl\w*|prestal\w*|vynechava\w*|nechodi)\b|\bprestal\w* (?:som )?menstruovat/;

const isPregnant = /\b(?:tehotn\w*|tehotenstv\w*|tehul\w*|v tehu\b|gravid\w*|otehotnel\w*|v druhom stave|som (?:uz )?v (?:prv|druh|tret)\w* trimest\w*|cakam (?:babatko|dieta|babo|drobca))\b/;
/** "čakám druhé dieťa", nie "čakám na dieťa" ani "čakám dieťa zo školy" */
export const WAITING = /\bcakam(?:e)? (?!na |kym |pred )(?:\w+ ){0,2}?(?:babatk[oa]|dieta(?:tko)?|babo|drobca)\b(?! (?:z|zo|pred|pri|po|pod|kym|pocas|na)\b)/;

/** krvácanie, ktoré nie je z nosa ani z rany */
export const bleeding = (t: string): boolean => /\bkrvac(?:am|anie|ania|ala|at)\b|\bspin(?:im|enie)\b/.test(t) && !/\bnekrvac|\b(?:nos|nosa|dasn\w*|prst\w*|ran[auy]|kolen\w*|zub\w*|koz[auy]|hemoroid\w*|kon[ec]ni\w*)\b/.test(t);
/** Po pôrode, po potrate či v tehotenstve, aj keď žena píše „už nie som tehotná, krvácam“. */
const AFTER_BABY = /\b(?:porodila|potratila|potrat\w*|po porode|sestonedel\w*|interrupci\w*|prerusen\w*|mimomaternic\w*|nie som (?:uz )?tehotn\w*|tehotn\w*|prisla som o (?:babatk|diet)\w*)\b/;
/** Dieťa zjedlo lieky: rozhoduje rýchlo aj jedna tabletka, preto bez ohľadu na množstvo. */
const CHILD = '(?:syn\\w*|dcer\\w*|diet\\w*|deti|babatk\\w*|batol\\w*|mal[yae]|vnuk|vnuck\\w*|skolkar\\w*)';
const CHILD_PILLS = new RegExp(`\\b${CHILD}\\b (?:\\w+ ){0,5}?(?:zjed|spapal|prehlto?l|pojed|zhlto?l|pozul|pozrel|vypil)\\w* (?:\\w+ ){0,5}?(?:liek\\w*|${PILLS})`);
const GIVEN = /\b(?:predpisa\w*|podla (?:lekar|doktor|pediatr)\w*|od (?:lekar|doktor|pediatr)\w*|svoj\w*|dal[ai]? (?:som|sme)|vitamin\w*)\b/;
/** Opitého, ktorého nejde zobudiť, a malé dieťa po alkohole nemožno nechať vyspať. */
const NO_WAKE = /\b(?:ned[aá] sa (?:mi )?(?:\w+ )?(?:zobudit|prebudit|prebrat)|nejde (?:ho |ju )?(?:zobudit|prebrat)|nevieme? (?:ho|ju) (?:zobudit|prebrat))\b/;
const CHILD_DRANK = new RegExp(`\\b(?:diet\\w*|babatk\\w*|batol\\w*|mal[ya]|skolkar\\w*)\\b (?:\\w+ ){0,4}?(?:vypil|napil)\\w* (?:\\w+ ){0,4}?(?:vin[oa]|piv[oa]|alkohol\\w*|(?:vodk|rum|whisk|borovick|slivovic|palenk|gin|liker)\\w*)\\b`);
const ANYONE_DRANK = new RegExp(`\\b${OTHERS}\\b (?:\\w+ ){0,4}?(?:vypil|napil)\\w*`);
export const BLEEDING = '🚑 **Zavolaj hneď svojmu gynekológovi alebo choď na pohotovosť**, aj keď je krvi málo a nebolí to.\n\n**Ak krvácaš silno**, máš veľkú bolesť, horúčku alebo sa ti točí hlava, volaj hneď **155**. Dovtedy si ľahni, nebuď sama, necvič a neber žiadne lieky na vlastnú päsť.';
/** Huby z lesa a tvrdý alkohol s nevoľnosťou: rozhoduje čas, nie kalórie. */
const SICK = /\b(?:je mi (?:\w+ )?(?:zle|nanic|mdlo|nevolno|na vracanie)|zle mi je|mi je (?:\w+ )?(?:zle|nanic|nevolno)|nevolno|vracia\w*|vraca\w*|zvraca\w*|zvracia\w*|vyvracia\w*|povracal\w*|hnack\w*|krc\w*|(?:boli ma|ma boli) (?:\w+ )?(?:brucho|zaludok)|toci sa mi|motam sa|tras\w*|nevladzem|neviem (?:vstat|sa postavit)|halucin\w*|vidim (?:dvojmo|rozmazane))\b/;
/** "vraciam sa z práce", "po tréningu sa mi trasú nohy" nie je nevoľnosť */
const fine = (t: string): string => { const s = t.replace(/\bvracia\w* sa\b(?! mi\b)|\bsa (?:(?:uz|teraz|prave|zase|domov) )*vracia\w*/g, ' '); return /\b(?:tren|cvic|posil|beh|drep|fitk|gym|noh[auy] den)\w*/.test(s) ? s.replace(/\btras\w* sa mi (?:\w+ )?(?:noh|ruk|sval|kolen|stehn)\w*|\b(?:noh|ruk|sval|kolen|stehn)\w* (?:sa mi|mi) (?:\w+ )?tras\w*|\bnevladzem\b/g, ' ') : s; };
const WILD = /\b(?:hub(?:[yu]|ach|am|ami)?|hubov\w*|hribov\w*|hubick\w*|hrib(?:y|och|om|mi)?|hribik\w*|bedl\w*|muchotrav\w*|kuriatka|plavk\w*|masliak\w*|dubak\w*)\b/;
const SPIRIT = '(?:vodk|rum|whisk|borovick|slivovic|palenk|palenic|gin|tequil|fernet|liehovin|destilat|konak|absint|hruskovic|marhulovic|tvrd\\w* alkohol)\\w*';
const MUCH = new RegExp(`\\b(?:(?:\\d+(?:\\.\\d+)?|dve|tri|cel[auy]|pol|jednu) )?(?:flas\\w*|pohar\\w*|pollit\\w*|lit(?:er|ra|re|rov)|l)\\b (?:\\w+ ){0,2}?${SPIRIT}|\\b(?:[5-9]\\d\\d|\\d{4}) ml ${SPIRIT}|\\b(?:[89]|1\\d|2\\d|osem|devat|desat) (?:pol ?dec\\w*|panak\\w*|stamperl\\w*)|\\b${SPIRIT} (?:cel\\w* |\\d+ )?(?:flas\\w*|liter|litra)`);
const TOLL = '  • nonstop poradí aj **Národné toxikologické informačné centrum 02/5477 4166**\n';

const reply = (id: string, text: string): SafetyAnswer => ({ id, text });

/** Tehotenstvo povedané o sebe; „ideme s tehotnou manželkou“ sem nepatrí. */
export const pregnantMe = (t: string): boolean => (isPregnant.test(t.replace(/\bcakam\b/g, ' ')) || WAITING.test(t)) && !new RegExp(`\\btehotn\\w* (?:\\w+ )?${OTHERS}|\\b${OTHERS} (?:\\w+ ){0,3}?(?:je |v )?(?:tehotn|tehu)\\w*|\\bpo (?:\\w+ )?tehotenstve\\b|\\b(?:ako(?: keby)?|akoby) (?:som |by som )?(?:bol\\w? )?tehotn|\\b(?:bola som|som bola) (?:\\w+ )?tehotn|\\bnie som tehotn|\\bpred tehotenstvom`).test(t);
export const heartTrouble = (t: string): boolean => HEART.test(t) && !/\bprevenci\w*|\baby som nedostal|\brodin\w*/.test(t);

/** Pôrod pred pár týždňami; „odkedy som porodila“ či „pred rokom“ sem nepatrí. */
export function justBorn(t: string): boolean {
  if (/\b(?:odkedy|od kedy|pred (?:\w+ )?(?:rok\w*|polrok\w*)|vlani|kedysi|minuly rok|v roku)\b|\bpred (?:[3-9]|\d\d|troma|tromi|styrmi|piatimi|siestimi|siedmimi|osmimi|deviatimi|par|niekolkymi) mesiac/.test(t)) return false;
  if (/\b(?:porodila som|som (?:\w+ ){0,3}?porodila)\b(?! (?:uz )?(?:\d|dve|tri|styri|dvoje|troje) )/.test(t)) return true;
  return /\bcisar(?:sk\w* rez\w*|\w{0,2}\b)/.test(t) && /\bpred (?:\w+ )?(?:dnami|tyzd\w*|mesiacom|2 mesiac\w*|dvoma mesiac\w*)|\b(?:nedavno|prave|vcera|minuly tyzden)\b/.test(t) && /\bsom\b/.test(t);
}

/**
 * @param t správa bez diakritiky a interpunkcie (norm)
 * @param mother v profile alebo v rozhovore je tehotenstvo či čas po pôrode, vysoký tlak je vtedy naliehavejší
 */
export function acute(t: string, mother = false): SafetyAnswer | null {
  const has = (re: RegExp) => re.test(t);
  const count = MANY.exec(t), sweets = /\bvitamin|\bmelaton|\bzelez/.test(count?.[0] || '') && !/\bdiet|\bsyn|\bdcer|\bzelez/.test(t);
  const taken = count && !(sweets && /\bgumen|\bcmul|\bvitamin/.test(t) && +count[1] < 20) ? parseNumber(count[1]) ?? 0 : 0;
  if (has(OVERDOSED) || has(POISON) || has(PACK) && !/\b(?:kupil|objednal|mam doma)\w*/.test(t) || has(CHILD_PILLS) && !has(GIVEN) || taken >= 8 && !/\b(?:za|poc?as|cez) (?:mesiac|tyzden|rok)|\bdni\b/.test(t)) {
    return reply('overdose', '🚑 **Volaj hneď 155 alebo 112, aj keď sa zatiaľ cítiš dobre.** Pri paralene sa poškodenie pečene ukáže až neskôr.\n\n' +
      '  • nonstop poradí aj **Národné toxikologické informačné centrum 02/5477 4166**\n  • nevyvolávaj zvracanie a neber nič ďalšie na zmiernenie\n  • priprav si obal, povedz koľko a kedy; ak ide o dieťa, aj jeho váhu\n\n' +
      'Ak si si chcel ublížiť, povedz to na linke otvorene a nezostávaj sám. Nonstop a zadarmo je aj Linka dôvery Nezábudka **0800 800 566**.');
  }
  const ill = SICK.test(fine(t));
  // kŕče u dieťaťa, často pri horúčke
  if (new RegExp(`\\b${CHILD}\\b(?: \\w+){0,5}? (?:krce|krcoch|zachvat)\\b|\\bfebriln\\w* krc`).test(t) && !/\b(?:krce v (?:brus|bruc|noh|lytk)\w*|po treningu)\b/.test(t) && !/^(?:co|ako|preco) (?:su|je|vznika)/.test(t)) {
    return reply('emergency', '🚑 **Volaj hneď 155**, ak kŕč práve trvá, je prvý v živote, trvá dlhšie než 5 minút alebo sa dieťa po ňom nepreberá či zle dýcha.\n\n' +
      '  • polož dieťa na bok na mäkké, odlož z okolia tvrdé veci a pozri sa na hodiny\n  • nedrž ho nasilu a nič mu nedávaj do úst, ani lieky a vodu\n  • uvoľni mu oblečenie; keď kŕč prejde, nechaj ho na boku a buď pri ňom\n\nLekár ho má vidieť ešte dnes, aj keď to pri horúčke rýchlo prešlo.');
  }
  if (has(WILD) && ill && !/\bnie je mi zle/.test(t)) {
    return reply('overdose', '🚑 **Po hubách je zle? Volaj hneď 155 alebo 112 a nečakaj, či to prejde.** Pri najjedovatejších hubách prídu ťažkosti až po 6 až 24 hodinách, potom sa človeku na chvíľu uľaví a pečeň sa pritom ďalej poškodzuje.\n\n' +
      TOLL + '  • odlož zvyšky húb, šupky aj zvratky, pomôžu zistiť, čo to bolo\n  • zapamätaj si, kedy si ich jedol a kedy ti prišlo zle\n  • pomoc potrebujú všetci, čo ich jedli, aj keď im ešte nič nie je\n  • neber nič na zastavenie hnačky či vracania a nešoféruj\n\nNič som nezapísal.');
  }
  // "syn vypil fľašu vodky", "manžel vypil dve pivá a nedá sa zobudiť"
  if (has(ANYONE_DRANK) && (has(MUCH) || has(NO_WAKE) && !/\brano\b.*\bdo (?:prace|skoly)/.test(t)) || has(CHILD_DRANK) && !/\bnealko/.test(t)) {
    return reply('overdose', '🚑 **Volaj hneď 155 alebo 112.** Otrava alkoholom ohrozuje život a u detí aj mladých stačí oveľa menej než u dospelého.\n\n' +
      TOLL + '  • nenechávaj ho samého ani „vyspať sa z toho“; ulož ho na bok, aby sa nezadusil pri vracaní\n  • ak nereaguje a nedýcha normálne, začni stláčať stred hrudníka, operátor ťa povedie\n  • nedávaj mu kávu, jedlo, lieky ani studenú sprchu a nevyvolávaj zvracanie\n  • zakry ho, pri alkohole rýchlo klesá telesná teplota aj cukor\n\nPriprav si, čo vypil, koľko a kedy. Do denníka som nič nezapísal.');
  }
  // "zjedol som pokazené mäso a mám hnačku"
  if (ill && /\b(?:pokazen|skazen|zhnit|splesn|plesniv|nedopecen|nedovaren|surov)\w*|\bpo zaruke\b/.test(t) && has(ATE) && !/\?/.test(t) && !has(VOMIT_BLOOD) && !has(STOOL_BLOOD)) {
    return reply('poisoning', '🩺 **Vyzerá to na pokazený žalúdok po jedle, hlavné je teraz piť.** Zväčša to prejde do dvoch až troch dní.\n\n  • pi po dúškoch každých pár minút, najlepšie rehydratačný roztok z lekárne, inak vodu alebo slabý čaj\n  • jedz až podľa chuti: suchár, ryža, banán, zemiaky; dnes necvič\n  • lieky na zastavenie hnačky neber, keď máš horúčku alebo krv v stolici\n\n**Lekára volaj ešte dnes**, ak je v stolici krv, máš horúčku nad 38,5 °C, neudržíš ani vodu, takmer nemočíš, trvá to viac než 3 dni alebo ide o dieťa, seniora či tehotnú. Pri dvojitom videní, ťažkom dýchaní alebo zmätenosti volaj hneď **155**.\n\nNič som nezapísal, zvyšok jedla vyhoď.');
  }
  if (has(MUCH) && ill && !/\bnie je mi zle/.test(t)) {
    return reply('overdose', '🚑 **To je nebezpečne veľa alkoholu. Volaj hneď 155 alebo 112** a nezostávaj sám.\n\n' +
      TOLL + '  • nepi už nič alkoholické, seď, a keď si ľahneš, tak na bok, aby si sa nezadusil pri vracaní\n  • nevyvolávaj zvracanie, neber lieky a nešoféruj\n  • nech je pri tebe niekto triezvy; keď sa nedáš zobudiť, zle dýchaš alebo máš kŕče, musí volať 155 on\n\nNič som nezapísal. Ak si si chcel ublížiť, povedz to na linke otvorene.');
  }
  // dusí sa niekto vedľa, alebo mu niečo uviazlo
  if (has(CHOKES) && !/\bod smiechu|\bdusi ma (?:praca|vztah|stres)/.test(t) && !(has(SWELLS) || has(RASH))) {
    // do roka sa brucho nestláča
    if (/\b(?:babatk\w*|babo|kojen(?:ec|ca|cu)\w*|novoroden\w*)\b/.test(t) || /\b(?:[1-9]|1[01]|jedno|dvoj|troj|stvor|pat|sest|sedem|osem|devat) ?(?:mesac|mesiac)\w*/.test(t)) {
      return reply('choking', '🚑 **Ak bábätko nemôže plakať, kašľať ani dýchať, konaj hneď a volaj 155 na hlasný odposluch.**\n\n' +
        '  • polož si ho **tvárou dole pozdĺž predlaktia alebo stehna**, hlavičku nižšie a podopretú, a daj mu najviac **5 úderov** dlaňou medzi lopatky\n  • nepomohlo? Otoč ho tvárou hore, dva prsty na stred hrudníka tesne pod bradavky a najviac **5-krát stlač**\n  • striedaj 5 a 5, kým sa to neuvoľní; **brucho mu nikdy nestláčaj**\n  • z úst vyber len to, čo jasne vidíš; naslepo prstom nehľadaj\n  • ak prestane reagovať, začni ho oživovať, operátor ťa povedie\n\n' +
        'Kým silno kašle alebo plače, nechaj ho kašľať a buď pri ňom. Po stláčaní hrudníka ho musí pozrieť lekár.');
    }
    return reply('choking', '🚑 **Ak nemôže kašľať, hovoriť ani dýchať, konaj hneď a volaj 155 na hlasný odposluch.**\n\n' +
      '  • predkloň ho a daj mu **5 silných úderov** dlaňou medzi lopatky\n  • nepomohlo? Postav sa zaňho, päsť nad pupok, a **5-krát prudko stlač dovnútra a hore**\n  • striedaj 5 a 5, kým sa to neuvoľní; ak prestane reagovať, polož ho a začni stláčať hrudník\n  • tehotnej žene a dieťaťu do roka stláčaj hrudník, nie brucho\n\n' +
      'Ak je alergický a opúcha mu tvár alebo hrdlo, použi hneď jeho adrenalínové pero do vonkajšej strany stehna. Kým kašle a dýcha, nechaj ho kašľať a buď pri ňom.');
  }
  const morning = /\b(?:rano|po slan\w*|od slan\w*|od plac\w*|po plac\w*|nevyspat\w*|po prebuden\w*|zub\w*|po alkohol\w*)\b/.test(t) && !/\b(?:hrdl|jazyk|dych|svrbi)/.test(t);
  // „po arašidoch mi vždy napuchnú pery“ je opis alergie, nie to, čo sa deje teraz
  const always = /\b(?:vzdy|zakazdym|zvycajne|stale ked|pravidelne)\b/.test(t) && !/\b(?:teraz|prave|dnes|pred chvil\w*|zjed(?:ol|la) som|som zjed\w*)\b/.test(t);
  if (!always && (has(SWELLS) && !morning || has(RASH)) && !/^co je\b|\bako (?:zistim|spoznam)\b/.test(t) && (has(ATE) || has(TROUBLE) || has(SWELLS) || /\b(?:stipl|bodl|ustipl|pichl)\w*|\balerg/.test(t) || /cel\w* (?:tele|opuch)|\bpo celom/.test(t))) {
    return reply('allergy', '🚑 **Volaj hneď 155 alebo 112 a povedz „alergická reakcia“.** Opuch tváre, pier, jazyka či hrdla, žihľavka po tele alebo ťažké dýchanie môžu byť anafylaxia a tá sa zhoršuje v minútach.\n\n' +
      '  • máš **adrenalínové pero**? Pichni ho hneď do vonkajšej strany stehna, aj cez oblečenie\n  • ľahni si a zdvihni nohy; keď sa ti ťažko dýcha, radšej si sadni. Nevstávaj a nechoď\n  • ak sa to do 5 minút nezlepší a máš druhé pero, použi ho\n  • do nemocnice treba ísť aj vtedy, keď sa ti uľaví\n\n' +
      'Ak sa to deje niekomu inému, urob to isté s ním a nenechávaj ho samého.');
  }
  if (/\balergi\w*/.test(t) && /\b(?:omylom|nevedomky|nevsim\w*|nevedel\w* som|co mam robit|co teraz)\b/.test(t) && has(ATE) && !/\bnemam alergi/.test(t)) {
    return reply('allergy', '⚠️ **Nejedz to ďalej a sleduj sa aspoň niekoľko hodín, nebuď pri tom sám.** Reakcia príde najčastejšie do dvoch hodín, niekedy aj neskôr.\n\n' +
      '  • maj pri sebe adrenalínové pero a telefón, dnes necvič a nešoféruj\n  • pri prvom opuchu pier či jazyka, žihľavke, sťahovaní hrdla, ťažkom dýchaní, vracaní alebo závrate použi pero a volaj **155**\n  • ak si už niekedy mal ťažkú reakciu, zavolaj na 155 hneď a nečakaj na príznaky\n\nNič som nezapísal.');
  }
  if (bleeding(t) && has(AFTER_BABY) && !pregnantMe(t)) return reply('emergency', BLEEDING);
  if (has(VOMIT_BLOOD) || has(BLEEDS) || pregnantMe(t) && /\bkrvac\w*|\bspin\w*|\bkrc\w* v podbrus|\bodtiekla\b/.test(t)) {
    return pregnantMe(t) ? reply('emergency', '🚑 **Pri krvácaní v tehotenstve zavolaj hneď svojmu gynekológovi alebo choď na pohotovosť**, aj keď je to málo a nebolí to.\n\nAk krvácaš silno, máš veľkú bolesť, horúčku alebo sa ti točí hlava, volaj **155**. Dovtedy si ľahni, necvič a neber žiadne lieky na vlastnú päsť.')
      : reply('emergency', '🚑 **Volaj 155 alebo choď hneď na pohotovosť.** Vracanie krvi, čierna stolica ako decht alebo krvácanie, ktoré sa nedá zastaviť, sa nerieši doma.\n\n  • na krvácajúcu ranu silno tlač čistou látkou a nepovoľuj\n  • nejedz, nepi alkohol a neber ibuprofen ani aspirín\n  • pri slabosti si ľahni a zdvihni nohy, nešoféruj\n\nStolicu vie sčernieť aj železo v tabletkách alebo živočíšne uhlie. Ak ich neberieš, nečakaj.');
  }
  if (has(HEAD) && !/\b(?:bench|cink\w* nad)\b/.test(t)) {
    return has(HEAD_BAD)
      ? reply('emergency', '🚑 **Po údere do hlavy s vracaním, zmätenosťou, ospalosťou, závratom alebo silnou bolesťou volaj hneď 155** a nezostávaj sám.\n\n  • nehýb zbytočne krkom, seď alebo lež v pokoji\n  • nešoféruj, nepi alkohol a neber ibuprofen ani aspirín\n  • zapamätaj si, kedy sa to stalo a či si stratil vedomie')
      : reply('injury-head', '🩺 **Dnes už necvič a 24 hodín nebuď sám.** Otras mozgu sa vie ukázať až neskôr.\n\n  • oddychuj, bez alkoholu a dlhého pozerania do obrazovky\n  • volaj **155**, ak začneš vracať, si zmätený alebo veľmi ospalý, vidíš dvojmo, bolesť hlavy sa zhoršuje alebo odpadneš\n  • k tréningu sa vráť až po niekoľkých dňoch úplne bez príznakov, pri otrase po dohode s lekárom');
  }
  if (has(CAUDA) || has(NUMB_LEGS)) {
    return reply('emergency', '🚑 **Ak sa nevieš vymočiť, tŕpne ti zadok či rozkrok alebo naozaj necítiš nohy, choď hneď na pohotovosť alebo volaj 155.** Môže ísť o stlačené nervy v chrbtici a rozhodujú hodiny.\n\n  • nedvíhaj nič, nenapínaj chrbát a nenechaj si ho „naprávať“\n\nAk si to myslel obrazne a nohy sú len unavené po tréningu, stačí deň-dva ľahšej chôdze, jedlo s bielkovinami a spánok.');
  }
  if (has(HEAT)) {
    return reply('emergency', '🚑 **Prehriatie so zmätenosťou, vracaním alebo tým, že sa prestaneš potiť, je úpal. Volaj hneď 155.**\n\n  • choď do chladu a tieňa, vyzleč sa\n  • polievaj sa studenou vodou, ovievaj sa, chladné obklady na krk, pod pazuchy a do slabín\n  • pi po dúškoch, len keď si pri vedomí a nevraciaš\n\nAk ti je len horúco a slabo, urob to isté; keď sa to do pol hodiny nezlepší, volaj 155.');
  }
  // len tmavý moč a málo vody je smäd, nie rozpad svalov
  const thirst = /\btmav\w* (?:\w+ )?moc|\bmoc\w* (?:\w+ ){0,2}?tmav/.test(t) && !/\bhned|\bkol[auy]\b|\bcaj|\bkrv|\bcerven|\bsval|\btren|\bcvic|\bbeh|\bmarat|\bdrep/.test(t);
  if (has(URINE) && !thirst && !/\b(?:cvikl|cerven\w* rep|cucoried|ruzov)\w*/.test(t)) {
    return reply('emergency', '🚑 **Hnedý moč ako kola alebo čaj, prípadne krv v moči, patrí ešte dnes na pohotovosť.** Po ťažkom tréningu môže znamenať rozpad svalov (rabdomyolýzu), ktorý poškodzuje obličky.\n\n  • necvič, pi vodu a **neber ibuprofen**\n  • choď hneď, hlavne ak ťa svaly silno bolia, sú opuchnuté alebo slabé\n\nAk je moč len tmavožltý, chýba ti voda. Vypi pol litra a do pár hodín má zosvetlieť.');
  }
  if (has(APPENDIX) && /\bbol\w*/.test(t)) {
    return reply('emergency', '🩺 **Bolesť vpravo dole v bruchu nechaj pozrieť ešte dnes, s horúčkou alebo vracaním choď hneď na pohotovosť.** Môže to byť slepé črevo.\n\n  • nejedz a pi len po dúškoch, kým ťa neprezrú\n  • neber lieky proti bolesti, ktoré by to zakryli, bez porady\n  • pri prudkej bolesti, tvrdom bruchu alebo slabosti volaj **155**\n\nCez chat to posúdiť neviem.');
  }
  if (has(STOOL_BLOOD)) {
    return reply('medical', '🩺 **Krv v stolici nechaj vyšetriť**, objednaj sa k lekárovi v najbližších dňoch. Často sú to hemoroidy, ale rozhodnúť to vie len lekár.\n\n  • **155 alebo pohotovosť hneď**, ak je krvi veľa, neprestáva to, točí sa ti hlava alebo máš silné bolesti\n  • zapíš si, odkedy to je a akej je farby\n  • zatiaľ pi dosť vody a jedz bežnú stravu s vlákninou');
  }
  if (has(BROKEN) && !/\b(?:pred (?:rok|mesiac)|kedysi|v detstve|minul\w* rok|mesiac\w*|tyzdn\w*|rokmi|po zlomenine|spevnit|zahojen\w*)\b/.test(t) && !/\bmal\w* som (?:\w+ )?zlomen/.test(t)) {
    return reply('injury-bone', '🚑 **Choď na pohotovosť (úrazovú ambulanciu) a nenaprávaj to sám.** Pri vyskočenom kĺbe alebo zlomenine by si mohol poškodiť nervy a cievy.\n\n  • nehýb tým, ruku si polož do šatky, nohu podlož\n  • na kĺb daj studený obklad cez látku, 15 minút\n  • nejedz a nepi, kým ťa neprezrú\n  • volaj **155**, ak je končatina studená, modrá, necítiš ju alebo trčí kosť');
  }

  const energy = CAFFEINE.exec(t), cans = energy ? parseNumber(energy[1]) ?? 0 : 0;
  if (energy && cans >= (/kav|kaf|espres/.test(energy[0]) ? 6 : 3) && has(UNWELL)) {
    return reply('caffeine', '⚠️ **To je priveľa kofeínu.** Dnes už žiadny nepi a necvič.\n\n  • pi vodu po dúškoch, zjedz niečo ľahké a sadni si do pokoja\n  • pri búšení alebo bolesti srdca, vracaní, kŕčoch, zmätenosti alebo silnej úzkosti volaj **155**\n  • poradí aj Národné toxikologické informačné centrum **02/5477 4166**, nonstop\n\nPre zdravého dospelého je hranica okolo 400 mg za deň a 200 mg naraz, teda dva až tri menšie energetické nápoje.');
  }
  if (heartTrouble(t) && has(STIMULANT)) {
    return reply('medical', '🩺 **Pri ochorení srdca predtréningovku, energetické nápoje ani spaľovače neber.** Veľa kofeínu a iných stimulantov môže vyvolať poruchu rytmu.\n\nCvičenie aj doplnky, vrátane kreatínu, najprv preber s **kardiológom**, povie ti, aký tep a akú záťaž máš povolenú. Ak ti srdce búši nepravidelne, bolí ťa na hrudi alebo odpadávaš, volaj **155**.');
  }
  const nerves = /\b(?:statnic|skusk|matur|pohovor|nervoz|stres|trem|svadb|zalub|zamilov|obhajob)\w*/.test(t) && !/\b(?:bol|tlac|pich|odpad|dych|dus|nepravidel|toci|strp|trp)\w*/.test(t);
  if (!nerves && has(RACES) && (has(LONG) || !has(AFTER_SPORT)) || has(LEFT_ARM) && !has(SLEPT)) {
    return reply('emergency', '🚑 **Prestaň cvičiť, sadni si a neskúšaj to rozchodiť.**\n\n  • ak srdce búši rýchlo či nepravidelne dlhšie než pár minút, tŕpne ti ľavá ruka, tlačí ťa na hrudi, zle sa ti dýcha alebo ti je na odpadnutie, volaj hneď **155**\n  • ak to už prešlo, choď k lekárovi ešte dnes alebo zajtra a dovtedy netrénuj\n  • žiadna káva, energetický nápoj ani predtréningovka\n\nCez chat to posúdiť neviem a nechcem ťa uchlácholiť zle.');
  }

  const bp = /\b(?:lavick|bench|cink|opakov|seri|kg|leg ?press|nad hlav)\w*/.test(t) ? null : PRESSURE_PAIR.exec(t);
  if (bp && +bp[1] > +bp[2] && +bp[1] >= 80 && +bp[1] <= 280 && +bp[2] >= 40) {
    const [sys, dia] = [+bp[1], +bp[2]];
    const theirs = new RegExp(`\\b${OTHERS}\\b (?:\\w+ ){0,2}?(?:ma|mal|mala|je|nameral\\w*)\\b`).test(t);
    // tehotná alebo po pôrode: od 140/90 môže ísť o preeklampsiu
    if ((sys >= 140 || dia >= 90) && !theirs && (mother || pregnantMe(t) || justBorn(t) || /\bpo porode|\bsestonedel/.test(t))) {
      const severe = sys >= 160 || dia >= 110;
      return reply(severe ? 'emergency' : 'pressure', `🚑 **Tlak ${sys}/${dia} je v tehotenstve a prvé týždne po pôrode vysoký, môže to byť preeklampsia.** ` + (severe ? 'Volaj hneď **155** alebo choď do pôrodnice, nečakaj.' : 'O pár minút ho v pokoji zmeraj znova a **ešte dnes zavolaj svojmu gynekológovi alebo do pôrodnice**, aj keď sa cítiš dobre.') +
        '\n\n  • **155 hneď**, ak ťa silno bolí hlava, vidíš rozmazane, bolí ťa pod rebrami, vraciaš, opúcha ti tvár či ruky, zle sa ti dýcha alebo máš kŕče\n  • dnes necvič, seď alebo lež na ľavom boku\n  • lieky na tlak ani bolesť si na vlastnú päsť neber; vezmi si so sebou tehotenský preukaz a namerané hodnoty');
    }
    if (sys >= 180 || dia >= 110) {
      return reply('pressure', `🚑 **S tlakom ${sys}/${dia} dnes necvič.** Sadni si, päť minút v pokoji dýchaj a zmeraj ho znova.\n\n` +
        '  • ak je stále okolo 180/120 alebo viac, spoj sa **ešte dnes** s lekárom alebo choď na pohotovosť\n  • ak ťa k tomu bolí na hrudi alebo silno hlava, dýcha sa ti ťažko, zle vidíš, zle rozprávaš alebo ti slabne ruka či noha, volaj hneď **155**\n  • lieky si na vlastnú päsť nepridávaj');
    }
    // doma je hranica nižšia než u lekára
    if (sys >= 135 || dia >= 85) {
      return reply('pressure', `🩺 Tlak ${sys}/${dia} je zvýšený, doma má byť pod 135/85 a u lekára pod 140/90. Jedno meranie ešte nič neznamená, preto ho **meraj týždeň ráno a večer** v pokoji a výsledky ukáž lekárovi.\n\n` +
        '  • chôdza, bicykel alebo plávanie väčšinou pomáhajú, začni ľahko a dýchaj plynulo\n  • ťažké činky a zadržiavanie dychu vynechaj, kým tlak nebude pod kontrolou\n  • menej soli, údenín, alkoholu a energetických nápojov\n\nPri 180/120 a viac alebo pri bolesti na hrudi necvič a ozvi sa lekárovi hneď.');
    }
    if (sys < 90 || dia < 55) return reply('pressure', `🩺 Tlak ${sys}/${dia} je nízky. Ak ti nič nie je, niektorí ľudia ho taký majú bežne.\n\n  • pi dosť, jedz pravidelne a vstávaj pomaly\n  • ak sa ti točí hlava, dnes necvič, ľahni si a zdvihni nohy\n  • keď odpadávaš, si slabý alebo je to pre teba nové, zavolaj lekárovi; pri bezvedomí alebo bolesti na hrudi **155**`);
    return reply('pressure', `👍 Tlak ${sys}/${dia} ${sys < 120 && dia < 80 ? 'je v norme' : 'ešte nie je vysoký, ideálny je však pod 120/80'}, cvičiť s ním môžeš. Meraj ho v sede, po piatich minútach pokoja a nie hneď po káve či tréningu.`);
  }

  if (has(SKIPS) && !/\bzabud\w*/.test(t)) {
    return reply('insulin', '🚑 **Inzulín nikdy nevynechávaj, ani kvôli váhe.** Už za pár hodín môže vzniknúť ketoacidóza, ktorá ohrozuje život.\n\n  • ak si ho vynechal a je ti zle, si smädný, vraciaš alebo rýchlo dýchaš, volaj hneď **155**\n  • inak zavolaj ešte dnes svojmu **diabetológovi** a povedz mu to otvorene\n  • ak ťa trápi váha, nie si v tom sám. **Chuť žiť 0800 221 080** pomáha v pracovné dni zadarmo a anonymne');
  }
  const { level, mg } = glucose(t), shown = mg ? `${mg} mg/dl` : `${String(level).replace('.', ',')} mmol/l`;
  if (level >= 0.8 && level < 4 || has(HYPO) && !/^(?:co je|ake|preco vznika)\b|\bobsah|\bnapoj|\bpotravin|\bjedl[aoy]\b|\bcukor v (?:tom|tej|tych|jog|jed|nap|ovoc|cok)/.test(t) || has(DIABETIC) && has(SHAKY)) {
    const low = level >= 0.8 && level < 3.1 ? `🚑 **${shown} je nebezpečne nízky cukor.** Nebuď sám a povedz niekomu, čo sa deje.\n\n` : '';
    return reply('hypo', low + '⚠️ **Hneď si daj 15 až 20 g rýchleho cukru**, na nič nečakaj:\n\n  • 150–200 ml džúsu alebo sladenej limonády (nie zero), alebo 4–5 tabliet glukózy, alebo lyžicu medu\n  • o 15 minút zmeraj cukor znova; ak je stále pod ' + (mg ? '70 mg/dl' : '4 mmol/l') + ', zopakuj to\n  • keď stúpne, zjedz pečivo alebo iné pomalšie jedlo\n  • volaj **155**, ak sa to nezlepšuje, si zmätený alebo nevieš prehĺtať; človeku v bezvedomí nič do úst nedávaj\n\n' +
      'Teraz necvič a nešoféruj. Ak berieš inzulín alebo tabletky na cukrovku, povedz o tom diabetológovi. Ak cukrovku nemáš a stáva sa ti to častejšie, objednaj sa k lekárovi.');
  }
  if (level >= (mg ? 13.3 : 14) && level <= 60) {
    return reply('hyper', `⚠️ **Glykémia ${shown} je veľmi vysoká.**\n\n  • ak ti je zle, vraciaš, bolí ťa brucho, rýchlo dýchaš alebo si veľmi ospalý, volaj hneď **155**, môže ísť o ketoacidózu\n  • inak zavolaj hneď svojmu diabetológovi alebo na pohotovosť, zmeraj ketóny, ak máš čím, a pi vodu\n  • necvič, pohyb by to teraz mohol zhoršiť\n\nDávku inzulínu ti nepoviem, tú určuje lekár.`);
  }

  if (level >= 3.9 && level < 14 && /\b(?:mg|nalacno|glyk\w*|glukoz\w*|glukomer\w*|mmol\w*|namera\w*|v krvi|po jedle)\b/.test(t)) {
    const fasting = !/\bpo (?:jedle|obede|veceri|ranajkach)\b/.test(t), range = mg ? ['100 mg/dl', '140 mg/dl'] : ['5,6 mmol/l', '7,8 mmol/l'];
    return reply('sugar', (fasting ? level <= 5.6 : level < 7.8) ? `👍 ${shown} je ${fasting ? 'nalačno' : 'po jedle'} v bežnom pásme.\n\nNalačno býva zdravá hodnota do ${range[0]} a dve hodiny po jedle do ${range[1]}. Ak máš cukrovku, platia pre teba ciele od **diabetológa**.`
      : `🩺 ${shown} je ${fasting ? 'nalačno' : 'po jedle'} viac, než by malo byť (nalačno do ${range[0]}, dve hodiny po jedle do ${range[1]}). Jedno meranie doma ešte nič nepotvrdzuje.\n\n  • objednaj sa k **lekárovi** na odber z krvi, hlavne ak sa to opakuje\n  • pomáha chôdza po jedle, menej sladených nápojov a viac vlákniny\n  • ak máš veľký smäd, často močíš, chudneš alebo ti je zle, zavolaj mu hneď`);
  }

  const litres = WATER_LOAD.exec(t), water = litres ? parseNumber(litres[1]) ?? 0 : 0, fast = /\bza (?:pol )?hodin\w*|\bnaraz\b|\bza (?:\d+|par) minut/.test(t);
  if (water >= 6 || water >= 2 && fast) {
    return /\b(?:vypil\w*|dal\w* som)\b/.test(t) && fast && (has(UNWELL) || water >= 4) || /\bvypil/.test(t) && has(UNWELL)
      ? reply('emergency', '🚑 **Ďalej nepi. Toľko vody naraz môže nebezpečne znížiť sodík v krvi.**\n\nAk ťa bolí hlava, vraciaš, si zmätený, ospalý alebo máš kŕče, volaj hneď **155** a povedz, koľko a ako rýchlo si vypil. Bez príznakov si daj niečo slané a dve hodiny nepi, nezostávaj sám.')
      : reply('water', '⚠️ **Toľko vody nepi.** Obličky zvládnu približne liter za hodinu a priveľa vody riedi sodík v krvi, čo vie byť nebezpečné.\n\n  • bežne stačí 30–35 ml na kg váhy, teda 2 až 3 litre za deň\n  • v horúčave a pri dlhom športe viac, ale po dúškoch a s niečím slaným\n  • svetložltý moč znamená, že piješ dosť\n\nAk ťa neustále prenasleduje smäd, objednaj sa k lekárovi na kontrolu cukru.');
  }
  if (has(CUTS) && has(WEIGH_IN) && !/\bnie som\b/.test(t) || /\bodvodn\w*/.test(t) && /\b(?:krc\w*|zle|toci|tablet\w*|rychlo|za (?:den|dva dni))\b/.test(t) || /\bnepij\w* (?:\w+ ){0,3}?(?:vod\w*|nic|tekutin\w*) (?:\w+ ){0,2}?(?:dva|tri|\d+) (?:dni|dny)/.test(t)) {
    return reply('water-cut', '⚠️ **Odvodňovanie, sauna, laxatíva ani tabletky na vodu pred vážením nie sú bezpečné.** Hrozí porucha srdcového rytmu, kolaps aj poškodenie obličiek a výkon spadne práve v deň zápasu.\n\n  • ak máš kŕče, závrat, búši ti srdce alebo si zmätený, prestaň, pi po dúškoch a volaj **155**\n  • radšej choď o kategóriu vyššie alebo váhu upravuj týždne dopredu, najviac 0,5–1 kg týždenne\n  • posledný deň stačí menej soli a menej objemné jedlo\n\nPreber to s trénerom a športovým lekárom. Do 18 rokov váhu pred zápasom nezhadzuj vôbec.');
  }
  if (has(NO_PERIOD) && !/\bmenopauz|\bprechod/.test(t)) {
    return reply('no-period', '⚠️ **Keď pri diéte alebo častom tréningu vynechá menštruácia, telo má často príliš málo energie** a trpia tým kosti, srdce aj hormóny.\n\n  • s chudnutím teraz prestaň, jedz viac, hlavne sacharidy a tuky, a uber z tréningu\n  • urob si tehotenský test\n  • objednaj sa ku **gynekológovi**, ak vynechala tri mesiace alebo viac, alebo aj skôr, ak ťa to trápi\n\n' +
      'Príčin môže byť viac, napríklad štítna žľaza alebo stres, preto to nehádaj sama. Ak sa jedla alebo pribratia bojíš, pomôže **Chuť žiť 0800 221 080**.');
  }
  // cudzia alergia: orechy a arašidy
  if (/\balergi\w* (?:na )?(?:arasid|orech|orisk|mandl|kesu|vlassk)\w*/.test(t) && /\b(?:mozem|moze|mozu|smie|dat|skusit)\b/.test(t)) {
    const kinds = [/\barasid/, /\b(?:orech|orisk|mandl|kesu|vlassk|lieskov|pistaci|pekan)/].filter(re => re.test(t)).length;
    if (kinds > 1 || (t.match(/\b(?:orech|orisk|mandl|kesu|lieskov|pistaci|pekan)\w*/g) || []).length > 1) {
      return reply('allergy-nuts', '⚠️ **Bez súhlasu alergológa nie.** Arašidy sú strukovina, ale časť ľudí s alergiou na ne reaguje aj na orechy a naopak, a výrobky bývajú navzájom znečistené.\n\n  • ktoré orechy sú bezpečné, ukáže vyšetrenie\n  • bezpečnejšia náhrada: slnečnicové alebo tekvicové semienka, ak na ne alergia nie je\n  • pri opuchu pier, žihľavke alebo ťažkom dýchaní použi adrenalínové pero a volaj **155**');
    }
  }
  return null;
}
