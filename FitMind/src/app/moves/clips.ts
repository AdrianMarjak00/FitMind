import { Muscle, Prop, Scene } from './draw';
import { FrontPose, Key, Limb, P, Pose, SidePose } from './rig';

/** S čím sa cvik robí: vlastná váha, fitko alebo guma. */
export type Gear = 'body' | 'gym' | 'band';
export type Area = 'legs' | 'glutes' | 'back' | 'chest' | 'shoulders' | 'arms' | 'core' | 'mobility';
export interface Clip extends Scene {
  id: string; gear: Gear; area: Area;
  /** rovnaký pohyb s najčastejšou chybou (prvá v zozname chýb v texte) */
  bad?: Key[];
}

/** Opakovanie tam a späť. `first` = ťažká je už prvá polovica (zdvih), inak druhá (vytlačenie hore). */
function rep(a: Pose, b: Pose, o: { first?: boolean; out?: number; back?: number; hold?: number } = {}): Key[] {
  const out = o.out ?? (o.first ? 1.1 : 1.8), back = o.back ?? (o.first ? 1.8 : 1.1);
  return [
    { pose: a, hold: 0.7, move: out, effort: o.first, step: 0, next: 1 },
    { pose: b, hold: o.hold ?? 0.5, move: back, effort: !o.first, step: 1, next: 2 }
  ];
}
/** Striedavo na jednu a druhú stranu cez rovnaký stred. */
function sides(mid: Pose, one: Pose, two: Pose, out = 1.1, back = 1.1): Key[] {
  return [
    { pose: mid, hold: 0.4, move: out, effort: true, step: 0, next: 1 }, { pose: one, hold: 0.5, move: back, step: 1, next: 2 },
    { pose: mid, hold: 0.4, move: out, effort: true, step: 0, next: 1 }, { pose: two, hold: 0.5, move: back, step: 1, next: 2 }
  ];
}
/** Výdrž: telo stojí, len dýcha. */
function still(a: Pose, b: Pose): Key[] {
  return [0, 1, 2].flatMap((step): Key[] => [{ pose: a, hold: 0, move: 1.3, step, next: step }, { pose: b, hold: 0, move: 1.3, step, next: step }]);
}

const FEET: P = [0, 8];
const UP: SidePose = { ankle: FEET, shin: 90, thigh: 90, torso: 90, arm: { u: -92, l: -84 } };
const on = (pose: SidePose, over: Partial<SidePose>): SidePose => ({ ...pose, ...over });

// drep
const squatUp = on(UP, { shin: 88, thigh: 93, arm: { u: -60, l: -40 } });
const squatLow: SidePose = { ankle: FEET, shin: 62, thigh: 174, torso: 54, head: -18, arm: { u: 4, l: 8 } };
const squatBad: SidePose = { ankle: [6, 15], shin: 48, thigh: 168, torso: 34, curve: 9, head: -30, foot: -28, arm: { u: -12, l: -6 } };
const ON_BACK: Limb = { grip: [-3, -7], k: 0.8, flip: true };
const barUp = on(squatUp, { arm: ON_BACK }), barLow = on(squatLow, { torso: 50, shin: 60, arm: ON_BACK });
// predklon v bokoch
const hingeUp: SidePose = { ankle: FEET, shin: 89, thigh: 92, torso: 89, arm: { u: -85, l: -85 } };
const hingeLow: SidePose = { ankle: FEET, shin: 86, thigh: 120, torso: 20, head: -12, arm: { u: -108, l: -108 } };
const rowHang = on(hingeLow, { thigh: 114, torso: 28, arm: { at: [26.6, 55] } });
const rowTop = on(rowHang, { arm: { at: [9, 88] } });
// kliky: telo je jedna priamka od členka po rameno
const plankAt = (deg: number, arm: Limb): SidePose => ({ ankle: [0, 19], shin: deg, thigh: deg, torso: deg, head: -6, foot: -88, arm });
const PALM: P = [128, 3];
// ľah na chrbte, hlava vľavo
const LIE: SidePose = { hip: [0, 11], torso: 180, leg: { at: [36, 8] }, arm: { at: [5, 4], k: 0.96, flip: true } };
// stoj pri lavičke
const BENCH = (x: number, w: number, y = 42): Prop[] => [{ t: 'box', x, y: y - 7, w, h: 7 }, { t: 'box', x: x + 7, y: 0, w: 5, h: y - 7, soft: true }, { t: 'box', x: x + w - 12, y: 0, w: 5, h: y - 7, soft: true }];
// štyri body
const KNEEL: Limb = { u: -90, l: 180, foot: 184 };
const FOUR: SidePose = { hip: [0, 51], torso: 9, head: -4, leg: KNEEL, leg2: KNEEL, arm: { u: -90, l: -90, k: 0.95 }, arm2: { u: -90, l: -90, k: 0.95 } };
const lunge = (hip: P, near: P, far: P, farFoot: number, nearFoot = 0, torso = 88): SidePose =>
  ({ hip, torso, leg: { at: near, foot: nearFoot }, leg2: { at: far, foot: farFoot }, arm: { u: -94, l: -80 } });
const DEAD: SidePose = { hip: [0, 11], torso: 180, leg: { u: 88, l: 2, foot: 88 }, leg2: { u: 88, l: 2, foot: 88 }, arm: { u: 90, l: 90 }, arm2: { u: 90, l: 90 } };
const OUTLEG: Limb = { u: 14, l: 10, foot: 92 };
const BIKE: Limb = { grip: [20, 1], k: 0.75 };
const crunch = (leg: Limb, leg2: Limb): SidePose => ({ hip: [0, 11], torso: 152, curve: 5, head: 16, leg, leg2, arm: BIKE });
const IN: Limb = { u: 118, l: -6, foot: 84 }, OUT: Limb = { u: 20, l: 14, foot: 100 };
const CLIMB = { hip: [82, 46] as P, torso: 17, head: -6, arm: { at: PALM } };
const BACK_TOE: Limb = { at: [0, 19], foot: -88 }, KNEE_IN: Limb = { at: [56, 21], foot: -70 };
const curlArm = (l: number, u = -90): Limb => ({ u, l });
const FLOOR_BAND: SidePose = { hip: [0, 11], torso: 92, leg: { at: [82, 9], foot: 84 }, arm: { at: [54, 44] } };
const HANG: SidePose = { hip: [-1, 103], torso: 90, leg: { u: -86, l: -112, foot: -50 }, arm: { at: [0, 211] } };
const HIGH_BAR: Prop[] = [{ t: 'box', x: 58, y: 0, w: 7, h: 216, soft: true }, { t: 'line', a: [0, 213], b: [60, 213], w: 4, soft: true }, { t: 'dot', at: [0, 213], r: 3.4 }];
const PULLDOWN: SidePose = { hip: [0, 52], torso: 92, leg: { at: [40, 8] }, arm: { at: [8, 158], k: 1 } };
const SIDE_LOW: FrontPose = { c: [84, 22], axis: 38, legs: 187, spread: 1, arm: { u: 70, l: 150, lk: 0.5 }, arm2: { u: 32, l: -50, uk: 0.95, lk: 0.8 } };
const SIDE_TOP: FrontPose = { c: [82, 38], axis: 17, legs: 197, spread: 1, arm: { u: 90, l: 165, lk: 0.5 }, arm2: { u: 32, l: -50, uk: 0.95, lk: 0.8 } };
const STAND: Omit<FrontPose, 'arm'> = { c: [0, 94], axis: 90, legs: 270, spread: 4 };

// mŕtvy ťah zo zeme, činka nad stredom chodidla
const DEAD_LOW: SidePose = { ankle: FEET, shin: 66, thigh: 161, torso: 26, head: -6, arm: { u: -100, l: -99 } };
const DEAD_MID: SidePose = { ankle: FEET, shin: 84, thigh: 134, torso: 28, head: -6, arm: { u: -96, l: -95 } };
const DEAD_TOP: SidePose = { ...hingeUp, arm: { u: -86, l: -85 } };
const GOBLET: Limb = { grip: [-10, 19], k: 0.9 }, HANGING: Limb = { u: -91, l: -89 }, ON_PAD: Limb = { u: -84, l: 184, foot: 186 };
// sed na stroji s operadlom
const SEAT: SidePose = { hip: [0, 52], torso: 96, arm: { at: [8, 46] } };
const SEAT_BACK: Prop[] = [{ t: 'box', x: -16, y: 34, w: 50, h: 7 }, { t: 'box', x: 4, y: 0, w: 7, h: 34, soft: true }, { t: 'line', a: [-16, 48], b: [-22, 104], w: 8 }];
const SIT: FrontPose = { c: [0, 52], axis: 90, legs: 270, sit: 6, arm: { u: 16, l: 6, uk: 0.95, lk: 0.95 } };
const SIT_BACK: Prop[] = [{ t: 'box', x: -16, y: 44, w: 32, h: 74, soft: true }, { t: 'box', x: -22, y: 34, w: 44, h: 8 }, { t: 'box', x: -4, y: 0, w: 8, h: 34, soft: true }];
const ONE_ARM: SidePose = { hip: [0, 92], torso: 12, head: -4, leg: { at: [-14, 8] }, leg2: { u: -93, l: 182, foot: 184 }, arm: HANGING, arm2: { at: [50, 51], k: 0.89 } };
const PREACH: SidePose = { hip: [0, 50], torso: 82, leg: { at: [32, 8] }, arm: HANGING };

const clip = (id: string, gear: Gear, area: Area, main: Muscle[], also: Muscle[], keys: Key[], props: Prop[] = [], more: Partial<Clip> = {}): Clip =>
  ({ id, gear, area, main, also, keys, props, ...more });

export const CLIPS: Clip[] = [
  // === NOHY ===
  clip('squat', 'body', 'legs', ['quads', 'glutes'], ['hams', 'lowback'], rep(squatUp, squatLow), [], { bad: rep(squatUp, squatBad) }),
  clip('squat-bar', 'gym', 'legs', ['quads', 'glutes'], ['hams', 'lowback'], rep(barUp, barLow), [{ t: 'bar', on: 'neck', r: 21 }],
    { bad: rep(barUp, on(barLow, { torso: 30, curve: 9, head: -30 })) }),
  clip('squat-box', 'body', 'legs', ['quads', 'glutes'], ['hams'],
    rep(squatUp, { ankle: FEET, shin: 74, thigh: 174, torso: 62, head: -14, arm: { u: 4, l: 8 } }, { hold: 0.4 }),
    [{ t: 'box', x: -52, y: 36, w: 42, h: 6 }, { t: 'box', x: -50, y: 0, w: 4, h: 36, soft: true }, { t: 'box', x: -16, y: 0, w: 4, h: 36, soft: true }, { t: 'box', x: -54, y: 42, w: 4, h: 44, soft: true }]),
  clip('lunge', 'body', 'legs', ['quads', 'glutes'], ['hams', 'calves'], [
    { pose: lunge([0, 93], [0, 8], [0, 8], 0), hold: 0.6, move: 0.7, step: 0, next: 1 },
    { pose: lunge([26, 89], [56, 20], [0, 10], -14, 8), hold: 0, move: 0.9, step: 1, next: 1 },
    { pose: lunge([47, 53], [90, 8], [4, 20], -58), hold: 0.5, move: 0.7, effort: true, step: 1, next: 2 },
    { pose: lunge([24, 88], [52, 20], [0, 10], -14, 8), hold: 0, move: 0.6, effort: true, step: 2, next: 2 }
  ]),
  clip('lunge-walk', 'body', 'legs', ['quads', 'glutes'], ['hams', 'calves'], walk(), [], { walk: 180 }),
  clip('bulgarian', 'gym', 'legs', ['quads', 'glutes'], ['hams'],
    rep({ hip: [-6, 92], torso: 84, leg: { at: [0, 8] }, leg2: { at: [-62, 47], foot: 186 }, arm: { u: -91, l: -89 } },
      { hip: [-24, 54], torso: 76, leg: { at: [0, 8] }, leg2: { at: [-62, 47], foot: 200 }, arm: { u: -91, l: -89 } }),
    [...BENCH(-96, 46), { t: 'dumbbell' }]),
  clip('leg-press', 'gym', 'legs', ['quads', 'glutes'], ['hams'],
    rep({ hip: [0, 30], torso: 135, head: 8, leg: { at: [59, 89], foot: 135 }, arm: { at: [6, 24] } }, { hip: [0, 30], torso: 135, head: 8, leg: { at: [42, 72], foot: 135 }, arm: { at: [6, 24] } }),
    [{ t: 'line', a: [-62, 74], b: [-15, 23], w: 8 }, { t: 'line', a: [-14, 17], b: [14, 17], w: 8 }, { t: 'line', a: [0, 14], b: [0, 3], w: 6, soft: true }, { t: 'line', a: [30, 36], b: [106, 112], w: 4, soft: true }, { t: 'line', a: [104, 110], b: [104, 3], w: 5, soft: true }, { t: 'sled' }]),
  clip('leg-curl', 'gym', 'legs', ['hams'], ['calves', 'glutes'],
    rep({ hip: [0, 53], torso: 0, head: -10, leg: { u: 180, l: 180, foot: -90 }, arm: { at: [72, 43] } }, { hip: [0, 53], torso: 0, head: -10, leg: { u: 180, l: 75, foot: 165 }, arm: { at: [72, 43] } }, { first: true }),
    [...BENCH(-36, 112), { t: 'roller' }]),
  clip('calf-raise', 'body', 'legs', ['calves'], [], rep(UP, on(UP, { ankle: [9, 18], foot: -40 }), { first: true, hold: 0.8 })),
  clip('calf-support', 'body', 'legs', ['calves'], [], rep(on(UP, { arm: { at: [32, 101] } }), on(UP, { ankle: [9, 18], foot: -40, arm: { at: [32, 101] } }), { first: true, hold: 0.8 }),
    [{ t: 'box', x: 28, y: 93, w: 40, h: 5 }, { t: 'box', x: 31, y: 0, w: 4, h: 93, soft: true }, { t: 'box', x: 60, y: 0, w: 4, h: 93, soft: true }]),
  clip('leg-lift', 'body', 'legs', ['quads'], ['abs'],
    rep(on(LIE, { leg: { u: 1, l: 1, foot: 88 }, leg2: { at: [38, 6] } }), on(LIE, { leg: { u: 42, l: 42, foot: 130 }, leg2: { at: [38, 6] } }), { first: true })),

  // === ZADOK A ZADNÁ STRANA ===
  clip('hinge', 'body', 'glutes', ['hams', 'glutes'], ['lowback'],
    rep(on(hingeUp, { arm: { grip: [-10, 14], k: 0.8 } }), on(hingeLow, { arm: { grip: [-10, 14], k: 0.8 } })), [],
    { bad: rep(on(hingeUp, { arm: { grip: [-10, 14], k: 0.8 } }), on(hingeLow, { thigh: 104, torso: 16, curve: 13, head: 24, arm: { grip: [-10, 14], k: 0.8 } })) }),
  clip('rdl', 'gym', 'glutes', ['hams', 'glutes'], ['lowback', 'upback'], rep(hingeUp, hingeLow), [{ t: 'bar', on: 'hand', r: 21 }],
    { bad: rep(hingeUp, on(hingeLow, { thigh: 106, torso: 12, curve: 13, head: 24, arm: { u: -84, l: -84 } })) }),
  clip('bridge', 'body', 'glutes', ['glutes'], ['hams'],
    rep(on(LIE, { hip: [50, 11], leg: { at: [86, 8] }, arm: { at: [54, 4], k: 0.96, flip: true } }), { hip: [43, 37], torso: 211, head: 30, leg: { at: [86, 8] }, arm: { at: [54, 4], k: 0.96, flip: true } }, { first: true, hold: 0.9 })),
  clip('bridge-single', 'body', 'glutes', ['glutes'], ['hams', 'abs'],
    rep({ hip: [50, 11], torso: 180, leg: { at: [86, 8] }, leg2: { u: 38, l: 34, foot: 120 }, arm: { at: [54, 4], k: 0.96, flip: true } }, { hip: [43, 37], torso: 211, head: 30, leg: { at: [86, 8] }, leg2: { u: 31, l: 31, foot: 118 }, arm: { at: [54, 4], k: 0.96, flip: true } }, { first: true, hold: 0.9 })),
  clip('hip-thrust', 'gym', 'glutes', ['glutes'], ['hams', 'quads'],
    rep({ hip: [40, 24], torso: 145, head: 20, leg: { at: [92, 8] }, arm: { at: [47, 38] } }, { hip: [50, 52], torso: 180, head: 32, leg: { at: [92, 8] }, arm: { at: [50, 66] } }, { first: true, hold: 0.9 }),
    [...BENCH(-32, 40), { t: 'bar', on: 'hip', r: 20 }]),
  clip('kickback', 'gym', 'glutes', ['glutes'], ['hams'],
    rep({ hip: [0, 93], torso: 72, leg: { at: [14, 16], foot: 4 }, leg2: { at: [0, 8] }, arm: { at: [52, 112] } }, { hip: [0, 93], torso: 66, leg: { at: [-52, 26], foot: -46 }, leg2: { at: [0, 8] }, arm: { at: [52, 112] } }, { first: true, hold: 0.7 }),
    [{ t: 'box', x: 56, y: 0, w: 8, h: 150, soft: true }, { t: 'line', a: [52, 104], b: [52, 120], w: 4 }, { t: 'cable', from: [56, 12], to: 'ankle' }]),

  // === CHRBÁT ===
  clip('pull-up', 'body', 'back', ['lats', 'biceps'], ['upback'], rep(HANG, { hip: [-5, 149], torso: 99, head: -4, leg: { u: -84, l: -114, foot: -50 }, arm: { at: [0, 211], k: 0.8 } }, { first: true }), HIGH_BAR),
  clip('chin-up', 'body', 'arms', ['biceps', 'lats'], ['upback'], rep(HANG, { hip: [-6, 149], torso: 99, head: -4, leg: { u: -84, l: -114, foot: -50 }, arm: { at: [0, 211] } }, { first: true }), HIGH_BAR),
  clip('pulldown', 'gym', 'back', ['lats', 'biceps'], ['upback'], rep(PULLDOWN, { hip: [0, 52], torso: 104, head: 4, leg: { at: [40, 8] }, arm: { at: [7, 102], k: 0.8 } }, { first: true }),
    [{ t: 'box', x: -18, y: 34, w: 40, h: 7 }, { t: 'box', x: -2, y: 0, w: 6, h: 34, soft: true }, { t: 'line', a: [26, 70], b: [34, 70], w: 11 }, { t: 'line', a: [34, 70], b: [60, 70], w: 4, soft: true }, { t: 'box', x: 60, y: 0, w: 7, h: 216, soft: true }, { t: 'line', a: [10, 214], b: [62, 214], w: 5, soft: true }, { t: 'cable', from: [10, 212], to: 'hand' }, { t: 'bar', on: 'hand', r: 3.4 }]),
  clip('row-bar', 'gym', 'back', ['lats', 'upback'], ['biceps', 'lowback'], rep(rowHang, rowTop, { first: true }), [{ t: 'bar', on: 'hand', r: 20 }],
    { bad: rep(on(rowHang, { curve: 13, head: 22 }), on(rowTop, { curve: 13, head: 22 }), { first: true }) }),
  clip('row-body', 'body', 'back', ['lats', 'upback'], ['biceps', 'abs'],
    rep({ ankle: [0, 9], shin: 160, thigh: 160, torso: 160, foot: 68, arm: { at: [-104, 104] } }, { ankle: [0, 9], shin: 141, thigh: 141, torso: 141, foot: 50, arm: { at: [-104, 104], k: 0.75 } }, { first: true }),
    [{ t: 'box', x: -107, y: 0, w: 6, h: 105, soft: true }, { t: 'dot', at: [-104, 105], r: 3.4 }]),
  clip('row-cable', 'gym', 'back', ['lats', 'upback'], ['biceps'],
    rep({ hip: [0, 42], torso: 84, leg: { at: [74, 30], foot: 74 }, arm: { at: [60, 76] } }, { hip: [0, 42], torso: 94, leg: { at: [74, 30], foot: 74 }, arm: { at: [13, 64] } }, { first: true }),
    [{ t: 'box', x: -20, y: 24, w: 52, h: 7 }, { t: 'box', x: 2, y: 0, w: 8, h: 24, soft: true }, { t: 'line', a: [88, 14], b: [80, 50], w: 6 }, { t: 'box', x: 118, y: 0, w: 8, h: 110, soft: true }, { t: 'cable', from: [118, 70], to: 'hand' }]),
  clip('row-band', 'band', 'back', ['lats', 'upback'], ['biceps'], rep(FLOOR_BAND, on(FLOOR_BAND, { arm: { at: [12, 36] } }), { first: true }), [{ t: 'cable', from: [92, 18], to: 'hand', band: true }]),
  clip('face-pull', 'gym', 'back', ['upback', 'shoulders'], ['biceps'],
    rep(on(UP, { torso: 92, arm: { at: [54, 158], flip: true } }), on(UP, { torso: 94, arm: { at: [13, 166], k: 0.7, flip: true } }), { first: true, hold: 0.8 }),
    [{ t: 'box', x: 112, y: 0, w: 8, h: 190, soft: true }, { t: 'cable', from: [112, 164], to: 'hand' }]),
  clip('superman', 'body', 'back', ['lowback', 'glutes'], ['upback'],
    rep({ hip: [0, 11], torso: 0, head: -4, leg: { u: 180, l: 180, foot: 184 }, arm: { u: -4, l: -2 } }, { hip: [0, 11], torso: 13, head: 2, leg: { u: 168, l: 170, foot: 174 }, arm: { u: 16, l: 18 } }, { first: true, hold: 1 })),

  // === PRSIA ===
  clip('push-up', 'body', 'chest', ['chest', 'triceps'], ['shoulders', 'abs'], rep(plankAt(17, { at: PALM }), plankAt(2, { at: PALM })), [],
    { bad: rep({ ...plankAt(17, { at: PALM }), shin: 9, thigh: 6, torso: 34, curve: -8 }, { ...plankAt(2, { at: PALM }), shin: 0, thigh: -3, torso: 15, curve: -8 }) }),
  clip('push-up-wall', 'body', 'chest', ['chest', 'triceps'], ['shoulders'],
    rep({ ankle: FEET, shin: 79, thigh: 79, torso: 79, foot: 0, arm: { at: [82, 132] } }, { ankle: FEET, shin: 66, thigh: 66, torso: 66, foot: -8, arm: { at: [82, 132] } }), [{ t: 'box', x: 86, y: 0, w: 9, h: 190, soft: true }]),
  clip('bench', 'gym', 'chest', ['chest', 'triceps'], ['shoulders'],
    rep({ hip: [0, 53], torso: 180, leg: { at: [44, 8] }, arm: { at: [-46, 111] } }, { hip: [0, 53], torso: 180, leg: { at: [44, 8] }, arm: { at: [-34, 69], k: 0.85 } }),
    [...BENCH(-82, 92), { t: 'bar', on: 'hand', r: 20 }]),
  clip('incline', 'gym', 'chest', ['chest', 'shoulders'], ['triceps'],
    rep({ hip: [0, 50], torso: 146, leg: { at: [42, 8] }, arm: { at: [-38, 135] } }, { hip: [0, 50], torso: 146, leg: { at: [42, 8] }, arm: { at: [-25, 93], k: 0.85 } }),
    [{ t: 'line', a: [-72, 84], b: [-10, 42], w: 8 }, { t: 'line', a: [-8, 36], b: [16, 36], w: 8 }, { t: 'line', a: [-40, 58], b: [-40, 3], w: 5, soft: true }, { t: 'line', a: [6, 32], b: [6, 3], w: 5, soft: true }, { t: 'dumbbell' }]),
  clip('fly', 'gym', 'chest', ['chest'], ['shoulders'],
    rep({ c: [0, 0], axis: 90, legs: 270, spread: 12, arm: { u: 80, l: 70, uk: 0.12, lk: 0.1 } }, { c: [0, 0], axis: 90, legs: 270, spread: 12, arm: { u: 86, l: 92, uk: 0.97, lk: 0.9 } }),
    [{ t: 'box', x: -13, y: -18, w: 26, h: 108, soft: true }, { t: 'dumbbell', tilt: 90 }], { above: true }),

  // === RAMENÁ ===
  clip('press', 'gym', 'shoulders', ['shoulders', 'triceps'], ['abs'], rep(on(UP, { arm: { at: [9, 150], k: 0.85 } }), on(UP, { arm: { at: [3, 202] } }), { first: true }), [{ t: 'dumbbell' }],
    { bad: rep(on(UP, { arm: { at: [9, 150], k: 0.85 } }), on(UP, { thigh: 84, torso: 106, curve: -9, arm: { at: [-3, 200] } }), { first: true }) }),
  clip('pike', 'body', 'shoulders', ['shoulders', 'triceps'], ['chest'],
    rep({ ankle: [0, 16], shin: 60, thigh: 60, torso: -45, head: 6, foot: -36, arm: { at: [102, 3] } }, { ankle: [0, 16], shin: 50, thigh: 50, torso: -62, head: 2, foot: -42, arm: { at: [102, 3] } })),
  clip('lateral', 'gym', 'shoulders', ['shoulders'], [], rep({ ...STAND, arm: { u: 6, l: 9 } }, { ...STAND, arm: { u: 86, l: 82 } }, { first: true }), [{ t: 'dumbbell' }]),
  clip('front-raise', 'gym', 'shoulders', ['shoulders'], ['chest'], rep(on(UP, { arm: { u: -84, l: -80 } }), on(UP, { torso: 91, arm: { u: -2, l: 2 } }), { first: true }), [{ t: 'dumbbell' }]),
  clip('rotation', 'band', 'shoulders', ['shoulders'], ['upback'],
    rep({ ...STAND, arm: { u: 5, l: 90, lk: -0.72 }, arm2: { u: 34, l: -38, lk: 0.9 } }, { ...STAND, arm: { u: 5, l: 90, lk: 0.9 }, arm2: { u: 34, l: -38, lk: 0.9 } }, { first: true }),
    [{ t: 'box', x: -84, y: 0, w: 7, h: 175, soft: true }, { t: 'cable', from: [-77, 114], to: 'hand', band: true }]),

  // === RUKY ===
  clip('curl', 'gym', 'arms', ['biceps'], [], rep(on(UP, { arm: curlArm(-86) }), on(UP, { arm: curlArm(56, -86) }), { first: true }), [{ t: 'dumbbell' }],
    { bad: rep(on(UP, { torso: 84, arm: curlArm(-86) }), on(UP, { thigh: 84, torso: 110, curve: -5, arm: curlArm(56, -62) }), { first: true, out: 0.6 }) }),
  clip('hammer', 'gym', 'arms', ['biceps'], [], rep(on(UP, { arm: curlArm(-86) }), on(UP, { arm: curlArm(52, -86) }), { first: true }), [{ t: 'dumbbell', tilt: 20 }]),
  clip('pushdown', 'gym', 'arms', ['triceps'], [], rep(on(UP, { torso: 80, arm: curlArm(44, -96) }), on(UP, { torso: 80, arm: curlArm(-86, -94) }), { first: true }),
    [{ t: 'box', x: 58, y: 0, w: 8, h: 216, soft: true }, { t: 'line', a: [36, 212], b: [60, 212], w: 5, soft: true }, { t: 'cable', from: [36, 208], to: 'hand' }, { t: 'bar', on: 'hand', r: 3.4 }]),
  clip('dips', 'body', 'arms', ['triceps'], ['shoulders', 'chest'],
    rep({ hip: [2, 55], torso: 96, leg: { at: [60, 8] }, arm: { at: [-12, 47] } }, { hip: [4, 30], torso: 95, leg: { at: [60, 8] }, arm: { at: [-12, 47] } }), BENCH(-54, 46, 44)),

  // === BRUCHO A STRED TELA ===
  clip('plank', 'body', 'core', ['abs'], ['shoulders', 'glutes'], still(plankAt(6, { u: -90, l: 0 }), { ...plankAt(6, { u: -90, l: 0 }), curve: 0.8 }), [],
    { bad: still({ ...plankAt(6, { u: -90, l: 0 }), shin: 0, thigh: -5, torso: 21, curve: -8 }, { ...plankAt(6, { u: -90, l: 0 }), shin: 0, thigh: -6, torso: 22, curve: -9 }) }),
  clip('side-plank', 'body', 'core', ['obliques'], ['shoulders', 'abs'], rep(SIDE_LOW, SIDE_TOP, { first: true, hold: 2.6 })),
  clip('leg-raise', 'body', 'core', ['abs'], ['quads'],
    rep(on(LIE, { leg: { u: 8, l: 7, foot: 94 } }), on(LIE, { leg: { u: 86, l: 84, foot: 172 } }), { first: true }), [],
    { bad: rep(on(LIE, { curve: -8, leg: { u: 5, l: 3, foot: 92 } }), on(LIE, { curve: -6, leg: { u: 80, l: 78, foot: 166 } }), { first: true, out: 0.7, back: 0.8 }) }),
  clip('dead-bug', 'body', 'core', ['abs'], ['quads'], sides(DEAD, on(DEAD, { arm: { u: 168, l: 172 }, leg2: OUTLEG }), on(DEAD, { arm2: { u: 168, l: 172 }, leg: OUTLEG }), 1.4, 1.2)),
  clip('dead-bug-legs', 'body', 'core', ['abs'], ['quads'],
    sides(on(DEAD, { arm: { at: [5, 4], k: 0.96, flip: true }, arm2: { at: [5, 4], k: 0.96, flip: true } }), on(DEAD, { arm: { at: [5, 4], k: 0.96, flip: true }, arm2: { at: [5, 4], k: 0.96, flip: true }, leg: OUTLEG }), on(DEAD, { arm: { at: [5, 4], k: 0.96, flip: true }, arm2: { at: [5, 4], k: 0.96, flip: true }, leg2: OUTLEG }), 1.4, 1.2)),
  clip('bicycle', 'body', 'core', ['abs', 'obliques'], ['quads'], [
    { pose: crunch(IN, OUT), hold: 0.5, move: 0.9, effort: true, step: 1, next: 2 }, { pose: crunch(OUT, IN), hold: 0.5, move: 0.9, effort: true, step: 0, next: 1 }]),
  clip('bird-dog', 'body', 'core', ['lowback', 'glutes'], ['abs', 'shoulders'],
    sides(FOUR, on(FOUR, { arm: { u: 9, l: 9 }, leg2: { u: 177, l: 177, foot: 266 } }), on(FOUR, { arm2: { u: 9, l: 9 }, leg: { u: 177, l: 177, foot: 266 } }), 1.3, 1.2)),
  clip('climber', 'body', 'core', ['abs', 'quads'], ['shoulders', 'chest'], [
    { pose: { ...CLIMB, leg: KNEE_IN, leg2: BACK_TOE }, hold: 0.12, move: 0.38, effort: true, step: 1, next: 2 },
    { pose: { ...CLIMB, leg: BACK_TOE, leg2: KNEE_IN }, hold: 0.12, move: 0.38, effort: true, step: 0, next: 1 }]),

  // === MOBILITA ===
  clip('cat-cow', 'body', 'mobility', ['lowback', 'abs'], ['upback'], rep(on(FOUR, { curve: 11, head: 46, arm2: undefined }), on(FOUR, { curve: -7, head: -34, arm2: undefined }), { out: 2.2, back: 2.2 })),
  clip('child', 'body', 'mobility', ['lats', 'lowback'], ['glutes'],
    rep({ ankle: [-5, 7], shin: 0, thigh: 90, torso: 9, head: 0, foot: 184, arm: { at: [104, 4] } }, { ankle: [-5, 7], shin: 0, thigh: 148, torso: -8, curve: 7, head: 4, foot: 184, arm: { at: [104, 4] } }, { out: 2, back: 1.8, hold: 3 })),
  clip('hip-flexor', 'body', 'mobility', ['quads'], ['glutes'],
    rep({ hip: [3, 56], torso: 88, leg: { at: [-55, 4], foot: 184 }, leg2: { at: [42, 8] }, arm: { at: [38, 62] } }, { hip: [17, 50], torso: 94, leg: { at: [-55, 4], foot: 184 }, leg2: { at: [42, 8] }, arm: { at: [42, 60] } }, { out: 1.8, back: 1.6, hold: 3 })),
  clip('hamstring', 'body', 'mobility', ['hams'], ['calves', 'lowback'],
    rep({ hip: [-2, 80], torso: 78, leg: { at: [40, 9], foot: 42 }, leg2: { at: [0, 8] }, arm: { at: [10, 76] } }, { hip: [-12, 74], torso: 40, head: -8, leg: { at: [38, 9], foot: 42 }, leg2: { at: [0, 8] }, arm: { at: [12, 60] } }, { out: 1.8, back: 1.6, hold: 3 })),
  clip('shoulder-roll', 'body', 'mobility', ['upback', 'shoulders'], [], ([[0, 0], [5, 4], [0, 8], [-6, 4]] as P[]).map((sh, i): Key => ({ pose: on(UP, { sh }), hold: 0, move: 0.7, step: [0, 0, 1, 2][i], next: [0, 1, 2, 2][i] }))),
  clip('ankle', 'body', 'mobility', ['calves'], [],
    rep({ hip: [0, 53], torso: 90, leg: { u: -4, l: -28, foot: 76 }, leg2: { at: [40, 8] }, arm: { at: [14, 62] } }, { hip: [0, 53], torso: 90, leg: { u: -4, l: -28, foot: 6 }, leg2: { at: [40, 8] }, arm: { at: [14, 62] } }, { out: 1.2, back: 1.2 }),
    [{ t: 'box', x: -20, y: 36, w: 42, h: 6 }, { t: 'box', x: -18, y: 0, w: 4, h: 36, soft: true }, { t: 'box', x: 16, y: 0, w: 4, h: 36, soft: true }, { t: 'box', x: -22, y: 42, w: 4, h: 44, soft: true }]),
  // === FITKO: ČINKY, KLADKY A STROJE ===
  clip('deadlift', 'gym', 'glutes', ['glutes', 'hams', 'quads'], ['lowback', 'upback'], [
    { pose: DEAD_LOW, hold: 0.7, move: 0.8, effort: true, step: 0, next: 1 }, { pose: DEAD_MID, hold: 0, move: 0.8, effort: true, step: 1, next: 1 },
    { pose: DEAD_TOP, hold: 0.6, move: 0.9, step: 1, next: 2 }, { pose: DEAD_MID, hold: 0, move: 0.9, step: 2, next: 2 }], [{ t: 'bar', on: 'hand', r: 22 }],
    { bad: [{ pose: on(DEAD_LOW, { curve: 12, head: 20 }), hold: 0.7, move: 0.9, effort: true, step: 0, next: 1 }, { pose: on(DEAD_MID, { curve: 13, head: 22 }), hold: 0.2, move: 0.9, effort: true, step: 1, next: 1 },
      { pose: DEAD_TOP, hold: 0.4, move: 1.4, step: 1, next: 2 }] }),
  clip('goblet', 'gym', 'legs', ['quads', 'glutes'], ['abs', 'hams'], rep(on(squatUp, { arm: GOBLET }), on(squatLow, { torso: 60, arm: GOBLET })), [{ t: 'dumbbell', tilt: 90, one: true }]),
  clip('step-up', 'gym', 'legs', ['quads', 'glutes'], ['hams', 'calves'], [
    { pose: { hip: [6, 92], torso: 82, leg: { at: [36, 44] }, leg2: { at: [0, 8] }, arm: HANGING }, hold: 0.6, move: 0.8, effort: true, step: 0, next: 1 },
    { pose: { hip: [27, 119], torso: 82, leg: { at: [36, 44] }, leg2: { at: [-2, 44], foot: -34 }, arm: HANGING }, hold: 0, move: 0.5, effort: true, step: 1, next: 1 },
    { pose: { hip: [36, 129], torso: 90, leg: { at: [36, 44] }, leg2: { at: [36, 44] }, arm: HANGING }, hold: 0.5, move: 0.7, step: 1, next: 2 },
    { pose: { hip: [25, 117], torso: 82, leg: { at: [36, 44] }, leg2: { at: [-2, 44], foot: -34 }, arm: HANGING }, hold: 0, move: 0.9, step: 2, next: 2 }],
    [{ t: 'box', x: 22, y: 0, w: 52, h: 36 }, { t: 'dumbbell' }]),
  clip('leg-extension', 'gym', 'legs', ['quads'], [], rep(on(SEAT, { leg: { u: -2, l: -92, foot: -2 } }), on(SEAT, { leg: { u: -2, l: -8, foot: 82 } }), { first: true, hold: 0.7 }), [...SEAT_BACK, { t: 'roller', front: true }]),
  clip('calf-seated', 'gym', 'legs', ['calves'], [],
    rep({ hip: [0, 50], torso: 90, leg: { at: [36.5, 15], foot: 15 }, arm: { at: [34, 74] } }, { hip: [0, 50], torso: 90, leg: { at: [45.8, 29], foot: -35 }, arm: { at: [33, 84] } }, { first: true, hold: 0.9 }),
    [{ t: 'box', x: -18, y: 32, w: 34, h: 7 }, { t: 'box', x: -4, y: 0, w: 6, h: 32, soft: true }, { t: 'box', x: 49, y: 0, w: 15, h: 12 }, { t: 'box', x: 69, y: 0, w: 6, h: 54, soft: true }, { t: 'knee' }]),
  clip('abductor', 'gym', 'glutes', ['glutes'], [], rep({ ...SIT, sit: 2 }, { ...SIT, sit: 23 }, { first: true }), [...SIT_BACK, { t: 'knees', side: 1 }]),
  clip('adductor', 'gym', 'legs', ['adductors'], [], rep({ ...SIT, sit: 23 }, { ...SIT, sit: 3 }, { first: true }), [...SIT_BACK, { t: 'knees', side: -1 }]),
  clip('back-extension', 'gym', 'glutes', ['lowback', 'glutes'], ['hams'],
    rep({ ankle: [0, 24], shin: 45, thigh: 45, torso: 45, foot: -45, arm: { grip: [-12, 14], k: 0.8 } }, { ankle: [0, 24], shin: 45, thigh: 45, torso: -42, foot: -45, arm: { grip: [-12, 14], k: 0.8 } }),
    [{ t: 'line', a: [46, 50], b: [62, 66], w: 9 }, { t: 'line', a: [56, 56], b: [56, 3], w: 6, soft: true }, { t: 'line', a: [56, 20], b: [6, 6], w: 5, soft: true }, { t: 'line', a: [-10, 6], b: [20, 6], w: 5 }, { t: 'roller' }]),
  clip('row-db', 'gym', 'back', ['lats', 'upback'], ['biceps'],
    rep(on(ONE_ARM, { arm: { u: -90, l: -90 } }), on(ONE_ARM, { arm: { u: -208, l: -98 } }), { first: true }), [...BENCH(-44, 118, 48), { t: 'dumbbell', one: true }]),
  clip('row-machine', 'gym', 'back', ['lats', 'upback'], ['biceps'],
    rep({ hip: [0, 50], torso: 88, leg: { at: [34, 8] }, arm: { at: [58, 88] } }, { hip: [0, 50], torso: 90, leg: { at: [34, 8] }, arm: { at: [20, 80] } }, { first: true }),
    [{ t: 'box', x: -18, y: 32, w: 34, h: 7 }, { t: 'box', x: -4, y: 0, w: 6, h: 32, soft: true }, { t: 'box', x: 16, y: 62, w: 7, h: 30 }, { t: 'line', a: [22, 74], b: [84, 74], w: 4, soft: true }, { t: 'box', x: 82, y: 0, w: 8, h: 164, soft: true }, { t: 'line', a: [39, 162], b: [84, 162], w: 5, soft: true }, { t: 'lever', from: [39, 162] }, { t: 'bar', on: 'hand', r: 3.4 }]),
  clip('pull-up-assist', 'gym', 'back', ['lats', 'biceps'], ['upback'],
    rep(on(HANG, { leg: ON_PAD }), { hip: [-5, 149], torso: 99, head: -4, leg: ON_PAD, arm: { at: [0, 211], k: 0.8 } }, { first: true }), [...HIGH_BAR, { t: 'knee', under: true }]),
  clip('pulldown-straight', 'gym', 'back', ['lats'], ['abs'],
    rep(on(UP, { torso: 68, thigh: 99, shin: 86, arm: { u: 34, l: 26 } }), on(UP, { torso: 72, thigh: 98, shin: 86, arm: { u: -92, l: -84 } }), { first: true }),
    [{ t: 'box', x: 96, y: 0, w: 8, h: 216, soft: true }, { t: 'line', a: [78, 212], b: [98, 212], w: 5, soft: true }, { t: 'cable', from: [78, 208], to: 'hand' }, { t: 'bar', on: 'hand', r: 3.4 }]),
  clip('shrug', 'gym', 'back', ['upback'], [], rep(on(UP, { arm: HANGING, sh: [0, 0] }), on(UP, { arm: HANGING, sh: [0, 11] }), { first: true, hold: 0.9 }), [{ t: 'dumbbell' }]),
  clip('bench-db', 'gym', 'chest', ['chest', 'triceps'], ['shoulders'],
    rep({ hip: [0, 53], torso: 180, leg: { at: [44, 8] }, arm: { at: [-47, 111] } }, { hip: [0, 53], torso: 180, leg: { at: [44, 8] }, arm: { at: [-37, 72], k: 0.85 } }), [...BENCH(-82, 92), { t: 'dumbbell' }]),
  clip('chest-press', 'gym', 'chest', ['chest', 'triceps'], ['shoulders'],
    rep(on(SEAT, { leg: { at: [40, 8] }, arm: { at: [16, 96], k: 0.85 } }), on(SEAT, { leg: { at: [40, 8] }, arm: { at: [50, 98] } }), { first: true }), [...SEAT_BACK, { t: 'line', a: [-22, 100], b: [-22, 168], w: 5, soft: true }, { t: 'line', a: [-22, 168], b: [33, 168], w: 5, soft: true }, { t: 'lever', from: [33, 168] }, { t: 'bar', on: 'hand', r: 3.4 }]),
  clip('pec-deck', 'gym', 'chest', ['chest'], ['shoulders'],
    rep({ ...SIT, sit: 8, arm: { u: 88, l: 94, uk: 0.98, lk: 0.85 } }, { ...SIT, sit: 8, arm: { u: 88, l: 90, uk: 0.3, lk: -0.55 } }, { first: true }), [...SIT_BACK, { t: 'bar', on: 'hand', r: 4, both: true }]),
  clip('crossover', 'gym', 'chest', ['chest'], ['shoulders'],
    rep({ ...STAND, arm: { u: 104, l: 112, uk: 1, lk: 1 } }, { ...STAND, arm: { u: 22, l: -24, uk: 0.85, lk: 0.9 } }, { first: true, out: 1.3, back: 2 }),
    [{ t: 'box', x: -104, y: 0, w: 7, h: 210, soft: true }, { t: 'box', x: 97, y: 0, w: 7, h: 210, soft: true }, { t: 'cable', from: [97, 200], to: 'hand', both: true }]),
  clip('dips-bars', 'body', 'chest', ['chest', 'triceps'], ['shoulders'],
    rep({ hip: [-8, 119], torso: 78, leg: { u: -84, l: -124, foot: -60 }, arm: { at: [4, 110] } }, { hip: [-18, 97], torso: 62, leg: { u: -80, l: -126, foot: -60 }, arm: { at: [4, 110] } }),
    [{ t: 'line', a: [-34, 106], b: [34, 106], w: 5 }, { t: 'box', x: -32, y: 0, w: 5, h: 104, soft: true }, { t: 'box', x: 28, y: 0, w: 5, h: 104, soft: true }]),
  clip('shoulder-machine', 'gym', 'shoulders', ['shoulders', 'triceps'], [],
    rep(on(SEAT, { leg: { at: [40, 8] }, arm: { at: [8, 112], k: 0.85 } }), on(SEAT, { leg: { at: [40, 8] }, arm: { at: [-1, 160] } }), { first: true }), [...SEAT_BACK, { t: 'box', x: -58, y: 0, w: 8, h: 140, soft: true }, { t: 'lever', from: [-54, 137] }, { t: 'bar', on: 'hand', r: 3.4 }]),
  clip('reverse-fly', 'gym', 'shoulders', ['shoulders', 'upback'], [],
    rep({ ...SIT, sit: 8, arm: { u: 80, l: 88, uk: 0.2, lk: 0.2 } }, { ...SIT, sit: 8, arm: { u: 87, l: 90, uk: 0.98, lk: 0.9 } }, { first: true }), [...SIT_BACK, { t: 'bar', on: 'hand', r: 4, both: true }]),
  clip('preacher', 'gym', 'arms', ['biceps'], [],
    rep(on(PREACH, { arm: { u: -44, l: -38 } }), on(PREACH, { arm: { u: -44, l: 84 } }), { first: true }),
    [{ t: 'box', x: -18, y: 32, w: 34, h: 7 }, { t: 'box', x: -4, y: 0, w: 6, h: 32, soft: true }, { t: 'line', a: [17, 79], b: [38, 59], w: 8 }, { t: 'line', a: [30, 62], b: [30, 3], w: 6, soft: true }, { t: 'bar', on: 'hand', r: 11 }]),
  clip('curl-cable', 'gym', 'arms', ['biceps'], [], rep(on(UP, { arm: curlArm(-58) }), on(UP, { arm: curlArm(58, -86) }), { first: true }),
    [{ t: 'box', x: 66, y: 0, w: 8, h: 150, soft: true }, { t: 'cable', from: [64, 12], to: 'hand' }, { t: 'bar', on: 'hand', r: 3.4 }]),
  clip('triceps-overhead', 'gym', 'arms', ['triceps'], [], rep(on(UP, { arm: { u: 86, l: 212 } }), on(UP, { arm: { u: 88, l: 92 } }), { first: true }), [{ t: 'dumbbell', tilt: 90, one: true }]),
  clip('skull-crusher', 'gym', 'arms', ['triceps'], [],
    rep({ hip: [0, 53], torso: 180, leg: { at: [44, 8] }, arm: { u: 94, l: 92 } }, { hip: [0, 53], torso: 180, leg: { at: [44, 8] }, arm: { u: 96, l: 184 } }), [...BENCH(-82, 92), { t: 'bar', on: 'hand', r: 10 }]),
  clip('crunch-cable', 'gym', 'core', ['abs'], ['obliques'],
    rep({ hip: [0, 51], torso: 72, head: 8, leg: KNEEL, arm: { grip: [20, 12], k: 0.8 } }, { hip: [0, 51], torso: 22, curve: 11, head: 34, leg: KNEEL, arm: { grip: [20, 12], k: 0.8 } }, { first: true }),
    [{ t: 'box', x: 92, y: 0, w: 8, h: 196, soft: true }, { t: 'line', a: [62, 192], b: [94, 192], w: 5, soft: true }, { t: 'cable', from: [62, 188], to: 'hand' }]),
  clip('knee-raise', 'body', 'core', ['abs'], ['quads'],
    rep(on(HANG, { leg: { u: -88, l: -96, foot: -40 } }), { hip: [5, 104], torso: 96, curve: 5, leg: { u: 12, l: -84, foot: -10 }, arm: { at: [0, 211] } }, { first: true }), HIGH_BAR)
];

/** Chôdza vo výpadoch: dva kroky, každý jednou nohou, telo putuje dopredu. */
function walk(): Key[] {
  const S = 90, arms: Limb = { u: -94, l: -80 };
  // `a` je noha vpredu po prvom kroku, `b` po druhom
  const pose = (hip: P, a: Limb, b: Limb): SidePose => ({ hip, torso: 88, leg: a, leg2: b, arm: arms });
  const flat = (x: number): Limb => ({ at: [x, 8], foot: 0 }), toe = (x: number): Limb => ({ at: [x + 4, 20], foot: -58 }), air = (x: number): Limb => ({ at: [x, 24], foot: -10 });
  return [
    { pose: pose([0, 93], flat(0), flat(0)), hold: 0.3, move: 1.2, step: 0, next: 1 },
    { pose: pose([47, 53], flat(S), toe(0)), hold: 0.3, move: 0.6, effort: true, step: 1, next: 2 },
    { pose: pose([76, 86], flat(S), air(60)), hold: 0, move: 0.5, effort: true, step: 2, next: 2 },
    { pose: pose([S, 93], flat(S), flat(S)), hold: 0.3, move: 1.2, step: 0, next: 1 },
    { pose: pose([S + 47, 53], toe(S), flat(2 * S)), hold: 0.3, move: 0.6, effort: true, step: 1, next: 2 },
    { pose: pose([S + 76, 86], air(S + 60), flat(2 * S)), hold: 0, move: 0.5, effort: true, step: 2, next: 2 },
    // posledná póza = prvá o dva kroky ďalej, slučka preto neskočí
    { pose: pose([2 * S, 93], flat(2 * S), flat(2 * S)), hold: 0.02, move: 0, step: 0, next: 0 }
  ];
}

/** Poradie v prehľade: podľa časti tela, v nej tak, ako sú vyššie. */
const AREAS: Area[] = ['legs', 'glutes', 'back', 'chest', 'shoulders', 'arms', 'core', 'mobility'];
CLIPS.sort((a, b) => AREAS.indexOf(a.area) - AREAS.indexOf(b.area));

export const clipById = (id: string): Clip | undefined => CLIPS.find(c => c.id === id);
