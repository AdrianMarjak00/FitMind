import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { readBarcodes, prepareZXingModule } from 'zxing-wasm/reader';
import { cookedGrams, dayDate, dayNumber, fatMissing, firstShare, hands, plate, Pot, suggestParts, totals } from '../src/app/pot/core';
import { INGREDIENTS } from '../src/app/pot/foods';
import { decodePot, encodePot } from '../src/app/pot/link';
import { Lang, parsePot, readAs } from '../src/app/pot/parse';
import { qrMatrix } from '../src/app/pot/qr';

const names = (text: string, lang: Lang = 'sk') => Object.fromEntries(parsePot(text, lang).items.map(i => [INGREDIENTS[i.id][lang], i.grams]));
const kcal = (text: string, lang: Lang = 'sk') => Math.round(totals(parsePot(text, lang).items).kcal);
const goulash = parsePot('guláš: kilo hovädzieho, 3 cibule, 2 lyžice masti, liter vody', 'sk');
const pot = (over: Partial<Pot> = {}): Pot => ({ title: 'Nedeľný guláš', items: goulash.items, unit: 'ladle', parts: 14, cooked: 358, quiet: false, partial: false, ...over });

describe('suroviny', () => {
  test('poradie sa nesmie meniť, je zapísané v odkazoch, ktoré už ľudia majú', () => {
    // Pridal si suroviny na koniec? Tento test má ostať zelený. Ak padol, niečo si vložil doprostred alebo premenoval.
    const first = INGREDIENTS.slice(0, 120).map(i => i.en).join('|');
    expect(INGREDIENTS.length).toBeGreaterThanOrEqual(120);
    expect(createHash('sha256').update(first).digest('hex').slice(0, 16)).toBe('147a433679a3bb60');
  });

  test('kalórie sedia s bielkovinami, sacharidmi a tukmi', () => {
    for (const f of INGREDIENTS) {
      if (/Wine|Cocoa/.test(f.en)) continue;   // alkohol má kalórie mimo makier, kakao je z tretiny vláknina
      const fromMacros = f.protein * 4 + f.carbs * 4 + f.fats * 9;
      expect(Math.abs(fromMacros - f.kcal), f.en).toBeLessThan(Math.max(14, f.kcal * 0.24));
    }
  });
});

describe('čítanie vety', () => {
  test('rovnaký hrniec bez ohľadu na to, ako ho kuchár napíše', () => {
    const want = { 'Hovädzie': 1000, 'Cibuľa': 300, 'Masť': 26, 'Voda': 1000 };
    for (const text of [
      'guláš: kilo hovädzieho, 3 cibule, 2 lyžice masti, liter vody',
      'uvarila som guláš z kila hovädzieho, troch cibúľ, dvoch lyžíc masti a litra vody',
      'kilo hovädzieho 3 cibule 2 lyžice masti liter vody',
      'Hovädzie 1 kg, cibuľa 3 ks, masť 2 PL, voda 1 l',
      'hovädzie 1kg cibuľa 300g masť 2 lyžice voda 1l'
    ]) expect(names(text), text).toEqual(want);
  });

  test('názov jedla', () => {
    expect(goulash.title).toBe('Guláš');
    expect(parsePot('Dnes som varila', 'sk').title).toBe('');
    expect(parsePot('navaril som šošovicový prívarok z 500 g šošovice', 'sk').title).toBe('Šošovicový prívarok');
    expect(parsePot('Rizoto\n400 g ryže\n600 g kuracích pŕs', 'sk').title).toBe('Rizoto');
    expect(parsePot('I made beef chili with 2 lb ground beef, 1 onion', 'en').title).toBe('Beef chili');
  });

  test('hmotnosť obalu nie je počet obalov a nič nezmizne bez upozornenia', () => {
    expect(names('28 oz can crushed tomatoes, 24 oz jar marinara, 2 14-oz cans black beans', 'en')).toEqual({ 'Canned tomatoes': 1474, 'Beans (canned)': 794 });
    expect(names('2 cups half and half, 2 cans clams', 'en')).toEqual({ 'Half and half': 484, 'Clams or seafood': 360 });
    expect(names('2 plechovky 400 ml kokosového mlieka, 400 g plechovka cíceru, 150 g eidamu, liter paradajkového pretlaku')).toEqual({ 'Kokosové mlieko': 800, 'Cícer': 400, 'Tvrdý syr': 150, 'Paradajky z konzervy': 1105 });
    expect(names('vajce, cesnak, zázvor')).toEqual({ 'Vajcia': 55, 'Cesnak': 10, 'Zázvor': 10 });
  });

  test('zlomky, rozsahy, tisíce a slovné čísla', () => {
    expect(names('jeden a pol kila zemiakov, ½ l mlieka, 1 200 g múky, 2-3 cibule')).toEqual({ 'Zemiaky': 1500, 'Mlieko': 515, 'Múka': 1200, 'Cibuľa': 250 });
    expect(names('1 1/2 lb ground beef, one and a half cups rice, half a stick butter', 'en')).toEqual({ 'Ground beef': 680, 'Rice (dry)': 278, 'Butter': 57 });
  });

  test('americké balenia a miery', () => {
    expect(names('1 (14.5 oz) can diced tomatoes, 2 (15 oz) cans chickpeas, 3 cloves garlic, minced', 'en')).toEqual({ 'Canned tomatoes': 411, 'Chickpeas': 851, 'Garlic': 12 });
    expect(names('2 cans black beans, 4 cups shredded cheddar, 2 Tbsp olive oil, salt and pepper to taste', 'en')).toEqual({ 'Beans (canned)': 800, 'Cheddar': 452, 'Olive oil': 28, 'Salt, herbs, vinegar': 10 });
  });

  test('lyžica papriky je korenie, kus papriky zelenina, plechovka fazule nie je suchá fazuľa', () => {
    expect(names('2 lyžice papriky, 2 papriky')).toEqual({ 'Mletá paprika a suché korenie': 14, 'Paprika': 260 });
    expect(names('plechovka fazule')).toEqual({ 'Fazuľa (konzerva)': 400 });
    expect(names('300 g fazule')).toEqual({ 'Fazuľa (suchá)': 300 });
  });

  test('preklep opraví a označí, neznáme nezamlčí, z ničoho nič nevymyslí', () => {
    const typo = parsePot('200 g zemaikov, 100 g bryndzi', 'sk');
    expect(typo.items.map(i => [INGREDIENTS[i.id].sk, i.sure])).toEqual([['Zemiaky', false], ['Bryndza', true]]);
    expect(parsePot('kilo hovädzieho, 200 g seitanu', 'sk').unknown).toEqual(['200 g seitanu']);
    expect(readAs('200 g seitanu', INGREDIENTS.findIndex(i => i.en === 'Tofu'), 'sk').grams).toBe(200);
    for (const junk of ['', '   ', '!!!', '12 34 56', 'ahoj ako sa máš']) expect(parsePot(junk, 'sk').items, junk).toEqual([]);
  });

  test('chýbajúce množstvo je odhad, nie istota', () => {
    const { items } = parsePot('hovädzie, 2 cibule, soľ', 'sk');
    expect(items.map(i => i.sure)).toEqual([false, true, true]);
  });

  test('v dlhom texte sa nezasekne', () => {
    const t = performance.now();
    parsePot('3 cibule, '.repeat(2000) + 'a'.repeat(5000), 'sk');
    expect(performance.now() - t).toBeLessThan(500);
  });
});

describe('tanier', () => {
  test('všetky taniere spolu dajú celý hrniec', () => {
    const p = pot(), all = totals(p.items);
    const sum = [2, 3.5, 4, 4.5].map(n => plate(p, n).kcal).reduce((a, b) => a + b);
    expect(sum).toBeCloseTo(all.kcal, 6);
    expect(plate(p, 99).share).toBe(1);
  });

  test('návrh delenia: polievka na naberačky, lasagne na kúsky, v USA šálky', () => {
    expect(suggestParts('Guláš', goulash.items, 'sk')).toEqual({ unit: 'ladle', parts: Math.round(cookedGrams(goulash.items) / 150) });
    expect(suggestParts('Lasagne', goulash.items, 'sk').unit).toBe('piece');
    expect(suggestParts('Beef chili', goulash.items, 'en').unit).toBe('cup');
    expect(firstShare({ unit: 'piece', parts: 0.5 })).toBe(0.5);
  });

  test('tanier v dlaniach a hrstiach', () => {
    expect(hands(pot({ parts: 10 }), 2)).toEqual({ palm: 2, veg: 1, side: 0, thumb: 0.5 });
  });

  test('na tuk sa pýta, len keď chýba', () => {
    expect(fatMissing(goulash.items)).toBe(false);
    expect(fatMissing(parsePot('kilo hovädzieho, 3 cibule, liter vody', 'sk').items)).toBe(true);
    expect(fatMissing(parsePot('liter vody', 'sk').items)).toBe(false);
  });

  test('deň varenia prežije zmenu času aj prelom roka', () => {
    for (const d of [new Date(2026, 2, 29, 23), new Date(2026, 9, 25, 1), new Date(2027, 0, 1), new Date(2026, 11, 25, 23, 59)]) {
      expect(dayDate(dayNumber(d)).toDateString()).toBe(d.toDateString());
    }
  });
});

describe('odkaz', () => {
  test('tam a späť, aj s tanierom', () => {
    for (const p of [pot(), pot({ unit: 'gram', parts: 2350, quiet: true, partial: true, title: '' }), pot({ unit: 'cup', parts: 9.5, title: 'Mom’s chili 🌶️' })]) {
      const items = p.items.map(({ id, grams }) => ({ id, grams }));
      expect(decodePot('#' + encodePot(p))).toEqual({ pot: { ...p, items }, share: null });
      expect(decodePot(encodePot(p) + '.2.5')).toEqual({ pot: { ...p, items }, share: 2.5 });
    }
  });

  test('je krátky', () => {
    expect(encodePot(pot()).length).toBeLessThan(60);
  });

  test('useknutý, prepísaný alebo podvrhnutý odkaz neukáže nesprávne čísla', () => {
    const code = encodePot(pot());
    for (let i = 0; i < code.length; i++) expect(decodePot(code.slice(0, i))).toHaveProperty('error');
    let passed = 0;
    for (let i = 0; i < code.length; i++) for (const c of 'AZ_9') if (code[i] !== c && 'pot' in decodePot(code.slice(0, i) + c + code.slice(i + 1))) passed++;
    expect(passed).toBeLessThan(6);   // jeden kontrolný bajt prepustí asi 1 z 256, vrátane bitov, ktoré nič neznamenajú
    for (const junk of ['', '#', '%%%', 'otazky', 'A'.repeat(4000), '../../x', '<img src=x>']) expect(decodePot(junk), junk).toHaveProperty('error');
    expect(decodePot(code + '.-5')).toMatchObject({ share: null });
    expect(decodePot(code + '.999')).toMatchObject({ share: null });
  });

  test('novšiu verziu odkazu pomenuje', () => {
    expect(decodePot(btoa(String.fromCharCode(2, 0, 1, 1, 1, 1, 1)).replace(/=+$/, ''))).toEqual({ error: 'newer' });
  });

  test('názov od cudzieho človeka je len krátky text', () => {
    const d = decodePot(encodePot(pot({ title: 'Guláš\u202e\u0000\n' + 'x'.repeat(200) })));
    expect('pot' in d && d.pot.title).toBe(('Guláš ' + 'x'.repeat(200)).slice(0, 60));
  });
});

test('QR kód prečíta rovnaká čítačka, akú má skener', async () => {
  prepareZXingModule({ overrides: { wasmBinary: readFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm').buffer as ArrayBuffer } });
  const base = 'https://fit-mind.sk/hrniec/#';
  for (const text of ['A', base + encodePot(pot()), ...[60, 130, 200, 260, 330, 420, 560, 660].map(n => (base + 'aB3-_'.repeat(200)).slice(0, n))]) {
    const m = qrMatrix(text), scale = 4, quiet = 4, size = (m.length + quiet * 2) * scale;
    const data = new Uint8ClampedArray(size * size * 4).fill(255);
    m.forEach((row, y) => row.forEach((dark, x) => {
      if (dark) for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) data.fill(0, 4 * (((y + quiet) * scale + dy) * size + (x + quiet) * scale + dx), 4 * (((y + quiet) * scale + dy) * size + (x + quiet) * scale + dx) + 3);
    }));
    const [read] = await readBarcodes({ data, width: size, height: size } as ImageData, { formats: ['QRCode'] });
    expect(read?.text, `${text.length} znakov`).toBe(text);
  }
}, 20000);
