import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Firebase sa tu nenačítava, denník drží test v pamäti
vi.mock('../../src/app/services/fit-data.service', () => ({ FitDataService: class {} }));
vi.mock('../../src/app/services/llm.service', () => ({ LlmService: class {} }));
vi.mock('../../src/app/services/food-lookup.service', () => ({ FoodLookupService: class {} }));

import '@angular/compiler';
import { AiService } from '../../src/app/services/ai.service';
import { loadIntents } from '../../src/app/ai/intent-model';

const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));

function store() {
  const users: Record<string, any> = {};
  let seq = 0;
  const u = (id: string) => users[id] ??= { rows: [], chats: [], messages: {}, profile: { gender: 'male', age: 32, height: 180, currentWeight: 83, targetWeight: 78, fitnessGoal: 'lose_weight', activityLevel: 'moderate', targetCalories: 2200 } };
  return {
    fail: {} as Record<string, boolean>, wait: 0, u,
    async getProfile(id: string) { if (this.fail.profile) throw new Error('offline'); return u(id).profile; },
    async saveProfileFields(id: string, fields: any) { if (this.fail.profileSave) throw new Error('offline'); Object.assign(u(id).profile, fields); },
    async getCoachEntries(id: string, span = 7) {
      if (this.wait) await tick(this.wait);
      const out: any = { food: [], exercise: [], weight: [], mood: [], sleep: [], stress: [] };
      for (const r of u(id).rows) {
        const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - (span - 1));
        if (new Date(r.timestamp) >= from) out[r.type].push({ ...r.data, id: r.id, timestamp: r.timestamp });
      }
      return out;
    },
    async getCustomFoods() { return []; }, async saveCustomFood() { /* netreba */ },
    async saveDiet(id: string, list: string[]) { if (this.fail.diet) throw new Error('offline'); u(id).profile.dietaryRestrictions = list; },
    async addEntry(id: string, type: string, { date, timestamp, ...data }: any) {
      if (this.fail.add) throw new Error('offline');
      const r = { id: `e${seq++}`, type, data, timestamp: new Date(date || timestamp || Date.now()).toISOString() };
      u(id).rows.push(r);
      return r.id;
    },
    async deleteEntry(id: string, _type: string, entry: string) { if (this.fail.del) throw new Error('offline'); u(id).rows = u(id).rows.filter((r: any) => r.id !== entry); },
    async createConversation(id: string, title: string) { const c = { id: `${id}-c${seq++}`, title, lastMessage: '' }; u(id).chats.unshift(c); return c.id; },
    async getConversations(id: string) { return u(id).chats; },
    async deleteConversation(id: string, chat: string) { u(id).chats = u(id).chats.filter((c: any) => c.id !== chat); },
    async getMessages(id: string, chat: string) { return u(id).messages[chat] || []; },
    async saveExchange(id: string, chat: string, a: string, b: string) { (u(id).messages[chat] ??= []).push({ role: 'user', content: a }, { role: 'assistant', content: b }); }
  };
}

function open() {
  const d = store();
  const s = new AiService(d as any, { ready: false } as any, { ensureCatalog: async () => undefined } as any, { takeNews: () => '' } as any);
  const say = async (user: string, text: string) => {
    const r = await new Promise<any>((ok, no) => s.sendMessage(user, text).subscribe({ next: ok, error: no }));
    await tick();
    return r.odpoved as string;
  };
  const names = (user: string) => d.u(user).rows.map((r: any) => r.data.name || r.data.weight);
  let shown: any[] = [];
  s.messages$.subscribe(m => shown = m);
  return { d, s, say, names, shown: () => shown };
}

beforeAll(() => { loadIntents(JSON.parse(readFileSync('public/data/intents.json', 'utf8'))); });
beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => undefined); vi.spyOn(console, 'error').mockImplementation(() => undefined); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('tréner a uložené dáta', () => {
  it('nothing of one user is left for the next one', async () => {
    const { s, say, names, shown } = open();
    s.loadConversations('A'); await tick();
    await say('A', 'mám 92 kg, zjedol som pizzu');
    await say('A', 'zjedol som bublavník');
    s.loadConversations('B'); await tick();
    expect(shown()).toEqual([]);
    expect(s.getActiveConversationId()).toBeNull();
    await say('B', '250');
    expect(names('B')).toEqual([]);
    expect(await say('B', 'zmaž posledný záznam')).toContain('nemám záznam');
    expect(names('A')).toContain('Pizza (350 g)');
  });

  it('forgets the open question with the deleted conversation', async () => {
    const { s, say, names } = open();
    await say('A', 'zjedol som bublavník');
    await new Promise(r => s.deleteConversation('A', s.getActiveConversationId()!).subscribe(r)); await tick();
    await say('A', '250');
    expect(names('A')).toEqual([]);
  });

  it('stores the answer in the conversation where the question was asked', async () => {
    const { d, s, say, shown } = open();
    await say('A', 'ahoj');
    const first = s.getActiveConversationId()!;
    s.newConversation('A'); await say('A', 'dobrý deň');
    const second = s.getActiveConversationId()!;
    d.wait = 20;
    const pending = say('A', 'zjedol som bublavník'); await tick(5);
    s.switchConversation('A', first); await pending; await tick(5);
    expect(second).not.toBe(first); expect(d.u('A').messages[second]).toHaveLength(4);
    expect(d.u('A').messages[first]).toHaveLength(2);
    expect(shown().some(m => /bublavník/.test(m.content))).toBe(false);
  });

  it('says so when saving or deleting failed and keeps the original entry', async () => {
    const { d, say, names } = open();
    d.fail.diet = true;
    const diet = await say('A', 'mám celiakiu');
    expect(diet).toContain('nepodarilo'); expect(diet).not.toContain('Zapamätal');
    d.fail.diet = false;
    await say('A', 'zjedol som rožok');
    d.fail.del = true;
    expect(await say('A', 'zmaž posledný záznam')).toContain('nepodarilo vymazať');
    d.fail.del = false; d.fail.add = true;
    expect(await say('A', 'nie, bolo to 90 g')).toContain('pôvodný záznam ostáva');
    expect(names('A')).toEqual(['Rožok (45 g)']);
    d.fail.add = false;
    await say('A', 'zmaž posledný záznam');
    expect(names('A')).toEqual([]);
  });

  it('undo after a correction brings the previous amount back', async () => {
    const { say, names } = open();
    for (const text of ['zjedol som 200 g ryže', 'oprav ryžu na 100 g']) await say('A', text);
    expect(names('A')).toEqual(['Ryža (varená) (100 g)']);
    await say('A', 'vráť späť');
    expect(names('A')).toEqual(['Ryža (varená) (200 g)']);
  });

  it('a new conversation is stored only with its first message', async () => {
    const { d, s, say, shown } = open();
    await say('A', 'ahoj');
    for (let i = 0; i < 3; i++) s.newConversation('A');
    await tick();
    expect(d.u('A').chats).toHaveLength(1); expect(shown()).toEqual([]); expect(s.getActiveConversationId()).toBeNull();
    await say('A', 'zjedol som rožok');
    expect(d.u('A').chats).toHaveLength(2);
  });

  it('remembers pregnancy in the profile, or says it could not', async () => {
    const { d, s, say } = open();
    d.fail.profileSave = true;
    const failed = await say('A', 'som tehotná');
    expect(failed).toContain('nepodarilo uložiť'); expect(failed).not.toContain('Zapamätal');
    d.fail.profileSave = false;
    await say('A', 'som tehotná');
    expect(d.u('A').profile.pregnant).toBe(true);
    s.newConversation('A');
    expect(await say('A', 'zostav mi jedálniček')).not.toContain('pod tvojím udržiavacím');
    await say('A', 'už nie som tehotná');
    expect(d.u('A').profile.pregnant).toBe(false);
  });

  it('tells other screens and the user that the profile did not load', async () => {
    const { d, s, say } = open();
    d.fail.profile = true;
    expect((await new Promise<any>(r => s.getCoachContext('A').subscribe(r))).profileFailed).toBe(true);
    expect(await say('A', 'čo si mám dať na večeru?')).toContain('alergie');
    expect(await say('A', 'a na obed?')).not.toContain('nepodarilo načítať');
    d.fail.profile = false;
    expect((await new Promise<any>(r => s.getCoachContext('A').subscribe(r))).profileFailed).toBe(false);
  });

  it('deletes only what was logged here, once', async () => {
    const { say, names } = open();
    for (const text of ['zjedol som horalku', 'vypil som pol litra kofoly', 'vymaž horalku', 'zmaž posledný záznam']) await say('A', text);
    expect(names('A')).toEqual([]);
    expect(await say('A', 'zmaž posledný záznam')).toContain('nemám záznam');
  });

  it('a correction in the morning stays on the evening before', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 23, 50) });
    const { d, say } = open();
    await say('A', 'zjedol som pizzu a vypil som pol litra kofoly');
    vi.setSystemTime(new Date(2026, 11, 16, 7, 10));
    const answer = await say('A', 'vymaž pizzu');
    expect(answer).not.toMatch(/-\d/);
    expect(d.u('A').rows).toHaveLength(1);
    expect(new Date(d.u('A').rows[0].timestamp).getDate()).toBe(15);
  });

  it('loads as many days as the question needs', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 16, 18, 30) });
    for (const [ago, questions] of [[13, ['čo som jedol 3. decembra?', 'čo som jedol 3.12.?', 'a koľko to malo bielkovín?']], [7, ['čo som jedol v stredu?', 'čo som jedol pred týždňom?']], [41, ['čo som jedol 5.11.?', 'čo som jedol pred 41 dňami?']]] as Array<[number, string[]]>) {
      const { d, say } = open();
      d.u('A').rows.push({ id: 'x', type: 'food', timestamp: new Date(2026, 11, 16 - ago, 12, 30).toISOString(), data: { name: 'Guláš (400 g)', calories: 520, protein: 44, carbs: 20, fats: 28, mealType: 'lunch' } });
      for (const q of questions) expect(await say('A', q), q).toMatch(/Guláš|44/);
    }
    const { d, say } = open();
    for (let i = 0; i < 120; i++) d.u('A').rows.push({ id: `r${i}`, type: 'exercise', timestamp: new Date(2026, 11, 16 - i, 8).toISOString(), data: { type: 'Beh', duration: 10, caloriesBurned: 100 } });
    expect(await say('A', 'koľko som cvičil za posledné 4 mesiace?')).toContain('120');
    expect(await say('A', 'koľko som cvičil v septembri?')).toContain('30×');
  });
});
