import { describe, expect, it } from 'vitest';
import { checkFoodValues, entryName, portionWord, recentFoods, splitPortions } from '../src/app/ai/food-search';
import { csvCell, csvDay, toCsv } from '../src/app/components/dashboard/csv';
import { parseSkDate } from '../src/app/Shared/date-sk/parse';
import { parseNumber } from '../src/app/Shared/stepper/parse-number';

const now = new Date(2026, 11, 26, 15, 0);
const cake = { name: 'Koláč', unit: 'porcia' as const, kcal: 250, protein: 4, carbs: 30, fats: 12, amount: 1 };

describe('dátum napísaný po slovensky', () => {
  it('deň je pred mesiacom', () => {
    for (const text of ['6. 12. 2026', '6.12.2026', ' 06.12.26 ', '6/12/2026', '6-12-2026', '2026-12-06', '6. 12.', '6.12'])
      expect(parseSkDate(text, now), text).toEqual(new Date(2026, 11, 6));
    expect(parseSkDate('15. 12. 2026', now)).toEqual(new Date(2026, 11, 15));
  });
  it('bez roka je to deň, ktorý už bol', () => {
    expect(parseSkDate('28. 12.', now)).toEqual(new Date(2025, 11, 28));
  });
  it('nezmysel a neexistujúci deň odmietne', () => {
    for (const text of ['', 'dnes', '31. 2. 2026', '6. 13. 2026', '0. 1. 2026', '6', '6. 12. 202']) expect(parseSkDate(text, now), text).toBeNull();
  });
});

describe('číslo v poli s plus a mínus', () => {
  it('číta medzery, čiarku aj jednotku', () => {
    expect(parseNumber('1 000')).toBe(1000);
    expect(parseNumber('1\u00a0000')).toBe(1000);
    expect(parseNumber('7,5')).toBe(7.5);
    expect(parseNumber('80 kg', 'kg')).toBe(80);
    expect(parseNumber('0,5 kg', 'g')).toBe(500);
    expect(parseNumber('1 l', 'ml')).toBe(1000);
    expect(parseNumber('5 g', 'kg')).toBeNull();
    expect(parseNumber('-5')).toBe(-5);
  });
  it('text nie je číslo', () => {
    for (const text of ['dva', 'abc', '', '12abc', '1,2,3', '.', '-']) expect(parseNumber(text), text).toBeNull();
  });
});

describe('porcie v názve jedla', () => {
  it('skloňuje', () => {
    expect([1, 2, 4, 5, 12, 0.5, 1.5].map(portionWord)).toEqual(['porcia', 'porcie', 'porcie', 'porcií', 'porcií', 'porcie', 'porcie']);
    expect(entryName(cake, 1)).toBe('Koláč');
    expect(entryName(cake, 5)).toBe('Koláč (5 porcií)');
    expect(entryName(cake, 0.5)).toBe('Koláč (0,5 porcie)');
  });
  it('nájde pôvodný názov aj pri nahromadených poznámkach', () => {
    expect(splitPortions('Koláč (2 porcie) (3 porcie) (0,5 porcie)')).toEqual({ name: 'Koláč', times: 3 });
    expect(splitPortions('Koláč (5 porcií)')).toEqual({ name: 'Koláč', times: 5 });
    expect(splitPortions('Rožok (50 g)')).toEqual({ name: 'Rožok (50 g)', times: 1 });
    expect(splitPortions('Koláč (0 porcií)').times).toBe(1);
  });
  it('„Naposledy“ ponúkne jedlo raz a na jednu porciu', () => {
    const list = recentFoods([
      { name: 'Koláč (3 porcie)', calories: 750, protein: 12 },
      { name: 'Koláč (2 porcie)', calories: 500 },
      { name: 'Koláč', calories: 250 },
      { name: 'Čaj', calories: 0 },
      { name: 'Mlieko (200 ml)', calories: 100, category: 'drink' }
    ]);
    expect(list.map(f => [f.name, f.kcal])).toEqual([['Koláč', 250], ['Mlieko (200 ml)', 100]]);
    expect(list[0].protein).toBe(4);
    expect(entryName(list[0], 2)).toBe('Koláč (2 porcie)');
  });
});

describe('ručne zadané hodnoty', () => {
  const v = (kcal: number, protein = 0) => ({ kcal, protein, carbs: 0, fats: 0 });
  it('bežné pustí, záporné a prehnané nie', () => {
    expect(checkFoodValues(v(0))).toBe('');
    expect(checkFoodValues(v(5000, 500))).toBe('');
    for (const bad of [v(-500), v(99999999), v(100, -20), v(100, 501), v(NaN)]) expect(checkFoodValues(bad)).not.toBe('');
  });
  it('na 100 g sú hranice prísnejšie', () => {
    expect(checkFoodValues(v(900), true)).toBe('');
    expect(checkFoodValues(v(1200), true)).not.toBe('');
    expect(checkFoodValues(v(400, 101), true)).not.toBe('');
  });
});

describe('export do CSV', () => {
  it('záznam po polnoci má miestny deň', () => {
    expect(csvDay(new Date(2026, 11, 26, 0, 5).toISOString())).toBe('2026-12-26');
    expect(csvDay(null)).toBe('');
  });
  it('čiarka, úvodzovky ani vzorec tabuľku nepokazia', () => {
    expect(toCsv([['Jedlo', 'Kofola 0,5 l', '160 kcal']])).toBe('"Jedlo","Kofola 0,5 l","160 kcal"');
    expect(csvCell('tyčinka "Horalky"')).toBe('"tyčinka ""Horalky"""');
    expect(csvCell(undefined)).toBe('""');
    for (const start of ['=', '+', '-', '@']) expect(csvCell(start + 'SUM(A1)')).toBe(`"'${start}SUM(A1)"`);
  });
});
