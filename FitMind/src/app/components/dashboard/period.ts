/** Obdobie na Prehľade. `days` ráta dni od začiatku po dnešok (toľko sa číta z denníka). */
export interface Period {
  days: number;
  /** koľko dní má samotné obdobie */
  length: number;
  /** koniec posledného dňa, ak obdobie skončilo pred dneškom */
  until: Date | null;
}

const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const between = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86400000) + 1;

/** Vlastný rozsah „od – do“ vrátane oboch dní. Budúcnosť sa oreže na dnešok, prehodené dátumy sa vymenia. */
export function customPeriod(from: Date, to: Date, now = new Date()): Period {
  const today = startOf(now);
  let [a, b] = [startOf(from), startOf(to)];
  if (a > b) [a, b] = [b, a];
  if (b > today) b = today;
  if (a > b) a = b;
  return {
    days: between(a, today),
    length: between(a, b),
    until: b < today ? new Date(b.getFullYear(), b.getMonth(), b.getDate(), 23, 59, 59, 999) : null
  };
}

/** Najviac dní naraz: toľko stĺpcov sa ešte dá čítať a denník sa nečíta zbytočne. */
export const MAX_DAYS = 90;

/** Budúcnosť sa oreže na dnešok a dlhší rozsah sa skráti od začiatku, aby graf ukázal presne to, čo je v nadpise. */
export function limitRange(from: Date, to: Date, now = new Date()): { from: Date; to: Date; shortened: boolean } {
  const today = startOf(now);
  let [a, b] = [startOf(from), startOf(to)];
  if (a > b) [a, b] = [b, a];
  if (b > today) b = today;
  if (a > b) a = b;
  if (between(a, b) <= MAX_DAYS) return { from: a, to: b, shortened: false };
  return { from: new Date(b.getFullYear(), b.getMonth(), b.getDate() - MAX_DAYS + 1), to: b, shortened: true };
}
