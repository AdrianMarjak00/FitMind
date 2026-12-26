// Prehrá skúšobné rozhovory proti trénerovi a porovná denník s očakávaním.
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'vitest';
// ENGINE=<priečinok s src/app/ai> meria inú verziu (napr. pôvodnú)
const ROOT = (process.env['ENGINE'] || process.cwd()).replace(/\\/g, '/');
const { loadCatalog } = await import(/* @vite-ignore */ ROOT + '/src/app/ai/food-catalog.ts');
const { respond } = await import(/* @vite-ignore */ ROOT + '/src/app/ai/engine.ts');
import { norm } from '../src/app/ai/text';

const DIR = 'C:/Users/adria/AppData/Local/Temp/claude/s/867675547730/scratchpad/bench/';
loadCatalog(JSON.parse(readFileSync('public/data/foods.json', 'utf8')));
import { existsSync } from 'node:fs';
if (!process.env['ENGINE'] && !process.env['NOMODEL'] && existsSync('public/data/intents.json')) { const m = await import(/* @vite-ignore */ ROOT + '/src/app/ai/intent-model.ts'); m.loadIntents(JSON.parse(readFileSync('public/data/intents.json', 'utf8'))); }
const world = JSON.parse(readFileSync(DIR + 'world.json', 'utf8'));
const now = new Date(world.now);

let seq = 0;
function seed() {
  const at = (back: number, hm: string) => { const [h, m] = hm.split(':').map(Number); const d = new Date(now); d.setDate(d.getDate() - back); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const out: any = {};
  for (const type of ['food', 'exercise', 'weight', 'mood', 'sleep', 'stress']) out[type] = (world.diary[type] || []).map((e: any) => { const { daysAgo, time, ...rest } = e; return { ...rest, id: `${type}${seq++}`, timestamp: at(daysAgo, time) }; });
  return out;
}
const plain = (s: string) => norm(String(s)).replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2');
const hasAny = (text: string, list: string[]) => list.some(x => { try { return new RegExp(x, 'i').test(text) || new RegExp(x, 'i').test(plain(text)); } catch { return plain(text).includes(plain(x)); } });

function play(c: any) {
  const entries = seed(); let stack: any[][] = []; let pending: any; let custom: any[] = []; let extra: any = {};
  const log: string[] = [], problems: string[] = [], removed: string[] = [];
  for (const [n, turn] of c.turns.entries()) {
    const last = stack[stack.length - 1];
    let r: any;
    try { r = respond(turn.say, { profile: world.profile, entries, now: new Date(now), customFoods: custom, pending, canUndo: stack.length > 0, lastBatch: last?.map(e => ({ type: e.type, data: e.data })), ...extra }); }
    catch (e: any) { problems.push(`${n + 1}: PÁD ${e.message}`); break; }
    pending = r.pending; extra = r.memory ? { memory: r.memory } : {};
    const batch: any[] = [];
    for (const a of r.actions) {
      if (a.kind === 'save') { const e = { type: a.type, data: a.data }; batch.push(e); entries[a.type].push({ ...a.data, timestamp: a.data.date || now.toISOString(), _new: e, id: `n${seq++}` }); }
      else if (a.kind === 'undo') { const l = stack.pop() || []; for (const t of Object.keys(entries)) entries[t] = entries[t].filter((x: any) => !l.includes(x._new)); }
      else if (a.kind === 'remove') { entries[a.type] = entries[a.type].filter((x: any) => x.id !== a.id); removed.push(a.id); }
      else if (a.kind === 'learn') custom = [...custom.filter(f => f.name.toLowerCase() !== a.food.name.toLowerCase()), a.food];
    }
    if (batch.length) stack.push(batch);
    log.push(`   > ${turn.say}\n   < [${r.intent}] ${r.text.replace(/\n+/g, ' / ').slice(0, 420)}`);
    if (turn.diary) {
      const have: any[] = []; for (const t of Object.keys(entries)) for (const e of entries[t]) if (e._new) have.push({ ...e, type: t });
      const left = [...have];
      for (const w of turn.diary) {
        const fits = (e: any) => e.type === w.type && (!w.name || hasAny(`${e.name || ''} ${e.type === 'exercise' ? (e._new.data.type || '') : ''}`, w.name)) && (w.min === undefined || val(e) >= w.min) && (w.max === undefined || val(e) <= w.max) && (w.daysAgo === undefined || ago(e) === w.daysAgo) && (!w.meal || e.mealType === w.meal);
        const i = left.findIndex(fits);
        if (i >= 0) left.splice(i, 1);
        else { const near = left.find(e => e.type === w.type && (!w.name || hasAny(`${e.name || ''} ${e._new.data.type || ''}`, w.name))); problems.push(`${n + 1}: chýba ${w.type} ${(w.name || []).join('|')} ${w.min ?? ''}–${w.max ?? ''}${w.daysAgo !== undefined ? ' pred ' + w.daysAgo + ' d' : ''}${w.meal ? ' ' + w.meal : ''}` + (near ? ` (je ${val(near)}, pred ${ago(near)} d, ${near.mealType || ''})` : '')); }
      }
      if (left.length > 0) problems.push(`${n + 1}: navyše ` + left.map(e => `${e.type} ${e.name || e._new.data.type || ''} ${val(e)}`).join('; '));
    }
    if (turn.reply && !turn.reply.every((group: string[]) => hasAny(r.text, group))) problems.push(`${n + 1}: v odpovedi chýba ` + turn.reply.filter((g: string[]) => !hasAny(r.text, g)).map((g: string[]) => g.join('|')).join(' + '));
    if (turn.never && turn.never.some((x: string) => hasAny(r.text, [x]))) problems.push(`${n + 1}: odpoveď obsahuje zakázané ` + turn.never.filter((x: string) => hasAny(r.text, [x])).join(', '));
  }
  return { problems, log };
}
const val = (e: any) => e.type === 'food' ? e.calories : e.type === 'exercise' ? e.duration : e.type === 'weight' ? e.weight : e.type === 'sleep' ? e.hours : e.type === 'mood' ? e.score : e.level;
const ago = (e: any) => { const d = new Date(e.timestamp); d.setHours(0, 0, 0, 0); const t = new Date(now); t.setHours(0, 0, 0, 0); return Math.round((+t - +d) / 864e5); };

test('bench', () => {
  const file = process.env['BENCH'] || 'dev', tag = (process.env['ENGINE'] ? '.base' : '') + (process.env['IDS'] ? '.ids' : ''), show = process.env['SHOW'] !== '0';
  const cases = JSON.parse(readFileSync(DIR + file + '.json', 'utf8'));
  const by: any = {}; const out: string[] = [];
  for (const c of cases) {
    const { problems, log } = play(c);
    const b = by[c.area] ||= { ok: 0, all: 0 }; b.all++; if (!problems.length) b.ok++;
    else if (process.env['IDS']) out.push(c.id + ' ' + (log.some((l: string) => l.includes('[fallback]')) ? 'nerozumel' : problems.some((x: string) => x.includes('navyše')) ? 'zapisal-zle' : problems.some((x: string) => x.includes('chýba') && !x.includes('v odpovedi')) ? 'nezapisal' : 'ina-odpoved'));
    else if (show) out.push(`✗ ${c.id} [${c.area}] ${c.why || ''}\n${log.join('\n')}\n   ! ${problems.join('\n   ! ')}`);
  }
  const total = Object.values(by).reduce((s: any, b: any) => ({ ok: s.ok + b.ok, all: s.all + b.all }), { ok: 0, all: 0 }) as any;
  const head = Object.entries(by).map(([k, b]: any) => `${k} ${b.ok}/${b.all}`).join(', ') + ` | SPOLU ${total.ok}/${total.all} = ${Math.round(total.ok / total.all * 100)} %`;
  writeFileSync(DIR + file + tag + '.out.txt', head + '\n\n' + out.join('\n\n'));
  console.log('\n#' + head);
});
