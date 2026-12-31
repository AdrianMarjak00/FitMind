import { describe, expect, it } from 'vitest';
import { ART } from '../src/app/game/art';
import { FOODS, foodsIn, foodsInPot } from '../src/app/game/album';
import { GameEntry, LEVELS, advance, album, daysToRead, emptyState, level, newsText, points, readState, retract, toGameEntry, weekTasks } from '../src/app/game/game';
import { DECOYS, quiz } from '../src/app/pot/quiz';
import { parsePot } from '../src/app/pot/parse';
import { TEXT } from '../src/app/pot/text';

const NOW = new Date(2026, 11, 31, 14);   // štvrtok, týždeň od 28. 12.
let n = 0;
const food = (name: string, day = '2026-12-31', more = {}): GameEntry => toGameEntry('food', { id: ++n, name, calories: 100, timestamp: new Date(day + 'T12:00:00'), ...more })!;
const other = (type: string, day: string): GameEntry => toGameEntry(type, { id: ++n, timestamp: new Date(day + 'T12:00:00') })!;

describe('zbierka jedál', () => {
  it('každé jedlo má kresbu a jedinečné id', () => {
    expect(new Set(FOODS.map(f => f.id)).size).toBe(36);
    for (const f of FOODS) expect(ART[f.id], f.id).toBeTruthy();
    expect(Object.keys(ART)).toHaveLength(36);
  });

  it('spozná jedlo v názve záznamu a nenechá sa oklamať príchuťou', () => {
    const cases: Array<[string, string[]]> = [
      ['Ovsená kaša s banánom', ['banan', 'vlocky']], ['Šošovicová polievka a chlieb', ['sosovica', 'chlieb']],
      ['Guláš s knedľou', ['gulas', 'knedla']], ['Kuracie prsia s ryžou (200 g)', ['hydina', 'ryza']], ['Kapustnica', ['kapusta', 'kapustnica']],
      ['Bryndzové halušky', ['halusky']], ['Fazuľová polievka', ['fazula']], ['Hruška', ['hruska']], ['Mandarínka ×2', ['citrusy']],
      ['Zelené fazuľky', []], ['Zemiakové lupienky paprikové', []], ['Jablkový džús', []], ['Káva s mliekom', []], ['Šalát bez paradajok', []], ['Mandľové mlieko', []], ['', []]
    ];
    for (const [name, want] of cases) expect(foodsIn(name).sort(), name).toEqual([...want].sort());
    // každé jedlo sa dá získať pod vlastným menom
    for (const f of FOODS) expect(foodsIn(f.name), f.name).toContain(f.id);
  });

  it('z hrnca sa rátajú suroviny', () => {
    expect(foodsInPot(['Hovädzie', 'Cibuľa', 'Zemiaky', 'Mletá paprika a suché korenie', 'Jablká a hrušky', 'Voda']).sort()).toEqual(['hovadzie', 'jablko', 'zemiaky']);
    expect(food('Nedeľný guláš, 2 naberačky', undefined, { foods: ['hovadzie', 'nezmysel'], pot: true })).toMatchObject({ foods: ['gulas', 'hovadzie'], pot: true });
  });
});

describe('body a úlohy', () => {
  it('body rastú za deň, nové jedlo a úlohu, nie za množstvo ani kalórie', () => {
    const one = advance(emptyState(), [food('Jablko')], NOW);
    expect(points(one.state)).toBe(25);
    expect(one.patch).toEqual({ found: { jablko: '2026-12-31' }, days: { '2026-12-31': true }, synced: '2026-12-31' });
    const more = advance(one.state, [food('Jablko'), food('Jablko', undefined, { calories: 5 }), food('Jablko', undefined, { calories: 900 })], NOW);
    expect(more.patch).toBeNull();
    expect(points(more.state)).toBe(25);
  });

  it('vynechané dni nič neuberú a druhé započítanie nič nezmení', () => {
    const list = [food('Ryža', '2026-11-02'), food('Vajce', '2026-12-20')];
    const a = advance(emptyState(), list, NOW), b = advance(a.state, [], new Date(2027, 5, 1));
    expect(points(b.state)).toBe(points(a.state));
    expect(advance(a.state, list, NOW).patch).toBeNull();
    expect(a.state.found).toEqual({ ryza: '2026-11-02', vajce: '2026-12-20' });
  });

  it('každý týždeň tri rôzne úlohy a všetky sa dajú splniť', () => {
    const seen = new Set<string>();
    for (let w = 0; w < 30; w++) {
      const now = new Date(2027, 0, 7 + w * 7, 12), day = (d: number) => { const x = new Date(2027, 0, 4 + w * 7 + d, 12); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
      const tasks = weekTasks(emptyState(), [], now);
      expect(tasks).toHaveLength(3);
      expect(tasks.every(t => !t.done && t.have === 0)).toBe(true);
      tasks.forEach(t => seen.add(t.id));
      const all = [0, 1, 2].flatMap(d => [other('sleep', day(d)), other('mood', day(d)), other('exercise', day(d))]);
      all.push(food('Mrkva, paprika, uhorka, jablko, šošovica, ryža, vajce, chlieb', day(1), { pot: true }));
      const r = advance(emptyState(), all, now);
      expect(weekTasks(r.state, all, now).every(t => t.done), day(0)).toBe(true);
      expect(r.news.tasks).toHaveLength(3);
    }
    expect(seen.size).toBe(9);
  });

  it('splnená úloha ostane splnená, nový týždeň začína od nuly', () => {
    const list = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].flatMap(d => [food('Mrkva, jablko, hrach', d, { pot: true }), other('sleep', d), other('mood', d), other('exercise', d)]);
    const { state } = advance(emptyState(), list, NOW), week = Object.keys(state.tasks['2026-12-28']).length;
    expect(week).toBeGreaterThan(0);
    expect(weekTasks(state, [], NOW).filter(t => t.done)).toHaveLength(week);
    expect(weekTasks(state, list, new Date(2027, 0, 4, 8)).every(t => !t.done)).toBe(true);
  });

  it('zmazaný preklep vráti obrázok, deň aj úlohu, spoločné ostane', () => {
    const a = food('Jablko'), b = food('Jablko a hruška');
    const { state } = advance(emptyState(), [a, b], NOW);
    const r = retract(state, [a], b, NOW);
    expect(r.state.found).toEqual({ jablko: '2026-12-31' });
    expect(r.patch).toEqual({ found: { hruska: null } });
    const empty = retract(r.state, [], a, NOW);
    expect(points(empty.state)).toBe(0);
    expect(empty.patch).toMatchObject({ found: { jablko: null }, days: { '2026-12-31': null } });
    // staršie jedlo, nájdené dávno, zmazaním dnešného nezmizne
    const old = advance(emptyState(), [food('Jablko', '2026-12-01')], NOW).state;
    expect(retract(advance(old, [a], NOW).state, [], a, NOW).state.found).toEqual({ jablko: '2026-12-01' });
  });

  it('záznam v budúcnosti sa neráta', () => {
    expect(advance(emptyState(), [food('Jablko', '2027-01-02')], NOW).patch).toBeNull();
  });

  it('úrovne', () => {
    expect(level(0)).toMatchObject({ n: 1, left: 60, part: 0 });
    expect(level(59).n).toBe(1);
    expect(level(60)).toMatchObject({ n: 2, name: 'Kuchtík' });
    expect(level(99999)).toMatchObject({ n: LEVELS.length, next: '', left: 0, part: 1 });
  });

  it('čo neješ, sa do celku neráta, nájdené ostáva', () => {
    const s = { ...emptyState(), skip: { orechy: true as const, ryba: true as const }, found: { ryba: '2026-12-01' } };
    expect(album(s)).toEqual({ found: 1, total: 35 });
  });

  it('číta sa len toľko dní, koľko treba', () => {
    expect(daysToRead(emptyState(), NOW)).toBe(90);
    expect(daysToRead({ ...emptyState(), synced: '2026-12-31' }, NOW)).toBe(4);
    expect(daysToRead({ ...emptyState(), synced: '2026-12-20' }, NOW)).toBe(12);
    expect(daysToRead({ ...emptyState(), synced: '2025-01-01' }, NOW)).toBe(90);
    expect(readState(null)).toEqual({ ...emptyState(), off: false, synced: undefined });
  });

  it('správa je jedna krátka veta', () => {
    const { news } = advance(emptyState(), [food('Šošovicová polievka')], NOW);
    expect(newsText(news)).toContain('Nové v zbierke: Šošovica.');
    expect(newsText({ foods: [], tasks: [], level: '' })).toBe('');
  });
});

describe('hádanka v hrnci', () => {
  const pot = (text: string, lang: 'sk' | 'en' = 'sk') => { const p = parsePot(text, lang); return { title: p.title, items: p.items, partial: false, cooked: 364 }; };
  it('falošná surovina v hrnci naozaj nie je a hádanka je pre všetkých rovnaká', () => {
    for (const lang of ['sk', 'en'] as const) for (const [, text] of TEXT[lang].exampleList) for (let day = 0; day < 40; day++) {
      const p = { ...pot(text, lang), cooked: day }, q = quiz(p)!;
      expect(new Set(q.options).size).toBe(4);
      expect(p.items.some(i => i.id === q.odd)).toBe(false);
      expect(q.options.filter(id => p.items.some(i => i.id === id))).toHaveLength(3);
      expect(quiz(p)).toEqual(q);
    }
  });
  it('bez istoty sa nehrá', () => {
    expect(DECOYS.every(id => id >= 0)).toBe(true);
    expect(quiz({ ...pot('guláš: kilo hovädzieho, 3 cibule, 2 lyžice masti'), partial: true })).toBeNull();
    expect(quiz(pot('2 cibule, liter vody'))).toBeNull();
  });
});
