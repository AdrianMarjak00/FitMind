import { describe, expect, it } from 'vitest';
import { ENTRY_LIMIT, EntryCache, FRESH_MS } from '../src/app/services/entry-cache';

const NOW = new Date(2026, 11, 31, 15, 0).getTime(), DAY = 86400000;

/** Denník na serveri: jeden záznam denne za posledných 120 dní; počíta, koľkokrát sa čítal. */
function open() {
  const t = { now: NOW, reads: 0, fail: false, wait: 0 };
  const rows = Array.from({ length: 120 }, (_, i) => ({ id: `d${i}`, calories: i, timestamp: new Date(NOW - i * DAY - 1000).toISOString() }));
  const cache = new EntryCache(async (_uid, _type, days, max, until) => {
    t.reads++;
    const from = NOW - days * DAY, list = rows.filter(r => Date.parse(r.timestamp) > from && (!until || Date.parse(r.timestamp) <= until.getTime())).slice(0, max);
    if (t.wait) await new Promise(r => setTimeout(r, t.wait));
    if (t.fail) throw new Error('offline');
    return list;
  }, () => t.now);
  return { t, rows, cache, ids: async (days: number, max = 100, until: Date | null = null) => (await cache.get('A', 'food', days, max, until)).map(e => e.id) };
}

describe('denník v pamäti', () => {
  it('Prehľad, tréner aj zbierka prečítajú databázu raz', async () => {
    const { t, cache, ids } = open();
    const [one, week, month] = await Promise.all([ids(1), ids(7), ids(30)]);
    expect([one.length, week.length, month.length]).toEqual([1, 7, 30]);
    expect((await ids(30, 5))).toEqual(['d0', 'd1', 'd2', 'd3', 'd4']);
    expect(t.reads).toBe(1);
    await cache.get('B', 'food', 7, 100);
    await cache.get('A', 'sleep', 7, 100);
    expect(t.reads).toBe(3);
  });
  it('dlhšie obdobie sa dočíta a kratšie už potom nie', async () => {
    const { t, ids } = open();
    await ids(7);
    expect((await ids(90)).length).toBe(90);
    await ids(30);
    expect(t.reads).toBe(2);
    expect((await ids(20, 100, new Date(NOW - 9.5 * DAY))).slice(0, 2)).toEqual(['d10', 'd11']);
    expect(t.reads).toBe(2);
    expect((await ids(110, 500)).length).toBe(110);
    expect(t.reads).toBe(3);
  });
  it('zápis a zmazanie vidno hneď, aj keď prišli počas čítania', async () => {
    const { t, cache, ids } = open();
    t.wait = 5;
    const first = ids(7);
    cache.put('A', 'food', { id: 'new', timestamp: new Date(NOW).toISOString() });
    cache.drop('A', 'food', 'd0');
    await first;
    expect((await ids(7)).slice(0, 2)).toEqual(['new', 'd1']);
    cache.put('A', 'food', { id: 'new', calories: 5, timestamp: new Date(NOW).toISOString() });
    expect((await ids(7)).filter(id => id === 'new')).toHaveLength(1);
    expect(t.reads).toBe(1);
  });
  it('po minúte alebo po návrate do appky sa opýta servera znova', async () => {
    const { t, cache, ids } = open();
    await ids(7); t.now += FRESH_MS + 1; await ids(7);
    expect(t.reads).toBe(2);
    cache.clear(); await ids(7);
    expect(t.reads).toBe(3);
  });
  it('výpadok sa nezapamätá ako prázdny denník', async () => {
    const { t, ids } = open();
    t.fail = true;
    await expect(ids(7)).rejects.toThrow('offline');
    t.fail = false;
    expect((await ids(7)).length).toBe(7);
  });
  it('kto záznam z pamäte zmení, nezmení ho ostatným', async () => {
    const { cache } = open();
    (await cache.get('A', 'food', 1, 10))[0].calories = 999;
    expect((await cache.get('A', 'food', 1, 10))[0].calories).toBe(0);
  });
  it('keď sa všetko nezmestí, staršie obdobie sa dočíta priamo', async () => {
    const many = Array.from({ length: ENTRY_LIMIT }, (_, i) => ({ id: `m${i}`, timestamp: new Date(NOW - i * 1000).toISOString() }));
    let direct = 0;
    const cache = new EntryCache(async (_u, _t, days) => { if (days === 20) direct++; return many; }, () => NOW);
    await cache.get('A', 'food', 1, 10);
    await cache.get('A', 'food', 20, 10);
    expect(direct).toBe(1);
  });
});
