import { findMeal, findWhen } from './clauses';
import { findActivities } from './detect-body';
import { EAT_VERB, findFoods } from './food-text';
import { fixTypos, norm, stem, tokens } from './text';

/**
 * Naučený rozpoznávač zámeru: malá tabuľka váh (public/data/intents.json),
 * ktorú z označených viet vyrába scripts/train-intents.mjs. Beží v zariadení
 * a pomáha tam, kde pravidlá vete nerozumejú. Kým sa nenačíta, tréner funguje bez neho.
 */
export interface IntentFile {
  /** triedy v poradí stĺpcov */
  classes: string[];
  /** počet priehradiek pre príznaky */
  dims: number;
  /** poradové čísla priehradiek, ktoré majú váhy (rozdiely za sebou) */
  rows: number[];
  /** šírka vnorenia; váhy = riadky × šírka (4 bity, base64), každý riadok má vlastnú veľkosť */
  width: number;
  rowScale: number;
  rowSizes: string;
  rowData: string;
  /** šírka × triedy (int8, base64) */
  outScale: number;
  outData: string;
  bias: number[];
}

export interface Guess { id: string; p: number; second: string; margin: number; }

let model: { file: IntentFile; at: Map<number, number>; row: Float32Array; out: Int8Array } | null = null;

function bytes(base64: string): Uint8Array {
  const raw = atob(base64), out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function loadIntents(file: IntentFile | null): void {
  if (!file) { model = null; return; }
  const at = new Map<number, number>();
  let sum = 0;
  file.rows.forEach((d, i) => { sum += d; at.set(sum, i); });
  const k = file.width, half = bytes(file.rowData), size = bytes(file.rowSizes), row = new Float32Array(size.length * k);
  for (let i = 0; i < row.length; i++) row[i] = ((i & 1 ? half[i >> 1] & 15 : half[i >> 1] >> 4) - 8) * size[Math.floor(i / k)] * file.rowScale;
  model = { file, at, row, out: new Int8Array(bytes(file.outData).buffer) };
}
export const intentsReady = () => !!model;

const DAY = new Date(2026, 5, 17, 12);

function hash(text: string, dims: number): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % dims;
}

/** Príznaky vety: slová, dvojice slov, kúsky slov a to, či je v nej jedlo, pohyb, deň či číslo. */
export function features(message: string, dims: number): Map<number, number> {
  const text = norm(fixTypos(message)), all = tokens(text).slice(0, 40);
  const words = all.map(w => /^\d/.test(w) ? '#' : w), stems = words.map(stem);
  const out = new Map<number, number>();
  const group = (names: string[], weight: number) => {
    if (!names.length) return;
    const each = weight / Math.sqrt(names.length);
    for (const n of names) { const h = hash(n, dims); out.set(h, (out.get(h) || 0) + each); }
  };
  group(stems.map(s => 'w:' + s), 1);
  group([...stems.map((s, i) => `b:${stems[i - 1] || '^'} ${s}`), `b:${stems[stems.length - 1] || ''} $`], 0.7);
  group(stems.slice(2).map((s, i) => `t:${stems[i]} ${stems[i + 1]} ${s}`), 0.35);
  const pieces: string[] = [];
  for (const w of words) {
    const padded = `<${w}>`;
    for (let n = 3; n <= 5; n++) for (let i = 0; i + n <= padded.length; i++) pieces.push(`c:${padded.slice(i, i + n)}`);
  }
  group(pieces, 1);
  const foods = findFoods(text).hits.length, acts = findActivities(text).length;
  const shape = [
    foods ? 's:food' : 's:nofood', foods > 1 ? 's:foods' : '', acts ? 's:act' : 's:noact', findWhen(text, DAY, message) ? 's:day' : '', findMeal(text) ? 's:meal' : '',
    /\d/.test(text) ? 's:num' : '', /\?/.test(message) ? 's:q' : 's:noq', EAT_VERB.test(text) ? 's:ate' : '', /\b(?:som|sme)\b/.test(text) ? 's:me' : '',
    `s:len${Math.min(6, Math.floor(Math.log2(words.length + 1) * 1.5))}`, `s:first ${stems[0] || ''}`, `s:two ${stems.slice(0, 2).join(' ')}`
  ].filter(Boolean);
  group(shape, 0.8);
  return out;
}

/** Najpravdepodobnejší zámer vety, alebo null, kým model nie je načítaný. */
export function classify(message: string): Guess | null {
  if (!model) return null;
  const { file, at, row, out } = model, k = file.width, n = file.classes.length;
  const hidden = new Float64Array(k);
  features(message, file.dims).forEach((value, index) => {
    const r = at.get(index);
    if (r === undefined) return;
    for (let j = 0; j < k; j++) hidden[j] += value * row[r * k + j];
  });
  const score = file.bias.slice();
  for (let c = 0; c < n; c++) for (let j = 0; j < k; j++) score[c] += hidden[j] * out[j * n + c] * file.outScale;
  const top = Math.max(...score), exp = score.map(s => Math.exp(s - top)), sum = exp.reduce((a, b) => a + b, 0);
  const order = exp.map((e, i) => [e / sum, i]).sort((a, b) => b[0] - a[0]);
  return { id: file.classes[order[0][1]], p: order[0][0], second: file.classes[order[1][1]], margin: order[0][0] - order[1][0] };
}
