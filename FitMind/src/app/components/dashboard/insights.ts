import { num } from '../../ai/context';
import { dayKey, toDate } from '../../ai/text';

/** Jedna veta nad grafom: číslo a čo znamená. */
export interface Insight { value: string; text: string; }

const comma = (n: number, digits = 1): string => String(Number(n.toFixed(digits))).replace('.', ',');
const back = (now: Date, days: number): string => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));

/** Posledná hodnota za každý deň; viac záznamov spánku v jednom dni (zdriemnutie) sa sčíta, nálada sa spriemeruje. */
function byDay(entries: any[], pick: (e: any) => number, join: 'sum' | 'mean'): Map<string, number> {
  const days = new Map<string, number[]>();
  for (const e of entries) {
    const when = toDate(e.timestamp), value = pick(e);
    if (!when || !(value > 0)) continue;
    const key = dayKey(when);
    days.set(key, [...(days.get(key) || []), value]);
  }
  return new Map([...days].map(([key, list]) => {
    const sum = list.reduce((a, b) => a + b, 0);
    return [key, join === 'sum' ? sum : sum / list.length];
  }));
}

const minutesText = (minutes: number): string => {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h ? `${h} h` : '', m ? `${m} ${m === 1 ? 'minútu' : m < 5 ? 'minúty' : 'minút'}` : ''].filter(Boolean).join(' ');
};

export function sleepInsight(entries: any[], now = new Date()): Insight | null {
  const days = byDay(entries, e => num(e.hours), 'sum'), today = days.get(back(now, 0)), before = days.get(back(now, 1));
  if (today) {
    const diff = before ? Math.round((today - before) * 60) : 0;
    return { value: `${comma(today)} h`, text: !before ? 'dnes v noci' : !diff ? 'rovnako ako včera' : `o ${minutesText(Math.abs(diff))} ${diff > 0 ? 'viac' : 'menej'} ako včera` };
  }
  if (days.size < 2) return null;
  return { value: `${comma([...days.values()].reduce((a, b) => a + b, 0) / days.size)} h`, text: 'priemer na noc' };
}

export function weightInsight(weight: number, goal: number): Insight | null {
  if (!(weight > 0)) return null;
  const left = Math.round(Math.abs(weight - goal) * 10) / 10;
  return { value: `${comma(weight)} kg`, text: !(goal > 0) ? 'posledné váženie' : left < 0.1 ? 'si v cieli' : `do cieľa ${comma(goal)} kg ostáva ${comma(left)} kg` };
}

const DAYS = ['', '', 'Dva', 'Tri', 'Štyri'];

export function moodInsight(entries: any[], now = new Date()): Insight | null {
  const days = byDay(entries, e => num(e.score), 'mean');
  if (!days.size) return null;
  const start = days.has(back(now, 0)) ? 0 : 1;
  let good = 0;
  while ((days.get(back(now, start + good)) || 0) > 7) good++;
  const last = days.get(back(now, start));
  if (last && good >= 2) return { value: `${comma(last)} z 10`, text: `${DAYS[good] || good} ${good < 5 ? 'dni' : 'dní'} po sebe nad 7` };
  const mean = [...days.values()].reduce((a, b) => a + b, 0) / days.size;
  return { value: `${comma(mean)} z 10`, text: 'priemer za 30 dní' };
}

/** Kroky zapísané v daný deň; chôdza zapísaná v minútach sa na kroky neprepočítava, bol by to odhad. */
export function stepsOn(entries: any[], day = new Date()): number {
  const key = dayKey(day);
  return entries.reduce((sum, e) => { const when = toDate(e.timestamp); return when && dayKey(when) === key ? sum + num(e.steps) : sum; }, 0);
}
