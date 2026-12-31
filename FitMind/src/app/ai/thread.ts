import { answerHistory } from './history';
import { burnFood, choices, fitsToday, mealSuggestion, nutritionLookup } from './answers';
import { recommendations } from './coach';
import { CoachContext, Memory, dayTotals, leastCalories, onDay, targetCalories, tdee } from './context';
import { conflicts, profileDiets } from './diet';
import { findActivities } from './detect-body';
import { hitFromName, nameOf, why } from './follow';
import { baseName, findFoods } from './food-text';
import { TOPICS } from './knowledge';
import { PlannedMeal, parseMenuOptions, suggestMeals } from './meal-planner';
import { EngineResult, MEAL_SK, parseMealType } from './parse';
import { buildWorkoutPlan, workoutPlanText } from './planner';
import { norm, parseNumber } from './text';

/**
 * Niť rozhovoru: otázky, ktoré dávajú zmysel len s tým, čo zaznelo pred chvíľou
 * („daj mi recept na to prvé“, „a keď len polovicu?“, „prečo to bolo tak veľa?“),
 * a pár bežných otázok, na ktoré chýbala vlastná odpoveď.
 */
type Offered = NonNullable<Memory['meals']>[number];
export const offered = (meals: PlannedMeal[]): Offered[] => meals.map(m => ({ name: m.name, type: m.type, kcal: m.calories, protein: m.protein, foods: m.ingredients.map(i => `${i.name} (${i.amount} ${i.unit})`) }));

/** Krátke pokračovanie doplní o to, čoho sa týka, a ďalej ide ako bežná správa. */
export function complete(message: string, ctx: CoachContext): string {
  const full = norm(message), m = ctx.memory, words = full.split(' ').length;
  if (!m || words > 9) return message;
  const done = /\b(\d{1,3}) ?min\w*\b/.exec(full);
  if (/^(?:muscle|plan|sets)$/.test(m.topic) && done && /\b(?:hotovo|odcvicene|trvalo|zvladl\w*|dokoncil\w*|mam to za sebou)\b/.test(full) && !findActivities(full).length) return `cvičil som ${done[1]} minút`;
  if (m.query?.metric === 'protein' && /^(?:a |tak )?(?:cim|ako|z coho|s cim)\b.*\b(?:dohna\w*|dopln\w*|dostat|nabrat|zjest)\b/.test(full) && !findFoods(full).hits.length) return 'aké sú dobré zdroje bielkovín?';
  const hits = findFoods(full).hits;
  if (hits.length === 1 && m.foods?.length && /^(?:log|edit|nutrition|fits|compare|why)$/.test(m.topic) && /^a\b.*\b(?:lepsi\w*|zdravsi\w*|menej)\b/.test(full)) return `čo je lepšie, ${baseName(m.foods[0])} alebo ${hits[0].item.name}?`;
  const fix = /^t(?:ych|oho|ej|ie|en|a|o) (\w+) (?:bol[aio]?) (?:skor|vlastne|asi|az|len|iba) (.+)$/.exec(full);
  if (fix && m.foods?.some(f => norm(f).split(' ').some(w => w.slice(0, 4) === fix[1].slice(0, 4)))) {
    const eaten = findFoods(`${fix[2]} ${fix[1]}`).hits[0], name = m.foods.find(f => norm(f).split(' ').some(w => w.slice(0, 4) === fix[1].slice(0, 4)))!;
    if (eaten?.explicit) return `${baseName(name)} bolo ${eaten.grams} g`;
  }
  return message;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const say = (text: string, intent: string, memory?: Memory): EngineResult => ({ text, actions: [], intent, firm: true, ...(memory ? { memory } : {}) });
const day = (ctx: CoachContext, ago: number) => { const d = new Date(ctx.now); d.setDate(d.getDate() - ago); return d; };
const WHEN = ['dnes', 'včera', 'predvčerom'], NAMES = ['nedeľa', 'pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota'];
const named = (ctx: CoachContext, ago: number) => { const d = day(ctx, ago); return `${WHEN[ago] || NAMES[d.getDay()]} (${d.getDate()}. ${d.getMonth() + 1}.)`; };

/** „to prvé“, „druhý tip“, „posledné“ → poradie v návrhoch */
function pick(full: string, meals: Offered[]): Offered | undefined {
  const m = /\b(prv|druh|tret|posledn)\w*\b/.exec(full);
  if (m) return m[1] === 'posledn' ? meals[meals.length - 1] : meals[['prv', 'druh', 'tret'].indexOf(m[1])];
  return meals.length === 1 ? meals[0] : meals.find(x => norm(x.name).split(' ').filter(w => w.length > 4).some(w => full.includes(w.slice(0, 5))));
}

const STEPS: Array<[RegExp, string]> = [
  [/ryz|quino|pohank|bulgur|kuskus/, 'Prílohu daj variť ako prvú: ryža 15 až 18 minút, pohánka 15, bulgur 12, kuskus len zalej vriacou vodou na 5 minút. Hmotnosti sú za uvarené, suchej stačí približne tretina.'],
  [/cestov|spaget/, 'Cestoviny uvar podľa obalu v osolenej vode. Hmotnosť je za uvarené, suchých stačí necelá polovica.'],
  [/zemiak|batat/, 'Zemiaky uvar 15 až 20 minút alebo ich na mesiačiky peč 35 minút na 200 °C.'],
  [/kurac|morc/, 'Mäso nakrájaj, osoľ, okoreň a opekaj na lyžičke oleja 8 až 10 minút, kým nie je vnútri celé biele.'],
  [/mlete/, 'Mleté mäso opekaj na sucho 8 minút, kým nezhnedne, potom pridaj zvyšok a 10 minút dus.'],
  [/hovadz|steak|bravc/, 'Mäso opeč z oboch strán na prudko, potom ho stíš a dorob: steak 3 až 4 minúty z každej strany, kocky dus do mäkka.'],
  [/losos|treska|pstruh|ryba/, 'Rybu osoľ, pokvapkaj citrónom a peč 12 až 15 minút na 200 °C, kým sa nerozpadáva na lupienky.'],
  [/tofu/, 'Tofu osuš, nakrájaj na kocky, zalej lyžicou sójovej omáčky a opekaj 8 minút dochrumkava.'],
  [/vajc/, 'Vajcia rozšľahaj so štipkou soli a na miernom ohni miešaj 3 minúty, alebo ich uvar 9 minút na tvrdo.'],
  [/sosovic|fazul|cicer|strukov/, 'Strukoviny z konzervy len prepláchni a prehrej s cesnakom a korením, suché najprv uvar do mäkka.'],
  [/brokolic|karfiol|cuket|papri|zelenin|spenat|mrkv|sampin|hub/, 'Zeleninu nakrájaj a dus alebo opekaj 5 až 7 minút, nech ostane chrumkavá.'],
  [/ovsen|vlock/, 'Vločky zalej mliekom alebo vodou a var 5 minút, alebo ich nechaj cez noc v chladničke.']
];
function recipe(meal: Offered): string {
  const foods = norm(meal.foods.join(' ')), steps = STEPS.filter(([re]) => re.test(foods)).map(([, s]) => s);
  const last = /salat|chlieb|tvaroh|jogurt|cottage|mozzarel/.test(foods) && steps.length < 2 ? 'Ostatné suroviny nakrájaj, zmiešaj, ochuť soľou, korením a citrónom a môžeš jesť.' : 'Všetko spoj, dochuť bylinkami, citrónom alebo cesnakom a podávaj teplé.';
  return `👩‍🍳 **${meal.name}** (1 porcia, ${meal.kcal} kcal, bielkoviny ${meal.protein} g)\n\n**Suroviny**\n${meal.foods.map(f => `  • ${cap(f.toLowerCase())}`).join('\n')}\n\n**Postup**\n${[...steps, last].map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\nPre viac ľudí všetko vynásob. Keď to zješ, napíš „dal som si to“ a zapíšem to.`;
}

const DUMBBELL: Array<[RegExp, string, string[]]> = [
  [/chrbat|chrbt/, 'chrbát', ['Príťah jednoručky v predklone, druhá ruka o stoličku – 3 × 10 na stranu', 'Príťah oboch jednoručiek v predklone – 3 × 10–12', 'Rumunský mŕtvy ťah s jednoručkami – 3 × 10', 'Rozpažovanie v predklone (zadné ramená) – 3 × 12–15', 'Superman v ľahu – 3 × 12']],
  [/prsi|prsn|hrud/, 'prsia', ['Tlaky s jednoručkami v ľahu na zemi – 3 × 10–12', 'Kliky – 3 × koľko zvládneš s dobrou technikou', 'Rozpažovanie v ľahu na zemi – 3 × 12', 'Kliky s nohami na stoličke – 2 × 8–12']],
  [/ramen|plec/, 'ramená', ['Tlaky nad hlavu v sede – 3 × 8–12', 'Upažovanie – 3 × 12–15', 'Rozpažovanie v predklone – 3 × 12–15', 'Predpažovanie – 2 × 12']],
  [/noh|stehn|zadok|zadk/, 'nohy a zadok', ['Drepy s jednoručkou pri hrudi – 4 × 10–12', 'Výpady – 3 × 10 na nohu', 'Rumunský mŕtvy ťah s jednoručkami – 3 × 10–12', 'Mostík na zadok s činkou na panve – 3 × 15', 'Výpony na lýtka – 3 × 15']],
  [/\bruk|biceps|triceps/, 'ruky', ['Bicepsový zdvih – 3 × 10–12', 'Kladivový zdvih – 3 × 10–12', 'Tricepsový tlak nad hlavou – 3 × 10–12', 'Zapažovanie v predklone – 3 × 12', 'Úzke kliky – 2 × 8–12']],
  [/bruch|core/, 'brucho', ['Plank – 3 × 30–60 s', 'Dead bug – 3 × 10 na stranu', 'Ruský twist s ľahkou jednoručkou – 3 × 20', 'Zdvihy nôh v ľahu – 3 × 12']]
];
const homePlan = (days: number) => {
  const A = ['Deň A – celé telo', ['Drepy s jednoručkou pri hrudi: 3 × 10–12', 'Príťah jednoručky v predklone: 3 × 10 na stranu', 'Tlaky s jednoručkami v ľahu na zemi: 3 × 10–12', 'Bicepsový zdvih: 2 × 12', 'Plank: 3 × 30–45 s']] as const;
  const B = ['Deň B – celé telo', ['Rumunský mŕtvy ťah s jednoručkami: 3 × 10–12', 'Tlaky nad hlavu: 3 × 8–12', 'Výpady: 3 × 10 na nohu', 'Kliky: 3 × 8–12', 'Dead bug: 3 × 10 na stranu']] as const;
  const C = ['Deň C – celé telo', ['Bulharské drepy s nohou na stoličke: 3 × 8–10 na nohu', 'Príťah oboch jednoručiek v predklone: 3 × 10–12', 'Upažovanie: 3 × 12–15', 'Tricepsový tlak nad hlavou: 2 × 12', 'Mostík na zadok s činkou: 3 × 15']] as const;
  const week = days <= 2 ? ['Pondelok', 'Štvrtok'] : days === 3 ? ['Pondelok', 'Streda', 'Piatok'] : ['Pondelok', 'Utorok', 'Štvrtok', 'Sobota'];
  return `🏠 **Domáci plán s jednoručkami, ${week.length}× týždenne**\n\n${week.map((d, i) => { const [name, items] = [A, B, C][i % 3]; return `**${d}: ${name}**\n${items.map(x => `  • ${x}`).join('\n')}`; }).join('\n\n')}\n\nPred cvičením 5 minút rozcvička, medzi sériami 60 až 90 sekúnd. Váhu zvoľ tak, aby posledné dve opakovania boli ťažké, ale čisté. Keď zvládneš všade horný počet, pridaj kilo alebo dve.`;
};

const SWAPS: Array<[RegExp, string]> = [
  [/smotan/, 'Daj bezlaktózovú alebo rastlinnú smotanu (sójová či ovsená na varenie sa nezrazí). Bez nej to ide aj tak: podlej vývarom a zahusti lyžičkou škrobu v studenej vode.'],
  [/masl/, 'Maslo nahraď olejom, na 10 g masla stačí 8 g. Do pečenia sa hodí repkový olej alebo rastlinný tuk.'],
  [/mliek/, 'Bezlaktózové mlieko funguje rovnako. Pri alergii na mlieko použi sójový alebo ovsený nápoj.'],
  [/vajc|vajic/, 'V placke či ceste nahradí jedno vajce lyžica mletého ľanu s tromi lyžicami vody alebo pol banána. Do praženice skús tofu s kurkumou.'],
  [/syr|mozzarel|parmez/, 'Vynechaj ho a chuť dožeň cesnakom, olivami alebo lahôdkovým droždím. Pri laktóze väčšinou prejde zrelý tvrdý syr.'],
  [/muk/, 'Na zahustenie stačí škrob alebo rozmixovaná zelenina, do placiek mleté ovsené vločky.'],
  [/cibul|cesnak/, 'Vynechaj ju, chuť dodá mletá paprika, bylinky alebo pór, ak ho znesieš.'],
  [/masa|kurac|bravc|hovadz/, 'Namiesto mäsa daj tofu, šošovicu, cícer alebo vajcia, na porciu približne 150 až 200 g.']
];

export function thread(full: string, message: string, ctx: CoachContext, question: boolean, logging: boolean): EngineResult | null {
  const memory = ctx.memory, topic = memory?.topic || '', said = memory?.said || memory?.ask || '', words = full.split(' ').length;
  const meals = memory?.meals || [], own = findFoods(full).hits, target = targetCalories(ctx), today = dayTotals(ctx), left = target - today.calories;

  // „dal som si to prvé“: zapíše suroviny navrhnutého jedla
  if (meals.length && !question && words <= 9 && !own.length && /\b(?:dal\w*|mal\w*|zjed\w*|spravil\w*|urobil\w*) (?:som )?(?:si )?(?:to |ten |tu |z toho )?|\bsom (?:si )?(?:dal|mal|zjed|spravil|urobil)/.test(full) && /\b(?:to|ten|tu|prv\w*|druh\w*|tret\w*|posledn\w*)\b/.test(full)) {
    const meal = pick(full, meals);
    if (meal) return { text: '', actions: [], intent: 'repeat', memory: { topic: 'nutrition', foods: meal.foods } };
  }
  if (logging) return habit(full);

  // ---- návrhy jedál a jedálniček
  if (meals.length && words <= 14) {
    const keep: Memory = { ...memory!, health: undefined };
    if (/\b(?:recept\w*|postup\w*|ako sa (?:to |ta |ten )?(?:robi|vari|pripravuje)|ako (?:to|ho|ju) (?:spravim|urobim|uvarim|pripravim|robit|varit))\b/.test(full) && (!own.length || pick(full, meals))) {
      const meal = pick(full, meals) || meals[0];
      return say(recipe(meal), 'topic:recipe', keep);
    }
    if (/\bkolko\b.*\b(?:ostal\w*|ostane|zostal\w*|zostane|ostava)\b/.test(full) && /\bpotom\b|\bpo tom\b|\bby mi\b|\bak si\b|\bked si\b/.test(full) && target && topic !== 'menu') {
      return say(`📊 Dnes ti ostáva ${left} kcal. Po jedle z návrhov by to bolo:\n\n${meals.map(m => `  • ${m.name}: **${left - m.kcal} kcal** (jedlo má ${m.kcal} kcal)`).join('\n')}`, 'today', keep);
    }
    if (/\bkolko\b/.test(full) && /\b(?:bielkov\w*|protein\w*|kalori\w*|kcal)\b/.test(full) && /\b(?:to|z toho|porci\w*|bude|maju|ma)\b/.test(full) && !own.length && !/\b(?:dnes|vcera|mam|mozem|denne)\b/.test(full)) {
      return say(`🍽️ Na jednu porciu:\n\n${meals.map(m => `  • ${m.name}: **${m.kcal} kcal**, bielkoviny ${m.protein} g`).join('\n')}`, 'nutrition-meals', keep);
    }
    if (own.length === 1 && question && /^(?:a )?(?:je|su|bude|nie je|obsahuje|maju|ma) (?:v tom|v nich|v niecom|tam|to)\b/.test(full)) {
      const name = norm(own[0].item.name).split(' ')[0].slice(0, 5), inside = meals.filter(m => m.foods.some(f => norm(f).includes(name)));
      return say(inside.length ? `👀 Áno: ${inside.map(m => m.name).join(', ')}. ${inside.length < meals.length ? 'V ostatných návrhoch nie je.' : 'Ak ti prekáža, napíš „bez toho“ a vyberiem iné.'}` : `👌 Nie, v ${meals.length > 1 ? 'týchto jedlách' : 'tomto jedle'} to podľa receptu nie je. Pri hotových surovinách (pečivo, omáčky) si aj tak pozri obal.`, 'nutrition-meals', keep);
    }
    if (topic === 'menu' && /\b(?:vymen|zmen|nahrad|daj ine|ine|iny|nechcem|prehod)\w*\b/.test(full) && parseMealType(full)) {
      const type = parseMealType(full)!, old = meals.find(m => m.type === type);
      if (old) {
        const opts = parseMenuOptions(said, ctx), next = suggestMeals(ctx, type, old.kcal, 1, { ...opts, avoid: [...meals.map(m => m.name), ...(memory?.seen || [])] })[0];
        if (next && next.name !== old.name) {
          const fresh = offered([next])[0], list = meals.map(m => m === old ? fresh : m), sum = list.reduce((s, m) => s + m.kcal, 0);
          return say(`🔄 Namiesto „${old.name}“ si na ${type === 'dinner' ? 'večeru' : type === 'snack' ? 'desiatu' : MEAL_SK[type]} daj:\n\n**${fresh.name}** – ${fresh.kcal} kcal, bielkoviny ${fresh.protein} g\n  • ${fresh.foods.join(', ').toLowerCase()}\n\nCelý deň má teraz ${sum} kcal. Ostatné jedlá ostávajú. Napíš „nákupný zoznam“ a spíšem ti suroviny.`, 'menu', { ...keep, topic: 'menu', meals: list, seen: [...(memory?.seen || []), old.name] });
        }
      }
    }
    if (/\bnakupn\w*|\bzoznam\w*|\bco (?:mam |musim |treba )?(?:kupit|nakupit)\b/.test(full) && !/\btyzd\w*/.test(full)) {
      const chosen = topic === 'menu' ? meals : [pick(full, meals)].filter((m): m is Offered => !!m), sum = new Map<string, [number, string]>();
      if (chosen.length) {
        chosen.forEach(m => m.foods.forEach(f => { const x = /^(.*) \((\d+) (g|ml)\)$/.exec(f); if (x) sum.set(x[1], [(sum.get(x[1])?.[0] || 0) + +x[2], x[3]]); }));
        return say(`🛒 **Nákupný zoznam** na ${topic === 'menu' ? 'tento jedálniček (1 deň, 1 osoba)' : `„${chosen[0].name}“ (1 porcia)`}\n\n${Array.from(sum).sort((a, b) => a[0].localeCompare(b[0], 'sk')).map(([n, [g, u]]) => `  • ${n}: ${g} ${u}`).join('\n')}\n\nPre viac dní alebo ľudí to vynásob. Na celý týždeň napíš „nákupný zoznam na týždeň“.`, 'shopping', keep);
      }
    }
  }
  // „z toho, čo mám doma“: porcia, bez niečoho, bez panvice
  if (topic === 'meal' && said && !meals.length && words <= 14) {
    const home = findFoods(said).hits, keep = memory!;
    if (home.length && /\bkolko\b/.test(full) && /\b(?:porci\w*|kalori\w*|kcal|bielkov\w*|to)\b/.test(full) && !own.length && !/\b(?:dnes|ostava|mozem)\b/.test(full)) {
      const part = home.map(h => ({ h, g: /smotan|syr|maslo|olej/.test(norm(h.item.name)) ? 40 : /kurac|morc|bravc|hovadz|ryba|losos/.test(norm(h.item.name)) ? 150 : /vajc/.test(norm(h.item.name)) ? 110 : h.item.portion })), sum = (k: 'kcal' | 'protein') => Math.round(part.reduce((s, x) => s + x.h.item[k] * x.g / 100, 0));
      return say(`🍽️ Keď dáš na porciu ${part.map(x => `${x.g} g ${/^[A-ZÁ-Ž]/.test(x.h.item.name) ? x.h.item.name.toLowerCase() : x.h.item.name}`).join(', ')}, vyjde to približne na **${sum('kcal')} kcal** a **${sum('protein')} g bielkovín**. Lyžica oleja pridá asi 90 kcal.\n\nPresnejšie to bude, keď mi napíšeš množstvá v gramoch.`, 'nutrition-meals', keep);
    }
    if (/\bnemam (?:\w+ )?(?:panvic|sporak|varic)\w*|\blen (?:mam )?(?:rur|trub|mikrovln|airfry)\w*/.test(full)) {
      const micro = /mikrovln/.test(full), raw = norm(home.map(h => h.item.name).join(' '));
      return say(micro ? `📡 Pôjde to aj v mikrovlnke: suroviny nakrájaj nadrobno do misky, prikry a ohrievaj po minúte, medzitým premiešaj. ${/vajc/.test(raw) ? 'Rozšľahané vajcia so syrom a zeleninou sú hotové za 2 až 3 minúty.' : 'Mäso musí byť vnútri úplne prepečené.'}` : `🔥 V rúre to pôjde ešte ľahšie, na 180 °C:\n\n${/vajc/.test(raw) ? '  • rozšľahaj vajcia, vmiešaj zvyšok, vylej do vymastenej misky alebo formy na muffiny a peč 15 až 20 minút, kým stred nestuhne\n' : ''}${/kurac|morc|bravc|hovadz/.test(raw) ? '  • mäso peč 25 až 30 minút, vnútri nesmie byť ružové\n' : ''}  • zeleninu premiešaj s lyžičkou oleja a daj na spodok alebo vedľa, 20 až 25 minút\n  • syr pridaj až na posledných 5 minút`, 'pantry', keep);
    }
  }
  const swap = topic === 'meal' && question && /\bbez\b|\bnamiesto\b|\bmiesto\b|\bnahradi\w*/.test(full) && /\b(?:da sa|ide|islo|mozem|co|cim)\b/.test(full) ? SWAPS.find(([re]) => re.test(full)) : undefined;
  if (swap) return say(`👍 Áno. ${swap[1]}`, 'topic:recipe', memory);

  // ---- jedlo, o ktorom je reč
  if (memory?.foods?.length && !own.length && words <= 10) {
    const hits = memory.foods.map(n => hitFromName(n, ctx)).filter((h): h is NonNullable<typeof h> => !!h);
    const half = /\b(polovic\w*|polku|pol|tretin\w*|stvrtin\w*|dvojnasob\w*)\b/.exec(full);
    if (hits.length && half && topic === 'nutrition' && /\b(?:ked|keby|ak|co|len|iba)\b/.test(full) && !/\bsom (?:si )?(?:dal|zjed|mal)|\b(?:dal|zjed|mal)\w* som\b/.test(full)) {
      const by = /^(?:pol)/.test(half[1]) ? 0.5 : /^tret/.test(half[1]) ? 1 / 3 : /^stvrt/.test(half[1]) ? 0.25 : 2;
      hits.forEach(h => { h.grams = Math.round(h.grams * by); });
      return say(fitsToday(ctx, hits), 'fits', { topic: 'nutrition', foods: hits.map(nameOf) });
    }
    if (hits.length && /\bkolko (?:ho|ich|jej|toho|z toho|z neho|z nej|si)? ?(?:\w+ )?(?:mozem|smiem|mozno|sa zmesti)\b|\bkolko (?:mozem|smiem)\b/.test(full) && target) {
      const h = hits[0], per = h.item.kcal * h.factor / 100, max = Math.floor(Math.max(0, left) / per / 10) * 10, unit = h.item.drink ? 'ml' : 'g';
      return say(max > h.item.portion * 3 ? `📏 Kalórie ťa tu nebrzdia, dnes ti ostáva ${left} kcal. Rozumná porcia je **${h.item.portion} až ${h.item.portion * 2} ${unit}** (${Math.round(per * h.item.portion)} až ${Math.round(per * h.item.portion * 2)} kcal${h.item.protein >= 5 ? `, ${Math.round(h.item.protein * h.item.portion / 100)} až ${Math.round(h.item.protein * h.item.portion / 50)} g bielkovín` : ''}).` : `📏 Do dnešného cieľa ti ostáva ${left} kcal, čo je ${max ? `najviac asi **${max} ${unit}**` : 'už na nič navyše'}${max ? `. Rozumná porcia je ale **${h.item.portion} ${unit}** (${Math.round(per * h.item.portion)} kcal${h.item.protein >= 5 ? `, ${Math.round(h.item.protein * h.item.portion / 100)} g bielkovín` : ''}), pokojne aj dve, ak máš hlad` : ''}. ${h.item.drink ? '' : 'Nechaj miesto aj pre zeleninu a zvyšok dňa.'}`, 'fits', memory);
    }
    if (/\blepsi\w*|\bvhodnejsi\w*/.test(full) && /\bpred (?:beh\w*|trening\w*|cvicen\w*|fitk\w*)/.test(full)) return say(beforeRun(hits.map(h => h.item.name)), 'topic:pre-workout', memory);
  }
  if (/recipe/.test(topic) && /\bkolko (?:ich|ho|toho)\b.*\b(?:mozem|zjest|zmest\w*)/.test(full) && target && /palacin|lievan/.test(said)) {
    const portions = Math.max(0, Math.floor(left / 400 * 2) / 2);
    return say(`🥞 Celá dávka (asi 6 malých lievancov) má približne 400 kcal, jeden teda okolo 65 kcal. Dnes ti ostáva ${left} kcal, takže sa zmestí ${portions >= 1 ? `aj **celá dávka** a ostane ti ${left - 400} kcal` : left > 60 ? `približne **${Math.floor(left / 65)} ks**` : 'už len ochutnávka'}. Med, sirup či orechové maslo navrch rátaj zvlášť, lyžica je 60 až 100 kcal.`, 'fits', memory);
  }

  if (/\bplakal\w*\b/.test(full) && words <= 5) { const sad = TOPICS.find(t => t.id === 'sad'); if (sad) return say(sad.answer(ctx, full), 'topic:sad'); }
  // „prečo je to tak veľa?“ po zápise či hodnotách jedla
  if (memory?.foods?.length && !own.length && words <= 8 && /^(?:a )?(?:preco|z coho|cim)\b/.test(full) && /\b(?:vela|tolko|kaloricke)\b/.test(full) && /^(?:log|edit|nutrition|fits|compare)$/.test(topic)) {
    const h = memory.foods.map(n => hitFromName(n, ctx)).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.item.kcal * b.grams - a.item.kcal * a.grams)[0];
    if (h) {
      const part = [['tuk', h.item.fats * 9, h.item.fats, 9], ['sacharidy', h.item.carbs * 4, h.item.carbs, 4], ['bielkoviny', h.item.protein * 4, h.item.protein, 4]].sort((a, b) => +b[1] - +a[1])[0];
      return say(`🔎 ${h.item.name} má na 100 g približne ${Math.round(h.item.kcal)} kcal a najviac z toho robí **${part[0]}**: ${String(Math.round(+part[2])).replace('.', ',')} g po ${part[3]} kcal, spolu asi ${Math.round(+part[1])} kcal. Tuk má viac než dvojnásobok energie oproti cukru či bielkovinám.\n\nRátal som porciu ${h.grams} ${h.item.drink ? 'ml' : 'g'}. Ak jej bolo menej, napíš koľko a opravím to.`, 'why', memory);
    }
  }

  // ---- denník: porovnania a dôvody
  const list = (ago: number) => onDay(ctx.entries.food, day(ctx, ago)), kcal = (ago: number) => Math.round(dayTotals(ctx, day(ctx, ago)).calories);
  const top = (ago: number) => [...list(ago)].sort((a, b) => b.calories - a.calories).slice(0, 3).map(e => `  • ${e.name} – ${Math.round(e.calories)} kcal`).join('\n');
  const days = [1, 2, 3, 4, 5, 6].filter(a => list(a).length);
  if (/^(?:a )?(?:preco|cim|z coho|kvoli comu)\b/.test(full) && words <= 8 && /\b(?:vela|tolko|najviac|bolo)\b/.test(full) && /^(?:max|min)$/.test(memory?.query?.mode || '') && memory?.query?.metric === 'kcal' && days.length) {
    const ago = days.reduce((a, b) => kcal(b) > kcal(a) ? b : a);
    return say(`🔎 Najviac to bolo **${named(ctx, ago)}: ${kcal(ago)} kcal**. Najväčší podiel mali:\n\n${top(ago)}\n\nStačí z toho najväčšieho nabudúce menšia porcia a si späť v pláne.`, 'data', memory);
  }
  if (/\bktor\w* den\b/.test(full) && /\b(?:najhors\w*|najleps\w*)\b/.test(full) && !/\bnalad|\bspan|\bstres/.test(full) && !/^(?:mood|sleep|stress)$/.test(memory?.query?.metric || '') && target) {
    if (days.length < 2) return say('📅 Na také porovnanie potrebujem aspoň dva dni so zapísaným jedlom. Zapisuj ešte pár dní a spýtaj sa znova.', 'data', memory);
    const best = /\bnajleps/.test(full), off = (a: number) => Math.abs(kcal(a) - target), ago = days.reduce((a, b) => (best ? off(b) < off(a) : off(b) > off(a)) ? b : a), diff = kcal(ago) - target;
    return say(`📅 ${best ? 'Najbližšie k cieľu' : 'Najďalej od cieľa'} bol za posledný týždeň deň **${named(ctx, ago)}**: ${kcal(ago)} kcal, teda ${Math.abs(diff)} kcal ${diff > 0 ? 'nad' : 'pod'} cieľom ${target} kcal, bielkoviny ${Math.round(dayTotals(ctx, day(ctx, ago)).protein)} g.\n\n${top(ago)}\n\n${best ? 'Z tohto dňa si zober vzor.' : diff < 0 ? 'Málo môže znamenať aj to, že niečo chýba v zápise.' : 'Jeden deň nič nepokazí, rozhoduje priemer za týždeň.'}`, 'data', { topic: 'data', query: { metric: 'kcal', mode: 'max', range: { from: 6, to: 0, label: 'za posledných 7 dní' } } });
  }
  if (/\bporovna\w*|\brozdiel\w*|\bvs\b|\boproti\b/.test(full) && /\bvceraj\w*|\bvcera\b/.test(full) && /\bdnes\w*/.test(full) && !own.length) {
    const a = dayTotals(ctx, day(ctx, 1)), b = today, move = (ago: number) => Math.round(onDay(ctx.entries.exercise, day(ctx, ago)).reduce((s, e) => s + (+e.duration || 0), 0));
    return say(`⚖️ **Včera a dnes**\n\n  • kalórie: ${Math.round(a.calories)} → ${Math.round(b.calories)} kcal${target ? ` (cieľ ${target})` : ''}\n  • bielkoviny: ${Math.round(a.protein)} → ${Math.round(b.protein)} g\n  • sacharidy: ${Math.round(a.carbs)} → ${Math.round(b.carbs)} g, tuky: ${Math.round(a.fats)} → ${Math.round(b.fats)} g\n  • pohyb: ${move(1)} → ${move(0)} min\n\nDnešok ešte neskončil, takže celé porovnanie bude fér až večer.`, 'data', { topic: 'data', query: { metric: 'summary', mode: 'day', daysAgo: 0 } });
  }
  if (/\bkolko\b/.test(full) && /\b(?:ostava|zostava|ostalo|zostalo|chyba)\b/.test(full) && /\bkalori\w*|\bkcal\b/.test(full) && /\bbielkov\w*|\bprotein\w*/.test(full) && target && !own.length && !/\bvcera\b/.test(full)) {
    const goal = Math.max(0, Math.round((ctx.profile?.targetProtein || 0))) || 0, line = answerHistory('koľko bielkovín mi dnes chýba?', ctx, true)?.text.split('\n').find(l => /chýba|Cieľ/.test(l));
    return say(`📊 Dnes ti ostáva **${left} kcal** z ${target}.\n🥩 Bielkovín máš ${Math.round(today.protein)} g. ${line || (goal ? `Cieľ je ${goal} g.` : '')}`, 'today', { topic: 'today', query: { metric: 'summary', mode: 'day', daysAgo: 0 } });
  }
  if (/^(?:a |tak )*(?:co (?:jem|robim) zle|(?:a )?co (?:mam|by som mal\w*|treba) (?:teda |potom |tak )?(?:zmenit|zlepsit|robit inak)|co (?:teda |potom )(?:mam )?(?:zmenit|zlepsit))$/.test(full)) {
    if (days.length < 2) return say('🔎 Zatiaľ to neviem posúdiť, v denníku mám primálo dní s jedlom. Zapisuj tri až štyri bežné dni vrátane nápojov, olejov a ochutnávok a spýtaj sa ma znova, poviem ti to konkrétne.\n\nNajčastejšie za tým býva málo bielkovín, sladené nápoje, málo zeleniny a večerné maškrtenie.', 'insight');
    const avg = Math.round(days.reduce((s, a) => s + kcal(a), 0) / days.length), protein = Math.round(days.reduce((s, a) => s + dayTotals(ctx, day(ctx, a)).protein, 0) / days.length), ago = days.reduce((a, b) => kcal(b) > kcal(a) ? b : a);
    return say(`🔎 **Čo vidím v posledných ${days.length} dňoch**\n\n  • priemer ${avg} kcal denne${target ? `, cieľ je ${target}` : ''}\n  • bielkoviny ${protein} g denne\n  • najviac kalórií mal deň ${named(ctx, ago)}, hlavne: ${[...list(ago)].sort((a, b) => b.calories - a.calories)[0]?.name || ''}\n\n**Začal by som týmto:**\n${recommendations(ctx).slice(0, 3).map(r => `  • ${r}`).join('\n')}\n\nMeň len jednu vec naraz, dva týždne ju drž a potom pridaj ďalšiu.`, 'insight', memory);
  }
  if (/\bspan\w*|\bspal\w*/.test(full) && /\bnalad\w*/.test(full) && question) {
    const when = /\bminul\w* tyzd\w*/.test(full) ? 'minulý týždeň' : /\btento tyzd/.test(full) ? 'tento týždeň' : /\bmesiac/.test(full) ? 'za posledný mesiac' : /\bvcera\b/.test(full) ? 'včera' : 'za posledných 7 dní';
    const a = answerHistory(`koľko som spal ${when}?`, ctx, true), b = answerHistory(`aká bola moja nálada ${when}?`, ctx, true);
    if (a && b) return say(`${a.text}\n\n${b.text}`, 'data', b.memory);
  }
  // „v halušci alebo v pizzi, čo som mal včera“
  if (/\balebo\b/.test(full) && /\b(?:vcera|dnes)\b/.test(full) && /\bkalori\w*|\bkcal\b|\bviac\b/.test(full) && question) {
    const rows = list(/\bvcera\b/.test(full) ? 1 : 0).filter(e => { const w = norm(baseName(String(e.name))).split(' ').filter(x => x.length > 3); return w.some(x => new RegExp(`\\b${x.slice(0, Math.max(3, Math.min(5, x.length - 2)))}`).test(full)); });
    if (rows.length === 2) {
      const [a, b] = [...rows].sort((x, y) => y.calories - x.calories);
      return say(`⚖️ Viac kalórií je tu: **${a.name}, ${Math.round(a.calories)} kcal**. Druhé jedlo, ${b.name}, malo ${Math.round(b.calories)} kcal, rozdiel je ${Math.round(a.calories - b.calories)} kcal.`, 'data');
    }
  }

  // ---- čísla a ciele
  const eat = /\b(\d{3,4}) ?(?:kcal|kalori\w*|kal)\b/.exec(full);
  if (eat && question && +eat[1] >= 800 && +eat[1] <= 5000 && /\b(?:malo|vela|dost|staci\w*|privela|primalo|prilis|v poriadku)\b/.test(full) && !own.length && !parseMealType(full) && target) {
    const n = +eat[1], least = leastCalories(ctx), keep = Math.round(tdee(ctx)), low = n < least;
    return say(`${low ? '⚠️ **Áno, je to pre teba málo.**' : n < target - 150 ? '🤏 **Skôr málo.**' : n > keep + 150 ? '📈 **Skôr veľa**, ak nechceš priberať.' : '👌 **Je to primerané.**'} Na udržanie váhy potrebuješ približne ${keep} kcal denne, tvoj cieľ je **${target} kcal**.${low ? ` Dlhodobo pod ${least} kcal len pod dohľadom lekára: chýbajú bielkoviny aj vitamíny, ubúdajú svaly a po diéte sa váha rýchlo vracia.` : n < target - 150 ? ' Taký deficit sa ťažko drží a uberá aj zo svalov. Lepšie je ísť pomalšie a vydržať.' : ''}`, 'energy');
  }
  if (/\bpreco\b/.test(full) && /\b(?:ukazuj\w*|vychadza|vyslo|nastaven\w*|pise|mam ciel|pocita\w*)\b/.test(full) && /\b\d{4}\b/.test(full)) {
    return say(`${why(ctx, { topic: 'energy' })}\n\nAk sa ti číslo nezdá, skontroluj v Nastaveniach vek, výšku, váhu, aktivitu a cieľ. Potom ho dva týždne drž a rozhodne váha: ak sa nehýbe podľa plánu, uprav ho o 100 až 150 kcal.`, 'energy');
  }
  if (/\bschudn\w*\b/.test(full) && /\b(?:nebudem|vynecham|bez|nejest|nebudem jest)\b.*\b(?:vecer\w*|ranajk\w*|obed\w*)\b/.test(full)) {
    return say(`🌙 **Len ak tým zješ menej za celý deň.** Samotná hodina jedla nerozhoduje, rozhoduje súčet${target ? `, u teba okolo **${target} kcal**` : ''}. Komu vynechané jedlo sedí, môže to tak robiť, mnohých však hlad dobehne a zjedia viac neskôr.\n\n  • skús radšej menšiu večeru: bielkovina a zelenina, menej prílohy\n  • posledné jedlo 2 až 3 hodiny pred spaním pomôže aj spánku\n  • po večernom tréningu večeru nevynechávaj\n\nPri cukrovke, v tehotenstve alebo po problémoch s jedlom jedlá nevynechávaj vôbec.`, 'topic:lose');
  }

  // ---- bežné otázky bez vlastnej odpovede
  if (own.length && /\bkolko (?:ma|maju|to ma|je v|ma v sebe) (?:jed\w+|kus\w*|taky\w*|taka\w*)\b/.test(full)) {
    const one = own.slice(0, 1); one[0].grams = one[0].item.piece || one[0].item.portion;
    return say(nutritionLookup(one), 'nutrition', { topic: 'nutrition', foods: one.map(nameOf) });
  }
  const before = own.length ? own : (memory?.foods || []).map(n => hitFromName(n, ctx)).filter((h): h is NonNullable<typeof h> => !!h);
  if (before.length && /\bkolko\b|\bako dlho\b/.test(full) && /\b(?:musel\w*|treba|by som|potrebujem)\b/.test(full) && /\bspal\w*/.test(full)) {
    const act = findActivities(full)[0]?.item;
    if (act) { const uses = own.length ? choices(own, full) : before; return say(burnFood(ctx, act, uses.length ? uses : before), 'burn', { topic: 'nutrition', foods: before.map(nameOf) }); }
  }
  if (/\bgyros\w*/.test(full) && /\bkebab\w*|\bkebap\w*/.test(full)) {
    return say('🥙 Vyjdú takmer rovnako, rozhoduje podoba, nie názov:\n\n  • **v žemli či placke** okolo 700 až 800 kcal\n  • **na tanieri s hranolkami** aj 900 a viac\n  • **mäso so šalátom bez prílohy** okolo 400 až 500 kcal, to je najmenšie zlo\n\nNajviac ušetríš na dresingu: jogurtový alebo polovica, namiesto majonézového. Zatiaľ som nič nezapísal.', 'compare');
  }
  if (/\blacn\w*|\b(?:do|za) (?:\w+ )?eur\w*|\bdo \d+ ?(?:€|e)\b/.test(full) && parseMealType(full) && /\b(?:porad\w*|navrhn\w*|daj|tip\w*|co|vymysl\w*|nieco)\b/.test(full) && !own.length && !/\bnakup/.test(full)) {
    const s = mealSuggestion(ctx, `${full} ; lacne`);
    return say(`💶 Ceny v obchodoch nevidím, preto vyberám z lacných surovín. Porcie sú na jednu osobu${/\b(?:dvoch|dvaja|dve osoby|2)\b/.test(full) ? ', pre dvoch ich zdvojnásob' : ''}.\n\n${s.text}`, 'meal', { topic: 'meal', ask: full, seen: s.seen, meals: s.meals });
  }
  const gym = /\bfitk\w*|\bfitn\w*|\btrening\w*|\bcvicit\b|\bposilnovn\w*/.test(full);
  if (gym && /\bvecer[aeu]\w*/.test(full) && /\bpred\b|\bpo\b|\bo \w+ (?:do|na|idem)\b|\b(?:isiel|isla|idem|pojdem)\b.*\bdo\b/.test(full) && /\b(?:co|kedy|nieco)\b/.test(full)) {
    return say(`🏋️ Rozdeľ to na dve časti:\n\n  • **60 až 90 minút pred tréningom** niečo ľahké, 200 až 300 kcal: banán s jogurtom, chlieb so šunkou alebo ryžové chlebíčky s tvarohom\n  • **do dvoch hodín po ňom** normálna večera s bielkovinou a prílohou: kura s ryžou, omeleta so zemiakmi alebo cestoviny s tuniakom${target && left > 0 ? `, ostáva ti na to spolu ${left} kcal` : ''}\n\nTučné, vyprážané a strukoviny si pred tréningom nedávaj, ležali by ti v žalúdku. Napíš „tipy na večeru“ a vyberiem konkrétne porcie.`, 'topic:pre-workout', { topic: 'meal', ask: 'na veceru' });
  }
  if (/\bzah[auy]\b|\breflux\w*|\bpali ma (?:v )?(?:zaludku|zaludok|hrdl)/.test(full)) {
    return say('🔥 **Pri pálení záhy pomáha:**\n\n  • menšie porcie a jesť pomaly; posledné jedlo aspoň 3 hodiny pred spaním\n  • po jedle si nelíhaj, v noci podlož hornú časť postele\n  • ľahké jedlá: ovsená kaša, banán, ryža, zemiaky, varené či pečené mäso bez kože, nekyslá zelenina\n  • skús na dva týždne uberať, čo ti ho robí: vyprážané, čokoláda, káva, alkohol, mäta, paradajky, citrusy, ostré a sýtené nápoje\n  • pri nadváhe pomôže aj pár kíl dole\n\nK **lekárovi** choď, ak to trvá viac než tri týždne, zle sa ti prehĺta, chudneš alebo vraciaš. Pri tlaku na hrudi, ktorý ide do ruky či čeľuste, volaj **155**.', 'topic:stomach');
  }
  if (/sugar|evening/.test(topic) && /\btepl\w*/.test(full) && words <= 7) {
    return say('☕ **Niečo teplé namiesto sladkého:**\n\n  • kakao z odtučneného mlieka bez cukru, asi 120 kcal\n  • pečené jablko so škoricou a lyžicou tvarohu, asi 150 kcal\n  • malá ovsená kaša so škoricou a polovicou banána, asi 200 kcal\n  • ovocný alebo rooibos čaj, skoro 0 kcal\n\nNajlepšie po večeri, nie namiesto nej.', 'topic:sugar');
  }
  if (/\brestaurac\w*|\bvonku jest\b|\bjest vonku\b/.test(full) && /\b(?:co (?:mam|by som|si)|ako|porad\w*)\b/.test(full)) {
    const eatOut = TOPICS.find(t => t.id === 'eating-out');
    if (eatOut) return say(eatOut.answer(ctx, full), 'topic:eating-out');
  }
  // tréning po včerajšku
  const moved = /\bvcera\b.*\b(beh\w*|bez\w*|bicykl\w*|posil\w*|cvic\w*|plav\w*|trenoval\w*)|\b(behal\w*|cvicil\w*|posilnoval\w*|bicykloval\w*|trenoval\w*) (?:som )?vcera\b/.exec(full);
  if (moved && question && /\b(?:zajtra|dnes|mozem|trening\w*|cvicit)\b/.test(full) && /\b(?:mozem|co|aky|mam|ako)\b/.test(full) && !/\bkolko\b/.test(full)) {
    const slept = /\bspal\w* (?:som )?(?:iba |len |asi )*(\S+) hod/.exec(full), h = slept ? parseNumber(slept[1]) ?? 8 : 8, lift = /posil|cvic|trenoval/.test(moved[1] || moved[2]);
    return say(`${h < 5.5 ? `😴 **Po ${h} hodinách spánku radšej zľahka**: prechádzka, mobilita alebo polovičný tréning.` : `👍 **Áno, môžeš.** ${slept ? `${h} hodín spánku je v poriadku. ` : ''}${lift ? 'Po včerajšom posilňovaní daj iné svaly alebo kardio.' : 'Po včerajšom kardiu daj nohám oddych a precvič vrch tela.'}`}\n\n  • ${lift ? '30 až 40 minút chôdze, bicykla alebo ľahkého behu, prípadne partia, ktorá včera nerobila' : 'kliky, príťahy, tlaky nad hlavu a plank, 3 série po 8 až 12, spolu 30 až 40 minút'}\n  • ak ťa svaly výrazne bolia, stačí prechádzka a pretiahnutie\n  • ďalší tvrdý ${lift ? 'silový tréning tej istej partie' : 'beh'} až po 48 hodinách`, 'may-move');
  }
  // plány
  const db = !/\bbez (?:\w+ )?(?:jednoruc|cin(?:ky|iek|ok)|nacin|vybav)\w*/.test(full) && /\bjednoruc\w*|\bcink\w*/.test(full + ' ' + (topic === 'muscle' ? said : '')), n = /\b(\d)\s*(?:x|krat|dni|dny|den|trening\w*)/.exec(full);
  if (/\bplan\w*|\btrening\w*/.test(full) && db && /\bdoma\b/.test(full) && !logging && !/\bchrb|\bruk[ya]|\bnoh/.test(full)) return say(homePlan(n ? Math.min(4, Math.max(2, +n[1])) : 3), 'plan');
  if (/\bplan\b/.test(full) && n && /\b(?:nabrat|naberat|pribrat|objem|svaly)\b/.test(full)) return say(workoutPlanText(buildWorkoutPlan({ ...ctx, profile: { ...(ctx.profile || {}), fitnessGoal: 'gain_muscle' } }, +n[1])), 'plan');
  const part = DUMBBELL.find(([re]) => re.test(full));
  if (part && db && !own.length && (/\bcvik\w*|\bcvic\w*|\btrening\w*|^(?:a|aj|co) /.test(full)) && !/\bbol[ia]/.test(full)) return say(`💪 **${cap(part[1])} s jednoručkami**\n\n${part[2].map(x => `  • ${x}`).join('\n')}\n\nVyber si 3 až 4 cviky a zaraď ich dvakrát týždenne. Techniku uprednostni pred váhou.`, 'muscle', { topic: 'muscle', said: `${said} ${full}`.slice(-200) });
  if (topic === 'plan' && /\b(?:vynech\w*|bez|nechcem)\b.*\bnoh\w*/.test(full)) {
    return say('🦵 **Môžem, ale jeden deň nôh týždenne by som ti nechal**: sú to najväčšie svaly a chránia kolená aj chrbát. Ak ich teraz naozaj nechceš, plán bez nôh:\n\n  • **Pondelok – prsia a triceps:** bench press 4 × 6–10, šikmé tlaky 3 × 10, rozpažovanie 3 × 12, triceps na kladke 3 × 12\n  • **Utorok – chrbát a biceps:** zhyby či sťahovanie kladky 4 × 8, príťahy v predklone 4 × 8–10, face pull 3 × 15, bicepsový zdvih 3 × 12\n  • **Štvrtok – ramená a brucho:** tlaky nad hlavu 4 × 8, upažovanie 3 × 15, plank 3 × 45 s, zdvihy nôh 3 × 12\n  • **Piatok – celý vrch tela:** kliky na bradlách 3 × 8, príťahy v sede 3 × 10, tlaky s jednoručkami 3 × 10, ruky 3 × 12\n\nNohám stačí na udržanie raz za týždeň 3 série drepov a výpadov na konci tréningu.', 'plan', memory);
  }
  if (/injury|soreness|technique/.test(topic) && /\b(?:namiesto|miesto) toho\b|\bcim (?:to|ho|ich) nahradi\w*|\bco (?:ine|namiesto|miesto)\b/.test(full)) {
    const knee = /\bkolen/.test(said), back = /\bchrb|\bkriz/.test(said), arm = /\bramen|\bplec|\blak[tet]/.test(said);
    return say(`🔄 **Kým to bolí, skús ${knee ? 'cviky, pri ktorých koleno veľa nepracuje' : back ? 'cviky s opretým chrbtom' : arm ? 'nohy, brucho a pohyb rúk len pod úroveň ramien' : 'iné partie a pohyb bez bolesti'}:**\n\n${(knee ? ['mostík na zadok alebo hip thrust – 3 × 12–15', 'rumunský mŕtvy ťah s ľahkou váhou – 3 × 10', 'sadanie na vyššiu stoličku len do uhla, ktorý nebolí – 3 × 8', 'z kardia chôdza po rovine, plávanie alebo bicykel s ľahkým prevodom'] : back ? ['mostík na zadok – 3 × 12', 'bird dog a dead bug – 3 × 8 na stranu', 'príťahy v sede s opretým hrudníkom – 3 × 10', 'chôdza 20 až 30 minút'] : arm ? ['drepy a výpady – 3 × 10', 'mostík na zadok – 3 × 15', 'plank na predlaktiach, ak nebolí – 3 × 30 s', 'chôdza alebo rotoped'] : ['chôdza alebo plávanie 20 až 30 minút', 'mostík na zadok – 3 × 12', 'dead bug – 3 × 8 na stranu']).map(x => `  • ${x}`).join('\n')}\n\nČo bolí, vynechaj. Ak to neprejde do dvoch týždňov alebo to opuchne, choď k **fyzioterapeutovi**.`, 'topic:injury', memory);
  }
  if (/\blepsi\w*|\bco (?:zjest|jest|si dat)\b/.test(full) && /\bpred (?:beh\w*)\b/.test(full) && question && words <= 9 && !/\bstrecing|\brozcvic/.test(full)) return say(beforeRun([]), 'topic:pre-workout');
  // kolená či iná prekážka a chudnutie: beh neponúkať
  if (/\b(?:schudn\w*|zhodit|chudn\w*)\b/.test(full) && /\b(?:nemozem|nesmiem|nevladzem) (?:\w+ )?(?:behat|cvicit|skakat)\b|\b(?:zle|chor\w*|bolav\w*|operovan\w*) (?:kolen\w*|bedr\w*|clen\w*)|\bbol(?:i|ia) ma kolen\w*/.test(full)) {
    return say(`🚶 **Schudnúť sa dá aj bez behu**, viac než pohyb rozhoduje jedlo.\n\n  • **jedlo:** ${target ? `drž okolo **${target} kcal** denne` : 'uber 300 až 500 kcal denne'}, bielkoviny ku každému jedlu, polovica taniera zelenina, sladené nápoje preč\n  • **pohyb šetrný ku kĺbom:** chôdza po rovine 15 až 20 minút denne, bicykel či rotoped s ľahkým prevodom, plávanie\n  • **sila 2× týždenne:** vstávanie zo stoličky, mostík na zadok, kliky o stenu, príťah gumy, 2 série po 8 až 12\n  • rátaj s 0,5 kg týždenne, 8 kíl je teda približne štyri mesiace, a každé kilo dole kolenám uľaví\n\nPred začiatkom si nechaj koleno pozrieť **lekárom alebo fyzioterapeutom**. Čo bolí ešte aj na druhý deň, je priveľa.`.replace(/ 8 kíl je teda približne štyri mesiace,/, /\b8 kil/.test(full) ? ' 8 kíl je teda približne štyri mesiace,' : ' trpezlivosť sa oplatí'), 'topic:lose');
  }
  return habit(full);
}

/** „večer stále chrúmem čipsy, čo s tým“: zvyk, nie zápis */
function habit(full: string): EngineResult | null {
  if (/\bnerv\w*|\bsef\w*|\bstres\w*/.test(full) || !/\b(?:vecer|v noci|pri telke|pri teleke|z nudy|zo stresu)\b/.test(full) || !/\b(?:chrum\w*|jem|zjem|maskrt\w*|prejed\w*|vyjed\w*|dojed\w*)\b/.test(full) || !/\b(?:co s tym|co mam (?:s tym )?robit|ako (?:to |s tym )?(?:prestat|zastavit|odvyknut|prest\w*)|pomoz\w*|porad\w*|neviem (?:prestat|sa ovladnut))\b/.test(full)) return null;
  return say('🛋️ **Večerné chrúmanie je najčastejšie zvyk a dobiehanie dňa, nie slabá vôľa.** Čo zaberá:\n\n  • cez deň nejedz primálo, hlavne pridaj bielkoviny na obed a večeru\n  • daj si porciu do misky a balík nechaj v kuchyni, najlepšie ho vôbec nekupuj\n  • na chrúmanie: mrkva či paprika s jogurtovým dipom, popcorn bez masla (30 g je asi 120 kcal), 20 g orechov\n  • zamestnaj ruky: čaj, pletenie, strečing pri seriáli; po večeri si umy zuby\n  • ak chceš čipsy, zaraď si ich raz-dvakrát týždenne, 30 g má asi 160 kcal\n\nAk pri tom strácaš kontrolu alebo sa potom trestáš, **Chuť žiť 0800 221 080** poradí zadarmo a anonymne. Nič som nezapísal.', 'topic:sugar');
}

function beforeRun(foods: string[]): string {
  const banana = foods.some(f => /ban[aá]n/i.test(f)), other = foods.find(f => !/ban[aá]n/i.test(f));
  return `🏃 ${banana ? `Pred behom je lepší **banán**: má viac rýchlych sacharidov a málo vlákniny, takže neťaží žalúdok.${other ? ` ${cap(other.toLowerCase())} si nechaj radšej na potom, ak ti pred behom nafukuje.` : ''}` : 'Pred behom sú najlepšie ľahké sacharidy: banán, toast s medom alebo ryžový chlebíček.'}\n\n  • 30 až 60 minút pred behom niečo malé, 100 až 200 kcal\n  • väčšie jedlo aspoň 2 až 3 hodiny pred ním\n  • mastné, strukoviny a veľa vlákniny pred behom nie\n  • na beh do 45 minút netreba jesť nič, ak ti to tak sedí`;
}
