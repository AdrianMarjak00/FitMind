// QR kód bez knižnice: bajtový režim, oprava chýb M, verzie 1 až 20 (ISO/IEC 18004).
// tests/pot.test.ts ho číta späť čítačkou, ktorú používa skener.

const EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];

const EXP: number[] = [], LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const mul = (a: number, b: number): number => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;

function generator(degree: number): number[] {
  let g = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(g.length + 1).fill(0);
    g.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= mul(c, EXP[i]); });
    g = next;
  }
  return g.slice(1);
}

function correction(data: number[], gen: number[]): number[] {
  const rem = new Array(gen.length).fill(0);
  for (const b of data) {
    const f = b ^ rem.shift()!;
    rem.push(0);
    gen.forEach((c, i) => { rem[i] ^= mul(c, f); });
  }
  return rem;
}

/** Počet dátových bitov verzie bez pevných vzorov. */
function rawBits(v: number): number {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
  return n;
}

/** Štvorec čiernych (true) a bielych políčok, bez bieleho okraja. */
export function qrMatrix(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  const capacity = (v: number) => Math.floor(rawBits(v) / 8) - EC[v - 1] * BLOCKS[v - 1];
  let version = 1;
  while (version <= 20 && capacity(version) * 8 < 4 + (version < 10 ? 8 : 16) + bytes.length * 8) version++;
  if (version > 20) throw new Error('Text je pre QR kód príliš dlhý');

  // dáta
  const bits: number[] = [];
  const put = (value: number, length: number) => { for (let i = length - 1; i >= 0; i--) bits.push(value >>> i & 1); };
  put(4, 4); put(bytes.length, version < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
  const size8 = capacity(version) * 8;
  put(0, Math.min(4, size8 - bits.length));
  put(0, (8 - bits.length % 8) % 8);
  for (let pad = 0xec; bits.length < size8; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = Array.from({ length: bits.length / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((n, b) => n << 1 | b, 0));

  // bloky s opravou chýb, poprekladané
  const blocks = BLOCKS[version - 1], ec = EC[version - 1], total = Math.floor(rawBits(version) / 8);
  const short = blocks - total % blocks, shortLen = Math.floor(total / blocks) - ec, gen = generator(ec);
  const parts: number[][] = [], checks: number[][] = [];
  for (let i = 0, at = 0; i < blocks; i++) { const len = shortLen + (i < short ? 0 : 1); parts.push(data.slice(at, at += len)); checks.push(correction(parts[i], gen)); }
  const words: number[] = [];
  for (let i = 0; i <= shortLen; i++) for (const p of parts) if (i < p.length) words.push(p[i]);
  for (let i = 0; i < ec; i++) for (const c of checks) words.push(c[i]);

  // pevné vzory
  const size = version * 4 + 17;
  const grid: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x: number, y: number, dark: boolean) => { if (x >= 0 && y >= 0 && x < size && y < size) { grid[y][x] = dark; fixed[y][x] = true; } };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const finder = (cx: number, cy: number) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); } };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  if (version >= 2) {
    const n = Math.floor(version / 7) + 2, step = Math.ceil((version * 4 + 4) / (n * 2 - 2)) * 2;
    const at = [6, ...Array.from({ length: n - 1 }, (_, i) => size - 7 - (n - 2 - i) * step)];
    at.forEach((x, i) => at.forEach((y, j) => {
      if (i === 0 && j === 0 || i === 0 && j === n - 1 || i === n - 1 && j === 0) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
  }
  const format = (mask: number) => {
    let rem = mask;   // úroveň M má bity 00
    for (let i = 0; i < 10; i++) rem = rem << 1 ^ (rem >>> 9) * 0x537;
    const f = (mask << 10 | rem) ^ 0x5412, bit = (i: number) => (f >>> i & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  format(0);
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = rem << 1 ^ (rem >>> 11) * 0x1f25;
    const v = version << 12 | rem;
    for (let i = 0; i < 18; i++) { const b = (v >>> i & 1) === 1, x = size - 11 + i % 3, y = Math.floor(i / 3); set(x, y, b); set(y, x, b); }
  }

  // dáta cik-cak
  let k = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = (right + 1 & 2) === 0 ? size - 1 - v : v;
      if (!fixed[y][x] && k < words.length * 8) { grid[y][x] = (words[k >>> 3] >>> 7 - (k & 7) & 1) === 1; k++; }
    }
  }

  // maska s najmenšou pokutou
  const MASKS: Array<(x: number, y: number) => boolean> = [
    (x, y) => (x + y) % 2 === 0, (_, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
    (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0
  ];
  const flip = (m: number) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[m](x, y)) grid[y][x] = !grid[y][x]; };
  let best = 0, least = Infinity;
  for (let m = 0; m < 8; m++) {
    flip(m); format(m);
    const p = penalty(grid);
    if (p < least) { least = p; best = m; }
    flip(m);
  }
  flip(best); format(best);
  return grid;
}

function penalty(g: boolean[][]): number {
  const n = g.length;
  let score = 0, dark = 0;
  for (const swap of [false, true]) {
    for (let a = 0; a < n; a++) {
      let run = 0, last: boolean | null = null, line = '';
      for (let b = 0; b < n; b++) {
        const c = swap ? g[b][a] : g[a][b];
        line += c ? '1' : '0';
        if (c === last) { run++; if (run === 5) score += 3; else if (run > 5) score++; } else { run = 1; last = c; }
      }
      for (const m of ['10111010000', '00001011101']) for (let i = line.indexOf(m); i >= 0; i = line.indexOf(m, i + 1)) score += 40;
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (g[y][x]) dark++;
    if (x < n - 1 && y < n - 1 && g[y][x] === g[y][x + 1] && g[y][x] === g[y + 1][x] && g[y][x] === g[y + 1][x + 1]) score += 3;
  }
  return score + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
}
