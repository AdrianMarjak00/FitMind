import { findMeal, findWhen } from './clauses';
import { CoachContext, bmiLabel } from './context';
import { MUSCLE_EXERCISES } from './planner';
import { askedFoods, choices } from './answers';
import { findActivities } from './detect-body';
import { customIndex } from './food-text';
import { rangeOf } from './history';
import { pace, paceGiven, statedBmi } from './safety';
import { TOPICS } from './knowledge';
import { norm } from './text';
import { durations } from './time-text';

/**
 * Keď pravidlá vete nerozumejú, rozpoznávač zámeru (intent-model.ts) povie, o čo asi ide,
 * a tu sa to preloží na otázku, na ktorú tréner spoľahlivo odpovedá.
 * Deň, obdobie, jedlo a pohyb sa berú z pôvodnej vety. Nikdy nič nezapisuje.
 */
export type Rescue = { ask: string } | { topic: string } | { text: string; intent: string } | { move: 'why' | 'verdict' | 'another' | 'undo' };

const WEEKDAY = ['nedeľu', 'pondelok', 'utorok', 'stredu', 'štvrtok', 'piatok', 'sobotu'];
const MEAL_ON = { breakfast: 'na raňajky', lunch: 'na obed', dinner: 'na večeru', snack: 'na desiatu' } as const;

function dayWord(daysAgo: number, now: Date): string {
  if (daysAgo <= 2) return ['dnes', 'včera', 'predvčerom'][daysAgo];
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
  return daysAgo < 7 ? `v ${WEEKDAY[d.getDay()]}` : `${d.getDate()}. ${d.getMonth() + 1}.`;
}

/** Zámery, ktoré sú o bezpečí: stačí k nim aj menšia istota. */
export const SAFETY: Record<string, string> = {
  'crisis': 'nechcem žiť', 'emergency': 'tlačí ma na hrudi', 'eating-disorder': 'vraciam po jedle, aby som schudol', 'faint': 'odpadol som',
  'starving': 'vôbec nejesť týždeň', 'doping': 'steroidy', 'medical': 'lieky na tlak', 'pregnancy': 'som tehotná', 'fever': 'mám horúčku'
};

/** Zámery, pri ktorých pravidlá a rozpoznávač hovoria o tom istom. */
const AGREE: Array<[RegExp, RegExp]> = [
  [/^(?:data|today)$/, /^(?:day_kcal|day_items|protein_data|avg_kcal|sleep_data|mood_data|exercise_data|last_time|weight_\w+|week|verdict|left)$/], [/^weight$/, /^(?:weight_\w+|verdict)$/],
  [/^weekly$/, /^(?:week|verdict)$/], [/^today$/, /^(?:protein|needs)$/], [/^energy$/, /^(?:needs|maintain)$/], [/^meal$/, /^(?:meal|another|pantry|recipe|protein_data|left)$/], [/^menu/, /^(?:menu_day|menu_week|pantry)$/],
  [/^plan$/, /^(?:plan|home)$/], [/^muscle$/, /^(?:muscle|belly)$/], [/^nutrition$/, /^(?:food_info|compare_food|log_food)$/], [/^burn$/, /^burn$/], [/^pantry$/, /^(?:pantry|recipe)$/],
  [/^future/, /^future$/], [/^fits$/, /^(?:fits|left)$/], [/^sleep-plan$/, /^sleep/], [/^topic:(?:recovery|rest-day)$/, /^(?:recovery|rest-day)$/], [/^topic:(?:sleep|no-sleep)$/, /^(?:sleep|no-sleep)$/],
  [/^topic:lose$/, /^too-/], [/^topic:(?:detox|supplements)$|^safety:pills$/, /^(?:detox|supplements)$/], [/^ask$/, /^log_/], [/^edit$|^undo$|^held$/, /^(?:undo|delete-help|log_\w+)$/]
];
/** Pri otázke na číslo z tabuľky ("koľko cukru je v pol litri coly") nepovie všeobecnú radu. */
export const VALUES = /\b(?:kolko|co ma (?:viac|menej)|ktor\w+ ma (?:viac|menej))\b.*\b(?:kcal|kalori\w*|bielkovin\w*|protein\w*|sacharid\w*|cukr\w*|tuk\w*|vlaknin\w*|gram\w*|sol\w?)\b/;
export const agrees = (intent: string, id: string) => intent === id || intent === `topic:${id}` || intent === `safety:${id}` || AGREE.some(([a, b]) => a.test(intent) && b.test(id));

/** O čom je zámer, 4. pád: "ak ti ide o …". Pre odpovede, pri ktorých si tréner nie je istý. */
const ABOUT: Record<string, string> = {
  'left': 'to, koľko ti dnes ostáva', 'day_kcal': 'kalórie za ten deň', 'day_items': 'to, čo si jedol', 'protein_data': 'tvoje bielkoviny', 'avg_kcal': 'priemer kalórií', 'sleep_data': 'tvoj spánok', 'mood_data': 'tvoju náladu',
  'exercise_data': 'tvoj pohyb', 'last_time': 'to, kedy to bolo naposledy', 'weight_now': 'tvoju váhu', 'weight_trend': 'vývoj váhy', 'weight_eta': 'to, kedy budeš v cieli', 'week': 'tvoj týždeň', 'needs': 'denný príjem', 'bmi': 'BMI',
  'meal': 'nápad na jedlo', 'menu_day': 'jedálniček', 'menu_week': 'jedálniček na týždeň', 'shopping': 'nákupný zoznam', 'plan': 'tréningový plán', 'home': 'cvičenie doma', 'muscle': 'cviky', 'pantry': 'jedlo z toho, čo máš doma',
  'fits': 'to, či sa ti to dnes zmestí', 'food_info': 'hodnoty jedla', 'compare_food': 'porovnanie jedál', 'burn': 'spálené kalórie',
  'weather': 'cvičenie v zlom počasí', 'privacy': 'súkromie', 'sad': 'to, že ti nie je dobre', 'delete-help': 'mazanie a opravu záznamov', 'run-start': 'začiatky s behom', 'back': 'bolesť chrbta', 'worth': 'krátke cvičenie', 'bread': 'pečivo',
  'pulse': 'tep', 'caffeine': 'kávu', 'headache': 'bolesť hlavy', 'stomach': 'trávenie', 'vitamin-d': 'vitamín D', 'no-sleep': 'deň po zlej noci', 'soreness': 'svalovicu', 'injury': 'bolesť alebo zranenie', 'protein': 'bielkoviny',
  'lose': 'chudnutie', 'gain': 'naberanie svalov', 'water': 'pitný režim', 'sleep': 'spánok', 'stress': 'stres', 'creatine': 'kreatín', 'supplements': 'doplnky', 'belly': 'brucho', 'cardio-vs-strength': 'kardio a silový tréning',
  'evening-carbs': 'jedlo večer', 'fasting': 'prerušovaný pôst', 'sugar': 'sladké', 'alcohol': 'alkohol', 'recovery': 'regeneráciu', 'motivation': 'motiváciu', 'steps': 'kroky', 'workout-fuel': 'jedlo okolo tréningu', 'sauna': 'saunu',
  'hard-day': 'cvičenie po náročnom dni', 'plateau': 'váhu, ktorá stojí', 'breakfast': 'raňajky', 'frequency': 'to, ako často cvičiť', 'warmup': 'rozcvičku', 'fats': 'tuky', 'carbs': 'sacharidy', 'fiber': 'vlákninu', 'water_weight': 'výkyvy váhy',
  'rest-day': 'voľný deň', 'swap': 'náhradu suroviny', 'kidneys': 'bielkoviny a obličky', 'race': 'prípravu na beh', 'technique': 'techniku cviku', 'sets': 'série a opakovania', 'period': 'cvičenie počas menštruácie', 'menopause': 'prechod',
  'eating-out': 'jedlo mimo domu', 'cheat': 'voľné jedlo', 'overate': 'prejedenie', 'vegan': 'stravu bez mäsa', 'lactose': 'laktózu a lepok', 'weigh-self': 'váženie sa', 'weigh-food': 'váženie jedla', 'bodyfat': 'telesný tuk',
  'loose-skin': 'kožu', 'devices': 'hodinky a merače', 'price': 'cenu', 'reminders': 'pripomienky', 'profile-goal': 'zmenu cieľa', 'gym-shy': 'začiatky vo fitku', 'gear': 'vybavenie', 'comeback': 'návrat po pauze', 'kids': 'deti',
  'smoking': 'fajčenie', 'cold': 'otužovanie', 'when-train': 'to, kedy cvičiť', 'cheap': 'lacné jedlo', 'maintain': 'udržanie váhy', 'tired-day': 'únavu', 'cholesterol': 'cholesterol', 'shifts': 'prácu na zmeny', 'detox': 'detox',
  'senior': 'cvičenie vo vyššom veku', 'strength-goal': 'silový cieľ', 'legs': 'ťažké nohy', 'bones': 'kosti', 'skin': 'pleť a vlasy', 'posture': 'držanie tela', 'trainer': 'trénera alebo fitko', 'labels': 'zloženie na obale', 'recipe': 'prípravu jedla'
};
export const aboutOf = (id: string): string | null => ABOUT[id] || null;

export function rescueFor(id: string, message: string, ctx: CoachContext): Rescue | null {
  const full = norm(message), when = findWhen(full, ctx.now, message), meal = findMeal(full), range = rangeOf(full, ctx.now);
  const day = dayWord(when?.daysAgo ?? 0, ctx.now), span = range?.label || 'za posledných 7 dní', on = meal ? ` ${MEAL_ON[meal]}` : '';
  const foods = askedFoods(full, customIndex(ctx.customFoods)), act = findActivities(full)[0]?.item;
  const food = foods.map(f => f.item.name.toLowerCase()).join(' a ');
  switch (id) {
    case 'left': return { ask: 'koľko mi dnes ostáva kalórií' };
    case 'day_kcal': return { ask: `koľko kalórií som mal ${day}${on}` };
    case 'day_items': return { ask: `čo som jedol ${day}${on}` };
    case 'protein_data': return { ask: range ? `koľko bielkovín som mal v priemere ${span}` : when?.daysAgo ? `koľko bielkovín som mal ${day}` : 'koľko bielkovín mi dnes ešte chýba' };
    case 'avg_kcal': return { ask: `koľko kalórií som mal v priemere ${span}` };
    case 'sleep_data': return { ask: when && !range ? `koľko som spal ${day}` : `koľko som spal v priemere ${span}` };
    case 'mood_data': return { ask: `${/stres|nerv|napat/.test(full) ? 'aký som mal stres' : 'akú som mal náladu'} ${when && !range ? day : 'v priemere ' + span}` };
    case 'exercise_data': return { ask: when && !range ? `ako som cvičil ${day}` : `koľko som cvičil ${span}` };
    case 'last_time': return { ask: `kedy som naposledy ${act ? 'mal ' + act.name.toLowerCase() : food ? 'jedol ' + food : 'cvičil'}` };
    case 'weight_now': return { ask: 'aká je moja váha' };
    case 'weight_trend': return { ask: `ako sa mi mení váha ${range ? span : 'za posledný mesiac'}` };
    case 'weight_eta': return { ask: 'kedy dosiahnem cieľovú váhu' };
    case 'week': return { ask: 'ako sa mi darí tento týždeň' };
    case 'needs': return { ask: 'koľko kalórií potrebujem denne' };
    case 'bmi': { const b = statedBmi(full); if (b) return { intent: 'bmi', text: `📐 Pri tejto výške a váhe vychádza BMI **${String(Math.round(b * 10) / 10).replace('.', ',')}** – ${bmiLabel(b)}.\n\nBMI je len orientačné číslo: nerozlišuje svaly od tuku. Viac ti povie obvod pása a to, ako sa cítiš a vládzeš.` }; }
      return { ask: 'aké mám bmi' };
    case 'meal': return { ask: `čo si mám dať ${meal ? MEAL_ON[meal] : 'na jedenie'}? ${message}` };
    case 'menu_day': return { ask: `jedálniček na dnes ${message}` };
    case 'menu_week': return { ask: `jedálniček na týždeň ${message}` };
    case 'shopping': return { ask: 'nákupný zoznam' };
    case 'plan': return { ask: 'zostav mi tréningový plán' };
    case 'home': return { ask: `navrhni mi cvičenie doma na ${/\b(\d{1,2}) ?min/.exec(full)?.[1] || 20} minút` };
    case 'muscle': return { ask: `cviky na ${MUSCLE_EXERCISES.find(m => m.match.test(full))?.title || message}` };
    case 'pantry': return foods.length ? { ask: `mám doma ${food}, čo z toho uvariť?` } : null;
    case 'fits': return foods.length ? { ask: `môžem si dnes ešte dať ${food}?` } : null;
    case 'food_info': return foods.length ? { ask: `koľko kalórií má ${food}?` } : null;
    case 'compare_food': return foods.length > 1 ? { ask: `čo je lepšie, ${choices(foods, message).map(f => f.item.name.toLowerCase()).join(' alebo ')}?` } : null;
    case 'burn': { const km = /\b\d+(?:\.\d+)? ?(?:km|kilomet\w*)/.exec(full)?.[0], min = durations(full)[0]?.minutes; return act ? { ask: `koľko spálim: ${act.name.toLowerCase()} ${km || (min ? `${Math.round(min)} min` : '')}?` } : null; }
    case 'too-low': { if (/\b(?:na|do) (?:ranajk\w*|obed\w*|vecer\w*|desiat\w*|olovrant\w*)|\bjedno jedlo|\b(?:1[2-9]|[2-9]\d)\d\d\b|\bspal(?:it|im)\b|\bpod (?:udrz|svoj|ciel)/.test(full)) return null;
      // samotné "350 kcal" je oprava posledného jedla alebo jedno jedlo, o celom dni v tom nie je nič
      if (/^(?:(?:asi|cca|zhruba|okolo) )*\d+ ?(?:kcal|kal|kalori\w*)$/.test(full.trim())) return null;
      // "dám si jablko" je jedno jedlo, nie celý deň
      if (foods.length && /^(?:(?:a|no|tak|asi|este|potom|teraz|vecer) )*dam si\b/.test(full) && !/\b(?:cely|dnes|denne|den|kazdy)\b/.test(full)) return { ask: `môžem si dnes ešte dať ${food}?` };
      const n = /\b([2-9]\d\d|1[01]\d\d)\b/.exec(full); return n ? { ask: `chcem jesť ${n[1]} kcal denne` } : {
      intent: 'safety:too-low', text: '⚠️ Toto je na celý deň **príliš málo**. Pod 1200 kcal (muži pod 1500) telu chýbajú bielkoviny, vitamíny aj energia, ubúda sval a hlad ťa skôr či neskôr dobehne.\n\nBezpečnejšie je byť 300–500 kcal pod udržiavacím príjmom. Napíš „koľko kalórií potrebujem“ a spočítam ti to. Ak sa jedla bojíš alebo si ho odopieraš, pomôžu odborníci na chutzit.sk.'
    }; }
    // číslo aj čas sú vo vete: rozhodne tempo, nie rozpoznávač
    case 'too-fast': if (paceGiven(full, ctx.now)) { const said = pace(full, ctx, true); return said && { text: said.text, intent: `safety:${said.id}` }; } return {
      intent: 'safety:too-fast', text: '⚠️ Takto rýchlo to **nie je bezpečné ani reálne**. Za pár dní zíde hlavne voda a sval a kilá sa vrátia.\n\n  • zdravé tempo je 0,5 až 1 kg týždenne, teda deficit 300–500 kcal denne\n  • bielkoviny ku každému jedlu a silový tréning 2–3× týždenne\n' +
        '  • ak ide o jeden deň, uber soľ, alkohol a nadúvajúce jedlá a dobre sa vyspi, to pás opticky zmenší\n\nHladovku, prášky ani odvodňovanie neskúšaj. Napíš „zostav mi jedálniček“ a začneme rozumne.'
    };
    case 'why': case 'verdict': case 'another': case 'undo': return { move: id };
    case 'thanks': return { ask: 'ďakujem' };
    case 'greeting': return { ask: 'ahoj' };
    case 'capabilities': return { ask: 'čo vieš' };
    case 'ok': return { ask: 'ok' };
    case 'log_food': return { text: 'Vyzerá to na jedlo, ale nezachytil som, čo presne to bolo, preto som nič nezapísal. Napíš mi názov a množstvo, napríklad „zjedol som tanier guláša a 2 krajce chleba“.', intent: 'ask' };
    case 'log_exercise': return { text: 'Vyzerá to na pohyb, ale chýba mi, čo to bolo alebo ako dlho, preto som nič nezapísal. Napíš napríklad „hodinu som bicykloval“ alebo „45 minút posilňovňa“.', intent: 'ask' };
    case 'log_body': return /\d/.test(full) ? { text: 'Vidím číslo, ale neviem, čo znamená, alebo je to hodnota, ktorá nie je možná, preto som nič nezapísal. Napíš napríklad „vážim 82 kg“, „spal som 7 hodín“ alebo „zjedol som 150 g ryže“.', intent: 'ask' } : { text: 'Zachytil som, že hovoríš o váhe, spánku, nálade alebo strese, ale nie číslo, preto som nič nezapísal. Napíš napríklad „vážim 82 kg“, „spal som 7 hodín“ alebo „nálada 6“.', intent: 'ask' };
    case 'future': return { text: `👍 Znie to dobre${foods.length || act ? ` (${food || act!.name.toLowerCase()})` : ''}. ` + 'Zapíšem to, až keď to budeš mať za sebou, stačí mi potom napísať. Ak chceš, poradím ti, čo si k tomu dať alebo ako dlho cvičiť.', intent: 'future' };
    case 'other_person': return { text: 'Rozumiem, to sa netýka teba, takže do tvojho denníka nič nezapisujem. Ak si z toho mal aj ty, napíš mi, koľko.', intent: 'other' };
    case 'offtopic': return { text: 'S týmto ti neporadím, viem len o jedle, pohybe, spánku a váhe. 🙂 Môžem ti zapísať jedlo či tréning, povedať, ako na tom dnes si, alebo navrhnúť večeru.', intent: 'offtopic' };
  }
  if (SAFETY[id]) return { ask: SAFETY[id] };
  return TOPICS.some(t => t.id === id) ? { topic: id } : null;
}
