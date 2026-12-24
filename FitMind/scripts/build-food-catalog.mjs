#!/usr/bin/env node
/**
 * Stiahne potraviny predávané na Slovensku, v Česku a v susedných krajinách
 * (Poľsko, Maďarsko, Rakúsko) z Open Food Facts,
 * vyčistí ich a uloží do public/data/foods.json pre AI trénera a hľadanie
 * a do public/data/codes.json pre skenovanie čiarových kódov.
 *
 *   node scripts/build-food-catalog.mjs
 *
 * Dáta: Open Food Facts (https://world.openfoodfacts.org), licencia ODbL.
 * Výsledný súbor je odvodená databáza a platí preň rovnaká licencia.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data', 'foods.json');
const CODES_OUT = join(dirname(OUT), 'codes.json');
// Vyhľadávacia služba Open Food Facts (search-a-licious) – zvláda stránkovanie do 10 000 výsledkov.
const API = 'https://search.openfoodfacts.org/search';
// Slovensko a Česko celé, susedné krajiny len najčastejšie skenované produkty
// (obchody ako Lidl, Kaufland, Billa či Biedronka predávajú veľa rovnakých vecí).
const COUNTRIES = [
  ['en:slovakia', 100],
  ['en:czech-republic', 100],
  ['en:poland', 50],
  ['en:hungary', 30],
  ['en:austria', 30]
];
const PAGE_SIZE = 100;
const NAME_LANGS = ['sk', 'cs', 'en', 'de', 'pl', 'hu', 'it', 'fr', 'es'];
const FIELDS = [
  'code', 'lang', 'brands', 'quantity', 'unique_scans_n', 'categories', 'nutriments',
  'product_name', ...NAME_LANGS.map(l => `product_name_${l}`)
].join(',');
const DELAY_MS = 1000;
const USER_AGENT = 'food-catalog-builder/1.0';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function fetchPage(country, page) {
  const q = encodeURIComponent(`countries:"${country}"`);
  const url = `${API}?q=${q}&page_size=${PAGE_SIZE}&page=${page}&sort_by=-unique_scans_n&fields=${FIELDS}`;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (res.ok) return await res.json();
      console.warn(`  ${country} s.${page}: HTTP ${res.status}, pokus ${attempt}`);
    } catch (err) {
      console.warn(`  ${country} s.${page}: ${err.message}, pokus ${attempt}`);
    }
    await sleep(DELAY_MS * 5 * attempt);
  }
  console.warn(`  ${country} s.${page}: preskakujem`);
  return null;
}

const LATIN = /^[\p{Script=Latin}0-9\s.,:;%&'’()\-+\/!*°]+$/u;
const num = value => {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const r1 = value => Math.round(value * 10) / 10;

function pickName(p) {
  const order = ['sk', 'cs', p.lang, ...NAME_LANGS].filter(Boolean);
  for (const lang of [...order.map(l => `product_name_${l}`), 'product_name']) {
    const raw = p[lang];
    const name = (Array.isArray(raw) ? raw[0] : raw || '').replace(/\s+/g, ' ').trim();
    if (name.length >= 2 && name.length <= 70 && LATIN.test(name) && /\p{L}{2}/u.test(name)) return name;
  }
  return null;
}

/** Hmotnosť jedného kusu z údaja o balení: "46 g" → 46, "6 x 40 g" → 40, "0,33 l" → 330. */
function pieceFromQuantity(quantity, drink) {
  const q = String(quantity || '').toLowerCase().replace(',', '.');
  const multi = /(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(g|ml)\b/.exec(q);
  if (multi) return Math.round(+multi[2]);
  const single = /(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)\b/.exec(q);
  if (!single) return 0;
  const factor = { kg: 1000, g: 1, ml: 1, cl: 10, l: 1000 }[single[2]];
  const amount = Math.round(+single[1] * factor);
  // celé balenie je jedna porcia len pri malých kusoch (tyčinka, jogurt, plechovka)
  if (drink) return amount >= 100 && amount <= 500 ? amount : 0;
  return amount >= 10 && amount <= 150 ? amount : 0;
}

/** Prázdny riadok bez živín alebo vec, ktorá sa neje (Open Food Facts má aj drogériu). */
const NON_FOOD_NAME = /deodor|roll-on|šampón|sampon|shampoo|zubn|toothpaste|krém na|sprchov|shower|mydlo|soap|prací|detergent|krmivo|granule pre/i;
export function isJunk(kcal, protein, carbs, fats, categories = [], name = '') {
  if (categories.some(c => /non-food|cosmetic|hygiene|beauty|pet-food/.test(c)) || NON_FOOD_NAME.test(name)) return true;
  // voda, cola zero či čaj majú naozaj 0 kcal – prázdny riadok je len pri jedle
  const drink = categories.some(c => /beverages|drinks|waters|sodas|teas/.test(c));
  return !drink && kcal < 5 && !(protein || carbs || fats);
}

function clean(p) {
  const n = p.nutriments || {};
  const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g']);
  const kcal = num(n['energy-kcal_100g']) ?? (kj !== null ? kj / 4.184 : null);
  const protein = num(n.proteins_100g);
  const carbs = num(n.carbohydrates_100g);
  const fats = num(n.fat_100g);
  if (kcal === null || kcal < 0 || kcal > 920) return null;
  // bez nutričných údajov (všetko 0) alebo nepotravina (drogéria, kozmetika)
  if (isJunk(kcal, num(n.proteins_100g), num(n.carbohydrates_100g), num(n.fat_100g), p.categories || p.categories_tags || [], `${p.product_name || ''} ${p.brands || ''}`)) return null;
  if ([protein, carbs, fats].filter(v => v !== null).length < 2) return null;

  const P = protein ?? 0, C = carbs ?? 0, F = fats ?? 0;
  if (P < 0 || C < 0 || F < 0 || P + C + F > 105) return null;

  const categories = p.categories || p.categories_tags || [];
  const alcohol = num(n.alcohol_100g) ?? 0;
  // pozor: "en:plant-based-foods-and-beverages" je spoločná kategória aj pre müsli či orechy
  const drink = categories.some(c =>
    /^en:(beverages|non-alcoholic-beverages|alcoholic-beverages|carbonated-drinks|sodas|energy-drinks|juices|fruit-juices|waters|beers|wines|teas|iced-teas|coffee-drinks|dairy-drinks|plant-based-milk-alternatives|drinkable-yogurts)$/.test(c));
  // energia musí zhruba sedieť s makrami (alkohol a vláknina majú vlastné kalórie)
  const computed = 4 * P + 4 * C + 9 * F + 7 * alcohol;
  if (alcohol < 0.5 && Math.abs(computed - kcal) > Math.max(45, kcal * 0.35)) return null;

  const name = pickName(p);
  if (!name) return null;
  const brandRaw = Array.isArray(p.brands) ? p.brands[0] : String(p.brands || '').split(',')[0];
  const brand = (brandRaw || '').replace(/^[a-z]{2}:/, '').trim();

  return {
    code: ean(p.code),
    name,
    brand: brand && LATIN.test(brand) && brand.length <= 40 && !name.toLowerCase().includes(brand.toLowerCase()) ? brand : '',
    kcal: Math.round(kcal),
    protein: r1(P),
    carbs: r1(C),
    fats: r1(F),
    serving: pieceFromQuantity(p.quantity, drink),
    drink,
    scans: num(p.unique_scans_n) ?? 0
  };
}

/** Platný EAN-13/EAN-8 v jednotnom tvare, inak prázdny text (rovnaké pravidlá ako src/app/ai/barcode.ts). */
function ean(raw) {
  const code = String(raw || '');
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return '';
  const digits = [...code].map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  if ((10 - (sum % 10)) % 10 !== check) return '';
  if (code.length === 14 && code[0] === '0') return code.slice(1);
  return code.length === 12 ? '0' + code : code;
}

const key = item => `${item.name}|${item.brand}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

async function main() {
  const byKey = new Map();
  const byCode = new Map();
  let seen = 0;
  for (const [country, maxPages] of COUNTRIES) {
    for (let page = 1; page <= maxPages; page++) {
      const data = await fetchPage(country, page);
      if (!data) continue;
      const hits = data.hits || [];
      for (const product of hits) {
        seen++;
        const item = clean(product);
        if (!item) continue;
        if (item.code && !byCode.has(item.code)) byCode.set(item.code, item);
        const k = key(item);
        const prev = byKey.get(k);
        if (!prev || item.scans > prev.scans) byKey.set(k, item);
      }
      if (page % 10 === 0 || hits.length < PAGE_SIZE) {
        console.log(`${country}: strana ${page}/${data.page_count}, zatiaľ ${byKey.size} použiteľných z ${seen}`);
      }
      if (hits.length < PAGE_SIZE || page >= (data.page_count || 0)) break;
      await sleep(DELAY_MS);
    }
  }

  const items = [...byKey.values()].sort((a, b) => b.scans - a.scans || a.name.localeCompare(b.name));
  // kompaktný formát: [názov, značka, kcal, bielkoviny, sacharidy, tuky, kus_g, nápoj, skeny]
  const rows = items.map(i => [i.name, i.brand, i.kcal, i.protein, i.carbs, i.fats, i.serving, i.drink ? 1 : 0, i.scans]);
  const out = {
    source: 'Open Food Facts – https://world.openfoodfacts.org',
    license: 'ODbL 1.0 – https://opendatacommons.org/licenses/odbl/1-0/',
    generated: new Date().toISOString().slice(0, 10),
    fields: ['name', 'brand', 'kcal', 'protein', 'carbs', 'fats', 'serving', 'drink', 'scans'],
    count: rows.length,
    items: rows
  };
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(out));
  const codes = [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code))
    .map(i => [i.code, i.brand ? `${i.name}, ${i.brand}` : i.name, i.kcal, i.protein, i.carbs, i.fats, i.serving, i.drink ? 1 : 0]);
  await writeFile(CODES_OUT, JSON.stringify({
    source: out.source, license: out.license, generated: out.generated,
    fields: ['code', 'name', 'kcal', 'protein', 'carbs', 'fats', 'serving', 'drink'], count: codes.length, items: codes
  }));
  console.log(`Hotovo: ${codes.length} čiarových kódov, ${rows.length} potravín z ${seen} stiahnutých → ${OUT}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(err => { console.error(err); process.exit(1); });
}
