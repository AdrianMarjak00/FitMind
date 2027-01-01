import { CLIPS } from '../moves/clips';
import { Prop, Scene } from '../moves/draw';
import { Key, P, SidePose } from '../moves/rig';
import { Gait, gaitKeys, overstride, runStep, running, walkStep, walking } from './gait';

/** Jeden pohľad na figurínu. Popisky k nemu sú v text.ts v rovnakom poradí. */
export interface View {
  scene: Scene;
  /** zelený, červený alebo obyčajný rám: pri držaní tela žiadna poloha „zlá“ nie je */
  tone?: 'ok' | 'bad';
  /** ukáže nádych a výdych */
  breath?: boolean;
  /** posuvník krokov za minútu */
  tempo?: { min: number; max: number; start: number; make: (cadence: number) => Scene; /** dĺžka kroku v cm */ step: (cadence: number) => number };
}

const gait = (g: Gait): Scene => ({ keys: gaitKeys(g), main: [], walk: g.stride, tick: g.stride / 4 });
const clip = (id: string): View => ({ scene: CLIPS.find(c => c.id === id)!, breath: true });
const run: View = { scene: gait(running(165)), tone: 'ok', tempo: { min: 145, max: 185, start: 165, make: c => gait(running(c)), step: runStep } };
const walk: View = { scene: gait(walking(105)), tempo: { min: 80, max: 130, start: 105, make: c => gait(walking(c)), step: walkStep } };

/** Pomalý prechod cez polohy dokola; krok = poradie popisku. */
const through = (poses: SidePose[], hold = 2, move = 1.1): Key[] => poses.map((pose, i) => ({ pose, hold, move, step: i, next: (i + 1) % poses.length }));

const SEAT: Prop[] = [{ t: 'box', x: -22, y: 35, w: 46, h: 7 }, { t: 'box', x: -2, y: 4, w: 5, h: 31, soft: true }, { t: 'box', x: -18, y: 0, w: 37, h: 4, soft: true }];
const BACKREST: Prop = { t: 'line', a: [-21, 44], b: [-27, 92], w: 6, soft: true };
const SIT = { hip: [0, 53] as P, leg: { at: [42, 8] as P } };
const lap = { at: [30, 66] as P };

const sitting: View = { scene: { main: [], props: [...SEAT, BACKREST], keys: through([
  { ...SIT, torso: 91, arm: lap },
  { ...SIT, hip: [4, 53], torso: 104, curve: 3, head: 12, leg: { at: [56, 8] }, arm: { at: [22, 64] } },
  { ...SIT, torso: 70, curve: 7, head: 18, leg: { at: [34, 8] }, arm: { at: [42, 62] } }
]) } };
const stand: SidePose = { hip: [0, 93.6], torso: 90, leg: { at: [0, 8], foot: 0 }, leg2: { at: [0, 8], foot: 0 }, arm: { u: -92, l: -84 } };
const standing: View = { scene: { main: [], keys: through([
  stand,
  { ...stand, hip: [5, 92], torso: 92, leg: { at: [16, 8], foot: 0 }, leg2: { at: [-8, 8], foot: 0 } },
  { ...stand, hip: [-3, 93], torso: 86, curve: 4, head: 8, leg: { at: [-9, 8], foot: 0 }, leg2: { at: [12, 8], foot: 0 } }
]) } };

const DESK: Prop[] = [...SEAT, BACKREST, { t: 'box', x: 30, y: 67, w: 72, h: 4 }, { t: 'box', x: 94, y: 0, w: 5, h: 67, soft: true }];
const breathe = (pose: SidePose, more: Partial<SidePose>): Key[] => [{ pose, hold: 0.2, move: 1.6, step: 0, next: 0 }, { pose: { ...pose, ...more }, hold: 0.2, move: 1.6, step: 0, next: 0 }];
const desk: View = { tone: 'ok', scene: { main: [],
  props: [...DESK, { t: 'line', a: [76, 73], b: [76, 92], w: 4, soft: true }, { t: 'box', x: 70, y: 71, w: 16, h: 3 }, { t: 'box', x: 72, y: 90, w: 5, h: 38 }, { t: 'line', a: [36, 72.5], b: [52, 72.5], w: 3 }],
  keys: breathe({ ...SIT, torso: 93, arm: { at: [38, 77] } }, { curve: 1, arm: { at: [41, 77] } }) } };
const laptop: View = { tone: 'bad', scene: { main: [],
  props: [...DESK, { t: 'line', a: [44, 72.5], b: [64, 72.5], w: 3 }, { t: 'line', a: [65, 73], b: [72, 92], w: 3 }],
  keys: breathe({ ...SIT, torso: 72, curve: 8, head: 34, arm: { at: [50, 77] } }, { curve: 9, arm: { at: [52, 77] } }) } };

const lift = (low: SidePose, mid: SidePose, top: SidePose): Key[] => [
  { pose: low, hold: 0.8, move: 1, effort: true, step: 0, next: 1 },
  { pose: mid, hold: 0, move: 0.8, effort: true, step: 1, next: 1 },
  { pose: top, hold: 1.3, move: 1, step: 2, next: 1 },
  { pose: mid, hold: 0, move: 1, step: 1, next: 0 }
];
const BOX: Prop[] = [{ t: 'load', w: 34, h: 42 }];
const F: P = [0, 8];
const near: View = { tone: 'ok', scene: { main: [], props: BOX, keys: lift(
  { ankle: F, shin: 58, thigh: 168, torso: 38, head: -14, arm: { at: [38, 31] } },
  { ankle: F, shin: 74, thigh: 128, torso: 54, head: -10, arm: { at: [30, 74] } },
  { ankle: F, shin: 89, thigh: 92, torso: 92, arm: { at: [25, 98] } }) } };
const far: View = { tone: 'bad', scene: { main: [], props: BOX, keys: lift(
  { ankle: F, shin: 84, thigh: 128, torso: -16, head: -10, arm: { at: [58, 31] } },
  { ankle: F, shin: 86, thigh: 112, torso: 24, head: -10, arm: { at: [57, 76] } },
  { ankle: F, shin: 90, thigh: 92, torso: 96, arm: { at: [44, 113] } }) } };

/** Čo figurína ukazuje pri ktorom manuáli. */
export const VIEWS: Record<string, View[]> = {
  beh: [run, { scene: gait(overstride()), tone: 'bad' }],
  'zacat-behat': [{ ...run, tempo: undefined, tone: undefined }, { ...walk, tempo: undefined }],
  chodza: [walk],
  'drzanie-tela': [sitting, standing],
  pocitac: [desk, laptop],
  zdvihanie: [near, far],
  rozcvicka: [{ ...walk, tempo: undefined }, clip('shoulder-roll'), clip('squat'), clip('lunge-walk')],
  dychanie: [clip('press'), clip('squat-bar'), clip('push-up')],
  fitko: [clip('squat-bar'), clip('row-cable'), clip('bench')]
};
