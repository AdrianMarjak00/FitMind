import { proteinIdeas } from './diet';
import { When, anyDay, findMeal, findWhen } from './clauses';
import {
  CoachContext, DayTotals, Query, average, currentWeight, dayTotals, num, onDay, proteinTarget, sortByTime, targetCalories, tdee, toEntryDay
} from './context';
import { FOODS } from './food-db';
import { ACTIVITY_INDEX, baseName, findFoods, matchAt, tokenize } from './food-text';
import type { EngineResult } from './parse';
import { norm, parseNumber, round, stem, toDate, tokens } from './text';

/**
 * Otázky na vlastný denník: „koľko kcal som mal v nedeľu?“, „kedy som naposledy
 * cvičil?“, „ktorý deň som jedol najviac?“ aj nadväzujúce „a v pondelok?“.
 *
 * Každá otázka sa preloží na Query a tá sa vyhodnotí z denníka. Čo v denníku
 * nie je, to tréner povie a nič si nedomýšľa.
 */

type Metric = Query['metric'];
const FOOD_METRICS: Metric[] = ['kcal', 'protein', 'carbs', 'fats', 'items'];
const MEAL_AS = { breakfast: 'raňajky', lunch: 'obed', dinner: 'večeru', snack: 'desiatu či olovrant' };
const DAYS = ['nedeľa', 'pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota'];
const IN_DAY = ['v nedeľu', 'v pondelok', 'v utorok', 'v stredu', 'vo štvrtok', 'v piatok', 'v sobotu'];

const dateOf = (ago: number, now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago);
export function dayLabel(ago: number, now: Date): string {
  if (!ago) return 'dnes';
  if (ago === 1) return 'včera';
  const d = dateOf(ago, now);
  return `${IN_DAY[d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}.`;
}
function dayTitle(ago: number, now: Date): string {
  const d = dateOf(ago, now);
  return `${!ago ? 'dnes' : ago === 1 ? 'včera' : DAYS[d.getDay()]} (${d.getDate()}. ${d.getMonth() + 1}.)`;
}
const cap = (s: string) => s ? s[0].toUpperCase() + s.slice(1) : s;
const plural = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n > 1 && n < 5 ? few : many}`;
const kg = (n: number) => String(round(n, 1));

/** Skupiny jedál, na ktoré sa ľudia pýtajú jedným slovom. */
const GROUPS: Array<[RegExp, string, RegExp]> = [
  [/\bryb\w*|morsk\w* plod/, 'rybu', /losos|tuniak|tresk|ryb|pstruh|kapor|zubac|makrel|sardin|sled|pangas|tilapi|krevet|zavinac/],
  [/\bmas[oaeu]\b|\bmasit\w*/, 'mäso', /kurac|hovadz|bravc|morc|rezen|gulas|steak|sunk|klobas|parok|parky|slanin|salam|fasirk|mlete|kacac|jahnac|kralik|divina|burger|kebab|rebr|panenk|kotlet|stripsy|nuget|segedin|perkelt|cevap|gyros/],
  [/\bovoci\w*/, 'ovocie', /jablk|banan|hrusk|pomaranc|mandarin|jahod|malin|cucoried|hrozn|kiwi|mango|ananas|slivk|marhul|broskyn|ceresn|melon|grep|nektarin|ovoci|kaki|cernic|ribezl/],
  [/\bzelenin\w*/, 'zeleninu', /zelenin|salat|paradaj|uhork|papri|brokolic|mrkv|karfiol|spenat|cuket|kapust|spargl|baklaz|redkov|hrask|fazulk/],
  [/\bsladk\w*|\bsladkost\w*|\bdezert\w*/, 'niečo sladké', /cokolad|kolac|torta|zakus|susien|cukrik|zmrzlin|horalk|tatrank|kavenk|donut|muffin|croissant|tycink|keks|sisk|buchty|kofil|margot|mila|snickers|puding|dezert|palacink|medovn|perni|nutel/],
  [/\balkohol\w*/, 'alkohol', /pivo|vino|vodk|rum|borovick|slivovic|whisk|gin|liker|prosecco|sekt|cider|fernet|becher|spritz|strek|radler|jager|varene vino/],
  [/\bfast ?food\w*|\brychl\w* obcerstv\w*/, 'fast food', /burger|pizza|hranolk|kebab|nuget|stripsy|hot dog|big mac|langos/]
];

/** Vzor pre skupinu jedál, ktorú text menuje („ryba“, „ovocie“). */
export const foodGroup = (t: string): RegExp | null => GROUPS.find(([re]) => re.test(t))?.[2] || null;

function metricOf(t: string): Metric | null {
  if (/\bspalil\w*|\bspalen\w*|\bspalene/.test(t)) return 'burned';
  if (/bielkovin|protein(?!ov)/.test(t)) return 'protein';
  if (/sacharid/.test(t)) return 'carbs';
  if (/\btuk(?:ov|y|u)?\b/.test(t)) return 'fats';
  if (/kalori|\bkcal\b|\bprijem|\bprijmu/.test(t)) return 'kcal';
  if (/\b(?:spal|spala|spim|spanok|spanku|spanim|naspal\w*|vyspal\w*|spavam)\b/.test(t)) return 'sleep';
  if (/\bnalad\w*|\bcitil\w* som sa/.test(t)) return 'mood';
  if (/\bstres\w*/.test(t)) return 'stress';
  if (/\bvah[auye]\b|\bvazil\w*|\bvazim|\bschudol|\bschudla|\bnechudn\w*|\bchudnem|\bpribral\w*|\bkil[oa]?\b/.test(t)) return 'weight';
  if (/\bhyb(?:al|ala|ali|em|at)\b|\bcvic\w*|\bposil(?:n\w*|k\w*)|\bgym\w*|\bfitk\w*|\bfitnes\w*|\bbeh(?:al\w*|y|ov)?\b|\bbezal\w*|\bplaval\w*|\bbicyklov\w*|\bnabicykl\w*|\bnabehal\w*|\bodbehal\w*|\bnachodil\w*|\bmakal\w*|\bodmakan\w*|\bodcvicen\w*|\btrening\w*|\btrenov\w*|\bpohyb\w*|\bsport\w*|\baktivit\w*|\bodcvic\w*/.test(t)) return 'exercise';
  if (/\b(?:zjedol|zjedla|jedol|jedla|prijal\w*|najedol|najedla)\b/.test(t)) return /\b(?:co|ake|aky)\b/.test(t) ? 'items' : 'kcal';
  if (/\b(?:co|cim)\b.*\b(?:mal|mala|jedlo|raňajkoval|ranajkoval\w*|obedoval\w*|veceral\w*|pil|pila|vypil\w*)\b/.test(t)) return 'items';
  if (/\b(?:co|ake)\b.*\bzapisan\w*|\bco\b.*\bv denniku\b|\bzapisan\w*.*\bco\b|\b(?:vypis|ukaz)\w* (?:mi )?(?:\w+ )?(?:dnes\w*|vcera\w*|zaznam\w*|dennik\w*)/.test(t)) return 'summary';
  // "koľko mám teda dnes spolu?"
  if (/\bkolko\b.*\b(?:som|mam)\b/.test(t) && /\b(?:mal|mala|mam|spolu|dokopy|celkovo)\b/.test(t) && !/\b(?:rokov|cas\w*|krokov|vody|zaplat|stoj|eur)\b/.test(t)) return 'kcal';
  return null;
}

/** Obdobie dní dozadu, alebo null. */
export function rangeOf(t: string, now: Date): { from: number; to: number; label: string } | null {
  const last = /\bza (?:poslednych|posledne|posledny|uplynul\w*|minul\w*) (?:(\d+|\w+) )?(dni|dny|tyzden|tyzdne|tyzdnov|mesiac|mesiace|mesiacov|polrok|rok)\b/.exec(t) || /\bposledn\w+ (\d+|\w+) (dni|dny|tyzdne|tyzdnov|mesiace|mesiacov)\b/.exec(t);
  if (last) {
    const n = last[1] ? parseNumber(last[1]) ?? 1 : /dni|dny/.test(last[2]) ? 7 : 1;
    const days = Math.round(n * (/^d/.test(last[2]) ? 1 : /^t/.test(last[2]) ? 7 : /^p/.test(last[2]) ? 182 : /^r/.test(last[2]) ? 365 : 30));
    return { from: days - 1, to: 0, label: days % 30 === 0 ? (days === 30 ? 'za posledný mesiac' : `za posledných ${days} dní`) : `za posledných ${days} dní` };
  }
  if (/\bminul\w* tyzd\w*|\btyzden predtym\b/.test(t)) { const today = (now.getDay() + 6) % 7; return { from: today + 7, to: today + 1, label: 'minulý týždeň' }; }
  if (/\b(?:za|tento|cely|tohto|cez|v tomto|do) (?:tento )?tyzd\w*|\btyzdn[ea]\b|\btyzdenn\w*/.test(t)) return { from: 6, to: 0, label: 'za posledných 7 dní' };
  if (/\bvikend\w*/.test(t) && !/\b(?:buduci|na|tento) vikend|\bzajtra\b/.test(t)) {
    const dow = now.getDay(), sunday = dow === 6 ? 0 : dow, back = /\b(?:minul\w*|predosl\w*) vikend/.test(t) && (dow === 6 || !dow) ? 7 : 0;
    // v sobotu má minulý víkend aj nedeľu, tá bola pred šiestimi dňami
    if (back && dow === 6) return { from: 7, to: 6, label: 'minulý víkend' };
    return { from: (dow === 6 ? 0 : sunday + 1) + back, to: sunday + back, label: back ? 'minulý víkend' : 'cez víkend' };
  }
  if (/\b(?:za|tento|posledny) mesiac/.test(t)) return { from: 29, to: 0, label: 'za posledný mesiac' };
  // "za november", "v máji"
  const month = /\b(?:za|v|vo|cez|cely|od) (?:minul\w* |cel\w* )?(januar|februar|marec|marc|april|maj|jun|jul|august|septemb|oktob|novemb|decemb)\w*/.exec(t);
  if (month) {
    const n = ['januar', 'februar', 'marec|marc', 'april', 'maj', 'jun', 'jul', 'august', 'septemb', 'oktob', 'novemb', 'decemb'].findIndex(x => x.split('|').includes(month[1]));
    const year = now.getFullYear() - (n > now.getMonth() ? 1 : 0), ago = (d: Date) => Math.round((+new Date(now.getFullYear(), now.getMonth(), now.getDate()) - +d) / 86400000);
    return { from: ago(new Date(year, n, 1)), to: Math.max(0, ago(new Date(year, n + 1, 0))), label: `za ${['január', 'február', 'marec', 'apríl', 'máj', 'jún', 'júl', 'august', 'september', 'október', 'november', 'december'][n]}` };
  }
  if (/\bminul\w* mesiac/.test(t)) { const first = now.getDate(); const prev = new Date(now.getFullYear(), now.getMonth(), 0).getDate(); return { from: first + prev - 1, to: first, label: 'minulý mesiac' }; }
  if (/\bod zaciatku mesiaca|\btento mesiac|\bod prveho\b/.test(t)) return { from: now.getDate() - 1, to: 0, label: 'od začiatku mesiaca' };
  if (/\bposledn\w+ (?:dni|dny)\b|\bza (?:par|niekolko) dni/.test(t)) return { from: 6, to: 0, label: 'za posledných 7 dní' };
  return null;
}

/** Dva dni v jednej otázke: "v sobotu či v nedeľu", "dnes alebo včera". */
export function twoDays(raw: string, now: Date): [When, When] | null {
  const parts = norm(raw).split(/\b(?:ci|alebo|nez|ako|a|s|so|vs|oproti)\b/).map(p => p.trim());
  const found = parts.map(p => findWhen(p, now) || anyDay(p, now)).filter((w): w is When => !!w);
  const seen = found.filter((w, i) => found.findIndex(x => x.daysAgo === w.daysAgo) === i);
  return seen.length === 2 ? [seen[0], seen[1]] : null;
}

const UNIT: Partial<Record<Metric, string>> = { kcal: 'kcal', protein: 'g bielkovín', carbs: 'g sacharidov', fats: 'g tukov', burned: 'kcal', exercise: 'min' };
const KEY: Partial<Record<Metric, keyof DayTotals>> = { kcal: 'calories', protein: 'protein', carbs: 'carbs', fats: 'fats', burned: 'burned', exercise: 'exerciseMin' };

function entriesOn(ctx: CoachContext, type: 'food' | 'exercise' | 'sleep' | 'mood' | 'stress' | 'weight', ago: number): any[] {
  return sortByTime(onDay(ctx.entries[type], dateOf(ago, ctx.now)));
}
/** Dni s jedlom (alebo iným typom) v období, od najnovšieho. */
function recorded(ctx: CoachContext, type: 'food' | 'exercise' | 'sleep' | 'mood' | 'stress', from: number, to: number): number[] {
  const days = new Set((ctx.entries[type] || []).map(e => toEntryDay({ timestamp: e.timestamp }, ctx.now)).filter(d => d <= from && d >= to));
  return Array.from(days).sort((a, b) => a - b);
}

function foodList(ctx: CoachContext, list: any[]): string[] {
  return list.map(e => `  • ${e.category === 'drink' ? '🥤' : '🍽️'} ${e.name || 'Jedlo bez názvu'} – ${Math.round(num(e.calories))} kcal`);
}

/** Pohyb pomenovaný v otázke („na bicykli“, „behať“); všeobecné „cvičil“ nie je jeden druh. */
function actOf(t: string): string {
  const toks = tokenize(t);
  for (let i = 0; i < toks.length; i++) {
    const name = matchAt(ACTIVITY_INDEX, toks, i)?.item.name || '';
    if (name && !/^(?:cvic|trening|trenov|pohyb|sport|hyb|aktiv|odcvic)/.test(toks[i].t)) return name;
  }
  return '';
}

const nothing = (what: string, when: string) => `${cap(when)} nemám v denníku ${what}, takže ti k tomu nič nepoviem naisto. Ak si to chceš doplniť, napíš napríklad „včera som mal na obed guláš“.`;

function dayAnswer(ctx: CoachContext, q: Query): string {
  const ago = q.daysAgo ?? 0, label = dayLabel(ago, ctx.now), t = dayTotals(ctx, dateOf(ago, ctx.now));
  const target = targetCalories(ctx);
  switch (q.metric) {
    case 'summary': return daySummary(ctx, ago);
    case 'items': case 'kcal': case 'protein': case 'carbs': case 'fats': {
      const all = entriesOn(ctx, 'food', ago);
      const list = q.meal ? all.filter(e => e.mealType === q.meal) : all;
      const what = q.meal ? `na ${MEAL_AS[q.meal]}` : '';
      if (!list.length) {
        if (all.length && q.meal) return `${cap(label)} nemáš ${what} nič zapísané. V denníku je z toho dňa ${plural(all.length, 'iný záznam', 'iné záznamy', 'iných záznamov')}.`;
        return ago ? nothing('žiadne jedlo', label) : `Dnes ešte nemáš zapísané žiadne jedlo${target ? `, takže ti ostáva celých ${target} kcal` : ''}.`;
      }
      const sum = (key: string) => Math.round(list.reduce((s, e) => s + num(e[key]), 0));
      if (q.metric === 'items') {
        return [`🍽️ ${cap(label)}${what ? ' ' + what : ''} máš zapísané:`, ...foodList(ctx, list), list.length > 1 ? `Spolu ${sum('calories')} kcal a ${sum('protein')} g bielkovín.` : ''].filter(Boolean).join('\n');
      }
      const value = sum(KEY[q.metric] as string);
      const lines = [`🍽️ ${cap(label)}${what ? ' ' + what : ''} to bolo **${value} ${UNIT[q.metric]}**.`];
      if (!q.meal && q.metric === 'kcal' && target) {
        const left = target - value;
        lines.push(ago ? (left >= 0 ? `To je ${left} kcal pod tvojím cieľom ${target} kcal.` : `To je ${-left} kcal nad tvojím cieľom ${target} kcal.`)
          : (left >= 0 ? `Do cieľa ${target} kcal ti ostáva ${left} kcal.` : `Si ${-left} kcal nad cieľom ${target} kcal.`));
      }
      if (!q.meal && q.metric === 'protein' && proteinTarget(ctx)) {
        const goal = proteinTarget(ctx), left = goal - value;
        lines.push(left > 0 ? `Cieľ je ${goal} g, chýba ${left} g.` : `Cieľ ${goal} g máš splnený. 👌`);
      }
      return lines.join('\n');
    }
    case 'exercise': case 'burned': {
      const every = entriesOn(ctx, 'exercise', ago), list = q.act ? every.filter(e => e.type === q.act) : every;
      if (!every.length) return `${cap(label)} nemám v denníku zapísaný žiadny pohyb.`;
      if (!list.length) return `${cap(label)} „${q.act!.toLowerCase()}“ v denníku nemáš. Z toho dňa tam je: ${every.map(e => `${e.type} ${num(e.duration)} min`).join(', ')}.`;
      if (q.act) {
        const kcal = Math.round(list.reduce((s, e) => s + num(e.caloriesBurned), 0)), min = Math.round(list.reduce((s, e) => s + num(e.duration), 0));
        return q.metric === 'burned' ? `🔥 ${cap(label)}: ${q.act} ${min} min, približne **${kcal} kcal**.` : `🏃 ${cap(label)}: ${q.act} **${min} min**, približne ${kcal} kcal.`;
      }
      const lines = list.map(e => `  • 🏃 ${e.type} ${num(e.duration)} min, približne ${Math.round(num(e.caloriesBurned))} kcal`);
      return [q.metric === 'burned' ? `🔥 ${cap(label)} si spálil približne **${t.burned} kcal** pohybom:` : `🏃 ${cap(label)} máš zapísaný pohyb (${t.exerciseMin} min):`, ...lines].join('\n');
    }
    case 'sleep': {
      const list = entriesOn(ctx, 'sleep', ago);
      if (!list.length) return ago ? `${cap(label)} nemám zapísaný spánok.` : 'Dnešný spánok ešte nemám zapísaný. Napíš napríklad „spal som 7 hodín“.';
      const h = num(list[list.length - 1].hours);
      return `😴 ${cap(label)} máš zapísaných **${h} h** spánku.` + (h < 7 ? ' Ideálne je 7 až 9 hodín.' : ' To je v ideálnom pásme 7 až 9 hodín.');
    }
    case 'mood': case 'stress': {
      const list = entriesOn(ctx, q.metric, ago), name = q.metric === 'mood' ? 'náladu' : 'stres';
      if (!list.length) return `${cap(label)} nemám zapísan${q.metric === 'mood' ? 'ú' : 'ý'} ${name}.`;
      const v = num(list[list.length - 1][q.metric === 'mood' ? 'score' : 'level']);
      return `${q.metric === 'mood' ? '😊 Nálada' : '😰 Stres'} ${label}: **${v}/10**.`;
    }
    case 'weight': {
      const list = entriesOn(ctx, 'weight', ago);
      if (!list.length) return ago ? weightAt(ctx, ago) : weightTrend(ctx);
      return `⚖️ ${cap(label)} si mal zapísaných **${kg(num(list[list.length - 1].weight))} kg**.`;
    }
  }
  return '';
}

function daySummary(ctx: CoachContext, ago: number): string {
  const t = dayTotals(ctx, dateOf(ago, ctx.now)), target = targetCalories(ctx), pt = proteinTarget(ctx);
  const food = entriesOn(ctx, 'food', ago), ex = entriesOn(ctx, 'exercise', ago);
  const other: string[] = [];
  const s = entriesOn(ctx, 'sleep', ago), m = entriesOn(ctx, 'mood', ago), st = entriesOn(ctx, 'stress', ago), w = entriesOn(ctx, 'weight', ago);
  if (s.length) other.push(`😴 spánok ${num(s[s.length - 1].hours)} h`);
  if (m.length) other.push(`😊 nálada ${num(m[m.length - 1].score)}/10`);
  if (st.length) other.push(`😰 stres ${num(st[st.length - 1].level)}/10`);
  if (w.length) other.push(`⚖️ váha ${kg(num(w[w.length - 1].weight))} kg`);
  if (!food.length && !ex.length && !other.length) return nothing('žiadny záznam', dayLabel(ago, ctx.now));
  const lines = [`📋 **${cap(dayTitle(ago, ctx.now))}**`, ''];
  if (food.length) {
    lines.push(`Jedlo spolu **${t.calories} kcal**${target ? ` z ${target} kcal` : ''}, bielkoviny ${t.protein} g${pt ? ` (cieľ ${pt} g)` : ''}:`, ...foodList(ctx, food));
  } else lines.push('Jedlo nemáš zapísané.');
  if (ex.length) lines.push(`Pohyb ${t.exerciseMin} min:`, ...ex.map(e => `  • 🏃 ${e.type} ${num(e.duration)} min, približne ${Math.round(num(e.caloriesBurned))} kcal`));
  else lines.push('Pohyb nemáš zapísaný.');
  if (other.length) lines.push(cap(other.join(', ')) + '.');
  if (food.length && target) {
    const left = target - t.calories;
    if (ago) lines.push('', left >= 0 ? `Skončil si ${left} kcal pod cieľom.` : `Skončil si ${-left} kcal nad cieľom.`);
    else lines.push('', left >= 0 ? `Ostáva ti ${left} kcal.` : `Si ${-left} kcal nad cieľom.`);
  }
  return lines.join('\n');
}

function rangeAnswer(ctx: CoachContext, q: Query): string {
  const { from, to, label } = q.range!;
  if (q.metric === 'weight') return weightTrend(ctx, from);
  if (q.metric === 'exercise' || q.metric === 'burned') {
    const list = sortByTime(ctx.entries.exercise.filter(e => { const d = toEntryDay({ timestamp: e.timestamp }, ctx.now); return d <= from && d >= to && (!q.act || e.type === q.act); }));
    if (!list.length) return `${cap(label)} nemám v denníku ${q.act ? `„${q.act.toLowerCase()}“ ani raz` : 'žiadny pohyb'}.`;
    const min = Math.round(list.reduce((s, e) => s + num(e.duration), 0)), kcal = Math.round(list.reduce((s, e) => s + num(e.caloriesBurned), 0));
    return [`🏃 ${cap(label)}: **${list.length}×** ${q.act ? q.act.toLowerCase() : 'pohyb'}, spolu **${min} min** a približne **${kcal} kcal**.`,
      ...list.map(e => `  • ${dayTitle(toEntryDay({ timestamp: e.timestamp }, ctx.now), ctx.now)}: ${e.type} ${num(e.duration)} min, ${Math.round(num(e.caloriesBurned))} kcal`)].join('\n');
  }
  if (q.metric === 'sleep' || q.metric === 'mood' || q.metric === 'stress') {
    const key = { sleep: 'hours', mood: 'score', stress: 'level' }[q.metric], type = q.metric;
    const days = recorded(ctx, type, from, to);
    if (!days.length) return `${cap(label)} nemám k tomu žiadny záznam.`;
    const values = days.map(d => { const l = entriesOn(ctx, type, d); return num(l[l.length - 1][key]); });
    const unit = type === 'sleep' ? ' h' : '/10', name = { sleep: '😴 Spánok', mood: '😊 Nálada', stress: '😰 Stres' }[type];
    const avg = round(average(values), 1);
    const lines = [`${name} ${label}: priemer **${avg}${unit}** z ${plural(days.length, 'záznamu', 'záznamov', 'záznamov')}.`,
      ...days.map((d, i) => `  • ${dayTitle(d, ctx.now)}: ${values[i]}${unit}`)];
    if (type === 'sleep') lines.push(avg < 7 ? 'Ideálne je 7 až 9 hodín, takže by sa ti hodilo ísť spať o niečo skôr.' : 'To je v ideálnom pásme 7 až 9 hodín.');
    return lines.join('\n');
  }
  const days = recorded(ctx, 'food', from, to);
  if (!days.length) return `${cap(label)} nemám v denníku žiadne jedlo.`;
  const metric = q.metric === 'items' || q.metric === 'summary' ? 'kcal' : q.metric, key = KEY[metric]!;
  const values = days.map(d => num(dayTotals(ctx, dateOf(d, ctx.now))[key]));
  const target = metric === 'kcal' ? targetCalories(ctx) : metric === 'protein' ? proteinTarget(ctx) : 0;
  const total = values.reduce((s, v) => s + v, 0), done = values.filter((_v, i) => days[i] !== 0);
  const lines = [q.mode === 'total'
    ? `🍽️ ${cap(label)} spolu **${total} ${UNIT[metric]}**, v priemere ${Math.round(average(values))} na deň.`
    : `🍽️ ${cap(label)} v priemere **${Math.round(average(values))} ${UNIT[metric]}** denne` + (days.includes(0) && done.length ? ` (bez dneška, ktorý ešte neskončil, ${Math.round(average(done))}).` : '.')];
  lines.push(...days.map((d, i) => `  • ${dayTitle(d, ctx.now)}: ${values[i]}`));
  if (target) lines.push(`Tvoj cieľ je ${target} ${metric === 'kcal' ? 'kcal' : 'g'} denne.`);
  return lines.join('\n');
}

function extremes(ctx: CoachContext, q: Query): string {
  const range = q.range || { from: 6, to: 0, label: 'za posledných 7 dní' };
  const metric = q.metric === 'items' || q.metric === 'summary' ? 'kcal' : q.metric, most = q.mode === 'max';
  if (metric === 'sleep' || metric === 'mood' || metric === 'stress') {
    const key = { sleep: 'hours', mood: 'score', stress: 'level' }[metric], days = recorded(ctx, metric, range.from, range.to);
    if (!days.length) return `${cap(range.label)} nemám k tomu žiadny záznam.`;
    const v = (d: number) => { const l = entriesOn(ctx, metric, d); return num(l[l.length - 1][key]); };
    const best = [...days].sort((a, b) => most ? v(b) - v(a) : v(a) - v(b))[0];
    return `${cap(most ? 'najviac' : 'najmenej')} to bolo ${dayLabel(best, ctx.now)}: **${v(best)}${metric === 'sleep' ? ' h' : '/10'}**.`;
  }
  if (metric === 'weight') return weightTrend(ctx);
  const type = metric === 'exercise' || metric === 'burned' ? 'exercise' : 'food';
  let days = recorded(ctx, type, range.from, range.to);
  // dnešok ešte neskončil, takže "najmenej" sa ráta z celých dní
  if (!most && type === 'food' && days.length > 1) days = days.filter(d => d !== 0);
  if (!days.length) return `${cap(range.label)} nemám v denníku ${type === 'food' ? 'žiadne jedlo' : 'žiadny pohyb'}.`;
  const v = (d: number) => num(dayTotals(ctx, dateOf(d, ctx.now))[KEY[metric]!]);
  const sorted = [...days].sort((a, b) => most ? v(b) - v(a) : v(a) - v(b)), best = sorted[0];
  const lines = [`${cap(range.label)} to bolo ${most ? 'najviac' : 'najmenej'} **${dayLabel(best, ctx.now)}: ${v(best)} ${UNIT[metric]}**.`];
  if (type === 'food') lines.push(...foodList(ctx, entriesOn(ctx, 'food', best)));
  if (sorted.length > 1) lines.push(`Ďalej ${most ? 'nasleduje' : 'je'} ${v(sorted[1])} ${UNIT[metric]}, a to ${dayLabel(sorted[1], ctx.now)}.`);
  return lines.join('\n');
}

/** Priemer (pri pohybe súčet) za obdobie a z koľkých zápisov je. */
const spanStat = (ctx: CoachContext, m: Metric, from: number, to: number): { value: number; n: number } | null => {
    if (m === 'exercise' || m === 'burned') {
      const list = ctx.entries.exercise.filter(e => { const d = toEntryDay({ timestamp: e.timestamp }, ctx.now); return d <= from && d >= to; });
      return { value: Math.round(list.reduce((s, e) => s + num(m === 'exercise' ? e.duration : e.caloriesBurned), 0)), n: list.length };
    }
    if (m === 'weight') {
      const list = sortByTime(ctx.entries.weight).filter(e => { const d = toEntryDay({ timestamp: e.timestamp }, ctx.now); return d <= from && d >= to; });
      return list.length ? { value: round(average(list.map(e => num(e.weight))), 1), n: list.length } : null;
    }
    const type = m === 'sleep' || m === 'mood' || m === 'stress' ? m : 'food';
    // dnešok ešte neskončil, do priemeru jedla nepatrí
    const list = recorded(ctx, type, from, to).filter(d => type !== 'food' || d > 0);
    if (!list.length) return null;
    const v = list.map(d => type === 'food' ? num(dayTotals(ctx, dateOf(d, ctx.now))[KEY[m]!]) : num(entriesOn(ctx, type, d).pop()[{ sleep: 'hours', mood: 'score', stress: 'level' }[type]]));
    return { value: round(average(v), type === 'food' ? 0 : 1), n: list.length };
};

/** „porovnaj tento týždeň s minulým“: všetko dôležité vedľa seba, bez známkovania. */
export function compareWeeks(ctx: CoachContext): string {
  const rows: string[] = [], missing: string[] = [];
  const add = (icon: string, name: string, m: Metric, unit: string, total = false) => {
    const now = spanStat(ctx, m, 6, 0), was = spanStat(ctx, m, 13, 7);
    if (!now?.n && !was?.n) return;
    if (!now?.n || !was?.n) { missing.push(`${name.toLowerCase()} (${now?.n ? `teraz ${now.value} ${unit}, predtým nič zapísané` : `predtým ${was!.value} ${unit}, teraz nič zapísané`})`); return; }
    const diff = round(now.value - was.value, 1), few = !total && m !== 'weight' && Math.min(now.n, was.n) < 3;
    rows.push(`${icon} ${name}: **${now.value} ${unit}**, predtým ${was.value} ${unit} (${diff ? `${diff > 0 ? '+' : '−'}${Math.abs(diff)}` : 'bez zmeny'})${few ? `, len z ${now.n} a ${was.n} zapísaných dní` : ''}`);
  };
  add('🍽️', 'Jedlo na deň', 'kcal', 'kcal'); add('🥩', 'Bielkoviny na deň', 'protein', 'g'); add('🏃', 'Pohyb spolu', 'exercise', 'min', true);
  add('😴', 'Spánok', 'sleep', 'h'); add('😊', 'Nálada', 'mood', 'z 10'); add('⚖️', 'Priemerná váha', 'weight', 'kg');
  if (!rows.length && !missing.length) return '📊 Na porovnanie zatiaľ nemám žiadne zápisy z posledných dvoch týždňov. Stačí pár dní zapisovať a porovnám ti ich.';
  return [`📊 **Posledných 7 dní a 7 dní predtým**`, '', ...(rows.length ? rows : ['Zatiaľ nemám nič, čo by bolo zapísané v oboch týždňoch.']),
    ...(missing.length ? ['', `Porovnať sa nedá: ${missing.join(', ')}.`] : [])].join('\n');
}

/** „tento týždeň viac kalórií ako minulý?“: posledných 7 (30) dní proti rovnako dlhému obdobiu predtým */
function compareSpans(ctx: CoachContext, metric: Metric, days: number): string {
  const m = metric === 'items' || metric === 'summary' ? 'kcal' : metric;
  const now = spanStat(ctx, m, days - 1, 0), was = spanStat(ctx, m, days * 2 - 1, days), unit = m === 'sleep' ? 'h' : m === 'weight' ? 'kg' : UNIT[m] || 'bodov';
  const total = m === 'exercise' || m === 'burned', span = days === 7 ? '7 dní' : `${days} dní`;
  if (!was || !now) return `Na porovnanie mi chýbajú záznamy ${!was ? `z obdobia pred poslednými ${days} dňami` : `za posledných ${span}`}.${now ? ` Za posledných ${span} je to ${total ? 'spolu' : 'v priemere'} **${now.value} ${unit}**${total ? '' : ' denne'}.` : ''}`;
  const diff = round(now.value - was.value, 1);
  const head = !diff ? 'Rovnako.' : diff > 0 ? `**Viac**, o ${diff} ${unit}${total || m === 'weight' ? '' : ' denne'}.` : `**Menej**, o ${-diff} ${unit}${total || m === 'weight' ? '' : ' denne'}.`;
  return `📊 ${head}\n  • posledných ${span}: ${total ? '' : 'v priemere '}**${now.value} ${unit}** (${plural(now.n, 'záznam', 'záznamy', 'záznamov')})\n  • ${span} predtým: ${total ? '' : 'v priemere '}**${was.value} ${unit}** (${plural(was.n, 'záznam', 'záznamy', 'záznamov')})`
    .replace(/\((\d+) záznam(y|ov)?\)/g, (_m, n) => total ? `(${n}× pohyb)` : m === 'weight' ? `(${n}× meranie)` : `(dní so záznamom: ${n})`);
}

function compare(ctx: CoachContext, metric: Metric, a: When, b: When): string {
  const m = metric === 'items' || metric === 'summary' ? 'kcal' : metric;
  const value = (w: When): number | null => {
    if (m === 'sleep' || m === 'mood' || m === 'stress') {
      const l = entriesOn(ctx, m, w.daysAgo); return l.length ? num(l[l.length - 1][{ sleep: 'hours', mood: 'score', stress: 'level' }[m]]) : null;
    }
    if (m === 'weight') { const l = entriesOn(ctx, 'weight', w.daysAgo); return l.length ? num(l[l.length - 1].weight) : null; }
    const type = m === 'exercise' || m === 'burned' ? 'exercise' : 'food';
    if (!entriesOn(ctx, type, w.daysAgo).length) return type === 'food' ? null : 0;
    return num(dayTotals(ctx, dateOf(w.daysAgo, ctx.now))[KEY[m]!]);
  };
  const x = value(a), y = value(b), unit = m === 'sleep' ? 'h' : m === 'weight' ? 'kg' : UNIT[m] || 'bodov';
  if (x === null || y === null) return nothing('žiadny záznam', dayLabel((x === null ? a : b).daysAgo, ctx.now));
  if (x === y) return `Rovnako: ${dayLabel(a.daysAgo, ctx.now)} aj ${dayLabel(b.daysAgo, ctx.now)} to bolo ${x} ${unit}.`;
  const [hi, lo, hv, lv] = x > y ? [a, b, x, y] : [b, a, y, x];
  return `Viac to bolo **${dayLabel(hi.daysAgo, ctx.now)}: ${hv} ${unit}**. ${cap(dayLabel(lo.daysAgo, ctx.now))} to bolo ${lv} ${unit}, rozdiel je **${round(hv - lv, 1)} ${unit}**.`;
}

function weightTrend(ctx: CoachContext, days = 30, eta = false, doubt = false): string {
  const list = sortByTime(ctx.entries.weight).filter(e => toEntryDay({ timestamp: e.timestamp }, ctx.now) <= Math.max(days, 7) + 1);
  const now = currentWeight(ctx), target = num(ctx.profile?.targetWeight);
  if (!now) return '⚖️ Zatiaľ nemám tvoju váhu. Napíš napríklad „vážim 80 kg“ a začnem ju sledovať.';
  const lines: string[] = [];
  let perWeek = 0, shortSpan = list.length < 2;
  if (list.length >= 2) {
    const first = list[0], last = list[list.length - 1];
    const span = Math.max(1, Math.round(((toDate(last.timestamp)?.getTime() || 0) - (toDate(first.timestamp)?.getTime() || 0)) / 86400000));
    const diff = round(num(last.weight) - num(first.weight), 1);
    perWeek = span >= 5 ? diff / span * 7 : 0; shortSpan = span < 5;
    const word = diff < 0 ? `klesla o ${kg(-diff)} kg` : diff > 0 ? `stúpla o ${kg(diff)} kg` : 'sa nezmenila';
    if (doubt) lines.push(diff <= -0.3 ? '⚖️ Čísla hovoria niečo iné: **chudneš.**' : diff >= 0.3 ? '⚖️ Podľa denníka váha naozaj neklesá.' : '⚖️ Podľa denníka váha naozaj stojí.');
    lines.push(`${doubt ? '' : '⚖️ '}Za ${plural(span, 'deň', 'dni', 'dní')} tvoja váha ${word}: z ${kg(num(first.weight))} na **${kg(num(last.weight))} kg**` + (perWeek ? `, teda približne ${kg(Math.abs(perWeek))} kg týždenne.` : '.'));
    if (list.length > 2) lines.push(`Merania: ${list.map(e => kg(num(e.weight))).join(' → ')} kg.`);
    if (doubt && diff <= -0.3) lines.push('Zo dňa na deň váha kolíše o kilo aj dve kvôli vode a jedlu, preto porovnávaj radšej týždne než jednotlivé rána.');
    if (doubt && diff > -0.3) lines.push('Skús dva týždne poctivo zapisovať všetko vrátane nápojov a olejov, prípadne uber 100–200 kcal denne alebo pridaj 2000 krokov.');
  } else lines.push(`⚖️ Tvoja aktuálna váha je **${kg(now)} kg**, na trend potrebujem aspoň dve merania.`);
  if (target && (eta || !doubt)) {
    const left = round(now - target, 1);
    if (Math.abs(left) < 0.5) lines.push(`🎯 Si na cieľovej váhe ${kg(target)} kg.`);
    else {
      lines.push(`Do cieľa ${kg(target)} kg ti ${left > 0 ? 'ostáva zhodiť' : 'chýba nabrať'} **${kg(Math.abs(left))} kg**.`);
      const good = perWeek && Math.sign(-left) === Math.sign(perWeek) && Math.abs(perWeek) >= 0.1;
      if (good) {
        const weeks = Math.ceil(Math.abs(left / perWeek)), then = dateOf(-weeks * 7, ctx.now);
        const months = ['januári', 'februári', 'marci', 'apríli', 'máji', 'júni', 'júli', 'auguste', 'septembri', 'októbri', 'novembri', 'decembri'];
        lines.push(`Pri doterajšom tempe to zaberie približne **${plural(weeks, 'týždeň', 'týždne', 'týždňov')}**, teda niekedy v ${months[then.getMonth()]} ${then.getFullYear()}. Je to odhad, tempo sa časom zvykne spomaliť.`);
      } else if (eta && !perWeek && shortSpan) lines.push('Na odhad mi treba vážiť sa aspoň týždeň, za pár dní ukazuje váha hlavne vodu. Zdravé tempo je 0,5 až 1 kg týždenne.');
      else if (eta) lines.push('Pri terajšom vývoji sa to spočítať nedá, lebo sa váha nehýbe tým smerom. Zdravé tempo je 0,5 až 1 kg týždenne.');
    }
  }
  return lines.join('\n');
}

interface Last { text: string; query: Partial<Query>; }
function lastTime(ctx: CoachContext, t: string): Last | null {
  const group = GROUPS.find(([re]) => re.test(t));
  const latest = (list: any[]) => sortByTime(list).pop();
  const none = (text: string): Last => ({ text, query: {} });
  const say = (e: any, icon: string, what: string, query: Partial<Query> = {}): Last => {
    const ago = toEntryDay({ timestamp: e.timestamp }, ctx.now);
    return { text: `${icon} ${cap(dayLabel(ago, ctx.now))}${ago > 2 ? ` (pred ${ago} dňami)` : ''}: ${what}.`, query: { daysAgo: ago, ...query } };
  };
  const foodSay = (e: any) => say(e, '🍽️', `${e.name}, ${Math.round(num(e.calories))} kcal${e.mealType ? `, na ${MEAL_AS[e.mealType as 'lunch'] || 'jedlo'}` : ''}`);
  if (group) {
    const e = latest(ctx.entries.food.filter(x => group[2].test(norm(x.name))));
    return e ? foodSay(e) : none(`V denníku, ktorý vidím, nemáš zapísané ${group[1]}.`);
  }
  const hits = findFoods(t).hits;
  if (hits.length) {
    const e = latest(ctx.entries.food.filter(x => hits.some(h => baseName(x.name) === h.item.name) || tokens(norm(baseName(x.name))).some(w => w.length > 3 && tokens(t).some(q => stem(q) === stem(w)))));
    return e ? foodSay(e) : none('V denníku za posledné dni to nemáš zapísané.');
  }
  const toks = tokenize(t);
  let name = '';
  for (let i = 0; i < toks.length && !name; i++) name = matchAt(ACTIVITY_INDEX, toks, i)?.item.name || '';
  if (name || /\bcvic|\bsport|\btrenov|\bhyb/.test(t)) {
    const any = !name || /\bcvic|\bsport|\btrenov/.test(t);
    const own = ctx.entries.exercise.filter(x => any || x.type === name);
    const e = latest(own);
    return e ? say(e, '🏃', `${e.type} ${num(e.duration)} min`, { act: e.type }) : none(`V denníku za posledné dni ${name ? `aktivitu „${name}“` : 'pohyb'} nemáš.`);
  }
  if (/\bvaz|\bvah/.test(t)) {
    const e = latest(ctx.entries.weight);
    return e ? say(e, '⚖️', `${kg(num(e.weight))} kg`) : none('Váhu zatiaľ nemáš zapísanú.');
  }
  return null;
}

/** „koľko som vážil v utorok?“, „pred dvoma týždňami?“: meranie z toho dňa alebo to najbližšie k nemu */
function weightAt(ctx: CoachContext, days: number): string {
  const now = currentWeight(ctx), list = sortByTime(ctx.entries.weight).map(e => ({ kg: num(e.weight), ago: toEntryDay({ timestamp: e.timestamp }, ctx.now) }));
  const near = [...list].sort((a, b) => Math.abs(a.ago - days) - Math.abs(b.ago - days) || a.ago - b.ago)[0];
  if (!near) return '⚖️ Váhu zatiaľ nemáš v denníku zapísanú ani raz. Napíš napríklad „vážim 80 kg“ a začnem ju sledovať.';
  const diff = round(now - near.kg, 1), then = near.ago ? `. Teraz máš ${kg(now)} kg${Math.abs(diff) < 0.1 ? ', teda rovnako' : `, teda o ${kg(Math.abs(diff))} kg ${diff < 0 ? 'menej' : 'viac'}`}` : '';
  return near.ago === days ? `⚖️ ${cap(dayLabel(days, ctx.now))} to bolo **${kg(near.kg)} kg**${then}.`
    : `⚖️ Z toho dňa meranie nemám. Najbližšie k nemu je ${dayLabel(near.ago, ctx.now)}: **${kg(near.kg)} kg**${then}.`;
}

/** Porovná terajšiu váhu s meraním spred zadaného počtu dní. */
function weightThen(ctx: CoachContext, days: number): string {
  const said = (ctx.lastBatch || []).filter(r => r.type === 'weight' && !toEntryDay(r.data, ctx.now)).pop();
  const now = said ? num(said.data.weight) : currentWeight(ctx);
  const old = sortByTime(ctx.entries.weight).map(e => ({ kg: num(e.weight), ago: toEntryDay({ timestamp: e.timestamp }, ctx.now) })).filter(e => e.ago >= Math.max(1, days / 2));
  const then = old.sort((a, b) => Math.abs(a.ago - days) - Math.abs(b.ago - days) || a.ago - b.ago)[0];
  if (!now || !then) return `⚖️ Z toho obdobia nemám v denníku žiadne meranie, takže to porovnať neviem. Teraz máš ${kg(now)} kg.`;
  const diff = round(now - then.kg, 1), day = dayTitle(then.ago, ctx.now);
  if (Math.abs(diff) < 0.1) return `⚖️ Rovnako. ${cap(day)} to bolo ${kg(then.kg)} kg, teraz **${kg(now)} kg**.`;
  return `⚖️ Je to **${diff < 0 ? 'menej' : 'viac'} o ${kg(Math.abs(diff))} kg**: ${day} ${kg(then.kg)} kg, teraz **${kg(now)} kg**.` +
    (Math.abs(diff) < 1 ? '\nZo dňa na deň váha kolíše aj o kilo kvôli vode a jedlu, preto sleduj hlavne trend za pár týždňov.' : '');
}

/** Koľkokrát a koľko niečoho je v denníku za obdobie. */
function howMany(ctx: CoachContext, t: string, range: { from: number; to: number; label: string }): string | null {
  const group = GROUPS.find(([re]) => re.test(t)), hits = group ? [] : findFoods(t).hits;
  if (!group && !hits.length) return null;
  const list = sortByTime(ctx.entries.food).filter(e => { const d = toEntryDay({ timestamp: e.timestamp }, ctx.now); return d <= range.from && d >= range.to; })
    .filter(e => group ? group[2].test(norm(e.name)) : hits.some(h => baseName(e.name) === h.item.name || h.item.name.split(' ').length === 1 && tokens(norm(baseName(e.name))).some(w => stem(w) === stem(norm(h.item.name)))));
  if (!list.length) return `${cap(range.label)} to v denníku nemáš zapísané ani raz.`;
  const item = hits[0]?.item, size = list.reduce((s, e) => s + (parseFloat((/\((\d+(?:[.,]\d+)?) (?:g|ml)\)/.exec(e.name) || [])[1]?.replace(',', '.') || '0') || 0), 0);
  const pieces = item?.piece && size ? round(size / item.piece, 1) : 0;
  const kcal = Math.round(list.reduce((s, e) => s + num(e.calories), 0));
  const total = pieces ? `**${kg(pieces)} ks**` : `**${list.length}×**`;
  return [`${item?.drink ? '🥤' : '🍽️'} ${cap(range.label)} máš zapísané ${total}${size ? `, spolu ${Math.round(size)} ${item?.drink ? 'ml' : 'g'}` : ''} a ${kcal} kcal:`,
    ...list.slice(-12).map(e => `  • ${dayTitle(toEntryDay({ timestamp: e.timestamp }, ctx.now), ctx.now)}: ${e.name}`)].join('\n');
}

/** „koľko kalórií mala tá včerajšia pizza?“: jedna položka z denníka, nie celý deň */
function itemOn(ctx: CoachContext, t: string, metric: Metric, ago: number): string | null {
  const group = GROUPS.find(([re]) => re.test(t)), hits = group ? [] : findFoods(t).hits, key = KEY[metric];
  if (!key || !group && !hits.length) return null;
  const list = entriesOn(ctx, 'food', ago).filter(e => group ? group[2].test(norm(e.name)) : hits.some(h => baseName(e.name) === h.item.name || tokens(norm(baseName(e.name))).some(w => w.length > 3 && stem(w) === stem(norm(h.item.name).split(' ')[0]))));
  if (!list.length) return null;
  const sum = (k: string) => round(list.reduce((s, e) => s + num(e[k]), 0), k === 'calories' ? 0 : 1), rest = (['calories', 'protein', 'carbs', 'fats'] as const).filter(k => k !== key);
  const label = { calories: 'kcal', protein: 'g bielkovín', carbs: 'g sacharidov', fats: 'g tukov' };
  return [`🍽️ ${cap(dayLabel(ago, ctx.now))}, ${list.map(e => e.name).join(' a ')}: **${sum(key as string)} ${UNIT[metric]}**.`, `K tomu ${rest.map(k => `${sum(k)} ${label[k]}`).join(', ')}.`].join('\n');
}

/** "jedol som dnes nejaké ovocie?" */
function didEat(ctx: CoachContext, t: string, when: When): string | null {
  const group = GROUPS.find(([re]) => re.test(t)), hits = group ? [] : findFoods(t).hits;
  if (!group && !hits.length) return null;
  const list = entriesOn(ctx, 'food', when.daysAgo).filter(x => group ? group[2].test(norm(x.name)) : hits.some(h => baseName(x.name) === h.item.name));
  const day = dayLabel(when.daysAgo, ctx.now);
  if (!list.length) return `Nie, ${day} to v denníku nemáš.`;
  return [`Áno, ${day}:`, ...foodList(ctx, list)].join('\n');
}

/** Staršie zápisy nemajú označený nápoj, vtedy rozhodne názov. */
const isDrink = (e: any) => e.category === 'drink' || !!FOODS.find(f => f.name === baseName(String(e.name)))?.drink;

/** Koľko tekutín je za deň v denníku a z čoho. */
function drankOn(ctx: CoachContext, ago: number): string {
  const list = entriesOn(ctx, 'food', ago).filter(isDrink), sums = new Map<string, number>();
  for (const e of list) { const ml = parseFloat((/\((\d+(?:[.,]\d+)?) (?:g|ml)\)/.exec(String(e.name)) || [])[1]?.replace(',', '.') || '0') || 0, name = baseName(String(e.name)); sums.set(name, (sums.get(name) || 0) + ml); }
  const day = cap(dayLabel(ago, ctx.now));
  if (!list.length) return `🥤 ${day} nemáš v denníku žiadny nápoj. Napíš mi napríklad „vypila som pol litra vody“ a zapíšem to.`;
  const all = Array.from(sums.values()).reduce((s, n) => s + n, 0), water = sums.get('Voda') || 0;
  return [`🥤 ${day} máš zapísané **${String(round(all / 1000, 2)).replace('.', ',')} l** nápojov:`, ...Array.from(sums.entries()).map(([name, ml]) => `  • ${name}: ${Math.round(ml)} ml`)].join('\n') +
    (ago === 0 && water && water < 1500 ? '\n\nK tomu sa ráta aj voda z jedla, napríklad z polievky či ovocia.' : '');
}

/** Čo všetko je v denníku za obdobie, deň po dni; prípadne len nápoje. */
function listRange(ctx: CoachContext, range: { from: number; to: number; label: string }, drinks: boolean): string {
  const lines: string[] = [];
  for (const d of recorded(ctx, 'food', range.from, range.to)) {
    const list = entriesOn(ctx, 'food', d).filter(e => !drinks || isDrink(e));
    if (list.length) lines.push(`  • ${dayTitle(d, ctx.now)}: ${list.map(e => e.name).join(', ')} – ${Math.round(list.reduce((s, e) => s + num(e.calories), 0))} kcal`);
  }
  if (!lines.length) return `${cap(range.label)} nemáš v denníku zapísan${drinks ? 'ý žiadny nápoj' : 'é žiadne jedlo'}.`;
  return [`${drinks ? '🥤' : '🍽️'} ${cap(range.label)} máš zapísané:`, ...lines].join('\n');
}

/** Ktoré jedlá toho dňa či obdobia priniesli najviac kalórií, tuku, bielkovín… */
function topItems(ctx: CoachContext, metric: Metric, from: number, to: number, label: string, least = false): string {
  const m = metric === 'protein' || metric === 'carbs' || metric === 'fats' ? metric : 'kcal', key = m === 'kcal' ? 'calories' : m;
  const list = ctx.entries.food.filter(e => { const d = toEntryDay({ timestamp: e.timestamp }, ctx.now); return d <= from && d >= to; }).sort((a, b) => (num(b[key]) - num(a[key])) * (least ? -1 : 1));
  if (!list.length) return nothing('žiadne jedlo', label);
  const sum = list.reduce((s, e) => s + num(e[key]), 0), value = (e: any) => `${round(num(e[key]), m === 'kcal' ? 0 : 1)} ${UNIT[m]}`;
  const share = sum ? Math.round(num(list[0][key]) / sum * 100) : 0;
  return [`🍽️ ${cap(label)} ${least ? 'najmenej' : 'najviac'} ${m === 'kcal' ? 'kalórií' : UNIT[m]!.slice(2)} ${least ? 'malo' : 'prinieslo'}: **${list[0].name}**, ${value(list[0])}${!least && share && list.length > 1 ? `, teda ${share} % z ${round(sum, 0)} ${UNIT[m]}` : ''}.`,
    ...(list.length > 1 ? ['Potom nasleduje:', ...list.slice(1, 4).map(e => `  • ${e.name} – ${value(e)}`)] : [])].join('\n');
}

/** „dodržal som včera cieľ?“ sa pýta naopak než „prekročil som ho?“ */
function keptTarget(ctx: CoachContext, range: { from: number; to: number; label: string }): string {
  const target = targetCalories(ctx), days = recorded(ctx, 'food', range.from, range.to), v = (d: number) => dayTotals(ctx, dateOf(d, ctx.now)).calories;
  if (!target) return 'Na to potrebujem tvoj denný cieľ. Doplň si v Nastaveniach vek, výšku a váhu.';
  if (!days.length) return `${cap(range.label)} nemám v denníku žiadne jedlo, takže to neviem posúdiť.`;
  const low = Math.round(tdee(ctx) * 0.6), poor = (d: number) => d > 0 && v(d) < Math.max(low, ctx.profile?.gender === 'female' ? 1000 : 1200);
  if (days.length === 1) {
    const d = days[0], diff = v(d) - target, day = dayLabel(d, ctx.now);
    if (!d && diff <= 0) return `🎯 Zatiaľ áno. Dnes máš ${v(d)} z ${target} kcal, ostáva ti ${-diff} kcal.`;
    if (diff > target * 0.05) return `Nie celkom. ${cap(day)} to bolo ${v(d)} kcal, teda ${diff} nad cieľom ${target} kcal. Jeden deň nič nepokazí, počíta sa priemer za týždeň.`;
    return `✅ Áno, do cieľa si sa zmestil: ${day} to bolo ${v(d)} z ${target} kcal.` + (poor(d) ? ' Je to však dosť málo jedla. Ak si nezapísal všetko, nevadí; ak áno, nabudúce pridaj.' : '');
  }
  const done = days.filter(d => d > 0), over = done.filter(d => v(d) > target * 1.05);
  if (!done.length) return `Dnes máš zatiaľ ${v(0)} z ${target} kcal.`;
  return [`${over.length ? `Na ${done.length - over.length} z ${done.length} dní áno.` : `✅ Áno, vo všetkých ${done.length} zapísaných dňoch.`} Cieľ je ${target} kcal.`, ...done.map(d => `  • ${dayTitle(d, ctx.now)}: ${v(d)} kcal${over.includes(d) ? ` (o ${v(d) - target} viac)` : ''}`)].join('\n');
}

function overTarget(ctx: CoachContext, range: { from: number; to: number; label: string }): string {
  const target = targetCalories(ctx), days = recorded(ctx, 'food', range.from, range.to);
  if (!target) return 'Na to potrebujem tvoj denný cieľ. Doplň si v Nastaveniach vek, výšku a váhu.';
  if (!days.length) return `${cap(range.label)} nemám v denníku žiadne jedlo.`;
  const v = (d: number) => dayTotals(ctx, dateOf(d, ctx.now)).calories;
  const over = days.filter(d => v(d) > target), most = [...days].sort((a, b) => v(b) - v(a))[0];
  if (!over.length) return `✅ Nie, ${range.label} si ani raz neprekročil ${target} kcal. Najbližšie k tomu to bolo ${dayLabel(most, ctx.now)} s ${v(most)} kcal.`;
  return [`Áno, ${plural(over.length, 'deň', 'dni', 'dní')} nad ${target} kcal:`, ...over.map(d => `  • ${dayTitle(d, ctx.now)}: ${v(d)} kcal (o ${v(d) - target} viac)`)].join('\n');
}

const SELF = /\bsom\b|\b(?:spim|spavam|vazim|jem|pijem|cvicim|beham|trenujem|prijimam|spalujem)\b|\bmoj\w*|\bmam\b|\bmi\b|\bzapisan\w*|\bdennik\w*|\bsa mi\b|\bnechudn\w*|\bchudnem\b|\bmal\w*\b/;
/** Otázky na radu, potrebu alebo potravinu nepatria do denníka. */
const ADVICE = /\bmam (?:radsej |dnes |denne |vlastne |si |teda )*(?:jest|zjest|prijat|cvicit|spat|vazit|dat|robit|ist|brat)\b|\bmal\w* by som\b|\bby som (?:si )?mal\w*|\bco by som\b|\bpotrebujem\b|\btreba\b|\bodporuc|\bnavrh|\bporad|\bplan\b|\bzdrav\w* prijem|\bstaci\b|\bako (?:mam|sa|to|si|cvicit|spat|zlepsit|znizit|zvysit|zacat|nabrat|schudnut)\b(?! (?:mi )?dari)|\bco (?:mam|robit|s tym)\b|\bpreco je\b|\bma (?:\w+ ){0,3}zmysel\b|\boplati sa\b/;

function result(text: string, q: Query): EngineResult {
  const today = q.mode === 'day' && !q.daysAgo && !q.meal && (q.metric === 'kcal' || q.metric === 'protein' || q.metric === 'carbs' || q.metric === 'fats');
  return { text, actions: [], intent: today ? 'today' : 'data', memory: { topic: 'data', query: q } };
}

/** Koľko dní denníka treba načítať, aby sa dalo odpovedať. Bežne stačí týždeň. */
export function historyDays(message: string, before?: Query, now = new Date()): number {
  const t = norm(message), days = twoDays(message, now) || [];
  // „tento mesiac viac ako minulý“ potrebuje dva mesiace
  if (/\bminul\w*|\bpredosl\w*|\bpredtym\b/.test(t) && /\bmesiac/.test(t)) return 62;
  const back = Math.max(6, ...days.map(d => d.daysAgo), findWhen(t, now, message)?.daysAgo ?? 0, rangeOf(t, now)?.from ?? 0, before?.range?.from ?? 0, before?.daysAgo ?? 0);
  // "a v stredu?" po otázke na minulý týždeň, "kedy som naposledy behal?"
  const wide = before?.last || /\bnaposled\w*|\bkedy som\b|\bmesiac\w*|\bpred \w+ (?:dnami|tyzdn\w*)|\brekord\w*|\bkolkokrat\b|\b\d{1,2}\. ?\d{1,2}\b/.test(t) ? 31
    : /\bminul\w*|\bpredminul\w*|\bpredosl\w*|\bposledn\w*|\b(?:dva|tri|2|3) tyzdn\w*/.test(t) ? 21 : 7;
  return Math.min(Math.max(back + 1, wide), OLDEST);
}
/** Najviac pol roka dozadu, aby jedna otázka neprečítala celý denník. */
const OLDEST = 186;

/** Odpoveď na otázku o vlastných záznamoch, alebo null, keď sa správa netýka denníka. */
export function answerHistory(message: string, ctx: CoachContext, question: boolean): EngineResult | null {
  const t = norm(message);
  const when = findWhen(t, ctx.now, message), meal = findMeal(t), named = metricOf(t), act = named === 'exercise' || named === 'burned' || /\bkolkokrat\b|\bako casto\b/.test(t) ? actOf(t) : '';
  const metric = named || (act ? 'exercise' as Metric : null);
  // „v stredu minulý týždeň“ je jeden deň, nie celý týždeň
  const range = when && when.daysAgo > 0 && /\bminul\w* tyzd/.test(t) ? null : rangeOf(t, ctx.now);
  /** „koľko som zjedol“ bez slova kalórie */
  const plainAte = metric === 'items' || metric === 'kcal' && !/kalori|\bkcal\b|\bprij(?:em|mu)\b/.test(t);
  const before = ctx.memory?.query;
  if (question && range && range.from >= OLDEST) return { text: 'V chate vidím najviac posledného pol roka denníka. Skús kratšie obdobie, napríklad „za posledné 3 mesiace“.', actions: [], intent: 'data' };

  // --- "a v pondelok?", "a stres?", "a na večeru?", "a čo som mal vtedy na obed?" ---
  const short = tokens(t).length <= 9;

  // --- "a ktoré jedlo z toho malo najviac?", "prečo som mal v nedeľu tak veľa tuku?" ---
  const biggest = /\b(?:ktor\w*|co) (?:\w+ ){0,3}?(?:jedl\w*|polozk\w*|potravin\w*|vec|z toho|z nich|bol[ao]?|mal[ao]?|to)\b.*\b(?:najviac|najvacsi\w*|najkalorick\w*|najtucn\w*|najmenej)\b/.test(t) && !/\b(?:den|dni|kedy|jest|zjest|ma|maju|je|su|by)\b/.test(t);
  const cause = /\b(?:preco|z coho|od coho|cim|v com)\b/.test(t) && /\b(?:vela|tolko|tak vysok\w*|vysok\w*|prilis|privela|viac)\b/.test(t) && /\b(?:som|bol[aoi]?|mal[aoi]?)\b/.test(t);
  if (question && (biggest || cause) && !findFoods(t).hits.length) {
    const m = metric && FOOD_METRICS.includes(metric) ? metric : before && FOOD_METRICS.includes(before.metric) ? before.metric : biggest ? 'kcal' : null;
    if (m && (when || range || before || /\bdnes\b/.test(t) || biggest)) {
      const span = range || (!when ? before?.range : undefined), ago = when?.daysAgo ?? before?.daysAgo ?? 0;
      return result(topItems(ctx, m, span?.from ?? ago, span?.to ?? ago, span?.label ?? dayLabel(ago, ctx.now), /\bnajmenej\b/.test(t)), { metric: m, mode: 'day', ...(span ? { range: span } : { daysAgo: ago }) });
    }
  }
  const states = !question && (/^(?:mood|stress|sleep|weight)$/.test(metric || '') && /\d/.test(t) && !when && !range || findFoods(t).hits.length > 0 || /\b(?:som|zapis|pridaj)\b/.test(t));
  // --- "koľko kalórií som pri tom spálil?" po „kedy som naposledy behal?“ ---
  if (before?.last && before.daysAgo !== undefined && short && !states && !when && !range && (before.act && /\bspalil\w*|\bkalori|\bkcal\b|\bako dlho\b|\bkolko minut|\bkolko casu/.test(t) || /\bpri tom\b|\bvtedy\b|\bten den\b/.test(t) && metric)) {
    const m: Metric = before.act && (!metric || metric === 'kcal' || metric === 'burned' || metric === 'exercise') ? /\bako dlho|\bminut|\bcasu/.test(t) ? 'exercise' : 'burned' : metric || 'kcal';
    const q: Query = { metric: m, mode: 'day', daysAgo: before.daysAgo, ...(m === 'burned' || m === 'exercise' ? { act: before.act } : {}) };
    return result(dayAnswer(ctx, q), { ...q, last: true });
  }
  if (before?.last && short && !states && /^(?:a|aj|no)\b/.test(t)) {
    const last = lastTime(ctx, t);
    if (last) return result(last.text, { ...before, act: undefined, daysAgo: undefined, ...last.query });
  }
  // --- "ktorý deň som zjedol najviac?" a potom "a kedy najmenej?" ---
  const flip = /\bnajmenej\b|\bnajslabsi\w*|\bnajkrats\w*|\bnajnizs\w*/.test(t) ? 'min' : /\bnajviac\b|\bnajdlhs\w*|\bnajvyss\w*|\bnajvacs\w*/.test(t) ? 'max' : null;
  if (before && flip && short && /^(?:a|aj|no|kedy)\b/.test(t) && !findFoods(t).hits.length) {
    const q: Query = { ...before, ...(metric ? { metric } : {}), ...(range ? { range } : {}), mode: flip };
    return result(extremes(ctx, q), q);
  }
  // --- "a koľko som mal pred týždňom?", "a pred 4 týždňami?" po váhe ---
  const back = (before?.metric === 'weight' && short && !states || question && metric === 'weight' && /\bsom\b|\bbol[aoi]?\b|\bmal[ai]?\b/.test(t) && !/\bako pred|\bnez pred|\bod\b/.test(t)) ? /\bpred (?:(tyzdnom|mesiacom|rokom)|(\d+|dvoma|dvomi|troma|tromi|styrmi) (dnami|tyzdnami|mesiacmi))\b/.exec(t) : null;
  if (back && (!metric || metric === 'weight' || !/kalor|kcal|jedol|jedla|prijem/.test(t))) {
    const count = back[2] ? parseNumber(back[2]) ?? (/^dv/.test(back[2]) ? 2 : /^tr/.test(back[2]) ? 3 : 4) : 1, unit = back[1] || back[3];
    const days = count * (/^t/.test(unit) ? 7 : /^m/.test(unit) ? 30 : /^r/.test(unit) ? 365 : 1);
    return result(before?.metric === 'weight' ? weightThen(ctx, days) : weightAt(ctx, days), { metric: 'weight', mode: 'day' });
  }
  // --- "to je málo, nie?", "je to v poriadku?" ---
  if (before && short && !when && !meal && !findFoods(t).hits.length && /^(?:(?:a|no|hm+|ale) )*(?:to|je to|nie je to|je|neni)\b.*\b(?:malo|vela|privela|pomal\w*|rychl\w*|dobr\w*|zle|v poriadku|normaln\w*|ok|okej|dost|fajn|super|slabe)\b/.test(t)) {
    const text = verdict(ctx, before);
    if (text) return result(text, before);
  }
  if (before && short && !states && /^(?:a|aj|ale|no|dobre|ok|hej|este|potom|co|kolko|vcera|dnes|v|vo|na)\b/.test(t) && !ADVICE.test(t) && !/\b(?:zjedol|zjedla|vypil|vypila) som\b(?!.*\?)/.test(t) || (before && /\bvtedy\b|\bten den\b/.test(t))) {
    const sameDay = /\bvtedy\b|\bten den\b|\bv ten\b/.test(t);
    const changed = when || meal || metric || range || sameDay;
    // "a čo teda na večeru?" po "koľko mi chýba" sa pýta na radu, nie na zápis
    const advice = meal && !when && !metric && !sameDay && !before.daysAgo && !before.meal && !before.range && /\bco\b/.test(t) && !/\b(?:som|bol[aoi]?)\b/.test(t) && !entriesOn(ctx, 'food', 0).some(e => e.mealType === meal);
    if (advice) return null;
    if (changed && !(findFoods(t).hits.length && !metric && !when && !meal)) {
      const q: Query = { ...before, ...(metric ? { metric } : {}), last: undefined };
      if (metric !== 'exercise' && metric !== 'burned' || act) q.act = act || (metric ? undefined : before.act);
      if (when) { q.daysAgo = when.daysAgo; delete q.range; if (!meal && !/\b(?:obed|vecer|ranaj)/.test(t)) q.meal = before.meal && !/\bden\b/.test(t) ? before.meal : undefined; q.mode = 'day'; }
      if (range) { q.range = range; delete q.daysAgo; if (q.mode === 'day') q.mode = 'average'; }
      if (meal && !(meal === 'dinner' && /\bvecer\b/.test(t) && !/\bna\b/.test(t))) q.meal = meal;
      if (metric && !FOOD_METRICS.includes(metric)) delete q.meal;
      if (metric === 'weight') return result(weightTrend(ctx), q);
      if (q.mode === 'max' || q.mode === 'min') return result(extremes(ctx, q), q);
      if (q.range) return result(rangeAnswer(ctx, q), q);
      return result(dayAnswer(ctx, { ...q, daysAgo: q.daysAgo ?? 0 }), q);
    }
  }
  if (!question) return null;

  // --- "koľko som dnes vypila?" ---
  if (/\bkolko\b/.test(t) && /\b(?:vypil\w*|pil|pila)\b/.test(t) && !range && !metric?.match(/kcal|protein|carbs|fats/) && !findFoods(t).hits.length && !/\b(?:mam|treba|by som|denne)\b/.test(t)) {
    const ago0 = when?.daysAgo ?? 0;
    return result(drankOn(ctx, ago0), { metric: 'items', mode: 'day', daysAgo: ago0 });
  }

  // --- "je to viac ako pred týždňom?" po váhe ---
  const ago = /\b(?:ako|nez|oproti|voci|od) (?:pred )?(?:(tyzdnom|mesiacom|vcera\w*|minul\w* tyzd\w*)|(\d+|dvoma|troma|dvomi|tromi) (dnami|tyzdnami))\b/.exec(t);
  const weighed = (ctx.lastBatch || []).some(r => r.type === 'weight') || before?.metric === 'weight' || ctx.memory?.topic === 'weight';
  if (ago && (metric === 'weight' || !metric && weighed)) {
    const n = ago[2] ? parseNumber(ago[2]) ?? (/^dv/.test(ago[2]) ? 2 : 3) : 1;
    const days = ago[2] ? n * (/^t/.test(ago[3]) ? 7 : 1) : /^vcera/.test(ago[1]) ? 1 : /^mes/.test(ago[1]) ? 30 : 7;
    return result(weightThen(ctx, days), { metric: 'weight', mode: 'day' });
  }

  // --- váha: trend, pochybnosť, odhad cieľa ---
  if (/\bnechudn\w*|\bnehyb\w* (?:sa )?(?:mi )?(?:vaha|z miesta)|\bvaha (?:mi )?(?:stoji|stagnuje|neklesa|sa nehybe)|\bstojim na mieste|\bchudnem (?:vobec|vlastne|naozaj)|\b(?:ci|naozaj|vobec) (?:naozaj |vobec )?chudnem|\bprec?o (?:mi )?(?:neklesa|nechudn)/.test(t) && !/\bcink|\bbench|\bdrep/.test(t) && sortByTime(ctx.entries.weight).length >= 2) {
    return result(weightTrend(ctx, 30, false, true), { metric: 'weight', mode: 'day' });
  }
  if (/\b(?:kedy|ako dlho|za ako|kolko tyzdnov|kolko mesiacov|stihnem)\b.*(?:ciel|\bkg\b|\bkil|vah|dosiahn|schudn|budem|bude)/.test(t) && !/\bnaposled/.test(t) && (metric === 'weight' || /ciel|schudn|dosiahn/.test(t)) ||
    /\b(?:chyba|ostava|zostava)\b.*\b(?:ciel\w* vah|do ciela)\b.*\bkedy\b|\bna \d{2,3}\b.*\bbudem\b.*\bkedy\b|\bkedy\b.*\bbudem\b.*\bna \d{2,3}\b/.test(t)) {
    return result(weightTrend(ctx, 30, true), { metric: 'weight', mode: 'day' });
  }
  if (/\b(?:vah[auy]|vahou|kila)\b.*\b(?:meni|menila|vyvija\w*|klesa\w*|stupa\w*|hybe|trend\w*|vyvoj\w*)\b|\b(?:meni|menila|vyvija\w*|hybe|vyvoj\w*|trend\w*)\b.*\bvah/.test(t) && !/\bpreco\b/.test(t)) {
    return result(weightTrend(ctx, range?.from ?? 30), { metric: 'weight', mode: 'day' });
  }
  // "schudol som?" sa pýta na vlastnú váhu, nie na rady
  if (/^(?:(?:a|tak|no|uz|ci) )*(?:som )?(?:uz )?(?:schudol|schudla|pribral|pribrala|zhodil|zhodila)(?: som)?(?: (?:uz|teda|dnes|nieco|vobec))*$/.test(t)) return { firm: true, ...result(weightTrend(ctx, 30), { metric: 'weight', mode: 'day' }) };
  if (/\bkolko\b.*\b(?:schudol|schudla|pribral|pribrala|zhodil|zhodila|nabral|nabrala|dole)\b|\b(?:schudol|schudla|pribral|pribrala) som\b.*\b(?:nejak|vobec|nieco|za)\b/.test(t)) {
    return result(weightTrend(ctx, range?.from ?? 30), { metric: 'weight', mode: 'day' });
  }

  // --- "koľko mi ešte chýba bielkovín?", "mám už dosť bielkovín?" ---
  if (metric && !/\bco (?:by som |si |mam |este )*(?:mal\w* |si )*(?:dat|zjest|jest|uvarit|doplnit)\b/.test(t) && ['protein', 'carbs', 'fats', 'kcal'].includes(metric) && (!when || !when.daysAgo) && !range && !findFoods(t.replace(/\bprotein(?:y|u|ov|om|och|ami)?\b/g, ' ')).hits.length &&
    (/\b(?:chyba|ostava|zostava|zvysuje|treba (?:este )?doplnit)\b/.test(t) && /\bmi\b|\bmam\b|\beste\b/.test(t) && metric !== 'kcal' || /\bmam (?:\w+ ){0,3}(?:dost|malo|vela|splnen\w*)\b/.test(t))) {
    const q: Query = { metric, mode: 'day', daysAgo: 0 }, goal = metric === 'protein' ? proteinTarget(ctx) : metric === 'kcal' ? targetCalories(ctx) : 0;
    const have = Math.round(num(dayTotals(ctx, ctx.now)[KEY[metric]!]));
    const lead = goal && /\bdost\b|\bsplnen/.test(t) ? (have >= goal ? 'Áno. ' : 'Ešte nie. ') : '';
    return result(lead + dayAnswer(ctx, q), q);
  }

  // --- "koľko kalórií mala tá včerajšia pizza?" ---
  if (when && metric && KEY[metric] && !plainAte && /\bkolko\b/.test(t) && /\b(?:mal[aoi]?|bol[aoi]?|obsahoval\w*)\b/.test(t) && !/\bsom\b/.test(t)) {
    const one = itemOn(ctx, t, metric, when.daysAgo), food = one ? null : findFoods(t).hits[0]?.item.name;
    if (one) return result(one, { metric, mode: 'day', daysAgo: when.daysAgo });
    if (food) return result(`${cap(dayLabel(when.daysAgo, ctx.now))} „${food.toLowerCase()}“ v denníku nemáš. Bežnú porciu ti poviem, keď napíšeš „koľko kalórií má ${food.toLowerCase()}“.`, { metric, mode: 'day', daysAgo: when.daysAgo });
  }

  if (ADVICE.test(t) && !/\bv denniku\b|\bzapisan/.test(t)) return null;
  if (!SELF.test(t)) return null;

  // --- naposledy ---
  if (/\bnaposled\w*|\bkedy som\b/.test(t) && !/\bktory den\b/.test(t)) {
    const last = lastTime(ctx, t);
    if (last) return result(last.text, { metric: metric || 'items', mode: 'day', last: true, ...last.query });
  }

  // --- "koľko pív mám zapísaných za posledných 7 dní?" ---
  if (/\bkolko\b|\bkolkokrat\b/.test(t) && !/kalori|\bkcal\b|bielkov|protein|sacharid|\btuk|\bcuk(?:or|ru)\b/.test(t) && (range || when || /\bzapisan|\bdennik|\bkolkokrat\b|\bkolko krat\b/.test(t))) {
    const text = howMany(ctx, t, when ? { from: when.daysAgo, to: when.daysAgo, label: when.label } : range || (/\bkrat\b|\bkolkokrat\b/.test(t) ? { from: 29, to: 0, label: 'za posledný mesiac' } : { from: 6, to: 0, label: 'za posledných 7 dní' }));
    if (text) return result(text, { metric: 'items', mode: 'day', daysAgo: when?.daysAgo ?? 0 });
  }

  const past = /\b(?:som|sme)\b/.test(t) && /\b\w+(?:l|la|li|lo)\b/.test(t) || /\bv denniku\b|\bzapisan\w*|\bmam (?:dnes|vcera|za)\b/.test(t);
  // --- dva dni proti sebe ---
  const pair = /\b(?:viac|menej|lepsi\w*|horsi\w*|rozdiel|porovna\w*|oproti)\b/.test(t) ? twoDays(message, ctx.now) : null;
  const wanted = ([['mood', /\bnalad/], ['stress', /\bstres/], ['sleep', /\bspan|\bspal/], ['protein', /bielkovin/], ['kcal', /kalori|\bkcal/], ['exercise', /\bpohyb|\bcvic|\btrening/], ['weight', /\bvazil|\bvah[auy]\b/]] as Array<[Metric, RegExp]>).filter(([, re]) => re.test(t)).map(([m]) => m);
  if (pair && wanted.length > 1) {
    const names: Partial<Record<Metric, string>> = { mood: '😊 Nálada', stress: '😰 Stres', sleep: '😴 Spánok', protein: '🥩 Bielkoviny', kcal: '🍽️ Kalórie', exercise: '🏃 Pohyb', weight: '⚖️ Váha' };
    return result(wanted.map(m => `${names[m]}: ${compare(ctx, m, pair[0], pair[1])}`).join('\n'), { metric: wanted[0], mode: 'day', daysAgo: pair[0].daysAgo });
  }
  // "porovnaj mi pondelok a utorok": celé dni, nie jedno číslo
  if (pair && !metric && !meal && /\bporovna|\brozdiel/.test(t)) {
    const rows = ([['kcal', '🍽️ Kalórie'], ['protein', '🥩 Bielkoviny'], ['exercise', '🏃 Pohyb'], ['sleep', '😴 Spánok']] as Array<[Metric, string]>)
      .filter(([m]) => pair.some(w => entriesOn(ctx, m === 'exercise' ? 'exercise' : m === 'sleep' ? 'sleep' : 'food', w.daysAgo).length))
      .map(([m, name]) => `${name}: ${compare(ctx, m, pair[0], pair[1])}`);
    return result(rows.length ? rows.join('\n') : nothing('žiadny záznam', `${dayLabel(pair[0].daysAgo, ctx.now)} ani ${dayLabel(pair[1].daysAgo, ctx.now)}`), { metric: 'kcal', mode: 'day', daysAgo: pair[0].daysAgo });
  }
  if (pair) return result(compare(ctx, metric || 'kcal', pair[0], pair[1]), { metric: metric || 'kcal', mode: 'day', daysAgo: pair[0].daysAgo });
  // --- tento týždeň proti minulému ---
  const spans = /\b(?:viac|menej|lepsi\w*|lepsie|horsi\w*|horsie|rozdiel|porovna\w*|oproti|rovnako)\b/.test(t) && /\b(?:ako|nez|oproti|s|a|voci) (?:ten |tym |ta |za |v |to )?(?:minul\w*|predosl\w*|predtym|predchadzajuc\w*)\b/.test(t) && !when ? /\bmesiac/.test(t) ? 30 : /\btyzd/.test(t) ? 7 : 0 : 0;
  if (spans) {
    const m = metric || 'kcal';
    return result(compareSpans(ctx, m, spans), { metric: m, mode: 'average', range: { from: spans - 1, to: 0, label: `za posledných ${spans} dní` } });
  }
  // --- "aký som mal včera stres a náladu?", "koľko som spal a vážil v utorok?" ---
  if (wanted.length > 1 && (when || range) && metric !== 'burned' && past && / (?:a|aj|i) /.test(t) && !/\bnaj(?:viac|menej|leps|hors)/.test(t) && !findFoods(t).hits.length) {
    const said = wanted.map(m => when ? dayAnswer(ctx, { metric: m, mode: 'day', daysAgo: when.daysAgo, ...(meal && FOOD_METRICS.includes(m) ? { meal } : {}) }) : rangeAnswer(ctx, { metric: m, mode: 'average', range: range! }));
    return { ...result(said.join('\n'), { metric: wanted[0], mode: when ? 'day' : 'average', ...(when ? { daysAgo: when.daysAgo } : { range: range! }) }), also: 'data' };
  }

  // --- najviac, najmenej ---
  const superlative = /\bnajviac\b|\bnajvacs\w*|\bnajdlhs\w*|\bnajvyss\w*|\bnajkalorick\w*|\bnajlepsi\w*|\brekord\w*/.test(t) ? 'max' : /\bnajmenej\b|\bnajmens\w*|\bnajkrats\w*|\bnajnizs\w*|\bnajhorsi\w*/.test(t) ? 'min' : null;
  if (superlative && (past || /\bktory\b|\bkedy\b/.test(t)) && !/\bktor\w* (?:jedl|potravin)/.test(t)) {
    // "ktorý deň som ich mal najviac?" po bielkovinách
    const same = before && /\b(?:ich|toho|ho|z toho)\b/.test(t) ? before.metric : null;
    const m = same || metric || (/\bnalad/.test(t) ? 'mood' : before && !/\b(?:jed\w*|zjed\w*|kalor\w*)\b/.test(t) ? before.metric : 'kcal'), q: Query = { metric: m, mode: superlative, range: range || undefined };
    return result(extremes(ctx, q), q);
  }

  // --- prekročil som cieľ? ---
  if (/\bprekroc\w*|\bpresiahol|\bpresiahla|\bpresvihol|\bpresvihla|\bnad (?:ciel\w*|limit\w*|2\d{3})\b|\bdodrzal\w*|\bdodrziavam\b|\b(?:zmestil\w*|vosiel|vosla) (?:som )?(?:sa )?do (?:ciel|limit|kalori)\w*|\bsplnil\w* .*\bciel/.test(t) && !/\bmozem\b/.test(t) && !/bielkovin|protein/.test(t)) {
    return result((/\bdodrz|\bzmestil|\bvos(?:iel|la)|\bsplnil/.test(t) ? keptTarget : overTarget)(ctx, when ? { from: when.daysAgo, to: when.daysAgo, label: when.label } : range || { from: 6, to: 0, label: 'za posledných 7 dní' }), { metric: 'kcal', mode: 'average', range: range || undefined });
  }

  // --- zhrnutie dňa ---
  if (metric === 'summary') return result(daySummary(ctx, when?.daysAgo ?? 0), { metric: 'summary', mode: 'day', daysAgo: when?.daysAgo ?? 0 });
  if (when && /\bzhrn\w*|\bsumar\w*|\bprehlad\w*|\bako (?:som|to|sa mi)\b.*\b(?:dopadl\w*|dopadol|obstal\w*|bol|bola|dari\w*|isl\w*|vyzeral\w*)|\bvyhodnot\w*/.test(t)) {
    return result(daySummary(ctx, when.daysAgo), { metric: 'summary', mode: 'day', daysAgo: when.daysAgo });
  }

  // --- priemery a súčty za obdobie ---
  const wantsAverage = /\bpriemer\w*|\bdenne\b|\bza den\b/.test(t), quantity = /\b(?:kolko|priemer\w*|viac|menej|najviac|najmenej)\b/.test(t);
  // "jedol som tento týždeň nejakú zeleninu?", "čo som jedol cez víkend?": zoznam, nie priemer
  if (range && plainAte && !quantity) {
    const counted = howMany(ctx, t, range), drinks = /\b(?:pil|pila|vypil\w*)\b/.test(t);
    if (counted) return result(counted, { metric: 'items', mode: 'day', range });
    if (range.from <= 14) return result(listRange(ctx, range, drinks), { metric: 'items', mode: 'day', range });
  }
  if ((range || wantsAverage) && metric && (past || wantsAverage || /\bza posled|\bmoj\w*|\bmam\b/.test(t))) {
    const q: Query = { metric, mode: /\bspolu\b|\bdokopy\b|\bcelkov\w*|\bdohromady\b|\bza cely (?:tyzden|mesiac|vikend)\b/.test(t) && !wantsAverage ? 'total' : 'average', range: range || { from: 6, to: 0, label: 'za posledných 7 dní' }, ...(act ? { act } : {}) };
    return result(rangeAnswer(ctx, q), q);
  }
  if (!range && metric && /\bkolko ?krat\b|\bkolkokrat\b|\bako casto\b/.test(t) && past) {
    const q: Query = { metric: 'exercise', mode: 'average', range: act ? { from: 29, to: 0, label: 'za posledný mesiac' } : { from: 6, to: 0, label: 'za posledných 7 dní' }, ...(act ? { act } : {}) };
    return result(rangeAnswer(ctx, q), q);
  }

  // --- "čo som jedol cez víkend?", "pila som cez víkend niečo?" ---
  if (range && range.from <= 14 && /\b(?:pil|pila|vypil\w*|jedol|jedla|zjed\w*|mal|mala)\b/.test(t) && !/\b(?:kolko|priemer\w*|viac|menej|najviac|najmenej)\b/.test(t) && (!metric || metric === 'items')) {
    const drinks = /\b(?:pil|pila|vypil\w*)\b/.test(t), counted = howMany(ctx, t, range);
    return result(counted || listRange(ctx, range, drinks), { metric: 'items', mode: 'day', range });
  }

  // --- jedol som dnes ovocie? ---
  if (/^(?:a )?(?:jedol|jedla|mal|mala|zjedol|zjedla|pil|pila|vypil|vypila)\b/.test(t) && !/\b(?:kolko|co|kedy|viac|menej)\b/.test(t)) {
    const text = didEat(ctx, t, when || { daysAgo: 0, label: 'dnes' });
    if (text) return result(text, { metric: 'items', mode: 'day', daysAgo: when?.daysAgo ?? 0 });
  }

  // --- "koľko som vážil v utorok?" ---
  if (metric === 'weight' && when && when.daysAgo > 0 && past) return result(weightAt(ctx, when.daysAgo), { metric: 'weight', mode: 'day', daysAgo: when.daysAgo });

  // --- jeden deň ---
  if (metric && (past || when) && metric !== 'weight') {
    if (!past && !/\bmam\b/.test(t)) return null;
    const own = findFoods(t).hits;
    // "koľko kalórií mal ten rožok?" je otázka na potravinu
    if (own.length && FOOD_METRICS.includes(metric) && !when) return null;
    if (FOOD_METRICS.includes(metric) && metric !== 'items' && !plainAte && (own.length || /\bmas[oa]\b|\bovoci|\bzelenin|\bsladk/.test(t))) {
      const one = itemOn(ctx, t, metric, when?.daysAgo ?? 0);
      if (one) return result(one, { metric, mode: 'day', daysAgo: when?.daysAgo ?? 0 });
      // "koľko kalórií mala tá včerajšia pizza?", ktorá v denníku nie je: povie aspoň tabuľku
      if (own.length && !/\bsom\b/.test(t)) return null;
    }
    const q: Query = { metric, mode: 'day', daysAgo: when?.daysAgo ?? (metric === 'sleep' || metric === 'mood' || metric === 'stress' ? recorded(ctx, metric, 60, 0)[0] ?? 0 : 0), ...(meal && FOOD_METRICS.includes(metric) ? { meal } : {}), ...(act ? { act } : {}) };
    if (q.metric === 'exercise' && !when && !/\bdnes/.test(t)) {
      const wide: Query = { metric: 'exercise', mode: 'average', range: { from: 6, to: 0, label: 'za posledných 7 dní' }, ...(act ? { act } : {}) };
      return result(rangeAnswer(ctx, wide), wide);
    }
    let text = dayAnswer(ctx, q);
    // "koľko to malo kalórií" je sloveso mať, nie „málo“; jedno jedlo sa s denným príjmom neporovnáva
    if (!q.meal && metric === 'kcal' && entriesOn(ctx, 'food', q.daysAgo ?? 0).length && (/\b(?:nizk\w*|vela|privela|prilis|v poriadku|ok|dost|normalne)\b/.test(t) || /\bmalo\b/.test(t) && !/\bkolko\b.*\bmalo\b/.test(t))) text += '\n' + judge(ctx, q.daysAgo ?? 0, /\bmalo\b|\bnizk/.test(t) ? 'little' : /\bdost\b|\bok\b|\bv poriadku|\bnormaln/.test(t) ? 'enough' : 'much');
    return result(text, q);
  }
  return null;
}

/** "To je málo, nie?" po odpovedi z denníka. */
export function verdict(ctx: CoachContext, q: Query): string | null {
  const ago = q.daysAgo ?? 0;
  if (q.metric === 'weight') {
    const list = sortByTime(ctx.entries.weight), first = list[0], last = list[list.length - 1];
    if (list.length < 2) return 'Na to potrebujem aspoň dve merania s odstupom týždňa. Zdravé tempo je 0,5 až 1 kg týždenne.';
    const span = Math.max(1, ((toDate(last.timestamp)?.getTime() || 0) - (toDate(first.timestamp)?.getTime() || 0)) / 86400000);
    const week = (num(last.weight) - num(first.weight)) / span * 7, pace = kg(round(Math.abs(week), 1));
    if (span < 5 || Math.abs(week) < 0.15) return 'Váha teraz viac-menej stojí. Zdravé tempo chudnutia je 0,5 až 1 kg týždenne, ak ho chceš, uber 100 až 200 kcal denne alebo pridaj 2000 krokov.';
    if (week > 0) return `Priberáš približne ${pace} kg týždenne. Pri naberaní svalov je primerané 0,2 až 0,5 kg týždenne; ak chceš chudnúť, uber 300 až 500 kcal denne.`;
    return week < -1.1 ? `Je to skôr rýchle: približne ${pace} kg týždenne. Bezpečnejšie je 0,5 až 1 kg, inak mizne aj sval. Pridaj trochu jedla, hlavne bielkoviny.`
      : `Nie, je to dobré a zdravé tempo: približne ${pace} kg týždenne. Odporúča sa 0,5 až 1 kg týždenne, vtedy ide dole hlavne tuk a výsledok sa ľahšie udrží.`;
  }
  if (q.metric === 'sleep') return 'Dospelý potrebuje 7 až 9 hodín spánku. Pod 6 hodín rastie hlad a klesá výkon, takže ak si pod tým, skús ísť spať o pol hodiny skôr.';
  if (q.metric === 'exercise' || q.metric === 'burned') {
    const min = Math.round(ctx.entries.exercise.filter(e => toEntryDay({ timestamp: e.timestamp }, ctx.now) < 7).reduce((s, e) => s + num(e.duration), 0));
    return `Za posledných 7 dní máš ${min} minút pohybu. Odporúča sa aspoň 150 minút týždenne a k tomu dvakrát posilňovanie, ${min >= 150 ? 'takže si na tom dobre.' : `takže ti chýba ešte ${150 - min} minút.`}`;
  }
  if (q.metric === 'protein') {
    const goal = proteinTarget(ctx), have = dayTotals(ctx, dateOf(ago, ctx.now)).protein;
    return goal ? have >= goal * 0.9 ? `Je to dobré: ${have} g z cieľa ${goal} g.` : `Je to menej, než by sa hodilo: ${have} g z cieľa ${goal} g. Pomôže ${proteinIdeas(ctx)}.` : null;
  }
  if (q.metric === 'kcal' || q.metric === 'items' || q.metric === 'summary') return ago || ctx.now.getHours() >= 21 ? judge(ctx, ago, 'little') : 'Deň ešte neskončil, takže to neber ako hotové číslo. Dojedz normálne, hlavne niečo s bielkovinami.';
  return null;
}

/** Je denný príjem málo, akurát alebo priveľa? */
function judge(ctx: CoachContext, ago: number, asked: 'little' | 'enough' | 'much'): string {
  const kcal = dayTotals(ctx, dateOf(ago, ctx.now)).calories, target = targetCalories(ctx) || 2000;
  const floor = ctx.profile?.gender === 'female' ? 1200 : 1500;
  if (!ago && ctx.now.getHours() < 21 && kcal < target * 0.85) return `${asked === 'enough' ? 'Zatiaľ nie, ale deň' : asked === 'much' ? 'Nie, a deň' : 'Zatiaľ áno, ale deň'} ešte neskončil. Do cieľa ti ostáva ${target - kcal} kcal, tak si pokojne daj ďalšie jedlo a k nemu niečo s bielkovinami.`;
  if (kcal < floor) return `${asked === 'little' ? 'Áno, je to málo.' : asked === 'much' ? 'Nie, je to skôr málo.' : 'Skôr nie, je to málo.'} Pod ${floor} kcal by si dlhodobo ísť nemal, chýbali by ti bielkoviny aj energia. Ak si vtedy nezapísal všetko, je to v poriadku; ak áno, pridaj na budúce poriadnejší obed alebo desiatu.`;
  if (kcal > target * 1.15) return (asked === 'little' ? 'Málo to nie je. ' : asked === 'enough' ? 'Áno, dosť to je. ' : 'Áno, trochu. ') + 'Je to nad cieľom, ale jeden deň nič nepokazí. Počíta sa priemer za týždeň.';
  return kcal >= target * 0.85 ? `${asked === 'enough' ? 'Áno.' : 'Nie, je to v poriadku.'} Je to blízko tvojho cieľa ${target} kcal.` : `Je to o ${target - kcal} kcal menej než tvoj cieľ ${target} kcal. Jeden taký deň nevadí, každý deň by to však bolo málo.`;
}
