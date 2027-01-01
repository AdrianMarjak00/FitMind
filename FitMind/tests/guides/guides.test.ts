import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runStep, running, stepPose, walkStep } from '../../src/app/guides/gait';
import { VIEWS, View } from '../../src/app/guides/scenes';
import { SOURCES } from '../../src/app/guides/sources';
import { GUIDES, RUN_PLAN, guideById, guideFor, nextWeight } from '../../src/app/guides/text';
import { CLIPS } from '../../src/app/moves/clips';
import { boundsOf } from '../../src/app/moves/draw';
import { lengthOf, momentAt, soleOf, solve } from '../../src/app/moves/rig';

const scenes = (v: View) => v.tempo ? [v.tempo.min, v.tempo.start, v.tempo.max].map(v.tempo.make) : [v.scene];

describe('text manuálov', () => {
  it('každá rada má obe jazykové verzie a zdroje existujú a používajú sa', () => {
    const used = new Set<string>();
    for (const g of GUIDES) {
      expect(g.views.length, g.id).toBe(VIEWS[g.id].length);
      const all = [g.title, g.lead, g.stop, ...g.views.flatMap(v => [v.name, ...v.note]), ...g.points.flatMap(p => [p.head, p.text]), ...g.claims.flatMap(c => [c.claim, c.why])];
      for (const t of all) { expect(t.sk.trim().length, g.id).toBeGreaterThan(2); expect(t.en.trim().length, t.sk).toBeGreaterThan(2); expect(t.en, t.sk).not.toMatch(/[áäčďéíĺľňóôŕšťúýž]/i); }
      // tvrdenie v kvíze bez zdroja by bolo len ďalšie tvrdenie
      for (const c of g.claims) expect(c.src.length, c.claim.sk).toBeGreaterThan(0);
      for (const id of [...g.points, ...g.claims].flatMap(x => x.src).concat(g.stopSrc)) { expect(SOURCES[id], id).toBeTruthy(); used.add(id); }
      // rada bez zdroja je výnimka
      expect(g.points.filter(p => !p.src.length).length, g.id).toBeLessThan(2);
    }
    expect([...used].sort()).toEqual(Object.keys(SOURCES).sort());
    for (const s of Object.values(SOURCES)) expect(s.url).toMatch(/^https:\/\//);
  });
  it('každý manuál sa dá nájsť podľa adresy a je v mape stránok', () => {
    const map = readFileSync('public/sitemap.xml', 'utf8');
    for (const g of GUIDES) { expect(guideById(g.en)).toBe(g); expect(map).toContain(`/manualy/${g.id}<`); expect(map).toContain(`/en/guides/${g.en}<`); }
    expect(guideById('nic')).toBeUndefined();
  });
  it('rozcvička a chôdza v pláne vedú na manuál, výpady v chôdzi nie', () => {
    expect(guideFor('Rozcvička')?.id).toBe('rozcvicka');
    expect(guideFor('Rýchla chôdza, beh alebo bicykel')?.id).toBe('chodza');
    expect(guideFor('Výpady v chôdzi')).toBeUndefined();
  });
});

describe('čísla', () => {
  it('plán behu sedí s dĺžkami, ktoré uvádza NHS', () => {
    expect(RUN_PLAN.map(w => w.map(r => r.reduce((s, x) => s + Math.abs(x), 10)))).toEqual([[28.5], [29], [25], [31.5], [31, 31, 30], [34, 33, 35], [35], [38], [40]]);
  });
  it('váha sa pridáva až po opakovaní navyše a o 2 až 10 %', () => {
    expect(nextWeight(40, 12, 12)).toBe('same');
    expect(nextWeight(40, 12, 13)).toEqual({ from: 41, to: 44 });
    expect(nextWeight(100, 8, 10)).toEqual({ from: 102, to: 110 });
    for (let kg = 0.5; kg < 60; kg += 0.5) { const n = nextWeight(kg, 8, 9); if (typeof n === 'object') { expect(n.from, `${kg}`).toBeGreaterThanOrEqual(kg * 1.02 - 1e-9); expect(n.to, `${kg}`).toBeLessThanOrEqual(kg * 1.1 + 1e-9); } else expect(kg).toBeLessThan(5); }
  });
});

describe('figurína', () => {
  it('končatiny dočiahnu na svoj cieľ a nič nie je pod zemou', () => {
    for (const [id, views] of Object.entries(VIEWS)) for (const v of views) for (const s of scenes(v)) {
      if ((CLIPS as unknown[]).includes(s)) continue;   // ukážky cvikov stráži tests/moves
      const total = lengthOf(s.keys);
      for (let i = 0; i < 80; i++) {
        const b = solve(momentAt(s.keys, total * i / 80).pose);
        expect(b.miss, `${id} ${i}`).toBeLessThan(1);
        for (const l of [b.leg, b.leg2]) { const { toe, heel } = soleOf(l); expect(Math.min(toe[1], heel[1]), `${id} ${i}`).toBeGreaterThan(-1.5); }
      }
      expect(boundsOf(s).every(Number.isFinite)).toBe(true);
    }
  });
  it('noha v opore stojí na mieste a pri behu sú obe nohy na chvíľu vo vzduchu', () => {
    const g = running(165), ankle = (u: number) => solve(stepPose(g, u)).leg;
    expect(Math.abs(ankle(0.1).ankle[0] - ankle(0.18).ankle[0])).toBeLessThan(0.5);
    const low = (u: number) => { const b = solve(stepPose(g, u)); return Math.min(...[b.leg, b.leg2].flatMap(l => [soleOf(l).toe[1], soleOf(l).heel[1]])); };
    expect(low(0.43)).toBeGreaterThan(3);
    expect(low(0.2)).toBeLessThan(0.5);
  });
  it('viac krokov pri rovnakej rýchlosti = kratší krok a dopad bližšie k telu', () => {
    expect(runStep(180)).toBeLessThan(runStep(160));
    expect(running(180).reach).toBeLessThan(running(160).reach);
    expect(runStep(150) * 150).toBeCloseTo(runStep(180) * 180);
    expect(walkStep(120)).toBeGreaterThan(walkStep(90));
  });
});
