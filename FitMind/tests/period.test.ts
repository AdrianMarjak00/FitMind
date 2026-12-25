import { describe, expect, it } from 'vitest';
import { MAX_DAYS, customPeriod, limitRange } from '../src/app/components/dashboard/period';
import { buildDemoEntries } from '../src/app/demo/demo-data';

const now = new Date(2026, 11, 24, 15, 30);
const day = (d: number, m = 12) => new Date(2026, m - 1, d, 9);

describe('vlastné obdobie na Prehľade', () => {
  it('končí zvoleným dňom, nie dneškom', () => {
    const p = customPeriod(day(14), day(19), now);
    expect(p).toMatchObject({ days: 11, length: 6 });
    expect(p.until).toEqual(new Date(2026, 11, 19, 23, 59, 59, 999));
  });
  it('rozsah do dneška nemá koniec a budúcnosť sa oreže', () => {
    expect(customPeriod(day(20), day(24), now)).toEqual({ days: 5, length: 5, until: null });
    expect(customPeriod(day(20), day(31), now)).toEqual({ days: 5, length: 5, until: null });
    expect(customPeriod(day(28), day(31), now)).toEqual({ days: 1, length: 1, until: null });
  });
  it('prehodené dátumy a zmena času nevadia', () => {
    expect(customPeriod(day(19), day(14), now)).toEqual(customPeriod(day(14), day(19), now));
    expect(customPeriod(day(20, 10), day(30, 10), now).length).toBe(11);
  });
});

describe('najdlhšie vlastné obdobie', () => {
  it('kratší rozsah nechá, dlhší skráti od začiatku a povie to', () => {
    expect(limitRange(day(1), day(24), now)).toMatchObject({ shortened: false });
    const r = limitRange(new Date(2026, 0, 1), day(24), now);
    expect(r.shortened).toBe(true);
    expect(customPeriod(r.from, r.to, now)).toEqual({ days: MAX_DAYS, length: MAX_DAYS, until: null });
  });
  it('prehodené dátumy zoradí', () => {
    const r = limitRange(day(20), day(10), now);
    expect([r.from.getDate(), r.to.getDate()]).toEqual([10, 20]);
  });
  it('nadpis nesľubuje budúcnosť, ktorú graf neukáže', () => {
    const r = limitRange(day(20), new Date(2027, 0, 5), now);
    expect([r.from.getDate(), r.to.getDate(), r.to.getMonth(), r.shortened]).toEqual([20, 24, 11, false]);
    const ahead = limitRange(day(28), day(31), now);
    expect([ahead.from.getDate(), ahead.to.getDate()]).toEqual([24, 24]);
    // koniec v budúcnosti sa nesmie rátať do najväčšieho počtu dní
    expect(limitRange(new Date(2026, 9, 1), new Date(2027, 2, 1), now).shortened).toBe(false);
  });
});

it('ukážka: kvalita spánku sedí s uloženými hodinami', () => {
  for (const e of buildDemoEntries().sleep) expect(e['quality'], String(e['hours'])).toBe(e['hours'] >= 7 ? 'good' : 'fair');
});
