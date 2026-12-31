/**
 * Databáza pohybových aktivít. MET = násobok pokojového výdaja energie;
 * spálené kcal ≈ MET × hmotnosť (kg) × čas (h).
 */

export interface ActivityItem {
  name: string;
  aliases: string[];
  met: number;
  /** Predvolené trvanie v minútach, keď ho používateľ neuvedie. */
  defaultMin: number;
  /** Bežné tempo v km/h – na prepočet "5 km" na minúty. */
  speed?: number;
}

function a(name: string, aliases: string, met: number, defaultMin: number, speed?: number): ActivityItem {
  return { name, aliases: aliases.split('|'), met, defaultMin, speed };
}

export const ACTIVITIES: ActivityItem[] = [
  a('Beh', 'bezel|bezela|bezeli|bezali|behali|zabehali|beham|behavam|bezecky|joggoval|beh|behat|behal|behala|bezal|bezala|bezat|zabehal|zabehala|zabehol|zabehla|prebehol|prebehla|odbehal|odbehala|odbehol|odbehla|jogging|bezecky pas|behanie|bezkal|polmaraton|maraton|polmaratone|maratone|odbehnute|odbehnutych|nabehane|nabehanych|zabehnute|zabehnutych', 9.8, 30, 10),
  a('Chôdza', 's kocikom|s kocarikom|kocikovanie|s palickami|nordic walking|severska chodza|chodza|chodze|prejst sa|vychadzka|vychadzke|prochazka|prochazku|prochazce|spacir|spacirovat|spaciroval|spacirovala|korzovat|peso|pesky|so psom|s psom|so psikom|s havkom|vencil|vencila|vencit|presiel sa|presla sa|poprechadzal|poprechadzala|prechadzka|prechadzal|prechadzala|nachodene|nachodenych|prejdene|prejdenych|kracal|kracala|isiel pesi|pesi|krokov|venčenie|venceni', 3.5, 40, 5),
  a('Hry s deťmi', 'nahanali|nahanacka|nahanacku|skovavacka|skovavacku|hrali sa s detmi|na trampoline|trampolina', 5, 30),
  a('Turistika', 'vyslapali|vysliapali|vyslapala|vysliapala|vyslapal|vysliapal|turistika|tura|turu|vystup|vylet do hor', 6, 120, 4),
  a('Bicykel', 'bike|bajk|bicigel|bicigli|bicygel|bicygli|bic|bajku|bajkoval|bajkovala|na kole|cestak|horsky bicykel|e bike|ebike|elektrobicykel|bicykel|bicykloval|bicyklovala|najazdene|najazdenych|bajk|cyklistika|bicyklovanie|na bicykli', 7.5, 45, 20),
  a('Rotopéd', 'rotoped|stacionarny bicykel', 7, 30, 22),
  a('Spinning', 'spinning|spining|spinningu|spin bike|indoor cycling', 8.5, 45),
  a('Plávanie', 'plavanie|plavali|zaplaval|zaplavala|zaplavat|odplaval|odplavala|plaval|plavala|plavat|odplavane|odplavanych|zaplavane|bazen|plavaren', 7, 40, 2),
  a('Silový tréning', 'posilovat|posilnovat|posilovanie|posiloval|posilovala|posilovna|posilovne|posilovni|posilke|posilku|posilki|fitku|fitka|gymu|vahy v posilke|bodypump|kettlebell|kettlebely|silovka|silovku|posilnovna|posilka|posilnoval|posilnovala|posilnovanie|fitko|fitnes|fitness|gym|silovy trening|cinky|cinkami|trening|cvicil|cvicila|odcvicil|odcvicila|cvicenie|workout', 5, 60),
  a('Kalistenika', 'kliky|klikov|drepy|drepov|brusaky|brusakov|zhyby|zhybov|plank|kalistenika|cvicenie s vlastnou vahou|angličáky|anglicaky', 5, 20),
  a('HIIT', 'hiit|intervalovy trening|intervaly|kruhovy trening|tabata|kruhac|kruhacik', 9, 25),
  a('CrossFit', 'crossfit|krosfit', 9, 45),
  a('Joga', 'power joga|jogovanie|joga|jogu|jogy|yoga', 2.8, 45),
  a('Pilates', 'pilates', 3, 45),
  a('Strečing', 'strecing|stretching|natahovanie|rozcvicka|mobilita|strecoval|strecovala|strecovanie|natahoval|natahovala|stretchoval|stretchovala', 2.3, 15),
  a('Futbal', 'futbalovy zapas|futbalovom zapase|futbalovy trening|zahral futbal|kopal|futbal|futbale|fotbal|futsal', 8, 60),
  a('Basketbal', 'basketbalovy zapas|basketbalovy trening|basketbal|basket', 7, 60),
  a('Volejbal', 'volejbalovy zapas|volejbalovy trening|volejbal', 4, 60),
  a('Hokej', 'hokejovy zapas|hokejovy trening|hokej|hokeji|hokejom', 8, 60),
  a('Tenis', 'tenisovy zapas|tenis|tenise', 7, 60),
  a('Bedminton', 'bedminton|badminton', 5.5, 45),
  a('Squash', 'squash|skvos', 9, 45),
  a('Stolný tenis', 'stolny tenis|pingpong|ping pong', 4, 45),
  a('Zumba', 'zumba|zumbu|zumbe|zumby', 6, 60),
  a('Tanec', 'tanec|tancoval|tancovala|tancovanie|tancovacka|tancovacke|aerobik|aerobiku|balet|salsa kurz', 5.5, 45),
  a('Box', 'jiu jitsu|bjj|taekwondo|aikido|box|boxoval|boxovala|kickbox|bojove sporty|mma|karate|judo', 9, 45),
  a('Švihadlo', 'svihadlo|skakanie cez svihadlo', 11, 10),
  a('Korčuľovanie', 'klzisko|klzisku|korculovat|korculovacka|korculovanie|korculoval|korculovala|korcule|inline', 7, 45, 14),
  a('Lyžovanie', 'svah|svahu|zjazdovka|zjazdovke|lyze|lyziach|lyzovacke|snowboarde|snowboardoval|snowboardovala|skialp|skialpy|bezkach|lyzovanie|lyzoval|lyzovala|lyzovacka|snowboard|bezky', 6, 120),
  a('Veslovanie', 'veslovanie|veslar|trenazer veslovaci|veslovaci trenazer|veslo|vesle|vesloval|veslovala', 7, 20),
  a('Eliptický trenažér', 'eliptical|orbitrek|elipticky trenazer|elipsa|elipse', 6, 30),
  a('Stepper', 'stepper|steper|stepovanie|schodiskovy trenazer', 6, 20),
  a('Lezenie', 'boulderoval|boulderovala|lezeckej stene|liezol|liezla|lezenie|lezecka stena|boulder|bouldering', 8, 60),
  a('Odhŕňanie snehu', 'odhadzoval|odhadzovala|odhadzovanie snehu|odhadzovanie|odhrnal|odhrnala|odhrnanie snehu|odhrnovanie|odpratal sneh|odpratavanie snehu|lopatoval|lopatovala', 5.3, 30),
  a('Sánkovanie', 'sankovanie|sankoval|sankovala|sankovali|sankovacka|sankovacke|sankovat|bobovali|bobovacka', 6, 60),
  a('Florbal', 'florbalovy zapas|florbalovy trening|florbal|florbale|florbalu|hokejbal', 8, 60),
  a('Hádzaná', 'hadzanarsky zapas|hadzana|hadzanu|hadzanej', 8, 60),
  a('Padel', 'padel|padelu|pickleball', 6, 60),
  a('Kolobežka', 'kolobezka|kolobezke|kolobezku', 6, 40, 14),
  a('Bowling', 'bowling|bowlingu', 3, 90),
  a('TRX', 'trx', 5.5, 40),
  a('Upratovanie', 'upratovanie|upratovala|upratoval|poupratoval|poupratovala|vysaval|vysavala|vysavanie|umyval|umyvala okna|umyvanie okien|domace prace', 3.3, 45),
  a('Rúbanie dreva', 'porubal|porubala|narubal|narubala|nastiepal|nastiepala|stiepala|rubal|rubala|rubanie|rubanie dreva|stiepal|stiepanie dreva', 6, 45),
  a('Sťahovanie', 'stahoval nabytok|stahovanie|nosil nabytok|prenasanie nabytku', 5.5, 60),
  a('Schody', 'schody|chodenie po schodoch|vybehol schody', 7, 10),
  a('Aqua aerobik', 'aquaaerobik|aqua aerobik|akvaaerobik', 5, 45),
  a('Golf', 'golf|golfe', 4.5, 120),
  a('Jazda na koni', 'jazda na koni|jazdenie na koni', 5.5, 60),
  a('Paddleboard', 'paddleboard|padlbord|kajak|kanoe|splav', 5, 60),
  a('Práca v záhrade', 'zahrada|zahradke|zahrade|kosenie|kosil|kosila|rylovanie|ryloval|okopaval|okopavala|okopavanie|hrabal|hrabala|sadil|sadila', 4.3, 60)
];
