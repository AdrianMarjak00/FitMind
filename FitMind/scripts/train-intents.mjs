// Naučí rozpoznávač zámeru trénera (src/app/ai/intent-model.ts) z označených viet
// v scripts/intents/*.json a zapíše váhy do public/data/intents.json.
//   npm run train:intents            natrénuje a uloží
//   npm run train:intents -- --check len overí presnosť: vždy na vetách autora, ktorého nevidel
// Bez knižníc a bez náhody z času: rovnaké vety dajú rovnaké váhy.
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIMS = 1 << 15, WIDTH = +(process.env.WIDTH || 48), EPOCHS = +(process.env.EPOCHS || 30), RATE = +(process.env.RATE || 0.08), DECAY = +(process.env.DECAY || 2e-5), DROP = +(process.env.DROP || 0.3), MIN = +(process.env.MIN || 5), SMOOTH = 0.05;

function random(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

async function engine() {
  const dir = mkdtempSync(join(tmpdir(), 'intents-'));
  const outfile = join(dir, 'model.mjs');
  await build({ absWorkingDir: ROOT, entryPoints: ['src/app/ai/intent-model.ts'], outfile, bundle: true, format: 'esm', target: 'es2022', logLevel: 'error' });
  const mod = await import(pathToFileURL(outfile).href);
  rmSync(dir, { recursive: true, force: true });
  return mod;
}

/** [{ text, label, who }] */
export function sentences() {
  const dir = join(ROOT, 'scripts/intents');
  return readdirSync(dir).filter(f => f.endsWith('.json')).sort().flatMap(f => {
    const file = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    return Object.entries(file.intents).flatMap(([label, list]) => list.map(text => ({ text, label, who: f })));
  });
}

function train(rows, classes, seed = 7) {
  const rnd = random(seed), n = classes.length, k = WIDTH;
  const used = new Map();
  for (const r of rows) for (const i of r.x.keys()) used.set(i, (used.get(i) || 0) + 1);
  const at = new Map([...used].filter(([, c]) => c >= MIN).map(([i]) => i).sort((a, b) => a - b).map((d, i) => [d, i]));
  const A = new Float32Array(at.size * k).map(() => (rnd() - 0.5) * 0.3), B = new Float32Array(k * n).map(() => (rnd() - 0.5) * 0.3), bias = new Float32Array(n);
  const gA = new Float32Array(A.length).fill(1e-3), gB = new Float32Array(B.length).fill(1e-3), gb = new Float32Array(n).fill(1e-3);
  const xs = rows.map(r => ({ f: [...r.x].filter(([i]) => at.has(i)).map(([i, v]) => [at.get(i), v]), y: classes.indexOf(r.label) }));
  const h = new Float64Array(k), back = new Float64Array(k), s = new Float64Array(n);
  for (let e = 0; e < EPOCHS; e++) {
    const order = xs.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const rate = RATE * (1 - e / EPOCHS * 0.9);
    for (const q of order) {
      const { f, y } = xs[q], kept = f.filter(() => rnd() >= DROP), up = 1 / (1 - DROP);
      h.fill(0); back.fill(0);
      for (const [i, v] of kept) for (let j = 0; j < k; j++) h[j] += v * up * A[i * k + j];
      let top = -Infinity, sum = 0;
      for (let c = 0; c < n; c++) { let z = bias[c]; for (let j = 0; j < k; j++) z += h[j] * B[j * n + c]; s[c] = z; if (z > top) top = z; }
      for (let c = 0; c < n; c++) { s[c] = Math.exp(s[c] - top); sum += s[c]; }
      for (let c = 0; c < n; c++) {
        const g = s[c] / sum - (c === y ? 1 - SMOOTH : SMOOTH / (n - 1));
        gb[c] += g * g; bias[c] -= rate * g / Math.sqrt(gb[c]);
        for (let j = 0; j < k; j++) {
          const m = j * n + c, d = g * h[j] + DECAY * B[m];
          back[j] += g * B[m];
          gB[m] += d * d; B[m] -= rate * d / Math.sqrt(gB[m]);
        }
      }
      for (const [i, v] of kept) for (let j = 0; j < k; j++) {
        const m = i * k + j, d = back[j] * v * up + DECAY * A[m];
        gA[m] += d * d; A[m] -= rate * d / Math.sqrt(gA[m]);
      }
    }
  }
  return { at, A, B, bias };
}

const quantize = values => {
  const top = values.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9), scale = top / 127;
  return { scale: +scale.toPrecision(6), data: Buffer.from(Int8Array.from(values, v => Math.round(v / scale)).buffer).toString('base64') };
};

/** Riadky sa ukladajú po 4 bity s vlastnou mierkou riadka: polovičný súbor bez straty presnosti. */
function quantizeRows(A, k) {
  const n = A.length / k, tops = Array.from({ length: n }, (_, i) => A.subarray(i * k, i * k + k).reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9));
  const top = tops.reduce((m, v) => Math.max(m, v), 0), size = Uint8Array.from(tops, v => Math.max(1, Math.ceil(v / top * 255)));
  const half = Uint8Array.from(A, (v, m) => Math.round(v / (size[Math.floor(m / k)] / 255 * top) * 7) + 8);
  const data = Uint8Array.from({ length: Math.ceil(half.length / 2) }, (_, i) => half[2 * i] << 4 | (half[2 * i + 1] || 0));
  return { scale: +(top / 255 / 7).toPrecision(6), sizes: Buffer.from(size.buffer).toString('base64'), data: Buffer.from(data.buffer).toString('base64') };
}

function pack(m, classes) {
  const a = quantizeRows(m.A, WIDTH), b = quantize(m.B);
  let last = 0;
  return {
    classes, dims: DIMS, width: WIDTH, rows: [...m.at.keys()].map(d => { const x = d - last; last = d; return x; }),
    rowScale: a.scale, rowSizes: a.sizes, rowData: a.data, outScale: b.scale, outData: b.data, bias: [...m.bias].map(v => +v.toFixed(3))
  };
}

const mod = await engine();
const without = process.argv.find(a => a.startsWith('--without='))?.slice(10);
const rows = sentences().filter(r => !without || !r.who.startsWith(without)).map(r => ({ ...r, x: mod.features(r.text, DIMS) }));
const classes = [...new Set(rows.map(r => r.label))].sort();
console.log(`${rows.length} viet, ${classes.length} zámerov, ${new Set(rows.map(r => r.who)).size} autorov`);

const fold = process.argv.find(a => a.startsWith('--fold='))?.slice(7);
if (fold) {
  // jeden autor bokom, učíme sa na ostatných
  mod.loadIntents(pack(train(rows.filter(r => r.who !== fold), classes), classes));
  for (const r of rows.filter(r => r.who === fold)) { const g = mod.classify(r.text); console.log('#' + JSON.stringify([r.label, g.id, g.p, r.text])); }
} else if (process.argv.includes('--check')) {
  const authors = [...new Set(rows.map(r => r.who))], wrong = new Map(), all = [];
  const results = await Promise.all(authors.map(who => new Promise((done, fail) => {
    let out = '';
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), `--fold=${who}`], { stdio: ['ignore', 'pipe', 'inherit'] });
    p.stdout.setEncoding('utf8').on('data', d => { out += d; });
    p.on('close', code => code ? fail(new Error(`${who}: ${code}`)) : done(out.split('\n').filter(l => l[0] === '#').map(l => JSON.parse(l.slice(1)))));
  })));
  results.forEach((list, i) => {
    const good = list.filter(([want, got]) => want === got).length;
    console.log(`  bez ${authors[i]}: ${good}/${list.length} = ${Math.round(good / list.length * 100)} %`);
    for (const [want, got, p, text] of list) { all.push([p, want === got]); if (want !== got) wrong.set(`${want} → ${got}`, [...(wrong.get(`${want} → ${got}`) || []), `${p.toFixed(2)} ${text}`]); }
  });
  console.log(`spolu na nevidenom autorovi: ${Math.round(all.filter(([, y]) => y).length / all.length * 1000) / 10} %`);
  for (const t of [0.2, 0.3, 0.4, 0.5, 0.7, 0.9]) {
    const some = all.filter(([p]) => p >= t);
    console.log(`  istota ≥ ${t}: ${Math.round(some.length / all.length * 100)} % viet, správne ${Math.round(some.filter(([, y]) => y).length / Math.max(1, some.length) * 100)} %`);
  }
  const dump = process.argv.find(a => a.startsWith('--dump='))?.slice(7);
  if (dump) writeFileSync(dump, results.flat().map(r => JSON.stringify(r)).join('\n'));
  if (process.argv.includes('--wrong')) for (const [k, v] of [...wrong].sort((a, b) => b[1].length - a[1].length).slice(0, 60)) console.log(`${v.length}× ${k}\n     ${v.slice(0, 3).join('\n     ')}`);
} else {
  const file = JSON.stringify(pack(train(rows, classes), classes));
  const to = process.argv.find(a => a.startsWith('--out='))?.slice(6) || join(ROOT, 'public/data/intents.json');
  writeFileSync(to, file);
  console.log(`${to}: ${Math.round(file.length / 1024)} kB`);
}
