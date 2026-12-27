import { toDate } from '../../ai/text';

/** Deň podľa hodín používateľa, nie podľa UTC: záznam po polnoci patrí k novému dňu. */
export function csvDay(timestamp: any): string {
  const d = toDate(timestamp);
  return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
}

/** Každé pole v úvodzovkách. Text, ktorý by tabuľka spustila ako vzorec, dostane na začiatok apostrof. */
export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return '"' + (/^\s*[=+\-@]/.test(text) ? "'" : '') + text.replace(/"/g, '""') + '"';
}

export function toCsv(rows: unknown[][]): string {
  return rows.map(row => row.map(csvCell).join(',')).join('\n');
}
