// Obrazovka „jeden hrniec, viac tanierov“. Bez frameworku, aby ju mala rovnakú verejná stránka
// (landing/hrniec, landing/en/pot – otvorí sa rýchlo aj bez účtu) aj appka (components/pot).
import { cookedGrams, dayDate, dayNumber, fatMissing, firstShare, hands, partsFor, plate, Pot, ShareUnit, STEP, suggestParts, totals } from './core';
import { burst } from '../fx/burst';
import { initSound, onSound, play, setSound, soundOn } from '../fx/sound';
import { PlateDrawing, PotDrawing } from './draw';
import { INGREDIENTS, OIL } from './foods';
import { cleanTitle, decodePot, encodePot } from './link';
import { Lang, parsePot, PotItem, readAs } from './parse';
import { qrMatrix } from './qr';
import { quiz } from './quiz';
import { forget, loadRecent, remember } from './recent';
import { PotText, TEXT } from './text';

export interface PotEntry { name: string; amount: string; /** Človek si vypol čísla: ani potvrdenie zápisu ich neukáže. */ quiet: boolean; grams: number; kcal: number; protein: number; carbs: number; fats: number; /** suroviny po slovensky, pre zbierku jedál */ inside: string[]; }

export interface PotOptions {
  lang: Lang;
  /** Začiatok odkazu vrátane #, napr. https://fit-mind.sk/hrniec/# */
  linkBase: string;
  /** Uloží tanier do denníka; false = ešte neuložené (ide sa prihlásiť). Bez neho sa tlačidlo neukáže. */
  onSave?: (entry: PotEntry, hash: string) => Promise<boolean | 'waiting'>;
  /** Má sa tento tanier uložiť hneď? Áno len po ťuknutí na Uložiť na inej obrazovke, nikdy nie zo samotného odkazu. */
  autoSave?: (hash: string) => boolean;
  /** Koľko kcal ostáva do dnešného cieľa, null = nevieme. */
  remaining?: () => Promise<number | null>;
  /** V natívnej appke sa súbor stiahnuť nedá. */
  canDownload?: boolean;
}

type Kid = Node | string | null | false | undefined;
type Props = Record<string, unknown>;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k in el && !k.startsWith('aria') && k !== 'list') (el as unknown as Props)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...kids.filter((x): x is Node | string => !!x));
  return el;
}

const icon = (d: string) => {
  const span = h('span', { class: 'pt-ico', 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
  return span;
};
const MINUS = 'M6 12h12', PLUS = 'M12 6v12M6 12h12', CROSS = 'M7 7l10 10M17 7 7 17';

interface Draft {
  text: string; title: string | null;
  /** Ručne zmenené gramy: platia, kým sa nezmení to, čo je pri surovine vo vete. */
  grams: Record<number, { from: number; to: number }>;
  /** Čo používateľ povedal o neznámych slovách: číslo suroviny alebo -1 = vynechať. */
  known: Record<string, number>;
  fat: number | null;
  unit: ShareUnit | null; parts: number | null;
  quiet: boolean;
  /** Deň varenia (dayNumber). Zapíše sa, keď kuchár začne písať, nie keď o štyri dni tlačí štítok. */
  cooked: number | null;
}
const emptyDraft = (): Draft => ({ text: '', title: null, grams: {}, known: {}, fat: null, unit: null, parts: null, quiet: false, cooked: null });
/** Každý jazyk má vlastný rozpísaný hrniec, slovenskú vetu by anglická stránka neprečítala. */
const draftKey = (lang: Lang) => lang === 'sk' ? 'fm-pot-draft' : `fm-pot-draft-${lang}`;

function loadDraft(lang: Lang): Draft {
  try { return { ...emptyDraft(), ...JSON.parse(localStorage.getItem(draftKey(lang)) ?? '{}') }; } catch { return emptyDraft(); }
}

/** Prepísal kuchár celý text (iné jedlo), alebo len niečo doplnil či opravil? */
function replaced(before: string, after: string): boolean {
  const a = before.trim(), b = after.trim();
  if (a.length < 12) return false;
  if (!b) return true;
  let start = 0, end = 0;
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++;
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return start + end < a.length * 0.25;
}

// voľba „bez čísel“ platí pre človeka, nie pre jeden hrniec: ide s ním z verejnej stránky do appky
const QUIET_KEY = 'fm-pot-quiet';
const loadQuiet = (): boolean | null => { try { const v = sessionStorage.getItem(QUIET_KEY); return v === null ? null : v === '1'; } catch { return null; } };
const saveQuiet = (v: boolean) => { try { sessionStorage.setItem(QUIET_KEY, v ? '1' : '0'); } catch { /* súkromný režim */ } };

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* starší prehliadač alebo bez povolenia */ }
  const area = h('textarea', { value: text, style: 'position:fixed;opacity:0', readOnly: true });
  document.body.append(area); area.select();
  try { return document.execCommand('copy'); } catch { return false; } finally { area.remove(); }
}

/** Mení len to, čo sa naozaj zmenilo, aby čítačka obrazovky neopakovala to isté. */
const setText = (el: HTMLElement, s: string) => { if (el.textContent !== s) el.textContent = s; };

export function mountPot(host: HTMLElement, options: PotOptions): { destroy(): void; /** Adresa sa mohla zmeniť bez udalosti hashchange. */ refresh(): void } {
  const t = TEXT[options.lang];
  const abort = new AbortController();
  initSound();
  const soundBtn = h('button', { type: 'button', class: 'pt-link', onclick: () => setSound(!soundOn()) }, soundOn() ? t.soundOff : t.soundOn);
  abort.signal.addEventListener('abort', onSound(on => setText(soundBtn, on ? t.soundOff : t.soundOn)));
  const draft = loadDraft(options.lang);
  const usOunces = options.lang === 'en' && !/-(GB|IE|AU|NZ|IN|ZA|CA)$/i.test(navigator.language);
  let quietChoice = loadQuiet();   // stolovník si prepol čísla
  let shown: string | null = null;

  /** Množstvo s jednotkou; hmotnosť v USA v unciach. V odkaze sú vždy gramy. */
  const inOunces = (u: ShareUnit) => u === 'gram' && usOunces;
  const amountOf = (u: ShareUnit, n: number): [string, string] => inOunces(u) ? [t.num(Math.round(n / 28.35)), 'oz'] : [t.num(n), t.unit(u, n)];

  const go = (hash: string) => {
    // z kotvy (#otazky) by Späť nenašlo cestu na túto obrazovku, preto jej najprv vrátime vlastnú adresu
    if (shown !== null && location.hash.slice(1) !== shown) history.replaceState(history.state, '', `${location.pathname}${location.search}${shown ? '#' + shown : ''}`);
    if (location.hash.slice(1) === hash) show();
    else location.hash = hash;
  };

  function show(): void {
    const hash = location.hash.slice(1);
    // kotvy stránky (#otazky) nie sú hrniec a to, čo je otvorené, nezahodia
    const anchor = !!hash && !!document.getElementById(hash);
    if (anchor && shown !== null) return;
    const isPot = !anchor && hash.length > 7 && /^[\w-]+(\.[\d.]+)?$/.test(hash), first = shown === null;
    shown = isPot ? hash : '';
    host.dataset['view'] = isPot ? 'plate' : 'cook';
    host.replaceChildren(isPot ? plateView(hash) : cookView());
    if (isPot) window.scrollTo({ top: 0, behavior: 'instant' });
    // po prepnutí obrazovky je kurzor na jej nadpise, čítačka ho prečíta
    if (!first) host.querySelector('h1')?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------ kuchár

  function cookView(): HTMLElement {
    const save = () => { try { localStorage.setItem(draftKey(options.lang), JSON.stringify(draft)); } catch { /* súkromný režim */ } };
    const mass = usOunces
      ? { unit: 'oz', to: (g: number) => Math.round(g / 28.35 * 10) / 10, from: (v: number) => v * 28.35, step: 0.5 }
      : { unit: 'g', to: (g: number) => g, from: (v: number) => v, step: 10 };

    const text = h('textarea', {
      id: 'pt-text', class: 'pt-text', rows: 4, value: draft.text, placeholder: t.placeholder, maxLength: 3000, spellcheck: false, autocapitalize: 'sentences',
      'aria-describedby': 'pt-hint',
      oninput: () => {
        // nové jedlo nezdedí názov, počet naberačiek ani olej z predošlého hrnca
        if (replaced(draft.text, text.value)) Object.assign(draft, emptyDraft(), { quiet: draft.quiet });
        draft.text = text.value;
        if (!draft.text.trim()) draft.cooked = null; else draft.cooked ??= dayNumber(new Date());
        update();
      }
    });
    const start = (value: string) => {
      Object.assign(draft, emptyDraft(), { text: value, quiet: draft.quiet, cooked: value ? dayNumber(new Date()) : null });
      text.value = value; parts.value = ''; update();
    };
    const fresh = h('button', { type: 'button', class: 'pt-link', onclick: () => { start(''); text.focus(); } }, t.fresh);
    const examples = h('div', { class: 'pt-chips', role: 'group', 'aria-label': t.examples }, ...t.exampleList.map(([name, value]) =>
      h('button', { type: 'button', class: 'pt-chip', onclick: () => { start(value); play('scoop', 0.3); } }, name)));

    const list = h('ul', { class: 'pt-rows' });
    const rows = new Map<number, { el: HTMLLIElement; input: HTMLInputElement; kcal: HTMLElement; note: HTMLElement; gone: boolean }>();
    const unknownBox = h('div', { class: 'pt-unknown' });
    let unknownKey = '';
    const leftOut = h('ul', { class: 'pt-out', 'aria-label': t.leftOut });
    const fat = h('fieldset', { class: 'pt-ask' },
      h('legend', {}, t.fatQ), h('p', { class: 'pt-small' }, t.fatHint),
      h('div', { class: 'pt-chips' }, ...t.fatOptions.map(([name, spoons]) =>
        h('button', { type: 'button', class: 'pt-chip', onclick: () => { draft.fat = spoons; update(); } }, name))));
    const read = h('section', { class: 'pt-block', 'aria-labelledby': 'pt-read' }, h('h2', { id: 'pt-read' }, t.read), list, unknownBox, leftOut, fat);

    const drawing = new PotDrawing(t.potAlt);
    const title = h('input', { class: 'pt-title', type: 'text', maxLength: 60, placeholder: t.dishPlaceholder, 'aria-label': t.dish, oninput: () => { draft.title = title.value; update(); } });
    const whole = h('b'), one = h('b'), oneLabel = h('span');
    const sums = h('dl', { class: 'pt-sums' }, h('div', {}, h('dt', {}, t.whole), h('dd', {}, whole)), h('div', {}, h('dt', {}, oneLabel), h('dd', {}, one)));

    const units = h('div', { class: 'pt-seg', role: 'group', 'aria-label': t.splitBy }, ...t.offered.map(u =>
      h('button', { type: 'button', 'data-unit': u, onclick: () => { draft.unit = u; draft.parts = null; update(); } }, t.units[u])));
    const holds = h('span'), partsUnit = h('span'), partsHint = h('p', { class: 'pt-small' });
    const parts = h('input', { class: 'pt-count', type: 'number', inputMode: 'decimal', min: '0.5', max: '100000', step: 'any', oninput: () => { const v = parseFloat(parts.value); if (v > 0) { draft.parts = Math.min(100000, inOunces(current().unit) ? Math.round(v * 28.35) : Math.round(v * 2) / 2); update(true); } }, onblur: () => update() });
    const bump = (d: number) => { const p = current(); const step = p.unit === 'gram' ? inOunces(p.unit) ? 28.35 * 2 : 50 : 1; draft.parts = Math.round(Math.max(step, Math.round(p.parts / step) * step + d * step) * 2) / 2; update(); };
    const split = h('section', { class: 'pt-block', 'aria-labelledby': 'pt-split' }, h('h2', { id: 'pt-split' }, t.splitBy), units,
      h('div', { class: 'pt-parts' }, holds,
        h('div', { class: 'pt-stepper' },
          h('button', { type: 'button', 'aria-label': t.less, onclick: () => bump(-1) }, icon(MINUS)), parts,
          h('button', { type: 'button', 'aria-label': t.more, onclick: () => bump(1) }, icon(PLUS))),
        partsUnit), partsHint);

    const when = h('select', { id: 'pt-when', onchange: () => { draft.cooked = +when.value; update(); } });
    const drawDays = (day: number) => {
      const today = dayNumber(new Date()), days = [0, 1, 2, 3, 4, 5, 6].map(d => today - d);
      if (!days.includes(day)) days.push(day);
      const key = days.join();
      if (when.dataset['days'] !== key) { when.dataset['days'] = key; when.replaceChildren(...days.map(d => h('option', { value: String(d) }, t.day(today - d, dayName(d))))); }
      when.value = String(day);
    };
    const quiet = h('input', { type: 'checkbox', id: 'pt-quiet', checked: draft.quiet, onchange: () => { draft.quiet = quiet.checked; update(); } });
    const status = h('p', { class: 'pt-status', role: 'status' });
    const url = h('input', { class: 'pt-url', type: 'text', readOnly: true, 'aria-label': t.copy, hidden: true, onfocus: () => url.select() });
    // na počítači je ponuka zdieľania skôr prekážka, tam odkaz rovno skopírujeme
    const canShare = 'share' in navigator && matchMedia('(pointer: coarse)').matches;
    const link = () => options.linkBase + encodePot(current());
    const say = async (promise: Promise<boolean>) => {
      const ok = await promise;
      setText(status, ok ? t.copied : t.copyFailed);
      if (!ok) { url.hidden = false; url.value = link(); url.focus(); }
    };
    const send = h('button', {
      type: 'button', class: 'pt-btn pt-btn--main', onclick: async () => {
        const p = current(), data = { title: p.title || t.noName, text: t.shareText(p.title), url: link() };
        if (canShare) {
          try { await navigator.share(data); keep(); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
        }
        await say(copyText(link()));
        keep();
      }
    }, canShare ? t.send : t.copy);
    const take = h('button', { type: 'button', class: 'pt-btn', onclick: () => { keep(); go(encodePot(current())); } }, t.take);
    const labelBox = h('div', { class: 'pt-label', hidden: true });
    const labelBtn = h('button', { type: 'button', class: 'pt-btn', 'aria-expanded': 'false', onclick: () => { labelBox.hidden = !labelBox.hidden; labelBtn.setAttribute('aria-expanded', String(!labelBox.hidden)); if (!labelBox.hidden) keep(); update(); if (!labelBox.hidden) labelBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }, t.label);
    const actions = h('div', { class: 'pt-actions' }, send, take, labelBtn);

    const side = h('div', { class: 'pt-side' },
      h('div', { class: 'pt-card' }, title, drawing.el, sums),
      h('div', { class: 'pt-finish' },
        h('label', { class: 'pt-when', htmlFor: 'pt-when' }, h('span', {}, t.when), when),
        h('label', { class: 'pt-switch', htmlFor: 'pt-quiet' }, quiet, h('span', { class: 'pt-switch__track', 'aria-hidden': 'true' }), h('span', {}, h('b', {}, t.quiet), h('span', { class: 'pt-small' }, t.quietHint))),
        actions, status, url, labelBox, h('p', { class: 'pt-small' }, t.private), soundBtn));

    // posledné hrnce: otvoriť, čo sa už delilo, alebo to isté uvariť znova
    const recentList = h('ul', { class: 'pt-rows' });
    const recent = h('section', { class: 'pt-block pt-recents', 'aria-labelledby': 'pt-recent' }, h('h2', { id: 'pt-recent' }, t.recent), recentList, h('p', { class: 'pt-small pt-recent__note' }, t.recentNote));
    const keep = () => {
      const p = current();
      remember(options.lang, { hash: encodePot(p), title: p.title, cooked: p.cooked, kcal: Math.round(totals(p.items).kcal), draft: JSON.parse(JSON.stringify(draft)) });
      drawRecent();
    };
    const cookAgain = (saved: Draft) => {
      Object.assign(draft, emptyDraft(), saved, { cooked: dayNumber(new Date()) });
      text.value = draft.text; quiet.checked = draft.quiet; parts.value = ''; title.value = draft.title ?? '';
      update();
      text.focus({ preventScroll: true });
      text.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    function drawRecent(): void {
      const pots = loadRecent<Draft>(options.lang);
      recent.hidden = !pots.length;
      recentList.replaceChildren(...pots.map(p => {
        const name = p.title || t.noName;
        return h('li', { class: 'pt-row pt-recent' },
          h('button', { type: 'button', class: 'pt-recent__open', onclick: () => go(p.hash) }, h('b', {}, name),
            h('span', {}, dateText(p.cooked), draft.quiet || p.draft.quiet ? '' : ` · ${t.num(round10(p.kcal))} ${t.kcal}`)),
          h('button', { type: 'button', class: 'pt-chip', 'aria-label': t.againName(name), onclick: () => cookAgain(p.draft) }, t.again),
          h('button', { type: 'button', class: 'pt-x', 'aria-label': t.remove(name), onclick: () => { forget(options.lang, p.hash); drawRecent(); (recentList.querySelector('button') ?? text).focus(); } }, icon(CROSS)));
      }));
    }

    /** Suroviny z vety + odpovede používateľa. */
    function items(): { list: PotItem[]; unknown: string[]; out: string[]; partial: boolean; title: string } {
      const parsed = parsePot(draft.text, options.lang);
      const all: PotItem[] = parsed.items.map(i => {
        const own = draft.grams[i.id];
        return own && own.from === i.grams ? { ...i, grams: own.to, sure: true } : i;
      });
      const add = (i: PotItem) => {
        const own = draft.grams[i.id], item = own && own.from === i.grams ? { ...i, grams: own.to, sure: true } : i;
        const same = all.find(x => x.id === i.id);
        if (same) same.grams += item.grams; else all.push(item);
      };
      let partial = false;
      for (const u of parsed.unknown) {
        const id = draft.known[u];
        if (id >= 0) add(readAs(u, id, options.lang)); else partial = true;
      }
      if (draft.fat && fatMissing(all)) add({ id: OIL, grams: draft.fat * 14, sure: true });
      return { list: all, unknown: parsed.unknown.filter(u => draft.known[u] === undefined), out: parsed.unknown.filter(u => draft.known[u] === -1), partial, title: parsed.title };
    }

    function current(): Pot {
      const { list: all, partial, title: named } = items();
      const used = all.filter(i => i.grams > 0).map(({ id, grams }) => ({ id, grams }));
      const name = cleanTitle(draft.title ?? named);
      const hint = suggestParts(name, used, options.lang);
      const unit = draft.unit ?? hint.unit;
      return { title: name, items: used, unit, parts: draft.parts ?? (unit === hint.unit ? hint.parts : partsFor(unit, used)), cooked: draft.cooked ?? dayNumber(new Date()), quiet: draft.quiet, partial };
    }

    function update(typingParts = false): void {
      const { list: all, unknown, out, title: named } = items();
      // ručná zmena platí, len kým je surovina vo vete
      for (const id of Object.keys(draft.grams)) if (!all.some(i => i.id === +id)) delete draft.grams[+id];
      save();
      const pot = current();
      const any = pot.items.length > 0;

      // riadky: meníme existujúce, aby sa pri písaní nestratil kurzor
      const seen = new Set(all.map(i => i.id));
      for (const [id, r] of rows) if (!seen.has(id)) { r.el.remove(); rows.delete(id); }
      for (const i of all) {
        const f = INGREDIENTS[i.id], name = f[options.lang], gone = i.grams === 0 && draft.grams[i.id]?.to === 0;
        let r = rows.get(i.id);
        if (r && r.gone !== gone) { r.el.remove(); rows.delete(i.id); r = undefined; }
        if (!r && gone) {
          // odstránená surovina ostáva vidno, aby nikdy nechýbala potichu
          const back = h('button', { type: 'button', class: 'pt-chip', 'aria-label': t.putBackName(name), onclick: () => { delete draft.grams[i.id]; update(); rows.get(i.id)?.input.focus(); } }, t.putBack);
          r = { el: h('li', { class: 'pt-row pt-row--gone' }, h('i', { class: 'pt-dot', 'aria-hidden': 'true' }), h('s', { class: 'pt-row__name' }, name), back), input: h('input'), kcal: h('span'), note: h('span'), gone };
          rows.set(i.id, r);
        }
        if (!r) {
          const set = (grams: number) => {
            const base = parsedGrams(i.id);
            draft.grams[i.id] = { from: base, to: Math.max(0, Math.min(30000, Math.round(grams))) };
            update();
          };
          const input = h('input', { type: 'number', inputMode: 'decimal', min: '0', step: String(mass.step), 'aria-label': t.amountOf(name), oninput: () => { const v = parseFloat(input.value); if (v > 0) set(mass.from(v)); }, onblur: () => update() });
          const kcal = h('span', { class: 'pt-row__kcal' }), note = h('span', { class: 'pt-tag' }, t.estimate);
          const el = h('li', { class: 'pt-row' }, h('i', { class: `pt-dot pt-fill-${({ x: 's', o: 'w' } as Record<string, string>)[f.group] ?? f.group}`, 'aria-hidden': 'true' }), h('span', { class: 'pt-row__name' }, name, ' ', note),
            h('span', { class: 'pt-row__amount' }, input, mass.unit), kcal,
            h('button', { type: 'button', class: 'pt-x', 'aria-label': t.remove(name), onclick: () => { set(0); rows.get(i.id)?.el.querySelector('button')?.focus(); } }, icon(CROSS)));
          r = { el, input, kcal, note, gone };
          rows.set(i.id, r);
        }
        if (document.activeElement !== r.input) r.input.value = String(mass.to(i.grams));
        setText(r.kcal, `${t.num(Math.round(f.kcal * i.grams / 100))} ${t.kcal}`);
        r.note.hidden = i.sure;
        list.append(r.el);
      }

      const key = unknown.join('|');
      if (key !== unknownKey) {
        unknownKey = key;
        unknownBox.replaceChildren(...unknown.map(u => {
          const select = h('select', { 'aria-label': t.closest, onchange: () => { if (select.value) { draft.known[u] = +select.value; update(); rows.get(+select.value)?.input.focus(); } } },
            h('option', { value: '' }, t.closest),
            ...INGREDIENTS.map((f, id) => ({ id, name: f[options.lang] })).sort((a, b) => a.name.localeCompare(b.name, options.lang)).map(o => h('option', { value: String(o.id) }, o.name)));
          return h('div', { class: 'pt-ask' }, h('p', {}, t.unknown(u)), h('div', { class: 'pt-ask__row' }, select, h('button', { type: 'button', class: 'pt-chip', onclick: () => { draft.known[u] = -1; update(); leftOut.querySelector<HTMLButtonElement>('li:last-child button')?.focus(); } }, t.skip)), h('p', { class: 'pt-small' }, t.skipped));
        }));
      }
      leftOut.replaceChildren(...out.map(u => h('li', { class: 'pt-row pt-row--gone' }, h('i', { class: 'pt-dot', 'aria-hidden': 'true' }), h('s', { class: 'pt-row__name' }, u),
        h('button', { type: 'button', class: 'pt-chip', 'aria-label': t.putBackName(u), onclick: () => { delete draft.known[u]; update(); unknownBox.querySelector('select')?.focus(); } }, t.putBack))));
      const withoutOil = all.filter(i => !(i.id === OIL && draft.fat));
      fat.hidden = !fatMissing(withoutOil);
      fat.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(draft.fat === t.fatOptions[i][1])));
      read.hidden = !all.length && !unknown.length && !out.length;
      fresh.hidden = !draft.text.trim();
      drawDays(pot.cooked);

      if (document.activeElement !== title) title.value = draft.title ?? named;
      drawing.update(pot.items, 1, pot.unit === 'gram' ? 0 : pot.parts);
      const sum = totals(pot.items);
      const per = inOunces(pot.unit) ? 28.35 * 4 : pot.unit === 'gram' ? 100 : 1;
      setText(whole, any ? `${t.num(round10(sum.kcal))} ${t.kcal}` : '–');
      setText(oneLabel, inOunces(pot.unit) ? '4 oz' : t.one(pot.unit));
      setText(one, any ? `${t.num(round10(plate(pot, per).kcal))} ${t.kcal}` : '–');
      units.querySelectorAll<HTMLButtonElement>('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset['unit'] === pot.unit)));
      setText(holds, t.potHolds(pot.unit, pot.parts));
      setText(partsUnit, amountOf(pot.unit, pot.parts)[1]);
      setText(partsHint, t.partsHint[pot.unit]);
      parts.setAttribute('aria-label', `${t.potHolds(pot.unit, pot.parts)}, ${t.units[pot.unit]}`);
      if (!typingParts || document.activeElement !== parts) parts.value = String(inOunces(pot.unit) ? Math.round(pot.parts / 28.35) : pot.parts);
      split.hidden = !any;
      side.classList.toggle('is-empty', !any);
      recent.classList.toggle('is-first', !any);
      for (const b of [send, take, labelBtn]) b.disabled = !any;
      setText(status, !any ? t.empty : unknown.length ? t.unknown(unknown[0]) : '');
      url.hidden = true;
      if (!labelBox.hidden && any) drawLabel(labelBox, pot, link());
    }
    const parsedGrams = (id: number): number => {
      const own = draft.grams[id];
      delete draft.grams[id];
      const base = items().list.find(i => i.id === id)?.grams ?? 0;
      if (own) draft.grams[id] = own;
      return base;
    };

    const view = h('div', { class: 'pt-view pt-cook' },
      h('div', { class: 'pt-head' }, h('h1', { tabIndex: -1 }, t.title), h('p', { class: 'pt-lead' }, t.lead)),
      h('div', { class: 'pt-main' },
        h('section', { class: 'pt-block' }, h('label', { class: 'pt-h2', htmlFor: 'pt-text' }, t.inPot), text, h('p', { class: 'pt-small', id: 'pt-hint' }, t.hint), h('div', { class: 'pt-under' }, examples, fresh)),
        read, split, recent),
      side);
    drawRecent();
    update();
    return view;
  }

  function drawLabel(box: HTMLElement, pot: Pot, url: string): void {
    const canvas = h('canvas', { width: 720, height: 960, role: 'img', 'aria-label': t.labelAlt(pot.title || t.noName) });
    const c = canvas.getContext('2d')!, font = 'Manrope, system-ui, sans-serif';
    c.fillStyle = '#fff'; c.fillRect(0, 0, 720, 960);
    c.fillStyle = '#0b0d0c'; c.textAlign = 'center';
    const name = pot.title || t.noName;
    let size = 58;
    do { c.font = `600 ${size}px ${font}`; size -= 2; } while (size > 26 && c.measureText(name).width > 620);
    c.fillText(name, 360, 104, 640);
    c.font = `500 30px ${font}`; c.fillStyle = '#4c5449';
    c.fillText(dateText(pot.cooked, true), 360, 152);
    const m = qrMatrix(url), cell = Math.floor(600 / m.length), w = cell * m.length, x0 = (720 - w) / 2, y0 = 196 + (600 - w) / 2;
    c.fillStyle = '#0b0d0c';
    m.forEach((row, y) => row.forEach((dark, x) => { if (dark) c.fillRect(x0 + x * cell, y0 + y * cell, cell, cell); }));
    c.font = `600 34px ${font}`; c.fillText(t.labelScan, 360, 862);
    c.font = `500 26px ${font}`; c.fillStyle = '#4c5449'; c.fillText('FitMind', 360, 908);
    const download = options.canDownload === false ? null : h('button', {
      type: 'button', class: 'pt-btn', onclick: () => canvas.toBlob(blob => {
        if (!blob) return;
        const a = h('a', { href: URL.createObjectURL(blob), download: `${t.labelFile}-${name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pot'}.png` });
        document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      })
    }, t.labelDownload);
    box.replaceChildren(canvas, h('div', {}, h('p', { class: 'pt-small' }, t.labelHint), download));
  }

  /** "pondelok 21. decembra" do výberu dňa varenia. */
  const dayName = (day: number) => dayDate(day).toLocaleDateString(options.lang === 'sk' ? 'sk' : navigator.language.startsWith('en') ? navigator.language : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' });
  const round10 = (n: number) => n < 100 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10;
  function dateText(day: number, long = false): string {
    const days = dayNumber(new Date()) - day;
    const date = dayDate(day).toLocaleDateString(options.lang === 'sk' ? 'sk' : navigator.language.startsWith('en') ? navigator.language : 'en-US', { day: 'numeric', month: 'long' });
    return long ? (options.lang === 'sk' ? `Uvarené ${date}` : `Cooked ${date}`) : t.cooked(days, date);
  }

  // ------------------------------------------------------------------ stolovník

  /** Hádanka pod tanierom. Prvé ťuknutie rozhodne a ukáže, čo v hrnci naozaj je. */
  function riddleBox({ options: ids, odd }: { options: number[]; odd: number }, reveal: () => void): HTMLElement {
    const name = (id: number) => INGREDIENTS[id][options.lang];
    const answer = h('p', { class: 'pt-guess__answer', role: 'status' });
    const buttons = ids.map(id => h('button', {
      type: 'button', class: 'pt-chip', onclick: () => {
        if (answer.textContent) return;
        buttons.forEach((b, i) => {
          b.setAttribute('aria-disabled', 'true');
          b.classList.add(ids[i] === odd ? 'is-odd' : ids[i] === id ? 'is-miss' : 'is-in');
        });
        setText(answer, id === odd ? t.guessRight(name(odd)) : t.guessWrong(name(id), name(odd)));
        if (id === odd) { play('right'); burst(buttons[ids.indexOf(odd)], 18); } else play('miss');
        reveal();
      }
    }, name(id)));
    return h('section', { class: 'pt-guess', 'aria-labelledby': 'pt-guess' }, h('h2', { class: 'pt-h2', id: 'pt-guess' }, t.guess), h('div', { class: 'pt-chips' }, ...buttons), answer);
  }

  function plateView(hash: string): HTMLElement {
    const read = decodePot(hash);
    if ('error' in read) {
      return h('div', { class: 'pt-view pt-error' }, h('h1', { tabIndex: -1 }, read.error === 'newer' ? t.newer : t.broken), h('p', { class: 'pt-lead' }, read.error === 'newer' ? t.newerText : t.brokenText),
        h('button', { type: 'button', class: 'pt-btn', onclick: () => go('') }, t.own));
    }
    const { pot } = read, code = hash.split('.')[0], name = pot.title || t.noName;
    const days = dayNumber(new Date()) - pot.cooked;
    let n = read.share ?? firstShare(pot);
    let numbers = !(quietChoice ?? pot.quiet);

    const potPic = new PotDrawing(t.potAlt), platePic = new PlateDrawing(t.plateAlt);
    const amount = h('output', { class: 'pt-amount' }), amountUnit = h('span', { class: 'pt-amount__unit' });
    const step = inOunces(pot.unit) ? 28.35 * 2 : STEP[pot.unit];
    const move = (d: number) => {
      if (saving || (d < 0 ? n <= step : n >= pot.parts)) return;
      n = Math.min(pot.parts, Math.max(step, Math.round((n + d * step) / step) * step));
      n = Math.round(n * 100) / 100;
      if (save && isSaved) { save.disabled = false; isSaved = false; }   // iné množstvo je nový zápis
      setText(status, '');
      update();
      play('scoop', n / pot.parts);
      // celá adresa, lebo appka má <base href="/"> a samotné #… by viedlo na úvodnú stránku
      shown = `${code}.${n}`;
      history.replaceState(history.state, '', `${location.pathname}${location.search}#${shown}`);
    };
    const less = h('button', { type: 'button', 'aria-label': t.less, onclick: () => move(-1) }, icon(MINUS));
    const more = h('button', { type: 'button', 'aria-label': t.more, onclick: () => move(1) }, icon(PLUS));

    const kcal = h('b'), macros = [t.protein, t.carbs, t.fats].map(label => ({ label, value: h('dd') }));
    const numbersBox = h('div', { class: 'pt-numbers' },
      h('p', { class: 'pt-kcal' }, `${t.about} `, kcal, ` ${t.kcalLong}`),
      h('dl', { class: 'pt-macros' }, ...macros.map(m => h('div', {}, h('dt', {}, m.label), m.value))));
    const handsBox = h('ul', { class: 'pt-hands' });
    const toggle = h('button', { type: 'button', class: 'pt-link', onclick: () => { numbers = !numbers; quietChoice = !numbers; saveQuiet(!numbers); update(); } });
    const left = h('p', { class: 'pt-left', hidden: true });
    let remaining: number | null = null;
    const askRemaining = () => options.remaining?.().then(v => { remaining = v; update(); }).catch(() => { /* bez cieľa sa zaobídeme */ });
    askRemaining();

    const status = h('p', { class: 'pt-status', role: 'status' });
    const entry = (): PotEntry => {
      const p = plate(pot, n);
      return { name, amount: amountOf(pot.unit, n).join(' '), quiet: !numbers, grams: Math.round(p.grams), kcal: Math.round(p.kcal), protein: Math.round(p.protein), carbs: Math.round(p.carbs), fats: Math.round(p.fats), inside: pot.items.filter(i => i.grams > 0).map(i => INGREDIENTS[i.id].sk) };
    };
    const save = options.onSave && h('button', {
      type: 'button', class: 'pt-btn pt-btn--main', onclick: async () => {
        // kým sa ukladá, množstvo sa nedá meniť, aby na obrazovke bolo to, čo je v denníku
        saving = true; save!.disabled = true; setText(status, t.saving); update();
        try {
          const done = await options.onSave!(entry(), `${code}.${n}`);
          isSaved = !!done; save!.disabled = !!done; setText(status, done === 'waiting' ? t.saveWaiting : done ? t.saved : '');
          if (done) askRemaining();
        } catch { setText(status, t.saveFailed); save!.disabled = false; }
        saving = false; update();
      }
    }, t.save);
    let isSaved = false, saving = false;
    const copy = h('button', { type: 'button', class: save ? 'pt-btn' : 'pt-btn pt-btn--main', onclick: async () => {
      const e = entry();
      setText(status, await copyText(t.mealText(e.name, e.amount, e.kcal, e.protein, e.carbs, e.fats)) ? t.mealCopied : t.copyFailed);
    } }, t.copyMeal);

    const riddle = quiz(pot);
    const inside = h('details', { class: 'pt-inside', open: !riddle && matchMedia('(min-width: 960px)').matches }, h('summary', {}, t.inside),
      h('ul', {}, ...pot.items.map(i => {
        const f = INGREDIENTS[i.id];
        return h('li', {}, h('i', { class: `pt-dot pt-fill-${({ x: 's', o: 'w' } as Record<string, string>)[f.group] ?? f.group}`, 'aria-hidden': 'true' }), f[options.lang]);
      })));
    const guess = riddle && riddleBox(riddle, () => { inside.open = true; });

    function update(): void {
      const p = plate(pot, n);
      const [much, unit] = amountOf(pot.unit, n);
      setText(amount, much); setText(amountUnit, unit);
      // vypnuté tlačidlo by stratilo kurzor klávesnice, preto len aria-disabled
      for (const [b, off] of [[less, saving || n <= step], [more, saving || n >= pot.parts]] as const) b.setAttribute('aria-disabled', String(off));
      potPic.update(pot.items, 1 - p.share, pot.unit === 'gram' ? 0 : pot.parts);
      platePic.update(pot.items, p.share);
      numbersBox.hidden = !numbers; handsBox.hidden = numbers; copy.hidden = !numbers;
      setText(kcal, t.num(round10(p.kcal)));
      [p.protein, p.carbs, p.fats].forEach((v, i) => setText(macros[i].value, `${t.num(Math.round(v))} g`));
      const parts = p.kcal < 25 ? [] : t.hands(hands(pot, n));
      handsBox.replaceChildren(...(parts.length ? parts.map(([g, count, what]) => h('li', {}, h('i', { class: `pt-dot pt-fill-${g}`, 'aria-hidden': 'true' }), h('span', {}, h('b', {}, count), ' ', what))) : [h('li', {}, p.kcal < 40 ? t.handsEmpty : t.handsBit)]));
      setText(toggle, numbers ? t.hideNumbers : t.showNumbers);
      const fits = remaining !== null && remaining > 0 && p.share > 0 ? Math.round(remaining / (p.kcal / n) / step) * step : 0;
      left.hidden = !numbers || !(fits >= step);
      // koľko dielov to je, má zmysel len pri bežnej porcii, nie „ostáva ti 16 naberačiek“
      if (!left.hidden) setText(left, t.left(Math.round(remaining!), fits <= 2 * firstShare(pot) ? amountOf(pot.unit, fits).join(' ') : '', fits));
    }

    const view = h('div', { class: 'pt-view pt-eat' },
      h('div', { class: 'pt-head' }, h('h1', { tabIndex: -1 }, name),
        h('p', { class: 'pt-lead' }, `${dateText(pot.cooked)}, ${inOunces(pot.unit) ? `the pot holds ${amountOf('gram', pot.parts).join(' ')} of food` : t.holds(pot.parts, pot.unit)}.`), t.keep(days) && h('p', { class: 'pt-small' }, t.keep(days))),
      h('div', { class: 'pt-scene' }, potPic.el, platePic.el),
      h('div', { class: 'pt-take' },
        h('h2', { class: 'pt-h2' }, t.yours),
        h('div', { class: 'pt-big' }, less, h('p', {}, amount, amountUnit), more),
        h('div', { role: 'status', class: 'pt-result' }, numbersBox, handsBox), left,
        h('p', { class: 'pt-small' }, pot.partial ? t.partialNote : t.estimateNote, ' ', toggle),
        h('div', { class: 'pt-actions' }, save, copy), status),
      h('div', { class: 'pt-more' }, guess, inside, h('button', { type: 'button', class: 'pt-link', onclick: () => go('') }, t.own), soundBtn));
    update();
    if (save && options.autoSave?.(hash)) save.click();
    return view;
  }

  addEventListener('hashchange', show, { signal: abort.signal });
  show();
  return {
    destroy: () => { abort.abort(); host.replaceChildren(); },
    refresh: () => { if (location.hash.slice(1) !== shown) show(); }
  };
}
