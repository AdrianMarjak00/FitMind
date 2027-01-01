import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { isStaleChunk, reloadIfStale } from '../src/app/services/stale';

const env = (over = {}) => { const box = new Map<string, string>(), went: string[] = []; return { went, now: 1e12, online: true, store: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) }, go: (u: string) => void went.push(u), ...over }; };

it('po novej verzii sa stará otvorená appka sama načíta nanovo, ale netočí sa dookola', () => {
  for (const m of ['Importing a module script failed.', "'text/html' is not a valid JavaScript MIME type.", 'Failed to fetch dynamically imported module: https://x/chunk-A.js', 'error loading dynamically imported module'])
    expect(isStaleChunk(new TypeError(m)), m).toBe(true);
  expect(isStaleChunk(new Error('permission-denied'))).toBe(false);
  const e = env(), bad = new TypeError('Importing a module script failed.');
  expect(reloadIfStale(bad, '/zbierka', e)).toBe(true);
  expect(reloadIfStale(bad, '/zbierka', e)).toBe(false);
  expect(reloadIfStale(bad, '/training', { ...e, now: e.now + 61_000 })).toBe(true);
  expect(e.went).toEqual(['/zbierka', '/training']);
  expect(reloadIfStale(bad, '/zbierka', env({ online: false }))).toBe(false);
});

it('stránka appky sa nikdy neberie zo starej pamäte prehliadača a chýbajúci súbor sa netvári ako stránka', () => {
  const { hosting } = JSON.parse(readFileSync('firebase.json', 'utf8'));
  const fresh = hosting.headers.find((h: any) => h.source.includes('dashboard') && h.headers.some((x: any) => x.value === 'no-cache')).source.slice(3, -1).split('|');
  const paths = [...readFileSync('src/app/app.routes.ts', 'utf8').matchAll(/path: '([^'*]+)'/g)].map(m => m[1]).filter(p => p !== 'en/pot'); // tá je statická
  expect(paths.length).toBeGreaterThan(12);
  // adresa s lomkou má vlastné pravidlo, do zoznamu @(a|b) sa lomka dať nedá
  const own = (p: string) => hosting.headers.some((h: any) => h.source === `/${p.replace(':id', '*')}` && h.headers.some((x: any) => x.value === 'no-cache'));
  for (const p of paths) expect(fresh.includes(p) || own(p), p).toBe(true);
  expect(hosting.rewrites[0].source).toBe('!/**/*.@(js|css)');
});

it('na mobile sa prihlásený dostane všade tam, kam na počítači', () => {
  const html = readFileSync('src/app/Shared/header/header.html', 'utf8'), nav = readFileSync('src/app/Shared/bottom-nav/bottom-nav.ts', 'utf8');
  const desk = html.slice(html.indexOf('desktop-nav'), html.indexOf('</nav>')), menu = html.slice(html.indexOf('mobile-links'));
  for (const [, to] of desk.matchAll(/routerLink="([^"]+)"/g)) expect(nav.includes(`"${to}"`) || menu.includes(`"${to}"`), to).toBe(true);
  expect(html).not.toMatch(/mobile-menu-btn"[^>]*hide-with-bottom-nav/);
});
