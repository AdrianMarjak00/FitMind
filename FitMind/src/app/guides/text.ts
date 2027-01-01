import type { Lang } from '../moves/words';
import type { SourceId } from './sources';

/** Mýtus, pravda, alebo sa to zatiaľ nevie. */
export type Verdict = 'myth' | 'true' | 'open';
type Both = Record<Lang, string>;
export interface Point { head: Both; text: Both; /** bez zdroja = zaužívaná rada a stránka to prizná */ src: SourceId[]; }
export interface Claim { claim: Both; verdict: Verdict; why: Both; src: SourceId[]; }
export interface Guide {
  id: string; en: string;
  title: Both; lead: Both;
  /** popisok každého pohľadu na figurínu a veta (alebo veta ku každej polohe) pod ním */
  views: Array<{ name: Both; note: Both[] }>;
  points: Point[]; claims: Claim[];
  /** kedy prestať a ísť k odborníkovi */
  stop: Both; stopSrc: SourceId[];
  extra?: 'run-plan' | 'next-weight';
}

const b = (sk: string, en: string): Both => ({ sk, en });
const p = (head: Both, text: Both, ...src: SourceId[]): Point => ({ head, text, src });
const c = (verdict: Verdict, claim: Both, why: Both, ...src: SourceId[]): Claim => ({ claim, verdict, why, src });
const v = (name: Both, ...note: Both[]) => ({ name, note });

const HEART = b('Pri bolesti na hrudi, závrate alebo nezvyčajnej dýchavičnosti prestaň. Ak to hneď neprejde, volaj 155. Ak máš chorobu srdca, si po operácii alebo v tehotenstve, začiatok najprv preber s lekárom.',
  'Stop if you get chest pain, dizziness or unusual shortness of breath. If it does not pass right away, call your emergency number (911 in the US). If you have a heart condition, had recent surgery or are pregnant, talk to your doctor before you start.');
const BACK = b('K lekárovi choď, keď bolesť chrbta nepoľaví po pár týždňoch alebo ti bráni v bežnom dni. Hneď volaj 155, ak ti tŕpnu alebo slabnú obe nohy, necítiš oblasť rozkroku, nevieš sa vymočiť alebo neudržíš moč či stolicu.',
  'See a doctor if back pain does not ease after a few weeks or stops you from doing everyday things. Get emergency help right away if both legs go numb or weak, you lose feeling around your groin, cannot pee, or lose bladder or bowel control.');

export const GUIDES: Guide[] = [
  {
    id: 'beh', en: 'running', title: b('Ako behať', 'How to run'),
    lead: b('Nemusíš behať ako z učebnice. Pár vecí však vie kolenám uľahčiť.', 'You do not need textbook form. A few things can make running easier on your knees.'),
    views: [
      v(b('Ľahký beh', 'Easy run'), b('Posúvaj počet krokov. Rýchlosť ostáva rovnaká, mení sa dĺžka kroku a miesto dopadu.', 'Move the step rate. Speed stays the same. Step length and landing spot change.')),
      v(b('Pridlhý krok', 'Overstriding'), b('Noha dopadá ďaleko pred telo a koleno je skoro vystreté. Každý krok ťa trochu pribrzdí.', 'The foot lands far in front with an almost straight knee. Every step slows you down a little.'))
    ],
    points: [
      p(b('Bež tak, aby sa dalo rozprávať', 'Run at a pace where you can talk'), b('Ak povieš len pár slov a musíš sa nadýchnuť, je to už vysoká námaha. Na ľahký beh spomaľ, pokojne aj do chôdze.', 'If you can say only a few words before taking a breath, the effort is already high. Slow down for an easy run. Walking is fine too.'), 'talk'),
      p(b('Skús o trochu kratšie kroky', 'Try slightly shorter steps'), b('Zrátaj si kroky za minútu a pridaj asi 5 %, napríklad zo 160 na 168. V meraní na 45 bežcoch pohltilo koleno pri +5 % krokov asi o 20 % menej energie a beh menej brzdil.', 'Count your steps for a minute and add about 5%, for example from 160 to 168. In tests on 45 runners, 5% more steps meant the knee absorbed about 20% less energy, and there was less braking.'), 'heider', 'cadence'),
      p(b('Dopad si nechaj taký, aký máš', 'Keep your natural foot strike'), b('Päta, stred alebo špička: nevie sa, že by jeden dopad chránil pred zranením lepšie. Kto dopadá na pätu a nič ho nebolí, nemá dôvod to meniť.', 'Heel, middle or forefoot: no landing style is known to protect you better. If you land on your heel and nothing hurts, there is no reason to change.'), 'anderson', 'burke'),
      p(b('Bež dopredu, nie hore', 'Run forward, not up'), b('Bežci, ktorí menej nadskakujú, míňajú na rovnakú rýchlosť v priemere menej energie. Je to súvislosť, nie dôkaz, že ti zmena pomôže.', 'Runners who bounce less use less energy at the same speed on average. This is a link, not proof that changing your form will help you.'), 'economy'),
      p(b('Uvoľni ramená a ruky', 'Relax your shoulders and arms'), b('Ramená nechaj dole, lakte zhruba v pravom uhle a päste povolené.', 'Keep your shoulders down, elbows at about a right angle and hands loose.'))
    ],
    claims: [
      c('myth', b('Správny bežec musí dopadať na špičku.', 'Good runners must land on the forefoot.'), b('Prehľad štúdií zmenu dopadu zdravému bežcovi neodporúča. Dopad na špičku záťaž neodstráni, len ju presunie ku členku a lýtku.', 'A review of studies does not recommend changing foot strike in uninjured runners. Forefoot landing does not remove the load. It moves it to the ankle and calf.'), 'anderson'),
      c('open', b('Kratšie a častejšie kroky ťa ochránia pred zranením.', 'Shorter, quicker steps will protect you from injury.'), b('Záťaž na koleno klesá, to sa meralo. Či preto býva menej zranení, treba ešte overiť väčšími štúdiami.', 'They lower the load on the knee, and that was measured. Whether that means fewer injuries still needs larger studies.'), 'heider', 'cadence'),
      c('myth', b('Topánky vybraté podľa tvaru chodidla zabránia zraneniam.', 'Shoes matched to your foot shape prevent injuries.'), b('V troch štúdiách so 7 203 ľuďmi to pravdepodobne neurobilo takmer žiadny rozdiel. Boli to však vojaci, nie rekreační bežci.', 'In three studies with 7,203 people it probably made little or no difference. They were soldiers though, not recreational runners.'), 'shoes')
    ],
    stop: HEART, stopSrc: []
  },
  {
    id: 'zacat-behat', en: 'start-running', title: b('Ako začať behať', 'How to start running'),
    lead: b('Začni minútou behu a minútou a pol chôdze. Za deväť týždňov sa dá dostať k polhodine.', 'Start with one minute of running and a minute and a half of walking. Nine weeks can take you to half an hour.'),
    views: [
      v(b('Beh', 'Run'), b('Pomaly, tak aby sa dala povedať celá veta.', 'Slow enough to say a full sentence.')),
      v(b('Chôdza', 'Walk'), b('Chôdza medzi úsekmi je súčasť plánu, nie zlyhanie.', 'Walking between runs is part of the plan, not a failure.'))
    ],
    extra: 'run-plan',
    points: [
      p(b('Trikrát do týždňa, medzi tým deň voľna', 'Three times a week with a rest day between'), b('Dni oddychu patria do plánu rovnako ako beh, pomáhajú predchádzať zraneniam.', 'Rest days belong to the plan as much as the runs do. They help prevent injuries.'), 'c25k'),
      p(b('Päť minút chôdze pred aj po', 'Walk five minutes before and after'), b('Rozohreješ sa a na konci sa v pokoji vydýchaš.', 'You warm up first and cool down calmly at the end.'), 'c25k'),
      p(b('Týždeň pokojne zopakuj', 'Feel free to repeat a week'), b('Keď bol ťažký, daj si ho ešte raz. Plán nie je preteky.', 'If a week felt hard, do it again. The plan is not a race.'), 'c25k'),
      p(b('Najdlhší beh predlžuj po troche', 'Extend your longest run little by little'), b('Keď už beháš pravidelne, drž jeden beh najviac o 10 % dlhší než tvoj najdlhší za posledných 30 dní. U 5 205 bežcov bolo pri väčšom skoku viac zranení z preťaženia.', 'Once you run regularly, keep any single run at most 10% longer than your longest run of the last 30 days. Among 5,205 runners, bigger jumps came with more overuse injuries.'), 'spike')
    ],
    claims: [
      c('myth', b('Keď prejdem do chôdze, beh sa neráta.', 'If I walk, it does not count as a run.'), b('Celý plán britského NHS na tom stojí. Chôdza z neho mizne až postupne.', 'The whole NHS plan is built on it. Walking fades out only gradually.'), 'c25k'),
      c('open', b('Stačí strážiť, koľko kilometrov mám za týždeň.', 'It is enough to watch my weekly distance.'), b('V tejto štúdii so zraneniami súvisel skok v jednom behu, nie zmena medzi týždňami. Je to jedno pozorovanie, nie pokus, takže to ešte nie je istota.', 'In this study, injuries were linked to a jump in a single run, not to week-to-week change. It is one observational study, so it is not certain yet.'), 'spike'),
      c('myth', b('Bolesť treba prebehnúť.', 'You should run through pain.'), b('Keď ti niečo nesedí, zastav. Plán počká.', 'If something does not feel right, stop. The plan can wait.'), 'c25k')
    ],
    stop: HEART, stopSrc: ['c25k']
  },
  {
    id: 'chodza', en: 'walking', title: b('Ako chodiť, aby to bol pohyb', 'How to make walking count'),
    lead: b('Chôdza je tréning, ktorý už vieš. Stačí pridať do kroku.', 'Walking is a workout you already know. Just pick up the pace.'),
    views: [v(b('Chôdza', 'Walk'), b('Okolo 100 krokov za minútu sa z prechádzky stáva stredná námaha. Zapni si zvuk krokov a skús ten rytmus.', 'At around 100 steps per minute, a stroll becomes moderate exercise. Turn on the step sound and try the rhythm.'))],
    points: [
      p(b('Skús 100 krokov za minútu', 'Aim for 100 steps per minute'), b('Zrátaj kroky za 15 sekúnd a vynásob štyrmi. Od stovky je to u väčšiny dospelých stredná námaha.', 'Count your steps for 15 seconds and multiply by four. From 100 up it is moderate effort for most adults.'), 'cadence100'),
      p(b('Over si to rečou', 'Check it by talking'), b('Rozprávať sa vieš, spievať už nie? To je správne tempo.', 'You can talk but singing is hard? That is the right pace.'), 'talk'),
      p(b('Mier na 150 až 300 minút týždenne', 'Aim for 150 to 300 minutes a week'), b('To je odporúčanie WHO pre strednú námahu. K tomu dvakrát do týždňa posilňovanie.', 'This is the WHO target for moderate activity. Add strength training twice a week.'), 'who'),
      p(b('Začni s tým, čo zvládneš', 'Start with what you can do'), b('Aj málo pohybu je lepšie než nijaký. Pridávaj postupne.', 'Some movement is better than none. Build up gradually.'), 'who')
    ],
    claims: [
      c('myth', b('Ak nedám 150 minút, nemá to zmysel.', 'If I do not reach 150 minutes, it is pointless.'), b('WHO hovorí opak: zdraviu prospieva aj menej, než je odporúčanie.', 'WHO says the opposite: less than the target still benefits your health.'), 'who'),
      c('open', b('100 krokov za minútu platí pre každého rovnako.', '100 steps per minute works the same for everyone.'), b('Je to dobrá pomôcka, no ľudia sa líšia. Pri starších ľuďoch je údajov málo, tam sa radšej riaď dychom.', 'It is a good rule of thumb, but people differ. There is little data on older adults, so go by your breathing instead.'), 'cadence100')
    ],
    stop: HEART, stopSrc: []
  },
  {
    id: 'drzanie-tela', en: 'posture', title: b('Ako sa držať', 'How to hold yourself'),
    lead: b('Jedna správna poloha pre každého neexistuje. Viac pomáha polohy striedať.', 'There is no single correct posture for everyone. Changing positions helps more.'),
    views: [
      v(b('V sede', 'Sitting'), b('Vzpriamene.', 'Upright.'), b('Opretý dozadu.', 'Leaning back.'), b('Uvoľnene dopredu. Aj to je na chvíľu v poriadku.', 'Relaxed forward. That is fine for a while too.')),
      v(b('V stoji', 'Standing'), b('Obe nohy rovnako.', 'Weight on both legs.'), b('Jedna noha vpredu.', 'One foot in front.'), b('Uvoľnene, váha na druhej nohe.', 'Relaxed, weight on the other leg.'))
    ],
    points: [
      p(b('Vyber si polohu, v ktorej ti je dobre', 'Pick a position that feels good'), b('Nie sú silné dôkazy, že jedna poloha je najlepšia alebo že vyhýbanie sa „zlým“ polohám zabráni bolesti chrbta.', 'There is no strong evidence that one posture is best, or that avoiding "bad" ones prevents back pain.'), 'posture'),
      p(b('Meň ju často', 'Change it often'), b('Opri sa, predkloň sa, postav sa. Ak ťa niečo ťahá, skús aj polohu, ktorej sa bežne vyhýbaš.', 'Lean back, lean forward, stand up. If something feels tight, try a position you usually avoid.'), 'posture'),
      p(b('Zakrivenie chrbta máme každý iné', 'Everyone has a different spine curve'), b('Bežné rozdiely v zakrivení s bolesťou výrazne nesúvisia. Porovnávať sa s obrázkom nemá zmysel.', 'Normal differences in spine shape are not strongly linked to pain. There is no point comparing yourself with a picture.'), 'posture'),
      p(b('Hýb sa počas celého týždňa', 'Keep moving all week'), b('150 až 300 minút strednej námahy a dvakrát posilňovanie. Chrbát je stavaný na pohyb a záťaž.', '150 to 300 minutes of moderate activity plus two strength sessions. Your back is built for movement and load.'), 'who', 'posture')
    ],
    claims: [
      c('myth', b('Kto sa hrbí, zničí si chrbát.', 'Slouching ruins your back.'), b('Chrbtica je odolná a zvládne veľa polôh. Silný dôkaz, že hrbenie samo spôsobuje bolesť krížov, chýba.', 'The spine is robust and copes with many positions. Strong evidence that slouching itself causes low back pain is missing.'), 'posture'),
      c('open', b('Predsunutá hlava spôsobuje bolesť krku.', 'A forward head causes neck pain.'), b('Dospelí s bolesťou krku ju mávali viac predsunutú, dospievajúci nie. Štúdie však merali len raz, takže nevedno, čo bolo skôr.', 'Adults with neck pain tended to have it more, teenagers did not. The studies measured people only once, so we cannot tell what came first.'), 'neck'),
      c('myth', b('Sedieť dlhšie ako 30 minút je nebezpečné.', 'Sitting for over 30 minutes is dangerous.'), b('Samo osebe nie. Zmeniť polohu a prejsť sa je aj tak dobrý nápad.', 'Not in itself. Changing position and taking a walk is still a good idea.'), 'posture')
    ],
    stop: BACK, stopSrc: ['back']
  },
  {
    id: 'pocitac', en: 'desk', title: b('Ako sedieť pri počítači', 'How to set up your desk'),
    lead: b('Nastav si stôl tak, aby sa netrebalo naťahovať. Potom z neho pravidelne vstávaj.', 'Set up your desk so you do not have to reach. Then get up from it regularly.'),
    views: [
      v(b('Nastavený stôl', 'Good setup'), b('Horný okraj obrazovky je vo výške očí, asi na dĺžku ruky.', 'The top of the screen is at eye level, about an arm’s length away.')),
      v(b('Notebook na stole', 'Laptop on the desk'), b('Obrazovka je nízko, hlava ide za ňou. Na chvíľu to nevadí, na celý deň si ho podlož.', 'The screen is low and your head follows it. Fine for a short while. Raise it for a full day.'))
    ],
    points: [
      p(b('Obrazovka vo výške očí', 'Screen at eye level'), b('Daj ju rovno pred seba, asi na dĺžku ruky, horný okraj vo výške očí.', 'Place it straight ahead, about an arm’s length away, with the top edge at eye level.'), 'desk'),
      p(b('Klávesnica tesne pod lakťami', 'Keyboard just below your elbows'), b('Ramená ostanú voľne dole. Myš maj v línii s lakťom.', 'Your shoulders stay relaxed. Keep the mouse in line with your elbow.'), 'desk'),
      p(b('Chrbát opretý, pod kolenami medzera', 'Back supported, a gap behind your knees'), b('Medzi sedadlom a kolenom nechaj 2 až 3 cm. Ak ti opierka nesedí, pomôže vankúš.', 'Leave 2 to 3 cm (about an inch) between the seat and your knees. A cushion helps if the backrest does not fit.'), 'desk'),
      p(b('Notebook podlož', 'Raise your laptop'), b('Stačí stojan alebo knihy a k nemu samostatná klávesnica a myš.', 'A stand or some books will do, plus a separate keyboard and mouse.'), 'desk'),
      p(b('5 až 10 minút pauza každú hodinu', 'A 5 to 10 minute break every hour'), b('Vstaň, prejdi sa alebo sa aspoň ponaťahuj.', 'Stand up, walk around or at least stretch.'), 'breaks')
    ],
    claims: [
      c('myth', b('Jedna dlhá prestávka je lepšia ako viac krátkych.', 'One long break is better than several short ones.'), b('Britský úrad pre bezpečnosť práce radí krátke a časté: radšej 5 až 10 minút za hodinu než 20 minút za dve.', 'The UK safety regulator prefers short and frequent: 5 to 10 minutes every hour rather than 20 minutes every two.'), 'breaks'),
      c('myth', b('Keď sedím dokonale, prestávky nepotrebujem.', 'If I sit perfectly, I do not need breaks.'), b('Nastavenie stola je na pohodlie. Zmenu polohy ti nenahradí.', 'Desk setup is about comfort. It does not replace changing position.'), 'breaks', 'posture')
    ],
    stop: BACK, stopSrc: ['back']
  },
  {
    id: 'zdvihanie', en: 'lifting', title: b('Ako dvíhať ťažké veci', 'How to lift heavy things'),
    lead: b('Nákup, krabica, skriňa. Najviac pomôže držať to blízko pri tele.', 'Groceries, a box, a cabinet. What helps most is keeping it close to your body.'),
    views: [
      v(b('Blízko pri tele', 'Close to you'), b('Postav sa tesne k nemu a mierne pokrč kolená aj boky.', 'Stand close and bend your knees and hips a little.'), b('Dvíhaj plynulo, bez trhnutia.', 'Lift smoothly without jerking.'), b('Drž ho pri páse a pozeraj sa dopredu.', 'Hold it at your waist and look ahead.')),
      v(b('Ďaleko od tela', 'Far from you'), b('Náklad je ďaleko, musíš sa zaň načahovať.', 'The load is far away and you have to reach for it.'), b('Čím ďalej je, tým ťažšie ho chrbát udrží.', 'The farther it is, the harder your back has to work.'), b('Na vystretých rukách ho dlho neudržíš.', 'You cannot hold it for long at arm’s length.'))
    ],
    points: [
      p(b('Najprv si premysli cestu', 'Plan the way first'), b('Kam to nesieš, čo zavadzia a kto ti pomôže.', 'Where it goes, what is in the way and who can help.'), 'handling'),
      p(b('Pritiahni si to k pásu', 'Bring it to your waist'), b('Ťažšiu stranu daj k sebe. Čo je ďaleko, najprv prisuň.', 'Keep the heavier side next to you. Slide it closer first if it is out of reach.'), 'handling'),
      p(b('Nohy od seba, jedna trochu vpredu', 'Feet apart, one slightly ahead'), b('Na začiatku mierne ohni chrbát, boky aj kolená. Hlboký drep netreba.', 'Bend your back, hips and knees slightly at the start. No deep squat needed.'), 'handling'),
      p(b('Otáčaj sa nohami', 'Turn with your feet'), b('Trup pri dvíhaní nevytáčaj a nenakláňaj do strany.', 'Do not twist or lean sideways while lifting.'), 'handling'),
      p(b('Dvíhaj len to, čo zvládneš', 'Lift only what you can manage'), b('Keď váhaš, zavolaj si niekoho alebo náklad rozdeľ.', 'If you are not sure, ask for help or split the load.'), 'handling')
    ],
    claims: [
      c('open', b('Ohnutý chrbát pri dvíhaní znamená zranenie.', 'Lifting with a bent back means injury.'), b('Prehľad 12 štúdií so 697 ľuďmi súvislosť nenašiel. Skúmali sa však bremená len do 12 kg, pri ťažkých to nikto nevie. S činkou preto drž chrbát pevný.', 'A review of 12 studies with 697 people found no link. But the loads were only up to 12 kg (26 lb), so nobody knows about heavy ones. Keep your back firm with a barbell.'), 'flex'),
      c('myth', b('Jediný bezpečný spôsob je drep s rovným chrbtom.', 'The only safe way is to squat with a straight back.'), b('Nácvik dvíhania z drepu bolesti krížov preukázateľne nepredchádza. Jeden spôsob nesedí na každú situáciu.', 'Training people to squat-lift has not been shown to prevent back pain. No single technique fits every situation.'), 'lifting')
    ],
    stop: BACK, stopSrc: ['back']
  },
  {
    id: 'rozcvicka', en: 'warm-up', title: b('Ako sa rozcvičiť', 'How to warm up'),
    lead: b('Šesť minút pohybu, ktorý sa podobá na to, čo ideš robiť.', 'Six minutes of movement similar to what you are about to do.'),
    views: [
      v(b('1. Rýchla chôdza', '1. Brisk walk'), b('Tri minúty, kým sa nezahreješ. Dá sa aj pochodovať na mieste.', 'Three minutes until you feel warm. Marching on the spot works too.')),
      v(b('2. Ramená', '2. Shoulders'), b('Dvakrát po desať krúžení.', 'Two sets of ten rolls.')),
      v(b('3. Drepy', '3. Squats'), b('Desať, najprv len do polovice.', 'Ten, only halfway down at first.')),
      v(b('4. Výpady', '4. Lunges'), b('Niekoľko krokov, keď ideš behať alebo cvičiť nohy.', 'A few steps if you are going to run or train legs.'))
    ],
    points: [
      p(b('Aspoň 6 minút', 'At least 6 minutes'), b('Pochod na mieste, zdvihy kolien, krúženie ramenami a plytké drepy.', 'Marching on the spot, knee lifts, shoulder rolls and shallow knee bends.'), 'warm'),
      p(b('Pred tréningom strečing v pohybe', 'Stretch in motion before training'), b('Dynamický strečing tesne pred výkonom ho mierne zlepšil. Dlhá výdrž ho skôr zhoršila.', 'Dynamic stretching right before activity improved performance a little. Long holds tended to reduce it.'), 'behm'),
      p(b('Výdrž nechaj krátku', 'Keep holds short'), b('Do 60 sekúnd na jeden sval je vplyv na silu zanedbateľný.', 'Up to 60 seconds per muscle has only a trivial effect on strength.'), 'chaabene'),
      p(b('Prvú sériu daj ľahkú', 'Make the first set light'), b('Pri posilňovaní začni rovnakým cvikom s malou váhou.', 'For strength training, start with the same exercise and a small weight.')),
      p(b('Rozcvičuj sa zakaždým', 'Warm up every time'), b('Programy s posilňovaním, rovnováhou a doskokmi fungovali skôr vtedy, keď ich ľudia robili dlhšie ako tri mesiace.', 'Programmes with strength, balance and landing drills were more likely to work when people kept them up for over three months.'), 'herman')
    ],
    claims: [
      c('true', b('Dlhý strečing tesne pred tréningom ti uberie silu.', 'Long stretching right before training costs you strength.'), b('Nad 60 sekúnd na sval klesla sila a výbušnosť asi o 4 až 7,5 %. Dlhšie výdrže si nechaj na koniec.', 'Over 60 seconds per muscle, strength and power dropped by about 4 to 7.5%. Save long holds for the end.'), 'chaabene'),
      c('open', b('Strečing ťa ochráni pred zranením.', 'Stretching protects you from injury.'), b('Na zranenia celkovo nemala výdrž jasný vplyv. Autori pripúšťajú, že v rozcvičke môže znížiť počet svalových.', 'Static stretching had no clear effect on injuries overall. The authors think it may reduce muscle injuries as part of a warm-up.'), 'behm')
    ],
    stop: HEART, stopSrc: []
  },
  {
    id: 'dychanie', en: 'breathing', title: b('Ako dýchať pri cvičení', 'How to breathe when lifting'),
    lead: b('Vydýchni, keď je to ťažké. Dych nezadržiavaj.', 'Breathe out on the hard part. Do not hold your breath.'),
    views: [
      v(b('Tlak nad hlavu', 'Overhead press'), b('Hore výdych, dole nádych. Dýchaj s figurínou.', 'Breathe out going up, in coming down. Breathe along.')),
      v(b('Drep', 'Squat'), b('Dole nádych, pri vstávaní výdych.', 'Breathe in going down, out as you stand up.')),
      v(b('Klik', 'Push-up'), b('Dole nádych, pri vytlačení výdych.', 'Breathe in going down, out as you push up.'))
    ],
    points: [
      p(b('Výdych pri námahe', 'Breathe out with effort'), b('Keď dvíhaš, tlačíš alebo vstávaš, vydychuj.', 'Breathe out as you lift, push or stand up.'), 'bhf'),
      p(b('Dych nezadržiavaj', 'Do not hold your breath'), b('Zadržaný dych môže zvýšiť krvný tlak.', 'Holding your breath can raise your blood pressure.'), 'bhf'),
      p(b('Nevieš normálne rozprávať? Pauza', 'Cannot talk normally? Take a break'), b('Chvíľu si oddýchni a pokračuj, až keď sa upokojíš.', 'Rest for a moment and continue once you have settled.'), 'bhf'),
      p(b('Rátaj nahlas', 'Count out loud'), b('Kto pri opakovaniach ráta, ten dych nezadrží.', 'If you count your reps aloud, you cannot hold your breath.'))
    ],
    claims: [
      c('open', b('Bez zadržania dychu zdvihnem menej.', 'I lift less if I do not hold my breath.'), b('V malej štúdii s 20 netrénovanými ľuďmi bola sila pri výdychu podobná. Merala sa však pri tlaku na mieste, nie s činkou.', 'In a small study of 20 untrained people, force was similar when breathing out. It was measured pushing against a fixed point though, not with a barbell.'), 'ikeda'),
      c('myth', b('S vysokým tlakom sa posilňovať nesmie.', 'You must not lift with high blood pressure.'), b('Podľa kardiológov je posilňovanie u dospelých vo všeobecnosti bezpečné a tlak pomáha znižovať. Ak sa na tlak liečiš, začiatok preber s lekárom.', 'Cardiologists say strength training is generally safe for adults and helps lower blood pressure. If you are treated for it, talk to your doctor before you start.'), 'aha')
    ],
    stop: HEART, stopSrc: []
  },
  {
    id: 'fitko', en: 'first-gym', title: b('Ako začať vo fitku', 'How to start at the gym'),
    lead: b('Dvakrát do týždňa celé telo. Viac na začiatok nepotrebuješ.', 'Full body twice a week. That is all you need to begin.'),
    views: [
      v(b('Nohy', 'Legs'), b('Drep. Začni s prázdnou tyčou alebo bez nej.', 'Squat. Start with an empty bar or none.')),
      v(b('Chrbát', 'Back'), b('Príťah kladky v sede.', 'Seated cable row.')),
      v(b('Prsia', 'Chest'), b('Bench press. Popros niekoho, nech ťa istí.', 'Bench press. Ask someone to spot you.'))
    ],
    extra: 'next-weight',
    points: [
      p(b('Dvakrát týždenne všetky veľké svaly', 'All major muscles twice a week'), b('Nohy, chrbát, prsia, ramená, ruky a brucho.', 'Legs, back, chest, shoulders, arms and core.'), 'acsm', 'who'),
      p(b('Na začiatok 1 séria po 8 až 12', 'Start with 1 set of 8 to 12'), b('Vyber 8 až 10 cvikov. Keď to pôjde, pridaj druhú a tretiu sériu, na silu sa odporúčajú 2 až 3.', 'Pick 8 to 10 exercises. When it feels good, add a second and third set. For strength, 2 to 3 are recommended.'), 'aha', 'acsm'),
      p(b('Pridávaj po 2 až 10 %', 'Add 2 to 10%'), b('Až keď spravíš o jedno či dve opakovania viac, než bol plán.', 'Only once you can do one or two reps more than planned.'), 'acsm09'),
      p(b('Cvič v celom rozsahu', 'Use the full range'), b('Na silu sa odporúča plný pohyb. Keď ho nevieš dotiahnuť, uber váhu.', 'A full movement is recommended for strength. If you cannot finish it, use less weight.'), 'acsm'),
      p(b('Vyber si, čo vydržíš robiť', 'Pick what you will stick with'), b('Stroje alebo voľné činky, doma alebo vo fitku. Pravidelnosť je dôležitejšia než dokonalý plán.', 'Machines or free weights, home or gym. Consistency matters more than a perfect plan.'), 'acsm')
    ],
    claims: [
      c('myth', b('Každú sériu treba dať do úplného vyčerpania.', 'Every set must go to failure.'), b('Cvičenie do zlyhania neprinieslo spoľahlivo viac sily ani svalov.', 'Training to failure did not reliably add strength or muscle.'), 'acsm'),
      c('myth', b('Svaly rastú len z ťažkých váh.', 'Muscles grow only from heavy weights.'), b('Medzi 30 a 100 % maxima nebol v raste svalov rozdiel. Na silu sú ťažšie váhy lepšie.', 'Muscle growth did not differ between 30 and 100% of max. Heavier weights are better for strength.'), 'acsm'),
      c('myth', b('Ak necvičím veľa, nemá to cenu.', 'If I do not train a lot, it is not worth it.'), b('Najväčší rozdiel pre zdravie je medzi ničím a trochou. Srdcu najviac pomáhalo 30 až 60 minút týždenne.', 'The biggest health gain is from nothing to a little. 30 to 60 minutes a week helped the heart most.'), 'aha')
    ],
    stop: HEART, stopSrc: []
  }
];

export const guideById = (id: string): Guide | undefined => GUIDES.find(g => g.id === id || g.en === id);

/** Manuál k položke z tréningového plánu, ktorá nie je cvik s ukážkou. */
export function guideFor(name: string): Guide | undefined {
  const text = name.toLowerCase();
  return guideById(/^rozcvi/.test(text) ? 'rozcvicka' : /^(rýchla )?chôdza/.test(text) ? 'chodza' : '');
}

/** Beh a chôdza v minútach podľa plánu NHS Couch to 5K. Kladné číslo je beh, záporné chôdza; dni v týždni, ktoré sú rovnaké, sú raz. */
const times = (n: number, run: number, walk: number): number[] => [...Array.from({ length: n }, () => [run, -walk]).flat(), run];
export const RUN_PLAN: number[][][] = [
  [times(7, 1, 1.5)],
  [times(5, 1.5, 2)],
  [[1.5, -1.5, 3, -3, 1.5, -1.5, 3]],
  [[3, -1.5, 5, -2.5, 3, -1.5, 5]],
  [[5, -3, 5, -3, 5], [8, -5, 8], [20]],
  [[5, -3, 8, -3, 5], [10, -3, 10], [25]],
  [[25]], [[28]], [[30]]
];

/** Ďalšia váha podľa ACSM: o 2–10 % viac, ale až keď človek zvládne aspoň o jedno opakovanie nad plán. Zaokrúhlené na pol kila;
 * pri ľahkých činkách je aj to priveľa, vtedy radšej pridať opakovania (`reps`). */
export function nextWeight(kg: number, goal: number, done: number): { from: number; to: number } | 'same' | 'reps' {
  if (done <= goal) return 'same';
  const half = (x: number, up: boolean) => (up ? Math.ceil : Math.floor)(x * 2 - (up ? 1e-6 : -1e-6)) / 2;
  const from = half(kg * 1.02, true);
  const to = half(kg * 1.1, false);
  return from > to ? 'reps' : { from, to };
}
