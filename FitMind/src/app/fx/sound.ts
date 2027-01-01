// Zvuky appky. Vlastné: skladajú sa z tónov priamo v zariadení, nič sa nesťahuje a netreba licenciu.
// Bez frameworku, lebo ich používa aj verejná stránka hrnca. Nikdy nehrajú samé, len ako odpoveď na ťuknutie.

/** Tón: začiatok a dĺžka v sekundách, výška v Hz, hlasitosť 0–1, prípadne výška, kam dokĺzne. */
export interface Note { at: number; hz: number; len: number; vol: number; to?: number; }
export type Sound = 'saved' | 'found' | 'task' | 'level' | 'right' | 'miss' | 'scoop' | 'food' | 'step';

/** Pentatonika od C5: ktorékoľvek dva tóny spolu ladia, preto sa na zbierke dá „hrať“. */
const SCALE = [0, 2, 4, 7, 9];
export const pitch = (n: number): number => 523.25 * 2 ** (Math.floor(n / 5) + SCALE[((n % 5) + 5) % 5] / 12);
const run = (steps: number[], gap: number, len: number, vol: number): Note[] => steps.map((s, i) => ({ at: i * gap, hz: pitch(s), len, vol }));

/** Noty zvuku. `n` mení výšku: poradie jedla v zbierke, pri naberaní koľko je na tanieri (0–1). */
export function notes(sound: Sound, n = 0): Note[] {
  switch (sound) {
    case 'saved': return run([3, 5], 0.085, 0.35, 0.4);
    case 'found': return [...run([0, 2, 3, 5, 7], 0.075, 0.6, 0.42), ...run([10, 12], 0.06, 0.5, 0.12).map(x => ({ ...x, at: x.at + 0.42 }))];
    case 'task': return run([2, 3, 7], 0.1, 0.6, 0.42);
    case 'level': return [...run([0, 2, 3, 5], 0.11, 0.5, 0.4), ...[5, 7, 8, 10].map(s => ({ at: 0.5, hz: pitch(s), len: 1.4, vol: 0.26 }))];
    case 'right': return run([3, 5, 8], 0.08, 0.5, 0.42);
    // vedľa nie je chyba: dva tiché hlbšie tóny, žiadny bzučiak
    case 'miss': return [{ at: 0, hz: pitch(-2), len: 0.3, vol: 0.32 }, { at: 0.12, hz: pitch(-4), len: 0.4, vol: 0.32 }];
    case 'scoop': { const hz = 260 + 260 * Math.min(1, Math.max(0, n)); return [{ at: 0, hz, to: hz * 1.7, len: 0.14, vol: 0.45 }]; }
    // dopad chodidla: krátky tlmený ťuk, pravá a ľavá noha znejú trochu inak
    case 'step': { const hz = n ? 190 : 230; return [{ at: 0, hz, to: hz * 0.55, len: 0.07, vol: 0.5 }]; }
    case 'food': return run([n], 0, 0.7, 0.42);
  }
}

/** Zahrá noty do daného výstupu. Zvuk je mäkký ako drevený xylofón: základ a krátky vysoký nádych. */
export function schedule(ctx: BaseAudioContext, out: AudioNode, list: Note[], start: number): void {
  for (const { at, hz, len, vol, to } of list) {
    for (const [ratio, part, life] of to ? [[1, 1, 1]] : [[1, 1, 1], [3.93, 0.16, 0.22]]) {
      const osc = ctx.createOscillator(), gain = ctx.createGain(), t = start + at, end = t + len * life;
      osc.frequency.setValueAtTime(hz * ratio, t);
      if (to) osc.frequency.exponentialRampToValueAtTime(to, end);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol * part, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(end + 0.02);
    }
  }
}

// ---------------- zapnuté / vypnuté ----------------

const KEY = 'fm-sound';
const listeners = new Set<(on: boolean) => void>();
let on = (() => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } })();

export const soundOn = (): boolean => on;
export function setSound(value: boolean): void {
  on = value;
  try { localStorage.setItem(KEY, value ? '1' : '0'); } catch { /* súkromný režim */ }
  if (value) { wake(); play('saved'); } else drop();
  listeners.forEach(f => f(value));
}
/** Zavolá `f` po každom prepnutí; vráti funkciu na odhlásenie. */
export function onSound(f: (on: boolean) => void): () => void { listeners.add(f); return () => listeners.delete(f); }

// ---------------- prehrávanie ----------------

const VOLUME = 0.5;
let ctx: AudioContext | null = null;
let master: GainNode;
let idle: ReturnType<typeof setTimeout> | undefined;
let ready = false;

/** iPhone pustí zvuk až po ťuknutí, preto sa výstup pripravuje v ňom. */
function wake(): void {
  if (!on || typeof AudioContext === 'undefined') return;
  if (!ctx) {
    // „ambient“: hudba v telefóne hrá ďalej a tichý režim platí. Cez „auto“, inak iOS po návrate do appky ostane ticho.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    try { if (session) { session.type = 'auto'; session.type = 'ambient'; } } catch { /* staršie iOS */ }
    try { ctx = new AudioContext(); } catch { return; }
    master = ctx.createGain();
    master.gain.value = VOLUME;
    master.connect(ctx.destination);
    rest();
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => undefined);
}

/** Po chvíli ticha výstup zaspí, aby nebral batériu. */
function rest(): void {
  clearTimeout(idle);
  idle = setTimeout(() => void ctx?.suspend().catch(() => undefined), 20000);
}

function drop(): void {
  clearTimeout(idle);
  ctx?.close().catch(() => undefined);
  ctx = null;
}

/** Zapne zvuky na stránke. Stačí raz, ďalšie volania nič nerobia. */
export function initSound(): void {
  if (ready) return;
  ready = true;
  for (const type of ['click', 'keydown']) window.addEventListener(type, () => { if (!ctx || ctx.state === 'interrupted' as string) wake(); }, { capture: true, passive: true });
  // telefón zvuk na pozadí odpojí, po návrate sa pripraví nový
  document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); });
}

/** Zahrá zvuk hneď, alebo vôbec: oneskorené pípnutie by nedávalo zmysel. */
export function play(sound: Sound, n = 0): void {
  const c = ctx;
  if (!on || !c) return;
  const go = () => { schedule(c, master, notes(sound, n), c.currentTime + 0.01); rest(); };
  if (c.state === 'running') return go();
  const asked = Date.now();
  c.resume().then(() => { if (c === ctx && Date.now() - asked < 400) go(); }, () => undefined);
}
