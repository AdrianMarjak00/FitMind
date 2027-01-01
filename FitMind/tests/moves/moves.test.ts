import { describe, expect, it } from 'vitest';
import { MUSCLE_EXERCISES, buildWorkoutPlan } from '../../src/app/ai/planner';
import { EMPTY_ENTRIES } from '../../src/app/ai/context';
import { LIMITS } from '../../src/app/ai/limits';
import { CLIPS, Clip, clipById } from '../../src/app/moves/clips';
import { clipsFor } from '../../src/app/moves/find';
import { Body, Key, P, dist, lengthOf, momentAt, soleOf, solve, timeOfStep } from '../../src/app/moves/rig';
import { VIDEOS } from '../../src/app/moves/videos';
import { WORDS } from '../../src/app/moves/words';

const frames = (keys: Key[], n = 80): Body[] => Array.from({ length: n }, (_, i) => solve(momentAt(keys, lengthOf(keys) * i / n).pose));
const clip = (id: string): Clip => clipById(id)!;
const angle = (a: P, b: P, c: P) => { const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]]; return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / Math.hypot(...u) / Math.hypot(...v)))) * 180 / Math.PI; };
const low = (id: string): Body => solve(clip(id).keys[1].pose), start = (id: string): Body => solve(clip(id).keys[0].pose);

describe('figurína', () => {
  for (const c of CLIPS) for (const [kind, keys] of [['správne', c.keys], ['chyba', c.bad]] as const) if (keys) it(`${c.id} (${kind}): ruky a nohy dočiahnu, nič nie je pod zemou a pohyb neskáče`, () => {
    const all = frames(keys);
    for (const b of all) {
      expect(b.miss).toBeLessThan(1);
      if (c.above) continue;
      for (const l of [b.leg, b.leg2]) { expect(l.ankle[1]).toBeGreaterThan(2.5); expect(l.knee[1]).toBeGreaterThan(3); if (b.view === 'side') expect(Math.min(soleOf(l).toe[1], soleOf(l).heel[1])).toBeGreaterThan(-4); }
      for (const a of [b.arm, b.arm2]) { expect(a.hand[1]).toBeGreaterThan(1.5); expect(a.elbow[1]).toBeGreaterThan(1.5); }
      expect(b.head[1]).toBeGreaterThan(9);
    }
    // koniec slučky nadväzuje na začiatok (pri chôdzi o dva kroky ďalej)
    const a = all[0], z = solve(momentAt(keys, lengthOf(keys) - 1e-4).pose);
    expect(dist([z.head[0] - (c.walk || 0), z.head[1]], a.head)).toBeLessThan(0.5);
    for (let i = 1; i < all.length; i++) for (const k of ['hip', 'head'] as const) expect(dist(all[i][k], all[i - 1][k])).toBeLessThan(14);
    const tips = (b: Body) => [b.leg.knee, b.leg.ankle, b.leg2.ankle, b.arm.elbow, b.arm.hand, b.arm2.hand];
    const fine = frames(keys, 400).map(tips);
    for (let i = 1; i < fine.length; i++) fine[i].forEach((p, j) => expect(dist(p, fine[i - 1][j]), `bod ${j}`).toBeLessThan(7));
    for (const s of [0, 1, 2]) expect(timeOfStep(keys, s)).toBeLessThan(lengthOf(keys));
  });
});

describe('technika', () => {
  it('drep: stehno aspoň vodorovne, päty na zemi, ťažisko nad chodidlom', () => {
    for (const id of ['squat', 'squat-bar']) {
      const b = low(id), sole = soleOf(b.leg);
      expect(b.hip[1] - b.leg.knee[1]).toBeLessThan(6);
      expect(sole.heel[1]).toBeCloseTo(0);
      expect(b.shoulder[0]).toBeGreaterThan(sole.heel[0]); expect(b.shoulder[0]).toBeLessThan(sole.toe[0]);
    }
  });
  it('mŕtvy ťah: činka ostáva pri nohách a chrbát je rovný', () => {
    for (const b of frames(clip('rdl').keys)) { expect(b.arm.hand[0]).toBeGreaterThan(3); expect(b.arm.hand[0]).toBeLessThan(18); expect(dist(b.mid, [(b.hip[0] + b.shoulder[0]) / 2, (b.hip[1] + b.shoulder[1]) / 2])).toBeLessThan(0.01); }
  });
  it('mŕtvy ťah zo zeme: činka ide zvislo nad stredom chodidla, chrbát je rovný a boky nejdú hore skôr než ramená', () => {
    const all = frames(clip('deadlift').keys), xs = all.map(b => b.arm.hand[0]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(10);
    for (const b of all) { const sole = soleOf(b.leg); expect(b.arm.hand[0]).toBeGreaterThan(sole.heel[0]); expect(b.arm.hand[0]).toBeLessThan(sole.toe[0]); expect(b.shoulder[1]).toBeGreaterThan(b.hip[1]); expect(dist(b.mid, [(b.hip[0] + b.shoulder[0]) / 2, (b.hip[1] + b.shoulder[1]) / 2])).toBeLessThan(0.01); }
  });
  it('bicepsová a tricepsová izolácia: nadlaktie sa nehýbe', () => {
    for (const id of ['preacher', 'curl-cable', 'skull-crusher', 'triceps-overhead']) { const at = frames(clip(id).keys).map(b => b.arm.elbow); for (const e of at) expect(dist(e, at[0]), id).toBeLessThan(6); }
  });
  it('klik a plank: telo je priamka', () => {
    for (const id of ['push-up', 'plank', 'push-up-wall', 'row-body']) for (const b of frames(clip(id).keys)) expect(angle(b.leg.ankle, b.hip, b.shoulder)).toBeGreaterThan(178);
    expect(low('push-up').shoulder[1]).toBeLessThan(26);
  });
  it('mostík a hip thrust: hore je telo rovné od ramien po kolená, pri hip thruste predkolenie zvislé', () => {
    for (const id of ['bridge', 'bridge-single', 'hip-thrust']) { const b = low(id); expect(angle(b.shoulder, b.hip, b.leg.knee)).toBeGreaterThan(165); expect(Math.abs(b.leg.knee[0] - b.leg.ankle[0])).toBeLessThan(8); }
  });
  it('výpad: predné koleno asi v pravom uhle, zadné tesne nad zemou', () => {
    const b = solve(clip('lunge').keys[2].pose);
    expect(Math.abs(angle(b.hip, b.leg.knee, b.leg.ankle) - 90)).toBeLessThan(12);
    expect(b.leg2.knee[1]).toBeLessThan(18);
  });
  it('zhyb: brada nad hrazdou, dole takmer vystreté ruky', () => {
    for (const id of ['pull-up', 'chin-up']) { const b = low(id), s = start(id); expect(b.head[1] - 10).toBeGreaterThan(205); expect(angle(s.arm.shoulder, s.arm.elbow, s.arm.hand)).toBeGreaterThan(150); }
  });
  it('kliky na lavičke nejdú hlbšie než po pravý uhol v lakti', () => { const a = low('dips').arm; expect(angle(a.shoulder, a.elbow, a.hand)).toBeGreaterThan(65); expect(a.shoulder[1]).toBeGreaterThan(a.elbow[1] - 4); });
  it('upažovanie najviac po ramená', () => { for (const b of frames(clip('lateral').keys)) expect(b.arm.hand[1]).toBeLessThan(b.arm.shoulder[1] + 3); });
});

describe('texty a priradenie', () => {
  it('každý cvik má návod v oboch jazykoch a žiadny text nie je navyše', () => {
    expect(Object.keys(WORDS).sort()).toEqual(CLIPS.map(c => c.id).sort());
    expect(new Set(CLIPS.map(c => c.id)).size).toBe(CLIPS.length);
    for (const both of Object.values(WORDS)) for (const t of Object.values(both)) { expect(t.name).toBeTruthy(); for (const s of [...t.steps, ...t.wrong]) expect(s).toMatch(/[.]$/); }
  });

  it('video má platnú adresu, autora a patrí k existujúcemu cviku, každé len raz', () => {
    for (const [id, v] of Object.entries(VIDEOS)) { expect(clipById(id), id).toBeTruthy(); expect(v.id).toMatch(/^[\w-]{11}$/); expect(v.by).toBeTruthy(); }
    expect(new Set(Object.values(VIDEOS).map(v => v.id)).size).toBe(Object.keys(VIDEOS).length);
    expect(CLIPS.filter(c => !VIDEOS[c.id]).map(c => c.id)).toEqual(['dead-bug-legs']);
  });

  // pohyb bez jednej pevnej techniky ukážku nemá, a je to zámer
  const WITHOUT = /chôdza|prechádzka|plávanie|^Rozcvička$|dýchanie/i;
  it('každý silový cvik z plánov, z náhrad pri bolesti aj od trénera má ukážku', () => {
    const names = new Set<string>();
    for (const fitnessGoal of ['lose_weight', 'gain_muscle', 'maintain', 'improve_health']) for (const days of [3, 4, 5]) for (const limits of [[], ...Object.keys(LIMITS).map(l => [l]), ['koleno', 'chrbát'], ['ruka', 'rameno']])
      for (const extra of [{}, { age: 15 }, { pregnant: true }]) {
        const plan = buildWorkoutPlan({ profile: { fitnessGoal, trainingLimits: limits, ...extra }, entries: { ...EMPTY_ENTRIES }, now: new Date() } as any, days);
        for (const d of plan.days) for (const i of d.items) names.add(i.name);
      }
    for (const m of MUSCLE_EXERCISES) for (const i of m.items) names.add(i.split(' – ')[0]);
    expect(names.size).toBeGreaterThan(40);
    const missing = [...names].filter(n => !clipsFor(n).length && !WITHOUT.test(n));
    expect(missing).toEqual([]);
    expect([...names].filter(n => WITHOUT.test(n) && clipsFor(n).length)).toEqual([]);
  });
  it('zložené názvy ukážu všetky verzie v správnom poradí, bez náradia zvlášť', () => {
    const ids = (n: string) => clipsFor(n).map(c => c.id);
    expect(ids('Bench press / kliky')).toEqual(['push-up', 'bench']);
    expect(ids('Príťahy v predklone / s gumou')).toEqual(['row-body', 'row-bar', 'row-band']);
    expect(ids('Leg press / výpady')).toEqual(['leg-press', 'lunge']);
    expect(ids('Drep bez váhy')).toEqual(['squat']);
    expect(ids('Zakopávanie')).toEqual(['leg-curl']);
    expect(ids('Dead bug bez rúk')).toEqual(['dead-bug-legs']);
    expect(ids('Kliky o stenu')).toEqual(['push-up-wall']);
    expect(ids('Beh')).toEqual([]);
  });
});
