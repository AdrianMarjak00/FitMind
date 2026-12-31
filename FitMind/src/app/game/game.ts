// Pravidlá hry. Čisté funkcie: zo záznamov denníka urobia zbierku, týždenné úlohy, body a úroveň.
// Body nikdy nezávisia od kalórií ani váhy, vynechaný deň nič neuberie a nepočíta sa žiadna séria dní.
import { dayKey, toDate } from '../ai/text';
import { BEANS, FOODS, FRESH, foodsIn } from './album';

export interface GameState {
  /** jedlo zo zbierky → deň, keď sa našlo */
  found: Record<string, string>;
  /** dni, v ktorých si niečo zapísal */
  days: Record<string, true>;
  /** pondelok týždňa → splnené úlohy */
  tasks: Record<string, Record<string, true>>;
  /** čo človek neje, do zbierky sa mu to neráta */
  skip: Record<string, true>;
  /** hra je vypnutá */
  off?: boolean;
  /** posledný deň, po ktorý je denník započítaný */
  synced?: string;
}
/** Zmena na zapísanie; null znamená zmazať pole. */
export type GamePatch = { [K in 'found' | 'days' | 'skip']?: Record<string, string | true | null> } & {
  tasks?: Record<string, Record<string, true | null>>; off?: boolean; synced?: string;
};
export interface GameEntry { id: string; type: string; day: string; foods: string[]; pot: boolean; }
export interface Task { id: string; text: string; goal: number; have: number; done: boolean; }
export interface News { foods: string[]; tasks: string[]; level: string; }

export const emptyState = (): GameState => ({ found: {}, days: {}, tasks: {}, skip: {} });

export function readState(raw: any): GameState {
  const map = (v: any) => v && typeof v === 'object' ? { ...v } : {};
  return { found: map(raw?.found), days: map(raw?.days), tasks: map(raw?.tasks), skip: map(raw?.skip), off: raw?.off === true, synced: typeof raw?.synced === 'string' ? raw.synced : undefined };
}

export function toGameEntry(type: string, e: any): GameEntry | null {
  const when = toDate(e?.timestamp);
  if (!when) return null;
  const stored: string[] = Array.isArray(e.foods) ? e.foods.filter((x: unknown) => FOODS.some(y => y.id === x)) : [];
  return { id: String(e.id), type, day: dayKey(when), foods: type === 'food' ? [...new Set([...foodsIn(String(e.name || '')), ...stored])] : [], pot: e.pot === true };
}

/** Pondelok týždňa, do ktorého deň patrí. */
export function monday(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return d;
}

/** Koľko dní denníka treba načítať: od pondelka, od posledného započítania, prvý raz tri mesiace. */
export function daysToRead(state: GameState, now: Date): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const since = (key: string) => { const [y, m, d] = key.split('-').map(Number); return Math.round((today - Date.UTC(y, m - 1, d)) / 86400000) + 1; };
  return state.synced ? Math.min(90, Math.max(since(dayKey(monday(now))), since(state.synced))) : 90;
}

// ---------------- úlohy na týždeň ----------------

interface Rule { id: string; text: string; goal: number; have: (week: GameEntry[], state: GameState, from: string) => number; }
const kinds = (week: GameEntry[], only?: Set<string>) => new Set(week.flatMap(e => e.foods).filter(x => !only || only.has(x))).size;
const daysOf = (week: GameEntry[], type?: string) => new Set(week.filter(e => !type || e.type === type).map(e => e.day)).size;

const EAT: Rule[] = [
  { id: 'fresh', text: 'Daj si 3 druhy ovocia alebo zeleniny', goal: 3, have: w => kinds(w, FRESH) },
  { id: 'beans', text: 'Daj si aspoň raz strukoviny', goal: 1, have: w => kinds(w, BEANS) },
  { id: 'mix', text: 'Daj si 8 rôznych jedál zo zbierky', goal: 8, have: w => kinds(w) }
];
const LOG: Rule[] = [
  { id: 'days', text: 'Zapíš si čokoľvek v 3 dňoch', goal: 3, have: w => daysOf(w) },
  { id: 'sleep', text: 'Zapíš si spánok z 3 nocí', goal: 3, have: w => daysOf(w, 'sleep') },
  { id: 'mood', text: 'Zapíš si náladu v 2 dňoch', goal: 2, have: w => daysOf(w, 'mood') }
];
const TRY: Rule[] = [
  { id: 'pot', text: 'Ulož si porciu z Hrnca', goal: 1, have: w => w.filter(e => e.pot).length },
  { id: 'new', text: 'Nájdi niečo nové do zbierky', goal: 1, have: (_w, s, from) => Object.values(s.found).filter(d => d >= from).length },
  { id: 'move', text: 'Rozhýb sa v 2 dňoch, ráta sa aj chôdza', goal: 2, have: w => daysOf(w, 'exercise') }
];

/** Každý týždeň tri úlohy, všetkým rovnaké. */
function rules(state: GameState, now: Date): Rule[] {
  const m = monday(now), n = Math.round(Date.UTC(m.getFullYear(), m.getMonth(), m.getDate()) / 604800000), k = Math.floor(n / 3), from = dayKey(m);
  let extra = TRY[(n + 2 * k) % 3];
  // plná zbierka: nové už niet kde vziať
  if (extra.id === 'new' && !extra.have([], state, from) && album(state).found >= album(state).total) extra = TRY[2];
  return [EAT[n % 3], LOG[(n + k) % 3], extra];
}

export function weekTasks(state: GameState, entries: GameEntry[], now: Date): Task[] {
  const from = dayKey(monday(now)), today = dayKey(now), week = entries.filter(e => e.day >= from && e.day <= today);
  return rules(state, now).map(r => {
    const have = Math.min(r.goal, r.have(week, state, from)), done = have >= r.goal || !!state.tasks[from]?.[r.id];
    return { id: r.id, text: r.text, goal: r.goal, have: done ? r.goal : have, done };
  });
}

// ---------------- body a úrovne ----------------

export const POINTS = { day: 10, food: 15, task: 20 };
export const LEVELS: Array<[from: number, name: string]> = [
  [0, 'Zvedavý jazýček'], [60, 'Kuchtík'], [180, 'Pomocník pri sporáku'], [380, 'Domáci kuchár'],
  [700, 'Majster hrnca'], [1200, 'Šéf kuchyne'], [2000, 'Legenda kuchyne']
];

export function points(s: GameState): number {
  const tasks = Object.values(s.tasks).reduce((sum, week) => sum + Object.keys(week || {}).length, 0);
  return Object.keys(s.days).length * POINTS.day + FOODS.filter(x => s.found[x.id]).length * POINTS.food + tasks * POINTS.task;
}

export function level(p: number): { n: number; name: string; next: string; left: number; part: number } {
  let i = LEVELS.length - 1;
  while (LEVELS[i][0] > p) i--;
  const next = LEVELS[i + 1];
  return { n: i + 1, name: LEVELS[i][1], next: next?.[1] ?? '', left: next ? next[0] - p : 0, part: next ? (p - LEVELS[i][0]) / (next[0] - LEVELS[i][0]) : 1 };
}

export function album(s: GameState): { found: number; total: number } {
  const mine = FOODS.filter(x => s.found[x.id] || !s.skip[x.id]);
  return { found: mine.filter(x => s.found[x.id]).length, total: mine.length };
}

// ---------------- zmeny denníka ----------------

/** Započíta záznamy. Čo už je v stave, ostáva, preto sa dá volať koľkokrát treba. */
export function advance(state: GameState, entries: GameEntry[], now: Date): { state: GameState; patch: GamePatch | null; news: News } {
  const today = dayKey(now), from = dayKey(monday(now)), past = entries.filter(e => e.day <= today);
  const found: Record<string, string> = {}, days: Record<string, true> = {}, tasks: Record<string, true> = {};
  for (const e of [...past].sort((a, b) => a.day.localeCompare(b.day))) {
    if (!state.days[e.day]) days[e.day] = true;
    for (const id of e.foods) if (!state.found[id]) found[id] ??= e.day;
  }
  let next: GameState = { ...state, found: { ...state.found, ...found }, days: { ...state.days, ...days } };
  for (const t of weekTasks(next, past, now)) if (t.done && !state.tasks[from]?.[t.id]) tasks[t.id] = true;
  const any = (o: object) => Object.keys(o).length > 0;
  if (any(tasks)) next = { ...next, tasks: { ...next.tasks, [from]: { ...next.tasks[from], ...tasks } } };
  const before = level(points(state)), after = level(points(next));
  const news: News = {
    foods: FOODS.filter(x => found[x.id]).map(x => x.name),
    tasks: rules(next, now).filter(r => tasks[r.id]).map(r => r.text),
    level: after.n > before.n ? after.name : ''
  };
  if (!any(found) && !any(days) && !any(tasks)) return { state, patch: null, news };
  next.synced = today;
  return { state: next, news, patch: { ...(any(found) && { found }), ...(any(days) && { days }), ...(any(tasks) && { tasks: { [from]: tasks } }), synced: today } };
}

/** Zmazaný záznam (preklep, oprava): vráti to, čo stálo len na ňom. `entries` sú záznamy, ktoré ostali. */
export function retract(state: GameState, entries: GameEntry[], gone: GameEntry, now: Date): { state: GameState; patch: GamePatch | null } {
  const from = dayKey(monday(now));
  const next: GameState = { ...state, found: { ...state.found }, days: { ...state.days }, tasks: { ...state.tasks, [from]: { ...state.tasks[from] } } };
  const patch: GamePatch = {};
  for (const id of gone.foods) {
    if (next.found[id] !== gone.day) continue;
    const other = entries.filter(e => e.foods.includes(id)).map(e => e.day).sort()[0];
    if (other === gone.day) continue;
    if (other) next.found[id] = other; else delete next.found[id];
    (patch.found ??= {})[id] = other ?? null;
  }
  if (next.days[gone.day] && !entries.some(e => e.day === gone.day)) { delete next.days[gone.day]; patch.days = { [gone.day]: null }; }
  // úlohy tohto týždňa sa zrátajú nanovo, staršie ostávajú
  const had = Object.keys(next.tasks[from]);
  next.tasks[from] = {};
  const still = new Set(weekTasks(next, entries, now).filter(t => t.done).map(t => t.id));
  for (const id of had) if (still.has(id) || gone.day < from) next.tasks[from][id] = true; else ((patch.tasks ??= { [from]: {} })[from])[id] = null;
  return Object.keys(patch).length ? { state: next, patch } : { state, patch: null };
}

/** Jedna veta k potvrdeniu zápisu. Žiadne okno, ktoré by bolo treba zavrieť. */
export function newsText(n: News): string {
  return [
    n.foods.length ? `Nové v zbierke: ${n.foods.join(', ')}.` : '',
    n.tasks.length ? (n.tasks.length > 1 ? 'Splnené úlohy: ' : 'Splnená úloha: ') + n.tasks.join('; ') + '.' : '',
    n.level ? `Nová úroveň: ${n.level}.` : ''
  ].filter(Boolean).join(' ');
}
