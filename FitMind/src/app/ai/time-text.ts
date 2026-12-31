import { parseNumber, round } from './text';

/** Číta z textu trvanie ("hodinu a pol", "2x45 min") a hodiny ("o pol jednej", "od 17:00 do 18:15"). */

export interface Duration { index: number; length: number; minutes: number; }

const HOURS: Record<string, number> = {
  jedn: 1, druh: 2, tret: 3, stvrt: 4, piat: 5, siest: 6, siedm: 7, osm: 8, deviat: 9, desiat: 10, jedenast: 11, dvanast: 12
};
const COUNT: Record<string, number> = {
  jednu: 1, dve: 2, tri: 3, styri: 4, pat: 5, sest: 6, sedem: 7, osem: 8, devat: 9, desat: 10, jedenast: 11, dvanast: 12
};
const ORDINAL = '(?:jednej|druhej|tretej|stvrtej|piatej|siestej|siedmej|osmej|deviatej|desiatej|jedenastej|dvanastej)';
/** Hodina na ciferníku ako text pre regulárny výraz. */
export const CLOCK = `(?:\\d{1,2}(?:\\.\\d+)?(?: (?:h|hod\\w*)\\b)?|pol ${ORDINAL}|pol \\d{1,2}|(?:stvrt|tristvrte|tri stvrte) na (?:${Object.keys(COUNT).join('|')})|${ORDINAL}|polnoc\\w*)`;

/** "pol jednej" → 0.5, "štvrť na osem" → 7.25, "22.75" → 22.75 */
export function clock(text: string): number | null {
  const t = text.trim();
  if (/^polnoc/.test(t)) return 0;
  const digits = /^(\d{1,2}(?:\.\d+)?)/.exec(t);
  if (digits) { const n = parseFloat(digits[1]); return n <= 24 ? n : null; }
  const half = /^pol (\w+)ej$/.exec(t);
  if (half) return HOURS[half[1]] !== undefined ? HOURS[half[1]] - 0.5 : null;
  const halfDigit = /^pol (\d{1,2})$/.exec(t);
  if (halfDigit) return +halfDigit[1] >= 1 && +halfDigit[1] <= 12 ? +halfDigit[1] - 0.5 : null;
  const quarter = /^(stvrt|tristvrte|tri stvrte) na (\w+)$/.exec(t);
  if (quarter) return COUNT[quarter[2]] ? COUNT[quarter[2]] - (quarter[1] === 'stvrt' ? 0.75 : 0.25) : null;
  const whole = /^(\w+)ej$/.exec(t);
  return whole && HOURS[whole[1]] !== undefined ? HOURS[whole[1]] : null;
}

const HOUR = '(?:h|hod|hodin\\w*|hodink[auy]?|hodk[auy])\\b';
const NUM = '(\\d+(?:\\.\\d+)?|jednu|dve|tri|styri|pat|sest|sedem|osem|devat|desat|par)';
type Rule = [RegExp, (m: RegExpExecArray) => number];
const n = (s: string) => parseNumber(s) ?? 0;
const RULES: Rule[] = [
  [new RegExp(`\\b(\\d+)\\/(\\d+) ${HOUR}`, 'g'), m => m[2] === '0' ? 0 : 60 * +m[1] / +m[2]],
  [new RegExp(`\\b(?:od|medzi) (${CLOCK}) (?:do|a) (${CLOCK})(?! ?(?:min|km|kg|g\\b))`, 'g'), m => {
    const a = clock(m[1]), b = clock(m[2]);
    if (a === null || b === null) return 0;
    const d = (b - a + 24) % 24;
    return d > 12 ? (d - 12) * 60 : d * 60;
  }],
  [/\b(\d+) ?(?:x|krat) (?:po )?(\d+) ?(?:min\w*|m)\b/g, m => +m[1] * +m[2]],
  [new RegExp(`\\b${NUM} a (pol|stvrt|tristvrte) ${HOUR}`, 'g'), m => 60 * n(m[1]) + (m[2] === 'pol' ? 30 : m[2] === 'stvrt' ? 15 : 45)],
  [new RegExp(`\\b${NUM} ${HOUR} a (pol|stvrt|tristvrte)\\b`, 'g'), m => 60 * n(m[1]) + (m[2] === 'pol' ? 30 : m[2] === 'stvrt' ? 15 : 45)],
  [new RegExp(`\\b${NUM} ${HOUR} (?:a )?(\\d{1,2}) ?(?:min\\w*|m)\\b`, 'g'), m => 60 * n(m[1]) + +m[2]],
  [/\b(\d+) h (\d{1,2})\b(?! ?(?:g|ml|kg|km|kcal|ks|x)\b)/g, m => 60 * +m[1] + +m[2]],
  [/\bhodin(?:u|a|ku|ka) a (pol|stvrt|tristvrte)\b/g, m => m[1] === 'pol' ? 90 : m[1] === 'stvrt' ? 75 : 105],
  [/\bhodin(?:u|a|ku|ka) a (\d{1,2}) ?min\w*/g, m => 60 + +m[1]],
  [/\b(?:poldruha|poltora|poldruhej) hodin\w*/g, () => 90],
  [/\b(?:tri ?stvrte ?hodin\w*|tristvrtehodin\w*)/g, () => 45],
  [/\bstvrt ?hodin\w*/g, () => 15],
  [/\b(?:pol|pul) ?hodin\w*/g, () => 30],
  [new RegExp(`\\b${NUM} ${HOUR}`, 'g'), m => 60 * n(m[1])],
  [/\b(\d+(?:\.\d+)?) ?(?:min|minut\w*|m)\b/g, m => parseFloat(m[1])],
  [/\b(?:desat|patnast|dvadsat|tridsat|styridsat|patdesiat)(?: ?minut\w*)/g, m => ({ desat: 10, patnast: 15, dvadsat: 20, tridsat: 30, styridsat: 40, patdesiat: 50 }[/^\w+?(?=minut| )/.exec(m[0])?.[0] || ''] || 0)],
  [/\bhodinov\w*/g, () => 60],
  // "hodinky ukazujú" je prístroj, nie trvanie
  [/\b(?:hodinu|hodinka|hodinku|hodina|hodku)\b/g, () => 60]
];

/** Všetky trvania v texte v poradí, v akom sú napísané. */
export function durations(text: string): Duration[] {
  let rest = text;
  const out: Duration[] = [];
  for (const [re, minutes] of RULES) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(rest))) {
      const value = minutes(m);
      if (value > 0) {
        out.push({ index: m.index, length: m[0].length, minutes: round(value, 1) });
        rest = rest.slice(0, m.index) + '_'.repeat(m[0].length) + rest.slice(m.index + m[0].length);
      }
    }
  }
  return out.sort((a, b) => a.index - b.index);
}

const BED = '(?:(?:isiel|isla|siel|sla|chodim|som sla|som siel)(?: \\w+){0,3}? (?:spat|do postele)|spat som (?:isiel|isla|siel|sla)|lahol|lahla|zalahol|zalahla|zadriemal\\w*|lahnut\\w*|zaspal\\w*|zaspav\\w*|usnul\\w*|v posteli|spat|spal\\w*|spanok|spanie)';
const WAKE = '(?:vsta\\w*|zobud\\w*|zobudz\\w*|prebud\\w*|budik\\w*|budil\\w*|hore)';
const AT = '(?:az |uz |asi |tak |cca |niekedy |presne )*(?:o|okolo|od|po|pred)';

export interface SleepSpan { hours: number; index: number; length: number; }

/** "zaľahla som o 22:45 a vstávala o 6:15" → 7,5 h, aj cez polnoc. */
export function sleepSpan(text: string): SleepSpan | null {
  const forms = [
    new RegExp(`${BED}(?: \\w+){0,4}? ${AT} (${CLOCK})(?: [\\w;]+){0,14}? ${WAKE}(?: \\w+){0,4}? (?:az |uz |asi |tak )*(?:o|okolo|pred|po) (${CLOCK})`),
    new RegExp(`${BED}(?: \\w+){0,4}? ${AT} (${CLOCK})(?: [\\w;]+){0,14}? (?:o|okolo|pred|po) (${CLOCK})(?: \\w+){0,3}? ${WAKE}`),
    new RegExp(`${BED}(?: \\w+){0,4}? od (${CLOCK})(?: \\w+){0,2}? do (${CLOCK})`),
    // "ľahla som si o desiatej a spala do siedmej"
    new RegExp(`${BED}(?: \\w+){0,4}? ${AT} (${CLOCK})(?: \\w+){0,4}? (?:spal\\w*|som spal\\w*|spanok)(?: \\w+){0,2}? do (${CLOCK})`)
  ];
  for (const re of forms) {
    const m = re.exec(text);
    if (!m) continue;
    let a = clock(m[1]);
    const b = clock(m[2]);
    if (a === null || b === null) continue;
    let hours = (b - a + 24) % 24;
    // "išla som spať o 11 a vstala o 7" – jedenásta večer
    if (hours > 14 && a <= 12) { a += 12; hours = (b - a + 24) % 24; }
    if (hours >= 1 && hours <= 16) return { hours: round(hours, 1) === hours ? hours : round(hours, 2), index: m.index, length: m[0].length };
  }
  return null;
}
