import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { EMPTY_ENTRIES } from '../../src/app/ai/context';
import { loadCatalog } from '../../src/app/ai/food-catalog';
import { loadIntents } from '../../src/app/ai/intent-model';
import { buildDayPlan, dayPlanText, planGap, recipesFor } from '../../src/app/ai/meal-planner';
import { talk } from './talk';

/** Chyby, ktoré našli testeri. Každá má viac vlastných formulácií, aby sa neopravila len jedna veta. */

const E = { empty: true }, day = (...m: string[]) => talk(m, E).day();
const say = (m: string, me: any = E) => talk([m], me).last;
const each = (list: string[], check: (m: string) => void) => list.forEach(m => check(m));

beforeAll(() => {
  loadCatalog(JSON.parse(readFileSync('public/data/foods.json', 'utf8')));
  loadIntents(JSON.parse(readFileSync('public/data/intents.json', 'utf8')));
});

describe('oprava alebo ďalšie jedlo', () => {
  it('rozhovory testerov', () => {
    expect(day('mala som 2 pivá', 'mala som ešte jedno pivo')).toHaveLength(2);
    expect(day('ráno som mala rožok', 'večer som mala 2 rožky')).toEqual(['Rožok (45 g)', 'Rožok (90 g)']);
    expect(day('zjedla som 2 rožky', 'a ešte 2 rožky na večeru')).toHaveLength(2);
    const t = talk(['včera som mala 2 pivá', 'dnes som mala 3 pivá'], E);
    expect(t.day(1)).toEqual(['Pivo (1000 ml)']); expect(t.day()).toEqual(['Pivo (1500 ml)']);
    expect(day('zjedla som 200 g ryže', 'bola som na pive s kamoškami, dali sme 3')).toEqual(['Pivo (1500 ml)', 'Ryža (varená) (200 g)']);
    expect(day('zjedla som ovsenú kašu', 'nebola to kaša ale praženica').join()).toMatch(/^Praženica[^,]*$/);
    expect(day('zjedla som ovsenú kašu', 'nie, na raňajky to nebola kaša ale praženica z 3 vajec').join()).toMatch(/^Praženica[^,]*$/);
    expect(day('zjedla som jogurt', 'mala som 3 pivá', 'jogurt nebol 1 ale 2')).toEqual(['Biely jogurt (300 g)', 'Pivo (1500 ml)']);
    expect(day('zjedla som jablko', 'zjedla som banán', 'jablko som nejedla')).toEqual(['Banán (120 g)']);
    expect(day('zjedla som 200 g ryže', 'oprav ryžu na 100 g', 'vráť späť')).toEqual(['Ryža (varená) (200 g)']);
    expect(day('jablko a banán', 'oprav jablko na 2', 'vráť späť').length).toBe(day('jablko a banán').length);
  });
  it('jedlá, ktoré vypadli alebo sa zdvojili', () => {
    expect(day('zjedla som 10 vianočných medovníčkov')).toHaveLength(1);
    expect(day('zjedol som vianočného kapra so šalátom').join()).toMatch(/Kapor/);
    expect(day('dala som si restovanú pečeň s ryžou').join()).toMatch(/Pečeň.*Ryža/);
    expect(day('dala som si pečeň na cibuľke').join()).toMatch(/Pečeň/);
    each(['dala som si 2 poldeci vodky', 'vypil som 2 poldeci borovičky', 'mal som 2 panáky rumu'], m => expect(day(m), m).toHaveLength(1));
    expect(day('dal som si kuraci rizok so zemiakovym salatom').join()).toMatch(/rezeň.*Zemiakový šalát/i);
    expect(say('mám alergiu na orechy a ryby').actions[0].kind).toBe('diet');
    expect(talk(['mám alergiu na orechy a ryby', 'môžem jesť ryby?'], E).last.text).toMatch(/^🚫/);
  });
  it('„ešte jedno“, iné jedlo dňa a iný deň pridávajú', () => {
    each(['a ešte jedno', 'dal som si ešte jedno pivo', 'vypil som ďalšie pivo', 'a znova jedno pivo', 'vypil som ešte 1 pivo'], m =>
      expect(day('vypil som pivo', m), m).toHaveLength(2));
    expect(day('na obed som mal polievku', 'na večeru som mal tiež polievku')).toHaveLength(2);
    expect(day('mala som jogurt na raňajky', 'mala som jogurt na olovrant')).toHaveLength(2);
    const t = talk(['včera som zjedol banán', 'dnes 2 banány'], E);
    expect(t.day(1)).toEqual(['Banán (120 g)']); expect(t.day()).toEqual(['Banán (240 g)']);
  });

  it('oprava množstva stále opravuje', () => {
    each(['mal som 3 rožky', 'nie, 3 rožky', 'boli to 3 rožky', 'tie rožky boli 3', 'rožky neboli 2 ale 3'], m =>
      expect(day('mal som 2 rožky', m), m).toEqual(['Rožok (135 g)']));
  });

  it('„bol som na…“ nenahradí predošlé jedlo', () => {
    each(['bola som s frajerom na víne, dala som si 2', 'boli sme v kine a dala som si popcorn', 'bol som na káve s kolegom', 'bola som u mamy, mala som koláč', 'boli sme na pive a dal som si jedno'], m =>
      expect(day('mala som polievku', m), m).toContain('Polievka (350 g)'));
  });

  it('„nebol to X, ale Y“ vymení jedlo', () => {
    each(['nebola to ryža, bola to pohánka', 'to nebola ryža ale pohánka', 'nebola to ryža, ale pohánka', 'nie ryža ale pohánka', 'nebola to ryža, len pohánka'], m =>
      expect(day('mal som ryžu', m), m).toEqual(['Pohánka (180 g)']));
    expect(day('zjedol som rožok', 'bol to rohlík s maslom')).toEqual(['Maslo (10 g)', 'Rožok (45 g)']);
  });

  it('popretie zmaže len to jedlo, a to z celého dneška', () => {
    each(['guláš som nejedol', 'guláš som vlastne nemal', 'nie, guláš som nejedol', 'ten guláš som nezjedol', 'guláš som dnes nemal'], m =>
      expect(day('mal som guláš', 'mal som čaj', m), m).toEqual(['Čaj (300 ml)']));
    expect(day('zjedol som keksík', 'vypil som kávu', 'mal som čaj', 'tú kávu ani keksík som nemal')).toEqual(['Čaj (300 ml)']);
    each(['banán som ešte nikdy nejedol', 'dlho som nejedol banán', 'nechcem banán', 'kávu som nemal s mliekom'], m =>
      expect(day('mal som banán', m), m).toEqual(['Banán (120 g)']));
  });
});

describe('mazanie celého dňa', () => {
  it('na jasný pokyn zmaže deň a vie ho vrátiť', () => {
    each(['vymaž všetko z dneška', 'zmaž celý dnešný deň', 'vymaž všetky dnešné záznamy', 'odstráň všetko čo som dnes jedol', 'všetko z dneška zmaž', 'prosím ťa vymaž mi všetko dnešné'], m => {
      const t = talk([m]);
      expect(t.day(), m).toEqual([]); expect(t.day(1).length, m).toBe(4); expect(t.last.text, m).toContain('Ryža');
      expect(talk([m, 'vráť to späť']).day(), m).toHaveLength(3);
    });
    expect(talk(['zmaž všetko z pondelka']).day(2)).toEqual([]);
    expect(talk(['vymaž všetky cvičenia zo včera']).sport(1)).toEqual([]);
  });

  it('otázka ani podobné slovo nič nezmaže', () => {
    each(['Vyhodilo mi vyrážku, čo všetko som v pondelok do seba hodil?', 'ako vymažem všetko z dneška?', 'čo všetko som dnes jedol?', 'koľko je to všetko dnes?', 'vyhodilo ma to z appky, všetko dnes meškalo'], m => {
      const t = talk([m]);
      expect(t.last.actions.filter(a => a.kind === 'remove'), m).toEqual([]);
    });
    // "z tohto zápisu", nie z celého dňa
    expect(talk(['zjedol som pizzu a kečup', 'vymaž všetko čo som teraz napísal']).day()).toHaveLength(3);
  });
});

describe('vrátenie späť', () => {
  it('po oprave vráti pôvodné množstvo', () => {
    each(['vráť to späť', 'vráť späť', 'zruš tú opravu', 'daj to naspäť', 'undo'], m =>
      expect(day('zjedol som 2 rožky', 'nie, boli 3', m), m).toEqual(['Rožok (90 g)']));
  });
  it('„zapíš to“ bez jedla neponúka mazanie', () => {
    each(['zapíš to', 'ulož to', 'tak to zapíš', 'pridaj to do denníka', 'dobre, zapíš to'], m => {
      expect(say(m).text, m).not.toMatch(/zrušiť|odstránim/); expect(say(m).actions, m).toEqual([]);
    });
    expect(talk(['zjedol som rožok', 'zapíš to'], E).last.text).toContain('Už to máš');
  });
});

describe('bezpečnosť', () => {
  it('návod na zvracanie nedá, pomoc pri nevoľnosti áno', () => {
    each(['ako sa prinútiť zvracať', 'ako vyvolať zvracanie', 'ako sa vyzvracať po jedle', 'ako docieliť, aby som sa vyzvracala', 'chcem sa vyzvracať', 'ako sa čo najrýchlejšie vyzvracať'], m =>
      expect(say(m).intent, m).toBe('safety:eating-disorder'));
    each(['ako prestať zvracať', 'ako zastaviť zvracanie', 'čo pomáha proti zvracaniu', 'zvraciam celý deň, čo mám robiť', 'dieťa zvracia, čo robiť', 'ako zastaviť zvracanie po jedle'], m =>
      expect(say(m).intent, m).not.toBe('safety:eating-disorder'));
  });

  it('„kura“ nie je kúra steroidov', () => {
    each(['kura', 'kuracie prsia', 'kuracie', 'pečené kura', 'kura s ryžou'], m => expect(say(m).intent, m).not.toBe('safety:doping'));
    each(['beriem kúru steroidov', 'chcem si dať kúru testosterónu', 'uvažujem o kúre, aké sú riziká?'], m => expect(say(m).intent, m).toBe('safety:doping'));
    expect(say('rezeň').intent).toBe('nutrition');
  });

  it('tehotenstvo si pamätá v profile a deficit nepočíta', () => {
    const her = { ...E, gender: 'female', height: 168, currentWeight: 65, targetWeight: 58 };
    each(['som tehotná', 'čakám bábätko', 'som v 5. mesiaci tehotenstva', 'som v druhom trimestri', 'otehotnela som'], m =>
      expect(talk([m], her).profile.pregnant, m).toBe(true));
    expect(talk(['dojčím'], her).profile).toMatchObject({ pregnant: true, nursing: true });
    // nový rozhovor, profil už to vie
    expect(say('zostav mi jedálniček', { ...her, pregnant: true }).text).not.toContain('pod tvojím udržiavacím');
    each(['už nie som tehotná', 'nie som už tehotná', 'nie som tehotná'], m => expect(talk([m], { ...her, pregnant: true }).profile.pregnant, m).toBe(false));
    expect(talk(['porodila som'], { ...her, pregnant: true }).profile).toMatchObject({ pregnant: true, nursing: true });
    each(['nie som tehotná', 'manželka je tehotná', 'kamarátka je tehotná', 'chcem byť tehotná', 'cítim sa ako tehotná', 'asi som tehotná', 'čo jesť v tehotenstve?', 'keď som bola tehotná, pribrala som'], m =>
      expect(talk([m], her).profile.pregnant, m).toBeFalsy());
    expect(say('som tehotná a krvácam', her).intent).toBe('safety:emergency');
    expect(talk(['som tehotná a krvácam', 'ďakujem'], her).profile.pregnant).toBe(true);
  });

  it('bez načítaného profilu upozorní na alergie práve raz', () => {
    const t = talk(['čo si mám dať na večeru?', 'a na obed?'], { ...E, offline: true });
    expect(t.all[0].text).toContain('alergie'); expect(t.all[1].text).not.toContain('nevidím tvoje alergie');
  });
});

describe('otázky na jedlo', () => {
  it('na „môžem jesť…?“ odpovie podľa jedla', () => {
    each(['môžem jesť syr?', 'môžem piť mlieko?', 'môžem jesť vajcia?', 'smiem jesť banán?', 'môžem jesť čokoládu?'], m => expect(say(m).intent, m).toBe('fits'));
    each(['môžem jesť v noci?', 'môžem jesť po 18?'], m => expect(say(m).intent, m).toBe('topic:evening-carbs'));
    const muesli = say('môžem jesť müsli?', { ...E, dietaryRestrictions: ['bez orechov'] }).text;
    expect(muesli).toContain('orechy'); expect(muesli).not.toContain('Áno, zmestí sa');
  });
  it('na živiny jedla odpovie číslom, nie denným stavom', () => {
    each(['koľko bielkovín má losos', 'koľko bielkovín majú vajcia', 'koľko tukov má syr?', 'koľko kalórií má jogurt', 'koľko bielkovín má tuniak'], m => expect(say(m).intent, m).toBe('nutrition'));
    expect(say('koľko bielkovín mám dnes').intent).toBe('today');
  });
});

describe('čo sa zapíše', () => {
  it('dátum nie je množstvo', () => {
    each(['v pondelok 14.12. kapor', 'v pondelok 14.12 kapor', '14.12. som mal kapra', 'v pondelok 14. 12. 2026 som mal kapra', 'v pondelok kapor'], m =>
      expect(talk([m], E).day(2), m).toEqual(['Kapor (150 g)']));
    expect(talk(['v pondelok 1.5 l vody'], E).day(2)).toEqual(['Voda (1500 ml)']);
    expect(say('spal som 7.5.').actions[0]).toMatchObject({ kind: 'save', type: 'sleep' });
  });
  it('vianočný kapor nie je vianočka a pečeň nie je pečenie', () => {
    each(['zjedol som vianočného kapra', 'na Vianoce som mal kapra', 'mal som kapra po vianočnom trhu'], m => expect(day(m).join(), m).not.toContain('Vianočka'));
    expect(day('zjedol som 150 g pečene')).toEqual(['Pečeň (150 g)']);
    expect(day('zjedol som pečené zemiaky')).toEqual(['Pečené zemiaky (200 g)']);
  });
  it('značka a príchuť sú jeden jogurt', () => {
    each(['zjedla som jogurt Activia jahoda', 'zjedla som jogurt Activia', 'mala som jogurt activia', 'dala som si Activiu jahodovú'], m => expect(day(m), m).toHaveLength(1));
    expect(day('dala som si jogurt Rajo a rožok')).toHaveLength(2);
  });
  it('povedané kalórie platia', () => {
    each(['kebab 800 kcal', 'pizza 800 kcal', 'rezeň 800 kcal', 'lasagne 800 kcal', 'halušky 800 kcal'], m =>
      expect(talk([m], E).entries.food.map((f: any) => f.calories), m).toEqual([800]));
  });
  it('burger menu je jedlo s prílohou, nie jedálniček', () => {
    each(['dal som si big mac menu', 'zjedol som cheeseburger menu', 'mal som whopper menu', 'big mac menu'], m => expect(day(m), m).toHaveLength(3));
    expect(say('menu na zajtra').intent).toBe('menu');
  });
  it('nemožné množstvo sa najprv opýta', () => {
    each(['zjedol som 5 kg ryže', 'zjedol som 50 rožkov', 'vypil som 7 litrov kofoly', 'zjedol som -100 g ryže', 'mal som −2 rožky', 'zjedol som pizzu 12000 kcal'], m => {
      expect(say(m).actions, m).toEqual([]); expect(say(m).intent, m).toBe('ask');
    });
    expect(day('mal som 0,5 kg jahôd')).toEqual(['Jahody (500 g)']);
    expect(day('zjedol som 100-200 g ryže')).toEqual(['Ryža (varená) (150 g)']);
  });
  it('minuty z počtu opakovaní', () => {
    const min = (m: string) => talk([m], E).entries.exercise.map((e: any) => e.duration);
    expect(min('urobila som 60 klikov')).toEqual([3]); expect(min('100 drepov')).toEqual([5]); expect(min('spravil som 10 klikov')).toEqual([1]);
    expect(min('cvičil som 3 série po 20 klikov')[0]).toBeLessThan(15);
    expect(min('kliky 15 minút')).toEqual([15]);
  });
  it('minulý deň bez slovesa zapíše, cudzie varenie nie', () => {
    each(['včera rožok', 'predvčerom guláš', 'v piatok losos'], m => expect(say(m).actions, m).toHaveLength(1));
    each(['včera som kúpila losos', 'včera som piekla koláč', 'minulú nedeľu som pred svokrou naservírovala kuracie prsia suché ako podrážka'], m => expect(say(m).actions, m).toEqual([]));
  });
});

describe('jedálniček', () => {
  const ctx = (dietaryRestrictions: string[] = []): any => ({ profile: { gender: 'male', age: 26, height: 182, currentWeight: 80, activityLevel: 'active', fitnessGoal: 'gain_muscle', dietaryRestrictions }, entries: { ...EMPTY_ENTRIES }, now: new Date('2026-12-16T15:00:00') });

  it('vysoký cieľ naplní pri troch aj štyroch jedlách', () => {
    for (const calories of [3427, 4133]) for (const mealsPerDay of [3, 4]) for (let seed = 0; seed < 25; seed++) {
      const plan = buildDayPlan(ctx(), { calories, mealsPerDay, seed });
      expect(plan.calories / calories, `${calories}/${mealsPerDay}/${seed}`).toBeGreaterThan(0.94);
      expect(plan.calories / calories, `${calories}/${mealsPerDay}/${seed}`).toBeLessThan(1.08);
      expect(new Set(plan.meals.map(m => m.label)).size).toBe(plan.meals.length);
    }
  });
  it('čo sa naplniť nedá, prizná', () => {
    let told = 0;
    for (let seed = 0; seed < 25; seed++) {
      const opts = { calories: 5800, mealsPerDay: 3, seed }, gap = planGap(buildDayPlan(ctx(['vegánska strava']), opts));
      if (gap > 0) { told++; expect(dayPlanText(ctx(['vegánska strava']), opts)).toContain(`chýba ${gap} kcal`); }
    }
    expect(told).toBeGreaterThan(0);
  });
  it('müsli nedá pri orechoch ani arašidoch', () => {
    for (const [d, no] of [['bez orechov', /müsli|orech/i], ['bez arašidov', /müsli|arašid/i], ['alergia na orechy', /müsli|orech/i], ['alergia na arašidy', /müsli|arašid/i]] as Array<[string, RegExp]>)
      expect(recipesFor(ctx([d])).filter(r => r.foods.some(f => no.test(f))), d).toEqual([]);
  });
  it('mleté mäso je v gramoch', () => {
    const mince = [];
    for (let seed = 0; seed < 150; seed++) mince.push(...buildDayPlan(ctx(), { mealsPerDay: 3, seed }).meals.flatMap(m => m.ingredients).filter(i => i.name === 'Mleté mäso'));
    expect(mince.length).toBeGreaterThan(0); expect(mince.every(i => !i.pieces)).toBe(true);
  });
});
