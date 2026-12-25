import {
  CoachContext, currentWeight, leastCalories, num, proteinTarget, targetCalories, tdee
} from './context';
import { MORE_TOPICS } from './knowledge-more';
import { paceNote } from './questions';

/**
 * Znalostná báza trénera. Každá téma má vzor (regex nad textom bez diakritiky)
 * a odpoveď, ktorá sa prispôsobí profilu používateľa.
 */
export interface Topic {
  id: string;
  match: RegExp;
  answer: (ctx: CoachContext, text?: string) => string;
  /** odpoveď na doplňujúce „prečo?“ */
  why?: (ctx: CoachContext) => string;
  /** má prednosť pred zápisom pohybu, návrhom jedla a plánom */
  first?: boolean;
  /** vzor je jednoznačný, naučený rozpoznávač ho neprebije */
  sure?: boolean;
}

const w = (ctx: CoachContext) => currentWeight(ctx);

const BASE_TOPICS: Topic[] = [
  {
    id: 'weather', first: true,
    match: /\bpocasi\w*|\bpredpoved\w*|\bbude (?:zajtra |dnes |vonku )?(?:prsat|snezit|mrznut|pekne|zima)\b|\bkolko (?:je|bude) stupnov/,
    answer: () =>
      '🌤️ Predpoveď počasia nevidím, pozri si ju prosím v aplikácii počasia.\n\nBehať či chodiť sa dá takmer vždy:\n  • v chlade si obleč vrstvy a prvé minúty začni pomaly\n  • v daždi a po zotmení mysli na šmykľavý povrch a reflexné prvky\n' +
      '  • pri poľadovici, búrke, silnom mraze alebo smogu radšej cvič doma. Napíš „cvičenie doma na 20 minút“ a zostavím ti ho.'
  },
  {
    id: 'privacy', first: true,
    match: /\bkto (?:vsetko )?(?:to )?(?:vidi|cita|ma pristup)|\b(?:sukromi\w*|gdpr)\b|\b(?:ukladate|ukladas|zbierate|predavate|posielate|posielas|zdielate)\b|\bmoje (?:udaje|data)\b|\bje to (?:tu )?(?:anonymne|bezpecne)\b/,
    answer: () =>
      '🔒 Tvoju správu spracúvam priamo v tvojom zariadení, neposielam ju žiadnej cudzej umelej inteligencii.\n\n  • denník a rozhovory sa ukladajú do tvojho účtu v databáze Google Firebase, aby si ich mal na každom zariadení\n' +
      '  • v aplikácii ich vidíš iba ty po prihlásení\n  • v ukážke bez prihlásenia ostáva všetko len v prehliadači\n  • účet aj so všetkými údajmi vymažeš v Nastaveniach\n\nPodrobnosti nájdeš na stránke Ochrana súkromia.'
  },
  {
    id: 'sad', first: true,
    match: /\brozis\w* (?:som |sme )?sa\b|\bsa (?:som )?rozis\w*|\brozchod\w*|\brozviedl\w*|\brozvod(?:u|e|om|im\w*)?\b|\bplacem\b|\bnic ma netesi\b|\bzla (?:mama|matka)\b|\b(?:som |sa )?(?:plakal\w*|rozplakal\w*)\b|\brevem\b|\b(?:opustil|opustila|podviedol|podviedla) ma\b|\b(?:zomrel|umrel)\w*\b|\bpohreb\w*|\b(?:nahovno|na hovno|na nic|naprd|na prd) (?:den|tyzden)|\b(?:den|vsetko|zivot) (?:je |bol |mam )?(?:uplne )?(?:nahovno|na hovno|naprd|na prd)\b|\bsom (?:\w+ )?(?:osamel\w*|na dne|zlomen\w*)\b|\bje mi (?:\w+ )?(?:smutno|do placu|mizerne|clivo)\b/,
    answer: (_ctx, text) => /\btyzdn\w*|\bmesiac\w*|\bstale\b|\bkazdy den\b|\bzla (?:mama|matka)\b|\bnic ma net\w*/.test(text || '')
      ? '💚 Mrzí ma, čím prechádzaš. Keď smútok trvá týždne a nič neteší, nie je to slabosť ani tvoja vina a **dá sa to liečiť**.\n\n  • **objednaj sa čo najskôr k svojmu lekárovi alebo psychológovi** a povedz mu presne to, čo si napísal mne\n' +
        '  • po pôrode je to časté a volá sa to popôrodná depresia, pomôže aj gynekológ alebo pediater; neznamená to, že si zlá mama\n  • povedz to dnes jednému blízkemu človeku a popros ho o konkrétnu pomoc\n\n' +
        'Linka dôvery Nezábudka **0800 800 566** je nonstop a zadarmo. Ak by ti napadlo ublížiť sebe alebo dieťaťu, volaj hneď **112**.\n\nJedlo a čísla teraz počkajú.'
      :
      '💚 To ma veľmi mrzí. Znie to ako naozaj ťažký deň a je v poriadku, že to bolí aj že plačeš.\n\nDnes nemusíš plniť žiadny plán:\n  • zavolaj alebo napíš niekomu blízkemu, nemusíš to niesť sám či sama\n  • niečo si daj, aj keď nemáš chuť, stačí polievka alebo jogurt, a pi vodu\n' +
      '  • ak vládzeš, pomôže aj desať minút vonku\n\nAk to bude ťažké dlhšie alebo sa to nedá uniesť, na Linke dôvery Nezábudka **0800 800 566** je niekto nonstop a zadarmo.\n\nChceš si k dnešku zapísať náladu? Stačí číslo od 1 do 10, napríklad „nálada 3“.'
  },
  {
    id: 'delete-help', first: true,
    match: /\bako\b.*\b(?:vymaz|zmaz|odstran|oprav|upravi|zmeni)\w*|\bda sa\b.*\b(?:vymazat|zmazat|opravit|vratit)\b/,
    answer: ctx =>
      '✏️ Stačí mi to napísať:\n\n  • „vymaž to“ zmaže posledný zápis' + (ctx.canUndo ? '' : ' z tohto rozhovoru') + '\n  • „vymaž ten rožok“ zmaže jednu položku\n  • „bolo to 200 g“ alebo „nie kura, morka“ zápis opraví\n' +
      '  • „to bolo včera“ ho presunie na iný deň\n\nStaršie záznamy vymažeš v Prehľade ikonou koša pri zázname.'
  },
  {
    id: 'run-start', first: true,
    match: /(?=.*\b(?:beh\w*|bezat|bezec\w*)\b)(?=.*\b(?:zac(?:at|inam|nem|iatocni\w*|al|ala|iatok\w*)|nevladz\w*|nevydrz\w*|zadych\w*|dych\w*|ako na to|prvy ?krat)\b)/,
    answer: () =>
      '🏃 Nevládzeš preto, že na začiatku beží takmer každý prirýchlo. Funguje striedanie chôdze a behu:\n\n  • **1. – 2. týždeň:** 1 minúta pomalého behu, 2 minúty chôdze, 8×\n  • **3. – 4. týždeň:** 2 minúty behu, 2 minúty chôdze, 6×\n' +
      '  • **5. – 6. týždeň:** 4 minúty behu, 1 minúta chôdze, 5×\n  • potom úseky behu postupne predlžuj, až zabehneš 20 – 30 minút v kuse\n\n' +
      'Bež tak pomaly, aby si dokázal rozprávať celé vety. Stačí 3× týždenne s dňom voľna medzi tým. Ak ťa pri behu bolí na hrudi, točí sa ti hlava alebo máš srdcové ochorenie, najprv zájdi k lekárovi.'
  },
  {
    id: 'back', first: true,
    match: /(?=.*\b(?:chrbat\w*|chrbt\w*|kriz(?:e|och|ov)|krcn\w*|krk\w*|siji?\w*)\b)(?=.*\b(?:bol\w*|sed\w*|pocitac\w*|stuh\w*|strec\w*|natiahnut)\b)/,
    answer: (_ctx, text = '') => /\bmrtv\w* tah|\bdrep\w*|\bcink\w*|\bzdvih\w*|\bdvihal\w*|\bdviham\b|\bposil\w*|\btrening\w*|\bfitk\w*|\bgym\w*|\bveslovan/.test(text) ?
      '🏋️ Po dvíhaní bolí spodný chrbát najčastejšie preto, že sa pri únave zaguľatil alebo bola váha priveľká. Býva to natiahnutý či stuhnutý sval.\n\n  • 2 – 3 dni nedvíhaj ťažké veci, ale neležať: krátke prechádzky pomáhajú viac\n  • teplo na 15 – 20 minút a jemne mačka a krava na štyroch, len kam to nebolí\n  • mŕtvy ťah a drepy vynechaj, kým nie si pár dní bez bolesti\n' +
      '  • vráť sa s polovičnou váhou: činka blízko pri tele, rovný chrbát, nadýchnuť sa a spevniť brucho, dvíhať nohami\n\nTupá svalovica na druhý deň je v poriadku, ostrá bolesť pri zdvihu nie.\n\n⚠️ Ak bolesť vystreľuje do nohy, tŕpneš, slabne ti noha, máš problém s močením alebo to do dvoch týždňov nepovolí, choď k **lekárovi**.' :
      '🧍 Chrbát zo sedenia najčastejšie bolí preto, že sa dlho nehýbe. Skús raz denne 8 – 10 minút:\n\n  • mačka a krava na štyroch: 10×\n  • bird dog (protiľahlá ruka a noha): 8× na stranu\n  • mostík na zadok: 12×\n  • plank: 2× 20 – 30 sekúnd\n' +
      '  • natiahnutie bokov vo výpade a hrudníka vo dverách: 30 sekúnd na stranu\n\nPri práci každých 30 – 45 minút vstaň aspoň na dve minúty, najlepšie sa prejdi.\n\n' +
      '⚠️ Ak bolesť vystreľuje do nohy či ruky, tŕpneš, slabneš, máš horúčku, ťažkosti s močením alebo to prišlo po úraze, choď k lekárovi. Rovnako, keď to po dvoch až troch týždňoch nepovolí.'
  },
  {
    id: 'worth', first: true,
    match: /\bma (?:to )?(?:\w+ ){0,3}zmysel\b.*(?:cvic|trenov|beh|posil|chod|sport|\b\d ?x\b)|(?:cvic|trenov|beh|posil|sport)\w*.*\bma (?:to )?(?:\w+ ){0,2}zmysel\b|\bstac(?:i|ia)\b.*\b(?:cvicit|trenovat|behat|posilnovat|cvicenie|trening\w*)\b|\b(?:cvicit|trenovat|behat|posilnovat)\b.*\b(?:len|iba) (?:\d|raz|dva|jeden)\w*.*\b(?:staci|pomoze)\b/,
    why: () => 'Sval aj srdce reagujú už na malú pravidelnú záťaž. Najväčší skok je medzi ničím a niečím, každý ďalší tréning už pridáva menej.',
    answer: () =>
      '✅ Áno, určite to má zmysel. Dva krátke tréningy celého tela týždenne stačia na udržanie svalov a začiatočník pri nich aj zosilnie. Najväčší rozdiel je medzi ničím a niečím.\n\n  • 20 – 30 minút: drep alebo výpady, klik, príťah či veslovanie, predklon s rovným chrbtom, plank\n' +
      '  • 2 – 3 série po 8 – 12 opakovaní, posledné dve majú byť ťažké\n  • medzi tréningami nechaj aspoň dva dni a cez týždeň viac chodievaj\n\nAž bude viac času, pridaj tretí. Napíš „cvičenie doma na 20 minút“ a zostavím ti ho.'
  },
  {
    id: 'bread', first: true,
    match: /(?=.*\b(?:tmav\w*|celozrn\w*|razn\w*|grahamov\w*|kvaskov\w*)\b)(?=.*\b(?:chl(?:ieb|eb)\w*|peciv\w*|roz(?:ok|k)\w*|muk\w*|cestovin\w*)\b)(?=.*\b(?:zdrav\w*|leps\w*|rozdiel\w*|vymen\w*|horsi\w*)\b)/,
    why: () => 'V celozrnnej múke ostáva obal a klíčok zrna, kde je vláknina, horčík, železo a vitamíny skupiny B. Pri bielej múke sa odstránia.',
    answer: () =>
      '🍞 Lepší je **celozrnný**, nie automaticky tmavý. Tmavú farbu často robí len pražený slad alebo karamel.\n\n  • pozri zloženie: celozrnná múka má byť na prvom mieste\n  • vlákniny má mať aspoň 6 g na 100 g, biely chlieb má okolo 3 g\n  • kalórie sú takmer rovnaké, okolo 220 – 260 kcal na 100 g, celozrnný však dlhšie zasýti\n\n' +
      'Deťom ho pokojne dávaj, len ho zavádzaj postupne a striedaj s bielym, aby ich vláknina nenafukovala.'
  },
  {
    id: 'pulse', first: true,
    match: /\b(?:tep|tepu|tepe|tepom|tepy|tepov|pulz\w*)\b.*\b\d{2,3}\b|\b\d{2,3} (?:tepov|uderov)\b|\btepov\w* (?:zon\w*|frekvenc\w*)|\bzon[aeuy] (?:2|dva|3|tri|spalovani\w*)\b|\bmaximaln\w* tep\w*|\b(?:ak[yo]\w*|vysok\w*|spravn\w*|idealn\w*) (?:tep|tepe|pulz\w*)\b/,
    why: () => 'Čím vyššia intenzita, tým viac kyslíka svaly potrebujú, a tým rýchlejšie bije srdce. Percento z maxima preto dobre ukazuje, ako ťažká záťaž to pre teba je.',
    answer: (ctx, text = '') => {
      const age = num(ctx.profile?.age), max = age ? Math.round(208 - 0.7 * age) : 0;
      const said = /\b(\d{2,3})\b(?! ?(?:min|km|kg|rok|kcal))/.exec(text), n = said ? +said[1] : 0;
      if (/\bpokoj|\bklud|\bv sede|\bpo zobudeni/.test(text)) return '❤️ V pokoji je u dospelých bežný tep **60 až 100 úderov za minútu**, trénovaní ľudia mávajú aj menej. Ak je dlhodobo nad 100, nepravidelný alebo sa pri ňom točí hlava, choď k lekárovi.';
      const lines = ['❤️ **Tep pri cvičení**'];
      if (max) lines.push('', `Vo veku ${age} rokov je odhad maximálneho tepu približne **${max}** úderov za minútu.`);
      if (max && n >= 70 && n <= 220) {
        const part = Math.round(n / max * 100);
        lines.push(`${n} je asi **${part} % maxima**, ` + (part < 57 ? 'teda veľmi ľahká intenzita. Na regeneráciu dobré, na kondíciu pokojne pridaj.' : part < 64 ? 'teda ľahká intenzita, vhodná na dlhé pokojné tréningy.' : part < 77 ? 'teda stredná intenzita. To je na zlepšenie vytrvalosti a kondície v poriadku.' : part < 95 ? 'teda vysoká intenzita. Kondíciu zlepšuje, ale nerob ju každý deň.' : 'teda takmer tvoje maximum. Spomaľ, takto sa dá ísť len krátko.'));
      }
      const zone = (a: number, b: number) => max ? ` (${Math.round(max * a)} – ${Math.round(max * b)})` : '';
      lines.push('', `  • väčšinu tréningov drž na 65 – 75 % maxima${zone(0.65, 0.75)}, keď vieš hovoriť celé vety`, `  • raz týždenne pridaj kratšie úseky na 80 – 90 %${zone(0.8, 0.9)}`, '', 'Je to odhad, skutočné maximum sa líši aj o 10 úderov. Pri bolesti na hrudi, závrate alebo búšení srdca prestaň a volaj 155.');
      return lines.join('\n');
    }
  },
  {
    id: 'caffeine', first: true,
    match: /(?=.*\b(?:kav[auy]\w*|kavou|kafe\w*|kofein\w*|espress\w*|energetak\w*|energy|redbull|red bull|monster)\b)(?=.*(?:zasp|nezasp|\bspat\b|spank|spanok|\bvecer|poobede|popoludni|neskoro|\bdenne\b|na den|\bskod|zdrav|kolko (?:kav|salok)|maximaln))/,
    why: () => 'Kofeín blokuje látku, ktorá ti hovorí, že si unavený. Z tela odchádza pomaly, po piatich až šiestich hodinách je v ňom ešte asi polovica.',
    answer: () =>
      '☕ Kofeín v tele vydrží dlho, po 5 – 6 hodinách je v ňom ešte asi polovica. Preto si poslednú kávu daj približne 8 hodín pred spaním, najneskôr okolo druhej či tretej poobede. Káva o piatej ti môže spánok skrátiť, aj keď zaspíš.\n\n' +
      '  • zdravému dospelému stačí najviac 400 mg kofeínu denne (3 – 4 kávy) a naraz najviac 200 mg, v tehotenstve 200 mg za deň\n  • do 18 rokov asi 3 mg na kilogram váhy, energetické nápoje radšej vôbec\n  • poobede skús bezkofeínovú, vodu alebo krátku prechádzku\n  • čierna káva nemá takmer žiadne kalórie, latte alebo cukor áno'
  },
  {
    id: 'headache', first: true,
    match: /\b(?:bol[ie]|bolest\w*)\b.*\bhlav\w*|\bhlava\b.*\bbol[ie]\b|\bmigren\w*/,
    answer: () =>
      '🤕 Hlavu často rozbolí z málo vody, málo spánku, vynechaného jedla alebo dlhého sedenia.\n\n  • vypi pohár či dva vody a niečo malé zjedz\n  • oddýchni si v tichu a choď na chvíľu na vzduch\n  • ťažký tréning dnes vynechaj, ľahká prechádzka je v poriadku\n\n' +
      '⚠️ Ak bolesť prišla náhle a je najsilnejšia v živote, prišla po úraze, alebo k nej máš horúčku, stuhnutý krk, dvojité videnie, slabosť či zmätenosť, volaj **155**. Ak sa vracia často, objednaj sa k lekárovi.'
  },
  {
    id: 'stomach', first: true,
    match: /\b(?:bol[ie]|bolest\w*)\b.*\b(?:bruch\w*|zalud\w*|crev\w*)|\b(?:bruch\w*|zaludok)\b.*\bbol[ie]\b|\b(?:hnack\w*|zvracia\w*|zvraca\w*|nafuk\w*|nafukn\w*|palenie zahy|pali ma zaha|otrav\w* (?:sa|som|jedlom))\b/,
    answer: () =>
      '🫖 Pri podráždenom žalúdku mu daj pokoj.\n\n  • pi po dúškoch vodu alebo čaj, pri hnačke či vracaní rehydratačný roztok z lekárne\n  • jedz málo a ľahko: suchár, ryža, banán, varené zemiaky, vývar\n  • vynechaj mastné, ostré, kávu, alkohol a tréning, kým to neprejde\n\n' +
      '⚠️ K lekárovi choď, ak bolesť trvá viac než deň či dva, je silná alebo vpravo dole, máš horúčku, krv v stolici či zvratkoch alebo neudržíš tekutiny. Pri prudkej bolesti volaj **155**.'
  },
  {
    id: 'vitamin-d', first: true,
    match: /\bvitamin\w* ?d\b|\bdecko\b|\bd ?3\b/,
    why: () => 'Vitamín D si koža vyrába zo slnka a od októbra do marca je u nás slnko prinízko. Z jedla ho väčšina ľudí nezje dosť.',
    answer: () =>
      '☀️ Dospelému podľa Európskeho úradu pre bezpečnosť potravín stačí **15 mikrogramov (600 IU) denne**, keď má málo slnka. Nemecká výživová spoločnosť odporúča 20 mikrogramov (800 IU).\n\n  • ber ho s jedlom, v ktorom je trochu tuku\n  • nad 4000 IU (100 mikrogramov) denne nechoď bez lekára, dá sa ním predávkovať\n' +
      '  • v jedle je hlavne v lososovi, sleďoch, vajciach a obohatených potravinách\n\nPresnú dávku ti povie krvný test. Ak berieš lieky, si tehotná alebo máš ochorenie obličiek, porad sa s lekárom.'
  },
  {
    id: 'no-sleep', first: true,
    match: /\b(?:druh|tret|stvrt|piat)\w* (?:den|noc) (?:uz |skoro |vobec |poriadne |takmer )*(?:nespim|nespal\w*|nezaspim)|\bnezazmur\w*|\bprebden\w*|\bnespal\w* som (?:cel|vobec|ani)|\bcel\w* noc (?:som )?(?:nespal\w*|hore|bdel\w*)|\bvobec som nespal\w*/,
    answer: (_ctx, text = '') => (/\b(?:diet\w*|deti|bab\w*|mal[yae]|babatk\w*|syn\w*|dcer\w*)\b.*\b(?:plac\w*|revi\w*|nespi|bud\w*|zuby)|\b(?:plac\w*|nespi|bud\w*)\b.*\b(?:diet\w*|bab\w*|mal[yae])\b/.test(text) ?
      '👶 To je naozaj vyčerpávajúce a nie je to tvoja chyba. Popros dnes niekoho, aby pri dieťati ostal aspoň dve hodiny, a ty si ľahni. Ak máš pocit, že to nezvládaš, polož ho bezpečne do postieľky, na chvíľu odíď vedľa a zavolaj niekomu blízkemu alebo **0800 800 566**, je to nonstop a zadarmo.\n\n' : '') +
      '😴 To je ťažké, dnes si choď po ľahšej ceste.\n\n  • ak sa dá, zdriemni si 20 minút, najneskôr do tretej poobede\n  • kávu len do obeda, inak ti pokazí aj ďalšiu noc\n  • ťažký tréning vynechaj, stačí prechádzka na svetle\n  • pri únave rastie chuť na sladké, daj si radšej jedlo s bielkovinami\n' +
      '  • večer si ľahni v bežnom čase, aby sa rytmus vrátil\n\nAk si veľmi ospalý, nešoféruj. Keď sa také noci opakujú viac týždňov, porozprávaj sa s lekárom.'
  },
  {
    id: 'soreness', first: true,
    match: /\bsvalov(?:k|ic)\w*/,
    why: () => 'Pri nezvyklej záťaži vznikajú vo svaloch drobné poškodenia. Pri oprave sval zosilnie, preto nabudúce bolí menej.',
    answer: () =>
      '🛌 Áno, hýbať sa môžeš, len tie boľavé svaly dnes nezaťažuj naplno.\n\n  • najlepšie pomôže ľahký pohyb: chôdza, bicykel, plávanie\n  • posilňovať môžeš inú partiu, tej boľavej nechaj približne 48 hodín\n  • teplá sprcha, jemný strečing, dosť bielkovín a spánku\n\n' +
      'Svalovica do 2 – 4 dní sama odíde. Ak je bolesť ostrá, v kĺbe, alebo sval opuchne či stmavne moč, cvičenie vynechaj a choď k lekárovi.'
  },
  {
    id: 'injury', first: true,
    match: /\b(?:ma|mna|nas)\b(?: \w+){0,4} bol(?:i|ia|ieva|elo|ela|el)\b(?!.*\bsval)|\bbol(?:i|ia|ieva|elo|ela|el) (?:(?:v|vo|tu|mi|uz|zas|stale|velmi|trochu|lav\w*|prav\w*|cel\w*) ){0,3}(?:ma|mna|kolen\w*|clen\w*|ramen\w*|laket|lakt\w*|zapast\w*|bedr\w*|bok|stehn\w*|lytk\w*|achil\w*|pat[ay]|chodidl\w*|noh\w*|ruk\w*)\b(?!.*\bsval)|bolest|zranen|zranil|natiahnut\w* sval|natiahol som si|natiahla som si|natrhnut|vyvrtnut|vyvrtol|vyvrtla|podvrtnut|opuch|pichanie|zavrat|omdl|tlak na hrudi|zle sa mi dycha/,
    answer: () =>
      '🩺 Bolesť neignoruj a boľavé miesto teraz nezaťažuj. Ak to trvá už týždeň alebo viac, vracia sa to pri behu či cviku, opuchlo to alebo je bolesť ostrá, choď k **lekárovi alebo fyzioterapeutovi**. Cez chat to posúdiť neviem.\n\n' +
      'Pri bežnom preťažení pomáha:\n  • pár dní oddychu od toho, pri čom to bolí; pohyb, ktorý nebolí, je v poriadku\n  • chladiť prvých 24–48 hodín\n  • vrátiť sa postupne, približne s polovicou záťaže\n\nPri závratoch, bolesti na hrudi alebo ťažkom dýchaní prestaň hneď a volaj 155.'
  },
  {
    id: 'protein',
    why: () => 'Bielkoviny dlhšie zasýtia, takže ľahšie vydržíš v kalorickom deficite. Pri chudnutí zároveň chránia svaly, aby telo bralo hlavne z tuku, a po tréningu ich opravujú a budujú.',
    match: /bielkovin|protein(?!ov[ay] tycink)/,
    answer: ctx => {
      const target = proteinTarget(ctx);
      const base = target
        ? `🥩 Pri tvojej váhe ${w(ctx)} kg a cieli ti vychádza približne **${target} g bielkovín denne**.`
        : '🥩 Odporúčaný príjem bielkovín je 1,4–2 g na kg telesnej váhy denne (viac pri chudnutí a naberaní svalov).';
      return base + '\n\nRozdeľ ich do 3–4 jedál po 25–40 g. Dobré zdroje:\n  • kuracie a morčacie mäso, ryby, vajcia\n  • tvaroh, grécky jogurt, cottage, syry\n  • strukoviny, tofu\n  • proteínový nápoj, keď to jedlom nestíhaš\n\nProteínový prášok nie je nutnosť, len pohodlný spôsob, ako cieľ doplniť.';
    }
  },
  {
    id: 'lose',
    why: () => 'Telo siaha do zásob len vtedy, keď dostane menej energie, než spáli. Mierny deficit stačí: pri prísnej diéte strácaš aj svaly, rastie hlad a väčšina ľudí to nevydrží.',
    // „schudnúť z brucha“ má vlastnú tému
    match: /^(?!.*\bschudn\w* (?:\w+ ){0,3}?(?:z|na) bruch).*?(?:schudn|aby (?:som|sme) (?:\w+ ){0,2}?schud|(?:^|[^en])chudn|zhodit|zhadzov|spalit tuk|spalovanie tuk|dieta|dietu|redukci|kalorick\w* deficit)/,
    answer: (ctx, text = '') => {
      const target = targetCalories(ctx);
      const maintenance = Math.round(tdee(ctx));
      const tw = num(ctx.profile?.targetWeight);
      const cw = w(ctx);
      const lines = ['🔥 **Chudnutie stojí na miernom kalorickom deficite**, nie na hladovaní.', ''];
      if (maintenance && target) {
        const least = leastCalories(ctx), aim = Math.max(least, Math.min(target, maintenance - 300));
        lines.push(maintenance - aim < 200
          ? `Tvoj udržiavací príjem je približne ${maintenance} kcal, preto z jedla veľa uberať nemôžeš: **pod ${least} kcal denne nechoď**. Radšej pridaj pohyb, 30 až 45 minút svižnej chôdze denne spraví viac než ďalšie škrtanie v jedle.`
          : `Tvoj udržiavací príjem je približne ${maintenance} kcal, na chudnutie mier na **${aim} kcal denne**.`);
      } else {
        lines.push('Mier na deficit 300–500 kcal oproti tvojmu udržiavaciemu príjmu.');
      }
      const pace = paceNote(ctx, text);
      if (pace) lines.push('', pace);
      else if (tw && cw && cw > tw) {
        const weeks = Math.round((cw - tw) / 0.5);
        lines.push(`Do cieľa ti ostáva ${(cw - tw).toFixed(1)} kg. Pri zdravom tempe 0,5 kg týždenne je to približne ${weeks} týždňov.`);
      }
      lines.push('', 'Čo funguje najlepšie:', '  • dosť bielkovín, aby si nestrácal svaly', '  • silový tréning 2–3× týždenne a veľa chôdze',
        '  • zelenina ku každému jedlu – zasýti za málo kalórií', '  • sladené nápoje a alkohol sú najľahšie ušetrené kalórie', '  • spánok 7+ hodín, inak rastie hlad',
        '', 'Váž sa 2–3× týždenne ráno a sleduj týždenný priemer, nie jednotlivé dni.');
      return lines.join('\n');
    }
  },
  {
    id: 'gain',
    why: () => 'Sval rastie, keď dostane podnet (tréning) a má z čoho stavať (kalórie a bielkoviny). Bez nadbytku energie telo na nový sval šetrí a bez spánku ho nestihne postaviť.',
    match: /nabrat|naberan|svalov\w* hmot|objem|pribrat|zosilniet|rast svalov|budovan\w* sval/,
    answer: ctx => {
      const maintenance = Math.round(tdee(ctx));
      const protein = proteinTarget(ctx);
      return '💪 **Na rast svalov potrebuješ tri veci:** tréningový podnet, mierny nadbytok kalórií a regeneráciu.\n\n' +
        (maintenance ? `  • jedz približne **${maintenance + 250}–${maintenance + 400} kcal denne** (tvoj udržiavací príjem je okolo ${maintenance} kcal)\n` : '  • jedz o 250–400 kcal viac, než je tvoj udržiavací príjem\n') +
        (protein ? `  • bielkoviny okolo **${protein} g denne**\n` : '  • bielkoviny 1,6–2,2 g na kg váhy\n') +
        '  • každú svalovú partiu trénuj 2× týždenne, 6–12 opakovaní blízko zlyhania\n  • postupne pridávaj váhu alebo opakovania\n  • spi aspoň 7–8 hodín\n\nReálne tempo je 0,25–0,5 kg za týždeň. Ak chceš, napíš „zostav mi tréningový plán“.';
    }
  },
  {
    id: 'water',
    why: () => 'Už mierna dehydratácia zhorší výkon, sústredenie aj trávenie a smäd si mozog ľahko pomýli s hladom.',
    match: /vod[ayu]\b.*(pit|vypit|denne)|kolko (vody|tekutin)|pitny rezim|hydrat|dehydrat/,
    answer: ctx => {
      const kg = w(ctx);
      const liters = kg ? (kg * 0.035).toFixed(1) : null;
      return (liters ? `💧 Pri váhe ${kg} kg ti vychádza približne **${liters} litra tekutín denne**` : '💧 Orientačne potrebuješ 30–40 ml tekutín na kg váhy denne (zvyčajne 2–3 litre)') +
        ', v teple a pri tréningu o 0,5–1 liter viac.\n\n  • začni deň pohárom vody\n  • maj fľašu stále na očiach\n  • svetložltý moč je znak dobrej hydratácie\n\nPočíta sa voda, minerálka, nesladený čaj aj káva, v bežnom množstve (3 – 4 šálky) neodvodňuje. Alkohol sa neráta.';
    }
  },
  {
    id: 'sleep',
    why: () => 'Pri nedostatku spánku rastie hormón hladu (ghrelín), klesá ten, ktorý hlási sýtosť, a telo horšie opravuje svaly. Preto po zlej noci chutí všetko sladké.',
    match: /spanok|spanku|spat\b(?! (?:do|to|z)\b)|zaspat|nespavost|nevyspat|unaven|unava|budim sa/,
    answer: () =>
      '😴 **Spánok je polovica výsledku.** Dospelý potrebuje 7–9 hodín; pri nedostatku rastie hlad, klesá výkon aj regenerácia.\n\n  • choď spať a vstávaj v rovnakom čase, aj cez víkend\n  • hodinu pred spaním odlož mobil a stlm svetlo\n  • kofeín naposledy 8 hodín pred spaním\n  • v spálni chladno (17–19 °C) a tma\n  • ťažké jedlo a alkohol večer spánok zhoršujú\n\nSpánok mi môžeš zapisovať, napríklad „spal som 7 hodín“, a budem sledovať tvoj priemer.'
  },
  {
    id: 'stress',
    match: /stres|nervoz|uzkost|panik|vyhoren|napat|pretazen|relax|upokojit|meditaci/,
    answer: () =>
      '🧘 Stres sa dá znížiť aj cez telo:\n\n  • **dýchanie 4-7-8**: nádych 4 s, zadrž 7 s, výdych 8 s, opakuj 4×\n  • 10–20 minút chôdze vonku funguje prekvapivo dobre\n  • pravidelný pohyb znižuje stresové hormóny\n  • dosť spánku – unavená hlava zvláda stres horšie\n  • zapíš si, čo ťa trápi, a jednu vec, ktorú s tým vieš urobiť dnes\n\nAk úzkosť alebo zlá nálada trvá týždne a obmedzuje ťa, porozprávaj sa s psychológom alebo lekárom. Úroveň stresu mi môžeš zapisovať, napr. „stres 6 z 10“.'
  },
  {
    id: 'creatine',
    why: () => 'Kreatín dopĺňa v svaloch rýchlu energiu, takže zvládneš o opakovanie či dve viac. Práve tie navyše časom urobia rozdiel.',
    match: /kreatin/,
    answer: () =>
      '⚡ **Kreatín monohydrát** je najlepšie preskúmaný doplnok na silu a svaly.\n\n  • dávka 3–5 g denne, každý deň, kedykoľvek počas dňa\n  • nasycovacia fáza nie je nutná\n  • účinok príde po 2–4 týždňoch\n  • prvé týždne môžeš pribrať 1–2 kg vody vo svaloch, to je normálne\n  • pi dosť vody\n\nPre zdravých dospelých je bezpečný. Do 18 rokov, v tehotenstve a pri ochorení obličiek len po dohode s lekárom.'
  },
  {
    id: 'supplements',
    match: /suplement|doplnk|doplnok|vitamin|bcaa|spalovac|predtreningov|omega|horcik|magnez/,
    answer: () =>
      '💊 Doplnky sú len bonus k strave, spánku a tréningu. Zmysel majú najmä:\n\n  • **proteínový nápoj** – ak nestíhaš bielkoviny z jedla\n  • **kreatín** – 3–5 g denne pre silu a svaly\n  • **vitamín D** – najmä od jesene do jari\n  • **omega-3** – ak neješ ryby aspoň 2× týždenne\n  • **horčík** – len ak ho máš málo z jedla (orechy, strukoviny, celozrnné, mak); na svalové kŕče podľa štúdií väčšinou nepomáha\n\nBCAA ani spaľovače tukov za svoje peniaze veľa neurobia. Pri liekoch alebo zdravotných ťažkostiach sa poraď s lekárom.'
  },
  {
    id: 'belly',
    match: /tuk na bruchu|brusny tuk|\bschudn\w* (?:\w+ ){0,3}?(?:z|na) bruch|\b(?:len|iba) z brucha\b|\bbruch\w* dole\b|pneumatik|schudnut zo stehien|lokaln/,
    answer: () =>
      '🎯 Tuk sa nedá spáliť cielene na jednom mieste – brušáky ti brucho spevnia, ale tuk z neho neodstránia.\n\nTelo berie tuk z celého tela podľa genetiky, brucho býva často posledné. Funguje len celkový kalorický deficit, dosť bielkovín, silový tréning a trpezlivosť.'
  },
  {
    id: 'cardio-vs-strength',
    why: () => 'Každé robí niečo iné: kardio spáli viac za tú istú hodinu, silový tréning udrží svaly. Preto spolu fungujú lepšie než jedno samotné.',
    match: /kardio (alebo|ci|vs)|(alebo|ci|vs) kardio|silovy alebo|co je lepsie na chudnutie|kolko kardia/,
    answer: () =>
      '🏃 vs 🏋️ Najlepšia je kombinácia:\n\n  • **silový tréning** udrží a buduje svaly, vďaka nim pália viac aj v pokoji\n  • **kardio** spáli kalórie hneď a zlepší kondíciu a srdce\n\nPri chudnutí: 2–3× silový tréning, 2× kardio a čo najviac chôdze. Pri naberaní svalov: 3–5× sila a kardio len ľahko 1–2× týždenne.'
  },
  {
    id: 'evening-carbs',
    why: () => 'Telo nepozná hodiny, počíta celý deň. Kto prestane jesť po šiestej, chudne preto, že vynechá večerné maškrtenie, nie kvôli času.',
    match: /sacharidy vecer|jest vecer|po 18|po osemnast|po siestej|vecer nejest|neskoro vecer|jest v noci|v noci jest|pred spanim jest|jest pred spanim/,
    answer: () =>
      '🌙 To, že sa po šiestej večer nemá jesť, je mýtus. Rozhoduje celkový denný príjem, nie hodina.\n\nVečera ti neuškodí, ak sa zmestí do tvojho kalorického cieľa. Len ťažké jedlo tesne pred spaním môže zhoršiť spánok – ideálne dojedz 2–3 hodiny pred spaním.'
  },
  {
    id: 'fasting',
    why: () => 'V kratšom okne väčšina ľudí zje menej, a to je celý trik. Keď sa kalórie vyrovnajú, výsledky sú podobné ako pri bežnom jedení.',
    match: /prerusovan\w* post|post\b|hladovk|16 8|16\/8|intermittent|fasting/,
    answer: () =>
      '⏱️ **Prerušovaný pôst** (napr. 16/8) je len spôsob, ako si rozvrhnúť jedlo. Chudne sa pri ňom preto, že ľudia zjedia menej kalórií, nie kvôli samotnému oknu. Pri rovnakom celkovom príjme vychádza podobne ako bežné jedenie.\n\nAk ti vyhovuje jesť v kratšom okne, pokojne ho používaj. Ak ti je z neho zle alebo sa potom prejedáš, nič nestratíš, keď budeš jesť pravidelne. Nie je vhodný do 18 rokov, v tehotenstve a pri dojčení, pri podváhe, pri cukrovke na liekoch ani pri poruche príjmu potravy, aj keď je už za tebou.'
  },
  {
    id: 'sugar',
    why: () => 'Po sladkom cukor v krvi rýchlo stúpne a klesne, a s ním sa vráti hlad. Bielkoviny a vláknina ten výkyv zmiernia.',
    match: /sladk|cukor|chut na|chute na|maskrt|prejed|vlci hlad|zraloci hlad/,
    answer: () =>
      '🍫 Chute na sladké najčastejšie spúšťa hlad, únava a stres.\n\n  • jedz pravidelne a v každom jedle maj bielkoviny\n  • vyspi sa – pri nevyspatí rastie chuť na sladké\n  • sladké si nezakazuj úplne, zaraď malú porciu po jedle\n  • vymeň: ovocie, grécky jogurt s medom, horká čokoláda\n  • nedrž doma to, čo nevieš jesť s mierou\n\nJedno prejedenie nič nepokazí, rozhoduje dlhodobý priemer.'
  },
  {
    id: 'alcohol',
    why: () => 'Alkohol telo spracuje prednostne, lebo ho nevie uložiť. Kým to trvá, tuky čakajú. K tomu zhorší spánok a chuť na slané jedlo.',
    match: /alkohol|pivo a|opica|opity|chlast/,
    answer: () =>
      '🍺 Alkohol má 7 kcal na gram a telo ho spracúva prednostne, takže spaľovanie tukov ide bokom. Zhoršuje aj spánok a regeneráciu.\n\nOrientačne: veľké pivo ~215 kcal, 2 dcl vína ~165 kcal, poldeci tvrdého ~90 kcal.\n\nAk si dáš, zapíš mi to, pi k tomu vodu a v ten deň uber inde. Občasný pohárik pokrok nezničí, pravidelné pitie áno.'
  },
  {
    id: 'recovery',
    why: () => 'Vznikajú drobné poškodenia svalových vlákien pri nezvyklej záťaži. Pri oprave sval zosilnie, preto nabudúce bolí menej.',
    match: /regener\w*|pretren|boli\w* sval|stuhnut/,
    answer: () =>
      '🛌 Svalovica je normálna reakcia na novú záťaž a do 2–4 dní sama odíde.\n\n  • ľahký pohyb (chôdza, bicykel) ju zmierni viac než ležanie\n  • dosť bielkovín a spánku\n  • teplá sprcha alebo sauna, jemný strečing\n  • tú istú partiu trénuj znova až o 48 hodín\n\nPri ďalších tréningoch bude slabšia. Ostrá, bodavá bolesť nie je svalovica – tú nechaj vyšetriť.'
  },
  {
    id: 'motivation',
    match: /motivac|nechce sa mi|(?:mi|sa) (?:mi )?(?:vobec |uz |fakt |dnes )*nechce|nakopnut|prinutit sa|sa prinutit|neviem sa (?:donutit|odhodlat|dokopat)|dokopat|odkladam to|nemam chut cvicit|lenivy|leniv|vzdavam|nebavi ma|demotiv|nema to zmysel|nevladzem|nemam silu/,
    answer: ctx => {
      const name = (ctx.profile?.firstName || '').trim();
      return `💚 ${name ? name + ', to' : 'To'} pozná každý, kto niekedy začal. Motivácia kolíše, výsledky robí zvyk.\n\n  • dohodni sa so sebou len na 10 minútach – väčšinou potom pokračuješ\n  • priprav si veci na tréning večer vopred\n  • sleduj, čo už máš za sebou, nie len to, čo chýba\n  • vynechaný deň nevadí, len nevynechaj dva po sebe\n\nNapíš mi, čo ťa dnes brzdí, a nájdeme najmenší krok, ktorý zvládneš.`;
    }
  },
  {
    id: 'steps',
    why: () => 'Chôdza spáli viac, než sa zdá, neunaví a dá sa robiť každý deň. Práve bežný pohyb mimo tréningu tvorí veľkú časť dennej spotreby.',
    match: /krok/,
    answer: () =>
      '👣 Dobrý cieľ je **7 000 – 10 000 krokov denne**. Prínos pre zdravie rastie zhruba do 8 000 – 10 000, ďalšie kroky už pridávajú menej.\n\n' +
      '  • 1 000 krokov je približne 10 minút chôdze a 35 – 50 kcal\n  • ak máš teraz 4 000, pridávaj 1 000 týždenne\n' +
      '  • pomáha prechádzka po jedle, schody namiesto výťahu, telefonovanie v chôdzi\n\nKeď ich prejdeš, napíš mi napríklad „prešiel som 8000 krokov“ a zapíšem ich.'
  },
  {
    id: 'workout-fuel',
    why: () => 'Plný žalúdok a šport si konkurujú o krv: tesne po jedle býva ťažoba, nafukovanie alebo pichanie v boku. Za jednu až tri hodiny sa jedlo stihne stráviť a energia je pripravená, keď ju potrebuješ.',
    match: /(pred|po) trening|(pred|po) cvicen|jedlo pred treningom|\b(?:jest|zjest|jedl\w*|dat si|si dat)\b.*\b(?:pred|po) (?:nim|zapas\w*|behom|pretek\w*|maraton\w*|turnaj\w*)|\b(?:pred|po) (?:zapas\w*|behom|pretek\w*|turnaj\w*)\b.*\b(?:jest|zjest|jedl\w*|dat)\b/,
    answer: ctx => {
      const kg = w(ctx);
      const protein = kg ? `asi ${Math.round(kg * 0.3)} – ${Math.round(kg * 0.4)} g` : '20 – 40 g';
      return '🍌 **Pred tréningom** (1 – 3 hodiny): sacharidy a trochu bielkovín, málo tuku a vlákniny.\n' +
        '  • ovsená kaša s banánom, chlieb so šunkou, jogurt s ovocím\n  • 30 – 60 minút pred: stačí banán alebo ryžový chlebík s medom\n\n' +
        `🍗 **Po tréningu** (do 2 hodín): bielkoviny (${protein}) a sacharidy.\n` +
        '  • kuracie mäso s ryžou, tvaroh s ovocím, vajcia s chlebom, proteín a banán\n\nRozhoduje hlavne celodenný príjem – presné načasovanie je až druhoradé.';
    }
  },
  {
    id: 'sauna',
    match: /saun|wellness|parn/,
    answer: () =>
      '🧖 Sauna je skvelá na **regeneráciu a uvoľnenie**, kalórie však takmer nespaľuje – stratená váha je len voda, ktorá sa po napití vráti.\n\n' +
      '  • 2 – 3 kolá po 8 – 15 minút, medzi nimi ochladenie\n  • vypi navyše 0,5 – 1 liter vody\n  • nechoď do sauny hneď po ťažkom tréningu ani s alkoholom\n\n' +
      'Ako pohyb ju nezapisujem, ale môžeš mi napísať náladu alebo stres, ako sa po nej cítiš.'
  },
  {
    id: 'hard-day',
    match: /(tazk|zly|narocn|hrozn|dlh|strasn|nanic)\w* (den|tyzden|obdobie)|nestiham|vela prace|mam toho vela|uz nevladzem|je toho na mna vela/,
    answer: ctx => {
      const name = (ctx.profile?.firstName || '').trim();
      return `${name ? name + ', to' : 'To'} znie ako náročný deň. 💚 Nemusíš dnes stihnúť všetko.\n\n` +
        '  • ak nemáš silu na tréning, stačí 10–15 minút chôdze vonku\n' +
        '  • najedz sa normálne – po ťažkom dni telo pýta sladké, pomôže jedlo s bielkovinami\n' +
        '  • choď dnes spať o trochu skôr, zajtra to bude ľahšie\n\n' +
        'Ak chceš, napíš mi, čo si dnes jedol, a pozriem, čo ti ešte chýba. Alebo len napíš, čo ťa trápi.';
    }
  },
  {
    id: 'plateau',
    why: () => 'Ľahšie telo spáli menej, takže deficit, ktorý na začiatku stačil, sa časom vytratí. K tomu voda v tele vie zakryť aj týždeň poctivej práce.',
    match: /stagn|vaha stoji|vaha sa nehybe|nechudnem|plato|plateau|neklesa|zasekl/,
    answer: ctx =>
      '📉 Stagnácia váhy je bežná. Skôr než čokoľvek zmeníš:\n\n  • sleduj priemer aspoň za 2–3 týždne, voda v tele výkyvy maskuje\n  • poctivo si týždeň zapisuj všetko vrátane nápojov, olejov a „ochutnávok“\n  • s nižšou váhou klesla aj tvoja spotreba – ' +
      (targetCalories(ctx) && targetCalories(ctx) < leastCalories(ctx) + 150 ? `z jedla už neuberaj, ${leastCalories(ctx)} kcal je spodná hranica; radšej pridaj 2–3 tisíc krokov` : `pridaj 2–3 tisíc krokov alebo uber 100–150 kcal, nikdy však nie pod ${leastCalories(ctx)} kcal`) + '\n  • meraj aj pás, nielen váhu\n  • po dlhom deficite pomôže 1–2 týždne na udržiavacom príjme'
  },
  {
    id: 'breakfast',
    match: /ranajk\w* (treba|su dolezit|vynechat|musim)|vynechavat ranajky|nejest ranajky/,
    answer: () =>
      '🍳 Raňajky nie sú povinné. Dôležitý je celkový denný príjem a to, čo ti vyhovuje.\n\nAk si ráno hladný alebo ráno trénuješ, daj si raňajky s bielkovinami (vajcia, tvaroh, jogurt, ovsená kaša). Ak hlad nemáš a potom sa neprejedáš, pokojne začni neskôr.'
  },
  {
    id: 'frequency',
    why: () => 'Sval po tréningu rastie približne dva dni. Častejší tréning tej istej partie mu nedá čas a menej častý už nedá dosť podnetov.',
    match: /kolkokrat\w* (tyzdenne |do tyzdna )?(cvicit|trenovat|behat)|ako casto (cvicit|trenovat|behat)|kolko krat .*(cvicit|trenovat)/,
    answer: () =>
      '📅 Začiatočníkovi stačia 3 tréningy celého tela týždenne. Pokročilejší zvládnu 4–5 tréningov s rozdelením partií.\n\n  • každú svalovú partiu trénuj 2× týždenne\n  • medzi ťažkými tréningami tej istej partie nechaj 48 hodín\n  • aspoň 1–2 dni v týždni oddychuj\n  • minimum pre zdravie je 150 minút mierneho pohybu týždenne'
  },
  {
    id: 'warmup',
    why: () => 'Zahriate svaly a kĺby pracujú vo väčšom rozsahu, zvládnu viac a ľahšie sa vyhneš natiahnutiu.',
    match: /rozcvick|zahriat|strecing|strecov|natahova/,
    answer: () =>
      '🤸 Pred tréningom 5–10 minút: ľahké kardio a dynamické pohyby (krúženie, výpady, drepy bez záťaže) a pred ťažkými cvikmi 1–2 ľahšie série.\n\nStatický strečing (výdrže 20–30 s) si nechaj až na koniec tréningu alebo na samostatnú chvíľu, pred silovým výkonom ho nepotrebuješ.'
  },
  {
    id: 'fats',
    why: () => 'Telo si niektoré tuky nevie vyrobiť samo a potrebuje ich na hormóny aj na vstrebanie vitamínov A, D, E a K. Sú však kalorické, preto stačí s mierou.',
    match: /zdrave tuky|tuky v strave|kolko tukov|nasyten|omega/,
    answer: ctx => {
      const kg = w(ctx);
      return '🥑 Tuky potrebuješ pre hormóny a vstrebávanie vitamínov – ' +
        (kg ? `pri tvojej váhe aspoň **${Math.round(kg * 0.8)} g denne**.` : 'aspoň 0,8 g na kg váhy denne.') +
        '\n\nUprednostni olivový olej, orechy, avokádo, ryby a vajcia. Obmedz vyprážané jedlá, údeniny a priemyselné pečivo.';
    }
  },
  {
    id: 'carbs',
    why: () => 'Sacharidy sú najrýchlejšie palivo pre svaly aj mozog. Bez nich tréning ide ťažšie a rýchly úbytok na začiatku diéty je hlavne voda.',
    match: /sacharid|cukry|low carb|keto|ketodiet|bez prilohy/,
    answer: () =>
      '🍚 Sacharidy nie sú nepriateľ – sú hlavným palivom pre tréning a mozog. Priberá sa z nadbytku kalórií, nie z ryže.\n\nSiahaj po zemiakoch, ryži, ovsených vločkách, celozrnnom pečive, strukovinách a ovocí. Keto a low-carb fungujú len preto, že pri nich ľudia zjedia menej; ak ti vyhovujú, sú v poriadku, no nutné nie sú.'
  },
  {
    id: 'fiber',
    why: () => 'Vláknina spomalí trávenie, takže dlhšie zasýti, a živí dobré baktérie v čreve.',
    match: /vlaknin|zapch|traven/,
    answer: () =>
      '🥦 Vlákniny potrebuješ okolo 25–35 g denne – zasýti, pomáha tráveniu a drží stabilnú hladinu cukru.\n\nNajviac jej je v strukovinách, celozrnných obilninách, zelenine, ovocí, orechoch a semienkach. Pridávaj ju postupne a pi k tomu dosť vody.'
  }
];

/** Konkrétnejšie témy majú prednosť pred všeobecnými. */
export const TOPICS: Topic[] = [...MORE_TOPICS, ...BASE_TOPICS];

export function findTopic(text: string, first = false): Topic | null {
  return TOPICS.find(t => (!first || t.first) && t.match.test(text)) || null;
}

export const CAPABILITIES =
  '🤖 Som FitMind AI – tvoj tréner, ktorý beží priamo v tvojom zariadení.\n\n**Zapíšem ti do denníka**\n' +
  '  • jedlo a nápoje: „na raňajky som mal 2 vajcia a chlieb“\n  • jedlo len podľa opisu, bez váženia: „na obed veľký tanier guláša s knedľou“\n  • tisíce produktov zo slovenských a českých obchodov (databáza Open Food Facts)\n  • pohyb: „bol som behať 30 minút“\n  • váhu, spánok, náladu a stres: „vážim 82 kg“, „spal som 7 hodín“\n\n**Poradím ti**\n' +
  '  • „koľko mi dnes ostáva kalórií?“\n  • „čo si mám dať na večeru?“\n  • „jedálniček“, „jedálniček na týždeň“, „vegetariánsky jedálniček na 1800 kcal“\n  • „nákupný zoznam“ k týždennému jedálničku\n  • „zostav mi tréningový plán“\n  • „ako sa mi darilo tento týždeň?“\n  • „koľko kalórií má banán?“\n\nA odpoviem aj na otázky o chudnutí, svaloch, spánku či doplnkoch.';
