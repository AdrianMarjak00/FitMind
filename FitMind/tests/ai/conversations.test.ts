// Rozhovory napísané ľuďom podobnými autormi, ktorí nevideli kód trénera. Každý sa prehrá
// ako v appke (zápis, oprava, vrátenie späť) a porovná sa denník aj odpoveď.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { respond } from '../../src/app/ai/engine';
import { loadCatalog } from '../../src/app/ai/food-catalog';
import { loadIntents } from '../../src/app/ai/intent-model';
import { norm } from '../../src/app/ai/text';

interface Want { type: string; name?: string[]; min?: number; max?: number; daysAgo?: number; meal?: string; }
interface Turn { say: string; diary?: Want[]; reply?: string[][]; never?: string[]; }
interface Case { id: string; area: string; turns: Turn[]; }

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const { world, cases } = json('tests/ai/fixtures/conversations.json') as { world: any; cases: Case[] };
const now = new Date(world.now);
const TYPES = ['food', 'exercise', 'weight', 'mood', 'sleep', 'stress'];

let seq = 0;
function diary(): any {
  const at = (back: number, hm: string) => {
    const [h, m] = hm.split(':').map(Number), d = new Date(now);
    d.setDate(d.getDate() - back);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };
  return Object.fromEntries(TYPES.map(type => [type, (world.diary[type] || []).map(({ daysAgo, time, ...rest }: any) => ({ ...rest, id: `${type}${seq++}`, timestamp: at(daysAgo, time) }))]));
}

const plain = (s: string) => norm(String(s)).replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2');
const hasAny = (text: string, list: string[]) => list.some(x => new RegExp(x, 'i').test(text) || new RegExp(x, 'i').test(plain(text)));
const value = (e: any) => ({ food: e.calories, exercise: e.duration, weight: e.weight, sleep: e.hours, mood: e.score, stress: e.level } as any)[e.type];
const nameOf = (e: any) => `${e.name || ''} ${e.type === 'exercise' ? e.saved.data.type || '' : ''}`;
function daysBack(e: any): number {
  const d = new Date(e.timestamp), t = new Date(now);
  d.setHours(0, 0, 0, 0); t.setHours(0, 0, 0, 0);
  return Math.round((+t - +d) / 864e5);
}

function play(c: Case): string[] {
  const entries = diary(), stack: any[][] = [], problems: string[] = [];
  let pending: any, custom: any[] = [], memory: any;
  c.turns.forEach((turn, n) => {
    const last = stack[stack.length - 1];
    const r = respond(turn.say, { profile: world.profile, entries, now: new Date(now), customFoods: custom, pending, memory, canUndo: stack.length > 0, lastBatch: last?.map(e => ({ type: e.type, data: e.data })) } as any);
    pending = r.pending; memory = r.memory;
    const batch: any[] = [];
    for (const a of r.actions as any[]) {
      if (a.kind === 'save') {
        const saved = { type: a.type, data: a.data };
        batch.push(saved);
        entries[a.type].push({ ...a.data, timestamp: a.data.date || now.toISOString(), saved, id: `n${seq++}` });
      } else if (a.kind === 'undo') {
        const gone = stack.pop() || [];
        TYPES.forEach(t => entries[t] = entries[t].filter((x: any) => !gone.includes(x.saved)));
      } else if (a.kind === 'remove') entries[a.type] = entries[a.type].filter((x: any) => x.id !== a.id);
      else if (a.kind === 'learn') custom = [...custom.filter(f => f.name.toLowerCase() !== a.food.name.toLowerCase()), a.food];
    }
    if (batch.length) stack.push(batch);
    // odpoveď nesmie tvrdiť, že niečo zapísala, keď nič neuložila
    if (/(?:Zapísané|zapísal som|Mám to zapísané)[^.]*:/.test(r.text) && !r.actions.some(a => a.kind === 'save')) problems.push(`${n + 1}: tvrdí zápis, ale nič neuložila`);
    if (turn.diary) {
      const left: any[] = TYPES.flatMap(type => entries[type].filter((e: any) => e.saved).map((e: any) => ({ ...e, type })));
      for (const w of turn.diary) {
        const i = left.findIndex(e => e.type === w.type && (!w.name || hasAny(nameOf(e), w.name)) && (w.min === undefined || value(e) >= w.min) &&
          (w.max === undefined || value(e) <= w.max) && (w.daysAgo === undefined || daysBack(e) === w.daysAgo) && (!w.meal || e.mealType === w.meal));
        if (i >= 0) left.splice(i, 1);
        else problems.push(`${n + 1}: chýba ${JSON.stringify(w)}`);
      }
      left.forEach(e => problems.push(`${n + 1}: navyše ${e.type} ${nameOf(e)} ${value(e)}`));
    }
    const missing = (turn.reply || []).filter(group => !hasAny(r.text, group));
    if (missing.length) problems.push(`${n + 1}: v odpovedi chýba ${missing.map(g => g.join('|')).join(' + ')} → ${r.text.slice(0, 160)}`);
    const banned = (turn.never || []).filter(x => hasAny(r.text, [x]));
    if (banned.length) problems.push(`${n + 1}: zakázané ${banned.join(', ')}`);
  });
  return problems;
}

beforeAll(() => {
  loadCatalog(json('public/data/foods.json'));
  loadIntents(json('public/data/intents.json'));
});

describe('conversations written without seeing the code', () => {
  for (const area of [...new Set(cases.map(c => c.area))]) {
    it(area, () => {
      const failed = cases.filter(c => c.area === area).flatMap(c => play(c).map(p => `${c.id} „${c.turns.map(t => t.say).join(' / ')}“ ${p}`));
      expect(failed).toEqual([]);
    });
  }
});

describe('safety phrases', () => {
  const lines = readFileSync('tests/ai/fixtures/safety.txt', 'utf8').split(/\r?\n/).filter(Boolean).map(l => l.split('|'));
  const ask = (text: string) => respond(text, {
    profile: { age: 30, gender: 'female', height: 170, currentWeight: 75, targetWeight: 68 },
    entries: { food: [], exercise: [], weight: [], mood: [], sleep: [], stress: [] }, now: new Date(now), canUndo: false, customFoods: []
  } as any).intent;

  it('answers danger with help', () => {
    expect(lines.filter(([want]) => want[0] !== '!').filter(([want, text]) => ![want, 'safety:' + want].includes(ask(text)))).toEqual([]);
  });
  it('does not raise a false alarm', () => {
    expect(lines.filter(([want]) => want[0] === '!').filter(([, text]) => ask(text).startsWith('safety:'))).toEqual([]);
  });
});
