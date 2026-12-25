// Živý tréner na úvodnej stránke. Je to ten istý engine ako v appke (src/app/ai),
// len denník drží v pamäti stránky: nič sa neukladá ani neposiela.
import { CoachContext, CoachEntries, CustomFood, EntryType, dayTotals } from '../src/app/ai/context';
import { respond } from '../src/app/ai/engine';
import { CatalogFile, loadCatalog } from '../src/app/ai/food-catalog';
import { IntentFile, loadIntents } from '../src/app/ai/intent-model';
import { entryName, portionOf, searchFoods } from '../src/app/ai/food-search';

const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
const n = (v: number) => Math.round(v).toLocaleString('sk-SK');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let catalog: Promise<void> | null = null;
const file = (path: string) => fetch(path).then(r => r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)));
/** Výrobky z obchodov a rozpoznávač zámeru. Sťahujú sa až pri prvom dotyku s poľom. */
const loadFoods = () => catalog ??= Promise.all([
  file('/data/foods.json').then((f: CatalogFile) => { loadCatalog(f); }),
  file('/data/intents.json').then((f: IntentFile) => { loadIntents(f); }).catch(() => undefined)
]).then(() => undefined).catch(() => { catalog = null; });
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

// --- Denník v pamäti ---------------------------------------------------------
type Row = { type: EntryType; data: any; id: number; label?: string };
let seq = 0;
const at = (h: number, m: number) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString(); };
const rows: Row[] = [
  { type: 'food', data: { name: 'Knedľa (150 g)', calories: 330, protein: 10, carbs: 68, fats: 2, mealType: 'lunch', timestamp: at(12, 40) }, id: seq++ },
  { type: 'food', data: { name: 'Guláš (420 g)', calories: 546, protein: 46, carbs: 21, fats: 29, mealType: 'lunch', timestamp: at(12, 40) }, id: seq++ },
  { type: 'exercise', data: { type: 'cardio', name: 'Beh', duration: 30, intensity: 'medium', caloriesBurned: 402, timestamp: at(7, 40) }, id: seq++ },
  { type: 'food', data: { name: 'Ovsená kaša (250 g)', calories: 275, protein: 10, carbs: 45, fats: 6, mealType: 'breakfast', timestamp: at(7, 15) }, id: seq++ },
  { type: 'food', data: { name: 'Káva s mliekom', calories: 60, protein: 3, carbs: 5, fats: 3, mealType: 'breakfast', category: 'drink', timestamp: at(7, 15) }, id: seq++ },
  { type: 'weight', data: { weight: 81.5, timestamp: at(7, 5) }, id: seq++ }
];
const GOAL = 2330;
const PROFILE = { firstName: '', age: 31, gender: 'male', height: 183, currentWeight: 81.5, targetWeight: 76, fitnessGoal: 'lose_weight', activityLevel: 'moderate', targetCalories: GOAL };
const batches: Row[][] = [];
let foods: CustomFood[] = [];
let pending: CoachContext['pending'];
let memory: CoachContext['memory'];
let diet: string[] = [];

function context(): CoachContext {
  const entries: CoachEntries = { food: [], exercise: [], weight: [], mood: [], sleep: [], stress: [] };
  rows.forEach(r => entries[r.type].push({ ...r.data, id: String(r.id) }));
  const last = batches[batches.length - 1];
  return { profile: { ...PROFILE, dietaryRestrictions: diet }, entries, now: new Date(), customFoods: foods, pending, memory, canUndo: batches.length > 0, lastBatch: last?.map(r => ({ type: r.type, data: r.data })) };
}

// --- Vzhľad ------------------------------------------------------------------
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F1E6}-\u{1F1FF}]+\s?/gu;
const safe = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const rich = (t: string) => safe(t.replace(EMOJI, '')).trim()
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\n)#+\s*/g, '$1').replace(/_(.+?)_/g, '$1').replace(/\n{3,}/g, '\n\n').replace(/\n/g, '<br>');

function describe(r: Row): [string, string] {
  const d = r.data;
  switch (r.type) {
    case 'food': return [d.name, `${n(d.calories)} kcal`];
    case 'exercise': return [r.label || `${d.name}, ${d.duration} min`, d.caloriesBurned ? `spálené ${n(d.caloriesBurned)} kcal` : ''];
    case 'weight': return ['Váha', `${String(d.weight).replace('.', ',')} kg`];
    case 'sleep': return ['Spánok', `${String(d.hours).replace('.', ',')} h`];
    case 'mood': return ['Nálada', `${d.score} z 10`];
    case 'stress': return ['Stres', `${d.level} z 10`];
  }
}

const live = document.querySelector<HTMLElement>('[data-live]');
let shownKcal = dayTotals(context()).calories;

function drawDay(fresh: Row[] = []): void {
  if (!live) return;
  const total = dayTotals(context());
  const from = shownKcal, to = total.calories;
  shownKcal = to;
  const num = $('[data-live-kcal]', live);
  const t0 = performance.now();
  const step = (t: number) => {
    const p = calm ? 1 : Math.min(1, (t - t0) / 500);
    num.textContent = n(from + (to - from) * (1 - (1 - p) ** 3));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  $('[data-live-bar]', live).style.transform = `scaleX(${Math.min(1, to / GOAL)})`;
  $('[data-live-left]', live).textContent = to <= GOAL ? `Ostáva ${n(GOAL - to)} kcal` : `${n(to - GOAL)} kcal nad cieľom`;
  $('[data-live-protein]', live).textContent = `Bielkoviny ${n(total.protein)} g`;
  const list = $('[data-live-rows]', live);
  list.replaceChildren(...rows.slice(0, 9).map(r => {
    const li = document.createElement('li');
    const [name, value] = describe(r);
    const b = document.createElement('span'); b.textContent = name;
    const v = document.createElement('span'); v.textContent = value;
    li.append(b, v);
    if (fresh.includes(r)) li.className = 'is-new';
    return li;
  }));
}

function bubble(html: string, me: boolean): HTMLElement {
  const p = document.createElement('div');
  p.className = me ? 'live__me' : 'live__bot';
  p.innerHTML = html;
  const box = $('[data-live-chat]', live!);
  box.append(p);
  box.scrollTo({ top: box.scrollHeight, behavior: calm ? 'auto' : 'smooth' });
  return p;
}

let busy = false;
async function send(text: string): Promise<void> {
  text = text.trim();
  if (!text || busy || !live) return;
  busy = true;
  bubble(safe(text), true);
  const dots = bubble('<i></i><i></i><i></i>', false);
  dots.classList.add('is-typing');
  await Promise.all([Promise.race([loadFoods(), wait(3500)]), wait(calm ? 0 : 450)]);

  const res = respond(text, context());
  pending = res.pending;
  memory = res.memory;
  const fresh: Row[] = [];
  for (const a of res.actions) {
    if (a.kind === 'save') fresh.push({ type: a.type, data: { timestamp: new Date().toISOString(), ...a.data }, id: seq++, label: a.label });
    else if (a.kind === 'learn') foods = [...foods.filter(f => f.name !== a.food.name), a.food];
    else if (a.kind === 'diet') diet = a.list;
    else if (a.kind === 'remove') {
      const i = rows.findIndex(r => String(r.id) === a.id);
      if (i >= 0) {
        const [gone] = rows.splice(i, 1);
        // čo je vymazané, to sa už nedá druhýkrát vrátiť
        for (let b = batches.length - 1; b >= 0; b--) { batches[b] = batches[b].filter(r => r !== gone); if (!batches[b].length) batches.splice(b, 1); }
      }
    }
    else { const gone = batches.pop() || []; gone.forEach(g => { const i = rows.indexOf(g); if (i >= 0) rows.splice(i, 1); }); }
  }
  if (fresh.length) { rows.unshift(...fresh); batches.push(fresh); }
  dots.remove();
  const answer = bubble(rich(res.text), false);
  // dlhá odpoveď sa číta od začiatku, nie od konca
  const box = $('[data-live-chat]', live);
  if (answer.offsetHeight > box.clientHeight - 40) box.scrollTo({ top: answer.offsetTop - box.offsetTop - 8 });
  drawDay(fresh);
  busy = false;
}

if (live) {
  const form = $<HTMLFormElement>('form', live), field = $<HTMLInputElement>('input', live);
  form.addEventListener('submit', e => { e.preventDefault(); if (busy) return; const t = field.value; field.value = ''; send(t); });
  field.addEventListener('focus', () => loadFoods(), { once: true });
  const more = ['zjedol som horalku', 'vypil som pol litra kofoly', 'spal som 7 hodín', 'daj mi tréning na nohy', 'koľko kalórií mi ešte ostáva?'];
  live.querySelectorAll<HTMLButtonElement>('[data-say]').forEach(b => b.addEventListener('click', () => {
    if (busy) return;
    const said = b.textContent!;
    const next = more.shift();
    if (next) b.textContent = next; else b.remove();
    send(said);
  }));
  field.disabled = false;
  const chat = $('[data-live-chat]', live);
  chat.scrollTop = chat.scrollHeight;
  live.classList.add('is-ready');
  drawDay();
}

// --- Hľadanie v databáze -------------------------------------------------------
const find = document.querySelector<HTMLElement>('[data-find]');
if (find) {
  const field = $<HTMLInputElement>('input', find), out = $('[data-find-list]', find), note = $('[data-find-note]', find);
  const START = ['bryndzové halušky', 'rožok', 'kofola', 'horalky', 'vyprážaný syr'];
  const show = () => {
    const q = field.value.trim();
    const hits = q.length > 1 ? searchFoods(q, 5) : START.flatMap(w => searchFoods(w, 1));
    out.replaceChildren(...hits.map(f => {
      const li = document.createElement('li');
      const a = document.createElement('span'); a.textContent = entryName(f, f.amount);
      const b = document.createElement('span'); b.textContent = `${n(portionOf(f, f.amount).calories)} kcal`;
      li.append(a, b);
      return li;
    }));
    note.textContent = hits.length ? '' : 'Toto v databáze nie je. V appke ho naskenuješ alebo zapíšeš ručne a FitMind si ho zapamätá.';
  };
  field.disabled = false;
  show();
  field.addEventListener('focus', () => loadFoods().then(show), { once: true });
  field.addEventListener('input', show);
  find.addEventListener('submit', e => e.preventDefault());
}
