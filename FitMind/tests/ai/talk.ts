import { CoachContext } from '../../src/app/ai/context';
import { EngineResult, respond } from '../../src/app/ai/engine';

/** Prehrá rozhovor presne tak ako appka: zápisy, mazanie aj vrátenie menia denník, z ktorého číta ďalšia veta. */

// streda 16. 12. 2026, 15:00
export const now = new Date('2026-12-16T15:00:00');
let seq = 0;
const at = (ago: number, hour = 12) => new Date(2026, 11, 16 - ago, hour, 0, 0).toISOString();
const food = (ago: number, mealType: string, name: string, calories: number, protein = 20, carbs = 40, fats = 10) =>
  ({ id: `f${++seq}`, name, calories, protein, carbs, fats, mealType, category: 'food', timestamp: at(ago, ({ breakfast: 8, lunch: 12, dinner: 18 } as any)[mealType] || 15) });

export const profile = { gender: 'male', age: 34, height: 180, currentWeight: 83, targetWeight: 78, activityLevel: 'moderate', fitnessGoal: 'lose_weight' };
export const diary = (): any => ({
  food: [
    food(0, 'breakfast', 'Ovsená kaša (300 g)', 330), food(0, 'lunch', 'Kuracie prsia (150 g)', 240, 45, 0, 5), food(0, 'lunch', 'Ryža (varená) (200 g)', 260, 5, 56, 1),
    food(1, 'breakfast', 'Rožok (45 g)', 131), food(1, 'snack', 'Banán (120 g)', 107), food(1, 'lunch', 'Bryndzové halušky (350 g)', 700), food(1, 'dinner', 'Pizza (300 g)', 800, 33, 96, 30),
    food(2, 'lunch', 'Guláš (300 g)', 390), food(2, 'lunch', 'Knedľa (150 g)', 330)
  ],
  exercise: [{ id: 'e1', type: 'Beh', duration: 35, caloriesBurned: 476, timestamp: at(1, 17) }],
  weight: [{ id: 'w1', weight: 84.3, timestamp: at(14, 7) }, { id: 'w2', weight: 83, timestamp: at(1, 7) }],
  sleep: [{ id: 's1', hours: 6, timestamp: at(1, 7) }], mood: [], stress: []
});

export interface Talk { last: EngineResult; all: EngineResult[]; entries: any; profile: any; day(ago?: number): string[]; sport(ago?: number): string[]; }

export function talk(messages: string[], me: any = {}): Talk {
  const entries = me.empty ? { food: [], exercise: [], weight: [], sleep: [], mood: [], stress: [] } as any : diary(), all: EngineResult[] = [], stack: any[][] = [], before = new Map<any[], any>();
  let mine: any = { ...profile, ...me }, memory: any, pending: any;
  for (const message of messages) {
    const top = stack[stack.length - 1], lastBatch = top?.map(e => ({ type: e.type, data: e.data }));
    // `offline`: profil sa nenačítal
    const r = respond(message, { ...(me.offline ? { profileFailed: true } : {}), replaced: before.get(top), profile: me.offline ? null : mine, entries, now, memory, pending, lastBatch, canUndo: stack.length > 0 } as CoachContext), batch: any[] = [];
    for (const a of r.actions as any[]) {
      if (a.kind === 'save') { const e = { type: a.type, data: { ...a.data, date: a.data.date || now.toISOString() } }; batch.push(e); entries[a.type].push({ ...a.data, timestamp: a.data.date || now.toISOString(), of: e, id: `n${++seq}` }); }
      if (a.kind === 'undo') { const gone = stack.pop() || []; for (const type of Object.keys(entries)) entries[type] = entries[type].filter((x: any) => !gone.includes(x.of)); }
      if (a.kind === 'remove') entries[a.type] = entries[a.type].filter((x: any) => x.id !== a.id);
      if (a.kind === 'diet') mine = { ...mine, dietaryRestrictions: a.list };
      if (a.kind === 'profile') mine = { ...mine, ...a.fields };
    }
    if (batch.length) { stack.push(batch); if (r.replaced) before.set(batch, r.replaced); }
    memory = r.memory; pending = r.pending; all.push(r);
  }
  const on = (type: string, ago: number) => entries[type].filter((e: any) => new Date(e.timestamp).toDateString() === new Date(2026, 11, 16 - ago).toDateString());
  return { last: all[all.length - 1], all, entries, profile: mine, day: (ago = 0) => on('food', ago).map((e: any) => e.name).sort(), sport: (ago = 0) => on('exercise', ago).map((e: any) => `${e.type} ${e.duration}`) };
}
/** Čo k dnešku pribudlo oproti pôvodnému denníku. */
export const added = (...messages: string[]): string[] => {
  const base = diary().food.filter((e: any) => new Date(e.timestamp).toDateString() === now.toDateString()).map((e: any) => e.name);
  return talk(messages).day().filter(n => !base.includes(n));
};
