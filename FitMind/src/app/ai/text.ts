/**
 * Textové pomôcky pre FitMind AI engine – normalizácia slovenčiny,
 * jednoduchý stemmer a čítanie čísel. Čistý TypeScript bez závislostí
 * (beží v prehliadači, v Capacitor appke aj v testoch).
 */

const FRACTIONS: Record<string, string> = { '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3' };

/** Malé písmená, bez diakritiky, čísla oddelené od písmen ("200g" → "200 g"). */
export function norm(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[½¼¾⅓⅔]/g, c => ` ${FRACTIONS[c]} `)
    // hodiny a minúty ako desatinné číslo: "6:30" je 6.5, "27:30" min je 27.5
    .replace(/(^|[^\d:])(\d{1,2}):([0-5]\d)(?![\d:])/g, (_all, gap, h, m) => `${gap}${round(+h + +m / 60, 2)}`)
    // písmená, ktoré NFD nerozloží (poľské ł, nemecké ß)
    .replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/ø/g, 'o')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // tisíce pri kalóriách: "1 200 kcal", "1,200 kcal" aj "1.200 kcal" je 1200, "12 500 kJ" je 12500
    // (dve trojice s medzerou sú gramy a kalórie, "150 200 kcal", len "120 000 kJ" nie: číslo sa nulou nezačína)
    .replace(/(^|[^\d.,])([1-9]\d?[.,\s]\d{3}|[1-9]\d\d[.,]\d{3}|[1-9]\d\d\s0\d\d)(?=\s*(?:kcal|kal|cal|kj|krok))/g, (_all, gap, n) => gap + n.replace(/\D/g, ''))
    // "15 tisíc krokov", "15k krokov"
    .replace(/(\d+(?:[.,]\d+)?)\s*(?:tisic\w*|tis\.?|k)(?=\s+krok)/g, (_all, n) => String(Math.round(parseFloat(n.replace(',', '.')) * 1000)))
    // rozsah: "2-3 kocky" je 2.5, "7–8 hodín" je 7.5; dátumy a výsledky ostávajú
    .replace(/(^|[\s(~])(\d{1,4}(?:[.,]\d+)?)\s?[-–]\s?(\d{1,4}(?:[.,]\d+)?)(?=\s?[a-z%]|\s*$)/g, (all, gap, a, b) => {
      const x = parseFloat(a.replace(',', '.')), y = parseFloat(b.replace(',', '.'));
      return x > 0 && x < y && y <= x * 4 ? `${gap}${round((x + y) / 2, 2)}` : all;
    })
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d)\s*x\b/g, '$1 x ')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[^a-z0-9.%/\s]/g, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    // zmiešané číslo: "1 1/2 pohára" je 1.5
    .replace(/(^| )(\d+) (\d)\/([2-9])(?![\d/])/g, (all, gap, whole, a, b) => +a < +b ? gap + round(+whole + a / b, 2) : all)
    .trim();
}

const SUFFIXES = [
  'iach', 'iam', 'ami', 'ach', 'och', 'ovi', 'ych', 'ich', 'ymi', 'imi', 'eho', 'emu',
  'ou', 'om', 'am', 'ov', 'ie', 'ia', 'iu', 'ej', 'ym', 'im', 'mi',
  'a', 'e', 'i', 'o', 'u', 'y'
];

/** Hrubý slovenský stemmer – odreže pádovú koncovku, aby "ryžu" = "ryža". */
export function stem(word: string): string {
  if (/^\d/.test(word)) return word;
  // vkladné samohlásky: halušiek → halušk(y), paradajok → paradajk(y), krajec → krajc(e)
  if (word.length >= 6 && word.endsWith('iek')) return word.slice(0, -3) + 'k';
  if (word.length >= 5 && word.endsWith('ok')) return word.slice(0, -2) + 'k';
  if (word.length >= 5 && word.endsWith('ec')) return word.slice(0, -2) + 'c';
  for (const s of SUFFIXES) {
    if (word.length - s.length >= 3 && word.endsWith(s)) {
      return word.slice(0, -s.length);
    }
  }
  return word;
}

export function tokens(normalized: string): string[] {
  return normalized.split(' ').filter(Boolean);
}

const NUMBER_WORDS: Record<string, number> = {
  pol: 0.5, polku: 0.5, polka: 0.5, polovicu: 0.5, polovica: 0.5,
  stvrt: 0.25, stvrtku: 0.25, poltora: 1.5, poldruha: 1.5,
  jeden: 1, jedna: 1, jedno: 1, jednu: 1, jedneho: 1,
  dva: 2, dve: 2, dvoch: 2, par: 2,
  tri: 3, troch: 3, styri: 4, styroch: 4, pat: 5, sest: 6, sedem: 7,
  osem: 8, devat: 9, desat: 10, dvanast: 12, patnast: 15, dvadsat: 20
};

/** Prečíta token ako číslo ("2", "1.5", "1/2", "dve", "pol"). */
export function parseNumber(token: string | undefined): number | null {
  if (!token) return null;
  if (/^\d+(\.\d+)?$/.test(token)) return parseFloat(token);
  const frac = token.match(/^(\d+)\/(\d+)$/);
  if (frac && +frac[2] > 0) return +frac[1] / +frac[2];
  return token in NUMBER_WORDS ? NUMBER_WORDS[token] : null;
}

export function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function round(value: number, decimals = 0): number {
  const m = Math.pow(10, decimals);
  return Math.round(value * m) / m;
}

/** Lokálny dátum ako YYYY-MM-DD. */
export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Timestamp z Firestore / ISO string / Date → Date (alebo null). */
export function toDate(ts: any): Date | null {
  if (!ts) return null;
  try {
    if (ts instanceof Date) return ts;
    if (typeof ts.toDate === 'function') return ts.toDate();
    if (typeof ts.seconds === 'number') return new Date(ts.seconds * 1000);
    const d = new Date(ts);
    return isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}
