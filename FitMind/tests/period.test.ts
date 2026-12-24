import { describe, expect, it } from 'vitest';
import { customPeriod } from '../src/app/components/dashboard/period';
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

it('ukážka: kvalita spánku sedí s uloženými hodinami', () => {
  for (const e of buildDemoEntries().sleep) expect(e['quality'], String(e['hours'])).toBe(e['hours'] >= 7 ? 'good' : 'fair');
});
