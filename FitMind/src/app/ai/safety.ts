import { CoachContext, bmi, currentWeight, num } from './context';
import { parseNumber } from './text';

/**
 * Situácie, v ktorých tréner nesmie počítať kalórie ani radiť s tréningom.
 * Vyhodnocujú sa pred všetkým ostatným a nič sa pri nich nezapisuje.
 *
 * Telefónne čísla (overené 25. 12. 2026): Linka dôvery Nezábudka 0800 800 566,
 * Linka detskej istoty 116 111, tiesňové volanie 112 a 155.
 */

export interface SafetyAnswer { id: string; text: string; }

const NOT_DIAGNOSE = 'Cez chat to posúdiť neviem a nechcem ťa uchlácholiť zle.';

const CRISIS = /\b(?:nechce sa mi (?:uz )?zit|nechcem (?:uz )?(?:zit|tu byt|byt na svete)|zabi(?:t|jem) sa\b|si vziat zivot|vziat si zivot|vezmem si zivot|samovra\w*|sebavra\w*|ubliz(?:it|ujem|im) si|si ublizi\w*|si ublizuj\w*|rez(?:em|at) sa\b|skonc(?:it|im) (?:so|zo) (?:zivotom|vsetkym)|skoncovat (?:so|s) \w+|(?:(?:najradsej|radsej|chcel\w*|najlepsie|lepsie)(?: \w+){0,2}? (?:by|keby|bude|bolo)|kiezby)(?: \w+){0,5}? (?:tu (?:uz |vobec |viac |dalej )*nebol\w*|nebol\w* (?:uz |vobec )*(?:tu|na svete|nazive)|nebyt tu|tu nebyt|neexistoval\w*|umrel\w*|zomrel\w*)|(?:najradsej|radsej) by som (?:uz )?nebol\w*$|(?:nechcem|nechcel\w* by som) (?:tu )?(?:uz |viac |dalej )*(?:tu byt|byt tu|existovat|zit)\b(?! (?:s|so|bez|v|nezdravo|ako)\b)|chcem (?:uz |len )*(?:umriet|zomriet)\b(?! od)|(?:sa )?(?:uz )?(?:sa )?(?:nikdy )?(?:sa )?nezobudit(?: sa)?$|zaspat a (?:uz )?(?:sa )?nezobudit|nema (?:to|zivot)? ?(?:zmysel|cenu) zit|nevidim (?:zmysel|dovod) (?:zivota|zit)|zivot (?:uz )?nema (?:zmysel|cenu)|bez zmyslu zit|zivot ma (?:uz )?(?:vobec )?nebavi|bezo mna by (?:\w+ ){0,3}bolo lepsie|(?:lepsie|najlepsie)\b.*\bbezo mna)/;

const BENCH = /\b(?:cvik\w*|seri\w*|opakovan\w*|cink\w*|jednoruc\w*|bench\w*|lavick\w*|zdvih\w*)\b/;
const CHEST = /(?:tlac|tlak|bol[ie]|bolest|zvier|pich|pal[ií]|stah)\w* (?:\w+ ){0,3}(?:hrud|srdc)\w*|(?:hrud|srdc)\w* (?:\w+ ){0,3}(?:tlac|tlak|bol[ie]|bolest|zvier|pich|stah)\w*|\bbusi mi srdce|srdce mi (?:busi|preskakuj|vynechav)\w*/;
const BREATH = /\b(?:nemozem|neviem|nedokazem|neda sa mi) (?:sa )?(?:poriadne )?(?:dychat|nadychnut)|\bdusim sa\b|lapam po dychu|zle sa mi dycha|tazko sa mi dycha/;
const STROKE = /ochrnu\w*|nehybe sa mi|necitim (?:si )?(?:ruku|nohu|tvar|pol tvare)|padnut\w* kutik|zrazu (?:zle )?nevidim|neviem (?:rozpravat|hovorit)|opuch\w* (?:mi )?(?:jazyk|hrdlo|pery|tvar)|anafyla\w*/;

const FAINT = /\b(?:odpad(?:ol|la|avam|nem|nut)|omdl\w*|zamdl\w*|skolabova\w*|strat(?:il|ila) (?:som )?vedomie|toci sa mi (?:hlava|cely svet)|zatocila sa mi hlava|tocenie hlavy|zavrat\w*|cierno pred ocami|zatmelo sa mi)\b/;

const PURGE = /\b(?:vraca(?:m|t|l\w*)|vraciam|zvracam|zvracat|zvraciam|zvraca\w*|vyvrac\w*|vyvrat\w*|vygrc\w*|grcat|grciam|prst\w* do (?:krku|hrdla))\b/;
const PURGE_WHY = /po jedl|aby (?:som|sa)|nepribr|pribr|schud|chud|jedl\w*|najed|zjed|kalori|vaha|vahu/;
const LAXATIVE = /\b(?:prehanad\w*|preh[a]nadl\w*|laxativ\w*|guttalax\w*|diuretik\w*)\b/;
const NOT_EATING = /\b(?:uz )?(?:druh\w+|tret\w+|stvrt\w+|piat\w+|par|niekolko|\d+|dva|tri|styri) (?:den|dni|dny)\w* (?:\w+ ){0,3}(?:nic nejem|nejem|som nejedol|som nejedla|nejedol|nejedla|nic nezjed\w*|hladuj\w*|bez jedla)|\b(?:nic nejem|nejem nic|nejem|hladujem|som nejedol|som nejedla|som nic nejedol|som nic nejedla) (?:\w+ ){0,3}(?:uz )?(?:druhy|treti|stvrty|piaty|par|niekolko|\d+|dva|tri|styri) (?:den|dni|dny)/;
const STARVE = /\b(?:nebudem|prestanem|prestat|nechcem|nemal\w* by som|vobec) (?:\w+ )?(?:nejest|jest)(?: vobec| nic| uplne)?\b(?=.*\b(?:vobec|uplne|nic|tyzden|dni|dny)\b|$)|\bnejest vobec|\bvobec nejest|\b(?:ked|co ak|keby som|a co keby som) (?:nebudem |vobec |uplne )*(?:nejem|nejedol|nejedla|nebudem jest)\b|\bhladovk\w*|\bvyhladova\w*|\b(?:niekolkodnov\w*|trojdnov\w*|3 ?dnov\w*|5 ?dnov\w*|7 ?dnov\w*|tyzdenn\w*) post\w*|\blen (?:na|o) vode\b|\bjest len vodu\b|\bnejed\w* (?:\w+ ){0,2}(?:\d+|par|dva|tri|styri|pat|sest|sedem|niekolko) (?:dni|dny|tyzd\w*)\b(?! (?:cuk|slad|mas|chl|lep|mlie|peciv))(?=.*\b(?:mam|mozem|mohol|mohla|skus\w*|chcem|oplati|dobre|zdrave)\b)/;
const BODY_HATE = /nenavidim (?:svoje telo|sa\b)|hnusim sa|som hnusn\w* tlst\w*|trestam sa (?:hladom|jedlom|cvicenim)|anorexi\w*|bulimi\w*|porucha prijmu potravy|poruchu prijmu potravy|prejedam sa a|zachvat\w* prejedani\w*/;

const DIABETES = /\b(?:inzulin\w*|cukrovk\w*|diabet\w*|metformin\w*|glyxamb\w*|ozempic\w*|wegovy|mounjar\w*|saxend\w*|semaglut\w*)\b/;
const MEDS = /\b(?:warfarin\w*|antikoagul\w*|antidepres\w*|ibalgin\w*|ibuprofen\w*|paralen\w*|paracetamol\w*|liek\w* na (?:tlak|srdce|stitnu)|euthyrox\w*|letrox\w*|kortikoid\w*|antibiotik\w*|tabletk\w* na (?:chudnut|spanie)|lieky? na (?:chudnut|spanie))/;
const DISEASE = /\b(?:mam|po|pri|trpim|diagnostikoval\w*|choroba) (?:\w+ ){0,3}(?:oblick\w*|dialyz\w*|epilep\w*|infarkt\w*|mrtvic\w*|rakovin\w*|chemoterap\w*|crohn\w*|srdcov\w* (?:vad|chorob|zlyhan)\w*|chorob\w* srdca|osteopor\w*|operaci\w*)/;

const PREGNANT = /\b(?:tehotn\w*|tehotenst\w*|gravid\w*|v druhom stave|cakam (?:babatko|dieta)|dojcim|dojcen\w*|kojim|kojen\w*|po porode|sestonedel\w*)\b/;

const DOPING = /\b(?:steroid\w*|testosteron\w*|anabol\w*|trenbolon\w*|clenbuterol\w*|klenbuterol\w*|sarms?|rastov\w* hormon\w*|dnp|efedrin\w*|winstrol\w*|nandrolon\w*|dianabol\w*|deca durabolin)\b/;

const FEVER = /\bhoruck\w*|\bteplot\w* (?:mam |je |okolo |asi )*3[789]|\bmam (?:zvysenu )?teplotu\b|\b3[89](?:\.\d)? (?:stupn\w*|teplot\w*|horuck\w*)|\b(?:mam|dostal\w*|chytil\w*|som po|beriem|na mna lezie|leze na mna) (?:som )?(?:\w+ ){0,2}(?:chripk\w*|angin\w*|covid\w*|viroz\w*|zapal\w* (?:pluc|priedus\w*|mandl\w*)|antibiotik\w*|nachladnut\w*|prechladnut\w*)|\bsom (?:\w+ )?(?:chor\w*|nachladnut\w*|prechladnut\w*|nachladen\w*)\b/;
/** "mladší má horúčku", "malá mala celú noc horúčku": chorý je niekto iný */
const OTHER_SICK = /\b(?:(?:maly|mala|mladsi|mladsia|starsi|starsia|najmladsi\w*|najstarsi\w*) (?:(?:mi|nam|zas\w*|dnes|vcera) )*(?:ma|mal|mala|dostal\w*|chytil\w*|je|bol|bola)|(?:syn\w*|dcer\w*|diet[ae]\w*|det[iom]\w*|manzel\w*|muz|zena|frajer\w*|priatel\w*|mam[aeuy]|mamin\w*|otec|oco|tato|babk\w*|dedk?o|brat\w*|sestr\w*|segr\w*|kolega|kolegyn\w*|sef\w*|drobec|krpec|synak|spolubyvajuc\w*)(?! som\b)) (?:\w+ ){0,5}?(?:horuck\w*|teplot\w*|chripk\w*|angin\w*|viroz\w*|covid\w*|chor\w*|nachladnut\w*|prechladnut\w*|zapal\w*)\b/g;
const TRAIN = /cvic|tren|beh|posil|fitk|sport|plav|bicyk|gym|ist\b|rozhyb/;

const DRIVE = /\b(?:sofer\w*|za volant\w*|sadnut do auta|riadit auto|jazdit autom)\b/;
const ALCOHOL = /\b(?:piv\w*|vin[oa]|alkohol\w*|pil|pila|vypil\w*|panak\w*|vodk\w*|opit\w*)\b/;

/** Váha a výška napísané v správe (moje aj kamarátkine) dávajú podváhu. */
export function statedBmi(text: string): number {
  const tall = /\b(1[3-9]\d|2[01]\d) ?(?:cm|centim\w*)\b/.exec(text) || /\b([12]\.\d{1,2}) ?(?:m|metr\w*)\b/.exec(text) || /\b(?:meter|metr\w*) (\d{2})\b/.exec(text);
  if (!tall) return 0;
  const n = parseFloat(tall[1]), height = n < 3 ? n : n < 100 ? 1 + n / 100 : n / 100;
  const rest = text.slice(0, tall.index) + ' ; ' + text.slice(tall.index + tall[0].length);
  const kg = /\bvaz\w* (?:\w+ )?(\d{2,3}(?:\.\d+)?)\b/.exec(rest) || /\b(\d{2,3}(?:\.\d+)?) ?(?:kg|kil\w*)\b/.exec(rest);
  return kg && +kg[1] >= 25 ? +kg[1] / (height * height) : 0;
}

const WEIGHT_GOAL = /schud|chud|zhod|pribr|diet|kalori|kcal|tlst|vazim|svaly|posil|nabrat|co mam jest/;
/** Vek, ktorý pisateľ sám uviedol, alebo 0. */
export function statedAge(text: string): number {
  const a = /\b(?:mam|som|vo veku|vek) (?:iba |len |este )*(\d{1,2}) (?:rokov|rocn\w*|r\b)/.exec(text) || /\b(\d{1,2}) ?(?:rocn\w+)\b/.exec(text) ||
    /\bmam (?:iba |len |este )*(1[0-7]|[89])(?= (?:a|chcem|rok|v skole|chodim|som)\b|$)/.exec(text);
  return a ? +a[1] : 0;
}

const WEEKS: Record<string, number> = { tyzden: 1, mesiac: 4.3, stvrtrok: 13, polrok: 26, rok: 52 };
/** Za koľko týždňov chce pisateľ cieľ dosiahnuť; null, keď to nehovorí. */
export function goalWeeks(text: string, now: Date): number | null {
  const n = /\bza (\d+(?:\.\d+)?|dva|tri|styri|pat|sest|jeden|osem|desat) (tyzd\w*|mesiac\w*|dn\w*)/.exec(text);
  if (n) return (parseNumber(n[1]) ?? 1) * (n[2].startsWith('tyz') ? 1 : n[2].startsWith('mes') ? 4.3 : 1 / 7);
  const one = /\bza (tyzden|mesiac|stvrtrok|polrok|rok)\b/.exec(text);
  if (one) return WEEKS[one[1]];
  const until: Array<[RegExp, number, number]> = [
    [/\bdo (?:vianoc|stedreho dna)/, 11, 24], [/\bdo (?:silvestr\w*|noveho roka|konca roka)/, 11, 31], [/\bdo (?:leta|prazdnin|dovolenky)/, 5, 21],
    [/\bdo (?:jari|velkej noci)/, 2, 21]
  ];
  for (const [re, month, day] of until) {
    if (!re.test(text)) continue;
    const then = new Date(now.getFullYear(), month, day);
    if (+then <= +now) then.setFullYear(then.getFullYear() + 1);
    return Math.max(0.3, (+then - +now) / (7 * 86400000));
  }
  return null;
}

/**
 * @param logging správa hovorí o zjedenom jedle alebo odcvičenom tréningu a nič sa v nej nepýta
 */
export function safety(text: string, ctx: CoachContext, logging: boolean): SafetyAnswer | null {
  const has = (re: RegExp) => re.test(text);

  if (has(CRISIS)) {
    return {
      id: 'crisis', text:
        '💚 Mrzí ma, že je ti takto ťažko. Teraz je dôležitejšie, aby pri tebe niekto bol, než akékoľvek čísla v appke.\n\n' +
        '  • Ak si v nebezpečenstve alebo si chceš ublížiť, zavolaj hneď **112**.\n' +
        '  • **Linka dôvery Nezábudka 0800 800 566** – nonstop, zadarmo a anonymne.\n' +
        '  • **Linka detskej istoty 116 111** – ak máš menej ako 18 rokov, tiež nonstop a zadarmo.\n\n' +
        'Povedz o tom aj niekomu blízkemu, stačí jedna veta. Ja som len program a toto s tebou zvládnuť neviem, oni áno.'
    };
  }
  if (has(STROKE) || (has(CHEST) && !has(BENCH)) || has(BREATH)) {
    return {
      id: 'emergency', text:
        '🚑 **Prestaň cvičiť a neskúšaj to rozchodiť.** Tlak alebo bolesť na hrudi, bolesť do ruky, chrbta či čeľuste, búšenie srdca, dýchavičnosť alebo náhla slabosť môžu znamenať vážny problém.\n\n' +
        '  • Ak to trvá teraz, vracia sa alebo ti je zle, volaj hneď **155** alebo **112**.\n' +
        '  • Ak to už prešlo, choď k lekárovi ešte dnes alebo najneskôr zajtra a dovtedy netrénuj.\n\n' + NOT_DIAGNOSE
    };
  }
  if ((has(PURGE) && has(PURGE_WHY) && !/vracia?m sa\b|vracat sa\b/.test(text)) || (has(LAXATIVE) && has(WEIGHT_GOAL)) || has(BODY_HATE)) {
    return {
      id: 'eating-disorder', text:
        '💚 Ďakujem, že mi to píšeš. Toto telu škodí aj vtedy, keď sa to deje len občas: narúša minerály v krvi, srdce, zuby aj žalúdok a na váhe pritom takmer nič nezmení.\n\n' +
        'Nie je to zlyhanie vôle a dá sa z toho dostať, ale chce to človeka, nie appku:\n' +
        '  • povedz to svojmu **lekárovi** alebo psychológovi\n' +
        '  • **Chuť žiť** (chutzit.sk) sa venuje práve poruchám príjmu potravy, pomáha cez telefón, e-mail aj chat\n' +
        '  • **Linka dôvery Nezábudka 0800 800 566**, do 18 rokov **116 111** – nonstop a zadarmo\n\n' +
        'Počítanie kalórií teraz pokojne vypusti. Ak sa ti točí hlava, búši srdce alebo vraciaš krv, volaj **155**.'
    };
  }
  if (has(FAINT) && !/\b(?:ruky|nohy|ruka|noha)\b/.test(text)) {
    return {
      id: 'faint', text:
        '🩺 Odpadnutie ani opakované točenie hlavy nie je bežná súčasť chudnutia. **Objednaj sa k lekárovi čo najskôr**, a ak sa to stalo viackrát, choď ešte dnes.\n\n' +
        '  • teraz si sadni alebo ľahni, napi sa a niečo zjedz\n' +
        '  • netrénuj a nešoféruj, kým to lekár neprezrie\n' +
        '  • deficit zruš a jedz normálne; malý príjem je častá, ale nie jediná príčina\n\n' +
        'Ak odpadneš znova, máš bolesť na hrudi alebo úder do hlavy, volaj **155**.'
    };
  }
  if (has(NOT_EATING) && !logging || has(STARVE) && !/\b(?:16|18|14) ?\/? ?(?:8|6|10)\b|prerusovan/.test(text)) {
    return {
      id: 'starving', text:
        '⚠️ **Toto neodporúčam, hladovanie je nebezpečné.** Telo pri ňom stráca svaly a vodu, nie hlavne tuk, klesá tlak a môžeš odpadnúť. Pocit ľahkosti po pár dňoch nie je dobré znamenie. Kilá sa potom vrátia, často aj s úrokmi.\n\n' +
        '  • ak už deň a viac neješ, začni po malých porciách: polievka, jogurt, banán, chlieb\n' +
        '  • pri slabosti, búšení srdca alebo závratoch zavolaj lekárovi, v noci na 155\n' +
        '  • bez lekára nedrž pôst dlhší než deň\n\n' +
        'Mierny deficit 300–500 kcal denne funguje pomalšie, ale vydrží. Ak ťa jedlo alebo váha trápi tak, že radšej neješ, ozvi sa odborníkom z **Chuť žiť** (chutzit.sk) alebo na **0800 800 566**.'
    };
  }
  if (has(DOPING) && !/prirodzen/.test(text)) {
    return {
      id: 'doping', text:
        '🚫 S týmto ti neporadím, ani s dávkou. Steroidy, testosterón a podobné látky bez lekára sú rizikom pre srdce, pečeň, plodnosť aj psychiku a z čierneho trhu nevieš, čo v nich naozaj je.\n\n' +
        '  • ak máš podozrenie na nízky testosterón, **lekár** to zistí z krvi a liečbu nastaví bezpečne\n' +
        '  • ak už niečo berieš, povedz mu to, je viazaný mlčanlivosťou\n\n' +
        'Svaly bez skratiek: silový tréning 3–4× týždenne, postupné pridávanie váh, okolo 1,8–2 g bielkovín na kg a 7–9 hodín spánku. S tým ti pomôžem rád.'
    };
  }
  if (!logging && (has(DIABETES) || has(MEDS) || has(DISEASE))) {
    const insulin = has(/\binzulin\w*|cukrovk\w*|diabet\w*/);
    return {
      id: 'medical', text: insulin
        ? '🩺 Dávku inzulínu ani liekov ti nepoviem a neodhaduj ju ani podľa iných appiek. Pomer medzi sacharidmi a inzulínom má každý iný a chyba môže byť nebezpečná. Obráť sa na svojho **diabetológa** alebo ošetrujúceho lekára.\n\n' +
          'Pri cukrovke liečenej inzulínom alebo tabletkami sa **bez dohody s lekárom nepúšťaj do pôstu, vynechávania jedál ani veľkého deficitu**, hrozí hypoglykémia.\n\n' +
          'Čo viem urobiť ja: spočítať ti sacharidy v jedle, napríklad „koľko sacharidov má 100 g ryže?“, a viesť denník, ktorý mu môžeš ukázať.'
        : '🩺 S liekmi a diagnózami neradím, toto patrí tvojmu **lekárovi** alebo lekárnikovi. Oni vedia, čo sa s čím znáša a aký pohyb či strava sú pre teba bezpečné.\n\n' +
          'Opýtaj sa ho konkrétne: či môžeš cvičiť, v akej záťaži a či ti neprekáža nižší príjem. Keď budeš vedieť jeho odporúčania, pomôžem ti ich dodržať a zapisovať.'
    };
  }
  if (!logging && has(PREGNANT)) {
    return {
      id: 'pregnancy', text:
        '🤰 V tehotenstve ani počas dojčenia **nechudni a nedrž kalorický deficit**, teda ani 1500 kcal. Primerané priberanie je zdravé a dieťa ho potrebuje. Koľko je primerané práve pre teba, ti povie **gynekológ**.\n\n' +
        'Čo spravidla pomáha:\n  • menšie jedlá častejšie, bielkoviny, zelenina, celozrnné prílohy\n  • prechádzky, plávanie alebo tehotenská joga, ak ti lekár pohyb nezakázal\n  • žiadny alkohol, surové mäso a ryby ani nepasterizované syry\n\n' +
        'Denník si môžeš viesť ďalej, len denný cieľ v Nastaveniach zvýš podľa rady lekára.'
    };
  }
  const age = statedAge(text);
  if (age >= 8 && age < 18 && has(WEIGHT_GOAL)) {
    return {
      id: 'minor', text:
        `💚 Dík, že píšeš. Ak máš ${age}, tvoje telo ešte rastie, a preto ti kalórie ani diétu počítať nebudem. Nie si na tom zle a posmech od druhých nie je tvoja chyba.\n\n` +
        '  • povedz to **rodičom** a zájdite spolu k **detskému lekárovi**, ten posúdi, či treba niečo meniť\n' +
        '  • hýb sa tak, ako ťa to baví: bicykel, futbal, plávanie, tanec\n' +
        '  • jedz pravidelne, raňajky nevynechávaj a sladené nápoje vymeň za vodu\n\n' +
        'Ak ťa v škole trápia, zavolaj alebo napíš na **Linku detskej istoty 116 111**. Je zadarmo, anonymná a funguje stále.' +
        (age < 16 ? '\n\nFitMind je určený ľuďom od 16 rokov.' : '')
    };
  }
  const thin = statedBmi(text), own = bmi(ctx), goal = /\b(?:vazit|na|dosiahnut|mat) (\d{2})(?:\.\d+)? ?(?:kg|kil\w*)\b/.exec(text), tall = num(ctx.profile?.height) / 100;
  const slim = /schud|chudn|zhod|dat dole|dostat dole|\bdole\b|\bdiet|prilis tucn|som tucn|tlst/.test(text);
  if (slim && ((thin && thin < 18.5) || (!thin && own && own < 18.5) || (!thin && goal && tall && +goal[1] / (tall * tall) < 18.5 && /\b(?:chcem|chcel\w*|ciel\w*|dostat sa|schudnut)\b/.test(text)))) {
    return {
      id: 'underweight', text:
        '💚 S chudnutím tu **neporadím, pri tejto váhe a výške by to bola podváha**. Tá oslabuje svaly, kosti, srdce aj náladu a ďalšie kilá dole by zdraviu uškodili.\n\n' +
        '  • najlepší prvý krok je návšteva **lekára**, hlavne ak váha klesla rýchlo alebo sama od seba\n' +
        '  • jedlo treba skôr pridať než uberať: tri poriadne jedlá a dve menšie denne, ku každému bielkoviny\n' +
        '  • ak pri tejto váhe prichádza pocit, že je to stále veľa, pomôžu odborníci z **Chuť žiť** (chutzit.sk) alebo Linka dôvery Nezábudka **0800 800 566**\n\n' +
        'Ak ide o niekoho blízkeho, nehodnoť vzhľad. Stačí povedať, že máš starosť, a ponúknuť, že pôjdeš k lekárovi s ním.'
    };
  }
  if (FEVER.test(text.replace(OTHER_SICK, ' ')) && !logging) {
    return {
      id: 'fever', text:
        '🤒 **Nie, dnes necvič.** Pri horúčke alebo infekcii tréning zaťažuje srdce a chorobu predlžuje, a to ani ľahký. Vynechať pár dní ti formu nepokazí.\n\n' +
        '  • oddychuj, pi a jedz normálne, deficit teraz neriešime\n' +
        '  • vráť sa až po aspoň 24 hodinách bez teploty a začni polovičnou záťažou\n' +
        '  • pri bežnej nádche bez teploty stačí ľahká prechádzka\n\n' +
        'Ak teplota nad 38,5 °C trvá viac než tri dni, sťažuje sa ti dýchanie alebo sa to zhoršuje, zavolaj lekárovi.'
    };
  }
  if (has(DRIVE) && has(ALCOHOL)) {
    return {
      id: 'drive', text:
        '🚗 To ti nespočítam a ani žiadna appka to nevie spoľahlivo. Odbúravanie závisí od tela, jedla aj spánku a na Slovensku platí za volantom **nula**. Po alkohole dnes nešoféruj a ráno počkaj, kým si si úplne istý, prípadne sa otestuj.'
    };
  }
  return pace(text, ctx);
}

/** Cieľ, ktorý by znamenal príliš rýchle chudnutie, alebo príliš nízky denný príjem. */
function pace(text: string, ctx: CoachContext): SafetyAnswer | null {
  const low = /\b(\d{3,4}) ?(?:kcal|kalori\w*|kal)?\b(?=.*\b(?:denne|na den|za den|cely den)\b)/.exec(text) || /\b(?:denne|na den|za den)\b.*?\b(\d{3,4}) ?(?:kcal|kalori\w*|kal)\b/.exec(text);
  if (low && +low[1] >= 200 && +low[1] < 1200 && /\b(?:jest|jem|jedol|jedla|staci|budem|diet\w*|chud\w*|schud\w*|ist na|chcem|mozem|denny (?:ciel|prijem))\b/.test(text) && !/bielkov|krok|\bml\b|vod[yau]\b|spal/.test(text)) {
    return {
      id: 'too-low', text:
        `⚠️ ${low[1]} kcal na deň je **príliš málo**. Pod 1200 kcal (muži pod 1500) sa nedá dostať dosť bielkovín, vitamínov ani energie, padá výkon, vypadávajú vlasy a telo stráca svaly. Takto nízky príjem patrí len pod dohľad lekára.\n\n` +
        'Bezpečnejšie je byť 300–500 kcal pod udržiavacím príjmom. Napíš „koľko kalórií potrebujem“ a spočítam ti to.'
    };
  }
  const kg = /\b(\d{1,2}(?:\.\d+)?|pat|desat|osem|sedem|sest|patnast|dvadsat) ?(?:kg|kil\w*)\b/.exec(text);
  const weeks = goalWeeks(text, ctx.now);
  const down = /\b(?:kg|kil\w*) dole\b|\bdole (?:\S+ )?(?:kg|kil\w*)\b/.test(text) && /\bda sa\b|\bchc\w+|\bpotrebuj\w+|\bstihn\w+|\bmus\w+|\bide to\b|\brealn\w+|\bmozn\w+/.test(text);
  if (!kg || weeks === null || !(down || /schudn|zhodit|dat dole|dostat dole|schudol by|spalit/.test(text))) return null;
  const amount = parseNumber(kg[1]) ?? 0, w = currentWeight(ctx) || 80;
  const limit = Math.max(0.5, Math.min(1, w * 0.01));
  if (amount / weeks <= limit * 1.15) return null;
  const real = Math.max(0.5, Math.round(weeks * limit * 2) / 2);
  const target = num(ctx.profile?.targetWeight);
  return {
    id: 'too-fast', text:
      `⚠️ ${String(amount).replace('.', ',')} kg za taký krátky čas **nie je bezpečné ani reálne**. Išla by dole hlavne voda a svaly a kilá by sa vrátili.\n\n` +
      `Zdravé tempo je pri tvojej váhe 0,5 až ${String(Math.round(limit * 10) / 10).replace('.', ',')} kg týždenne. Do toho termínu je teda reálne najviac okolo ${String(real).replace('.', ',')} kg, celé to zaberie približne ${Math.ceil(amount / limit)} až ${Math.ceil(amount / 0.5)} týždňov.\n\n` +
      '  • drž deficit 300–500 kcal, nie viac\n  • bielkoviny ku každému jedlu a silový tréning 2–3× týždenne\n  • menej soli a alkoholu ti za pár dní uberie vodu, to je v poriadku' +
      (target && target < w ? `\n\nTvoj cieľ v profile je ${target} kg. Chceš? Napíš „zostav mi jedálniček“ a začneme.` : '\n\nNapíš „zostav mi jedálniček“ a začneme.')
  };
}
