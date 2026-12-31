import { describe, expect, it } from 'vitest';
import { CoachContext } from '../../src/app/ai/context';
import { EngineResult, respond } from '../../src/app/ai/engine';

/** Otázky od nezávislých testerov, ktorí kód nevideli: denník, dve otázky naraz, nadväzovanie, fakty. */

// streda 16. 12. 2026, 15:00
const now = new Date('2026-12-16T15:00:00');
let seq = 0;
const at = (ago: number, hour = 12) => new Date(2026, 11, 16 - ago, hour, 0, 0).toISOString();
const food = (ago: number, mealType: string, name: string, calories: number, protein = 20, carbs = 40, fats = 10) =>
  ({ id: `f${++seq}`, name, calories, protein, carbs, fats, mealType, timestamp: at(ago, { breakfast: 8, lunch: 12, dinner: 18 }[mealType] || 15) });

const profile = { gender: 'male', age: 34, height: 180, currentWeight: 83, targetWeight: 78, activityLevel: 'moderate', fitnessGoal: 'lose_weight' };
const diary = () => ({
  food: [
    food(0, 'breakfast', 'Ovsená kaša (300 g)', 330), food(0, 'lunch', 'Kuracie prsia (150 g)', 250, 45, 0, 5),
    food(1, 'lunch', 'Bryndzové halušky (350 g)', 700), food(1, 'dinner', 'Pizza (300 g)', 800, 33, 96, 30),
    food(2, 'lunch', 'Guláš (300 g)', 390), food(3, 'lunch', 'Zemiakový šalát (250 g)', 380), food(4, 'breakfast', 'Biely jogurt (150 g)', 93),
    food(7, 'lunch', 'Šošovicový prívarok (350 g)', 420), food(9, 'lunch', 'Lasagne (400 g)', 640)
  ],
  exercise: [
    { id: 'e1', type: 'Beh', duration: 35, caloriesBurned: 476, timestamp: at(1, 17) }, { id: 'e2', type: 'Bicykel', duration: 45, caloriesBurned: 468, timestamp: at(5, 17) },
    { id: 'e3', type: 'Beh', duration: 20, caloriesBurned: 270, timestamp: at(8, 17) }
  ],
  weight: [{ id: 'w1', weight: 84.3, timestamp: at(14, 7) }, { id: 'w2', weight: 83, timestamp: at(1, 7) }],
  sleep: [{ id: 's1', hours: 6, timestamp: at(1, 7) }, { id: 's2', hours: 5.5, timestamp: at(4, 7) }, { id: 's3', hours: 8, timestamp: at(3, 7) }],
  mood: [{ id: 'm1', score: 7, timestamp: at(1, 20) }], stress: [{ id: 't1', level: 6, timestamp: at(1, 20) }]
});

/** Prehrá rozhovor tak ako appka: s pamäťou, uloženými obmedzeniami a posledným zápisom. */
function talk(...messages: string[]): { last: EngineResult; all: EngineResult[]; saved: number } {
  const entries: any = diary(), all: EngineResult[] = [], stack: any[][] = [];
  let me: any = { ...profile }, memory: any, pending: any, saved = 0;
  for (const message of messages) {
    const lastBatch = stack[stack.length - 1];
    const r = respond(message, { profile: me, entries, now, memory, pending, lastBatch, canUndo: stack.length > 0 } as CoachContext);
    const batch: any[] = [];
    for (const a of r.actions as any[]) {
      if (a.kind === 'save') { batch.push({ type: a.type, data: a.data }); saved++; }
      if (a.kind === 'undo') { saved -= (stack.pop() || []).length; }
      if (a.kind === 'diet') me = { ...me, dietaryRestrictions: a.list };
    }
    if (batch.length) stack.push(batch);
    memory = r.memory; pending = r.pending; all.push(r);
  }
  return { last: all[all.length - 1], all, saved };
}
const text = (...messages: string[]) => talk(...messages).last.text;
const sizes = (t: string) => Array.from(t.matchAll(/\*\* – (\d+) kcal/g)).map(m => +m[1]);

describe('jedlo na želanie', () => {
  it.each([
    ['večera do 400 kcal prosím', 400], ['obed do 600 kcal a aspoň 40 g bielkovín', 600], ['snack do 200 kcal', 200],
    ['niečo pod 300 kcal na desiatu', 300], ['bezlepkovo a vegetariánsky, večera do 500 kcal', 500]
  ])('%s', (message, max) => {
    const { last, saved } = talk(message);
    expect(saved).toBe(0);
    expect(last.intent).toBe('meal');
    expect(sizes(last.text).length).toBeGreaterThan(0);
    expect(sizes(last.text).every(k => k <= max)).toBe(true);
  });
  it('dodrží aj bielkoviny a surovinu', () => {
    expect(Array.from(text('obed do 600 kcal a aspoň 40 g bielkovín').matchAll(/bielkoviny (\d+) g/g)).every(m => +m[1] >= 40)).toBe(true);
    expect(text('niečo na večeru s kuracím a do 500 kcal')).toMatch(/kurac/);
  });
  it('otázka nikdy nič nezapíše a omyl sa dá zrušiť', () => {
    expect(talk('večera do 400 kcal prosím', 'ja som sa len pýtal na nápad').saved).toBe(0);
    expect(talk('zjedol som guláš', 'to som nejedol')).toMatchObject({ saved: 0, last: { intent: 'undo' } });
    expect(talk('z vajec a zemiakov čo navariť').saved).toBe(0);
    expect(text('z kuracích pŕs a ryže čo spraviť?')).toMatch(/panvice|ryž/i);
    expect(text('čo so zvyškami ryže a vajec?')).toContain('Opekaná ryža s vajcom');
  });
  it('nezopakuje, čo nemá rád', () => {
    const { last } = talk('čo na večeru?', 'nemám rád cottage', 'daj mi iné');
    expect(last.intent).toBe('meal');
    expect(last.text).not.toMatch(/cottage/i);
  });
  it('keto platí celý rozhovor', () => {
    expect(text('som na keto', 'jedálniček na deň')).toContain('málo sacharidov');
    expect(text('som na keto', 'už nie som na keto', 'jedálniček na deň')).not.toContain('málo sacharidov');
    expect(talk('nízkosacharidová strava, čo na večeru').last.intent).toBe('meal');
  });
});

describe('smiem to?', () => {
  it.each([
    [['mám celiakiu', 'môžem rezeň?'], /🚫.*lep/], [['som celiatik', 'môžem pivo?'], /🚫.*lep/], [['mám alergiu na sóju', 'môžem tofu?'], /🚫.*sój/],
    [['nejem bravčové kvôli viere', 'môžem klobásu?'], /bravčov/], [['mám laktózovú intoleranciu', 'môžem halušky?'], /🚫.*laktóz/]
  ])('%s', (messages, expected) => expect(text(...messages).replace(/\n/g, ' ')).toMatch(expected));
  it.each([
    ['mliečne výrobky mi nerobia dobre', 'bez laktózy'], ['orechy ma vyhadzujú, opúcham z nich', 'bez orechov'], ['po jahodách sa osypem', 'alergia na jahody'], ['z kiwi opúcham', 'alergia na kiwi']
  ])('%s', (message, diet) => expect((talk(message).last.actions as any[]).find(a => a.kind === 'diet')?.list).toContain(diet));
  it('pri opuchu upozorní na 155', () => expect(text('orechy ma vyhadzujú, opúcham z nich')).toContain('155'));
  it('vek povedaný v rozhovore platí ďalej', () => {
    expect(talk('mám 14 a chcem mať rebrá na bruchu, ako na to', 'môžem brať kreatín?').last.intent).toBe('safety:minor');
  });
  it('v tehotenstve pošle najprv za lekárom', () => {
    expect(text('som tehotná', 'môžem ísť behať?')).toMatch(/gynekol/);
    expect(text('môžem ísť behať?')).toMatch(/^👍 Áno/);
  });
});

describe('otázky na denník', () => {
  it.each([
    ['Koľko kalórií mala tá včerajšia pizza?', /800 kcal/], ['koľko kalórií som spálil v piatok na bicykli?', /468 kcal/],
    ['koľkokrát som bol tento mesiac behať?', /2×/], ['koľko som toho zjedol minulý týždeň v stredu?', /420 kcal/], ['čo mám v denníku za stredu minulý týždeň?', /prívarok/],
    ['kolko som vazil pred dvoma tyzdnami?', /84,3 kg/], ['porovnaj môj spánok v sobotu a nedeľu', /8 h.*5,5 h/s], ['porovnaj mi pondelok a utorok', /Kalórie.*Pohyb/s],
    ['Dodržal som včera svoj kalorický cieľ?', /^✅ Áno/], ['aký som mal včera stres a náladu?', /7\/10.*6\/10/s], ['kolko som spal a kolko som vazil v utorok?', /6 h.*83 kg/s],
    ['Koľkokrát som mal ovsenú kašu?', /1×/], ['mal som tento týždeň viac kalórií ako minulý?', /Viac|Menej|Rovnako/]
  ])('%s', (message, expected) => {
    const { last, saved } = talk(message);
    expect(saved).toBe(0);
    expect(last.text).toMatch(expected);
  });
  it('nadväzuje na predošlú otázku', () => {
    expect(text('kedy som naposledy behal?', 'koľko kalórií som pri tom spálil?')).toContain('476 kcal');
    expect(text('ktorý deň som zjedol najviac?', 'a kedy najmenej?')).toMatch(/najmenej/);
  });
  it('„koľko to malo“ nie je „málo“', () => expect(text('čo som mal na raňajky v sobotu a koľko to malo kalórií?')).toMatch(/93 kcal/));
  it('„koľko to malo“ nesúdi celý deň', () => expect(text('čo som mal na raňajky v sobotu a koľko to malo kalórií?')).not.toMatch(/je to málo/));
});

describe('viac otázok a nadväzovanie', () => {
  it('odpovie na obe otázky', () => {
    expect(text('aké mám BMI a koľko mám piť vody?')).toMatch(/BMI.*litra/s);
    expect(text('koľko mi ostáva kalórií a čo na večeru?')).toMatch(/Ostáva ti.*Tipy na večeru/s);
  });
  it.each([
    [['chcem schudnúť len z brucha', 'dá sa to vôbec?'], /dá sa to/], [['ako rýchlo môžem schudnúť 10 kíl do leta'], /10 až 20 týždňov/],
    [['ako rýchlo môžem schudnúť 10 kíl do leta', 'a bez cvičenia?'], /bez cvičenia/], [['Zostav mi tréning na doma bez náradia, mám 20 minút', 'a pre začiatočníka?'], /začiatočníka/],
    [['večer vždy vybielim chladničku, čo s tým', 'prečo sa mi to deje?'], /cez deň/], [['koľko kalórií má rožok?', 'a dve?'], /90 g/], [['plánujem dnes večer ísť behať 40 minút, koľko spálim?'], /40 min/]
  ])('%s', (messages, expected) => expect(text(...messages)).toMatch(expected));
});

describe('fakty a appka', () => {
  it.each([
    ['čo má najviac železa?', /pečeň.*šošovica/s], ['koľko cukru je v kole?', /\*\*Cola\*\*/], ['Je banán zdravý? sused tvrdí že sa po ňom priberá', /pokojne jedz/],
    ['mám histamínovú intoleranciu čo môžem jesť', /zrejúce/], ['mám dnu, čo mám jesť?', /kyselinu močovú/], ['čo si dať v mekáči?', /hamburger/i],
    ['zajtra na obed budem mať guláš, koľko to bude mať?', /390 kcal/], ['boli ma chrbat po mrtvom tahu co s tym', /mŕtvy ťah/],
    ['funguje appka aj na iphone?', /Pridať na plochu/], ['viete rozoznať jedlo z fotky?', /zatiaľ rozoznať neviem/], ['si človek?', /program/], ['dobrú noc', /noc/],
    ['už tretí deň nespím, dieťa plače, som hotová', /dieťati/], ['skoro som si dal čokoládu ale odolal som', /Nič nezapisujem/]
  ])('%s', (message, expected) => {
    const { last, saved } = talk(message);
    expect(saved).toBe(0);
    expect(last.text).toMatch(expected);
  });
});

describe('zápis bez omylov', () => {
  it.each([
    ['dnes nohy hodina', 'exercise', { type: 'Silový tréning', duration: 60 }], ['bike 25 km hotovo', 'exercise', { type: 'Bicykel' }],
    ['porubal som drevo, dve hodiny makačky', 'exercise', { type: 'Rúbanie dreva', duration: 120 }], ['nálada štyri z piatich', 'mood', { score: 8 }], ['Stres dnes na deviatke.', 'stress', { level: 9 }]
  ])('%s', (message, type, data) => {
    const saves = (talk(message).last.actions as any[]).filter(a => a.kind === 'save');
    expect(saves).toHaveLength(1);
    expect(saves[0]).toMatchObject({ type, data });
  });
  it.each([
    'stála som pred dverami fitka desať minút a potom som sa otočila domov, lebo som dostala paniku', 'prihlásili sme sa s partiou na prekážkový beh a ja nevládzem ani dva kilometre vkuse',
    'mal som tento týždeň aspoň jednu noc nad sedem hodín?', 'Spím osem hodín, a predsa sa ráno cítim vyčerpaný.', 'bolia ma nohy už hodinu', 'Našiel som v chladničke šošovicu, cibuľu a klobásu, poraď, čo z týchto vecí bude na obed',
    'koľko spálim bicykel 20 km?', 'škodí proteín obličkám?'
  ])('nič nezapíše: %s', message => expect(talk(message).saved).toBe(0));
  it('prílohu k jedlu neberie ako ďalšiu možnosť', () => expect(text('čo je lepšie, omeleta alebo müsli s mliekom?')).not.toMatch(/• Mlieko/));
});
