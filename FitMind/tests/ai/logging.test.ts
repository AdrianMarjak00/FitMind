import { describe, expect, it } from 'vitest';
import { CoachContext } from '../../src/app/ai/context';
import { EngineResult, respond } from '../../src/app/ai/engine';

/** Vety od nezávislých testerov, ktorí kód nevideli. Kontroluje sa, čo naozaj skončí v denníku. */

const now = new Date('2026-05-13T19:00:00');
interface Row { type: string; data: any; }

/** Prehrá rozhovor aj s ukladaním a vráti, čo je na konci v denníku. */
function talk(...messages: string[]): { rows: Row[]; last: EngineResult } {
  let rows: Row[] = [], id = 0, last!: EngineResult;
  let lastBatch: any, memory: any, pending: any;
  for (const message of messages) {
    const of = (type: string) => rows.filter(r => r.type === type).map(r => ({ ...r.data }));
    const ctx: CoachContext = {
      profile: { gender: 'female', age: 32, height: 168, currentWeight: 65, targetWeight: 60, activityLevel: 'moderate', fitnessGoal: 'lose_weight' },
      entries: { food: of('food'), exercise: of('exercise'), weight: [], mood: [], sleep: [], stress: [] }, now, lastBatch, memory, pending
    };
    last = respond(message, ctx);
    const saved: Row[] = [];
    for (const a of last.actions as any[]) {
      if (a.kind === 'undo' && lastBatch) rows = rows.filter(r => !lastBatch.some((b: Row) => b.data === r.data || b.data.id === r.data.id && r.data.id));
      if (a.kind === 'remove') rows = rows.filter(r => r.data.id !== a.id);
      if (a.kind === 'save') { const row = { type: a.type, data: { ...a.data, id: `r${++id}`, timestamp: a.data.date || now } }; rows.push(row); saved.push(row); }
    }
    if (last.actions.some((a: any) => a.kind === 'save' || a.kind === 'undo')) lastBatch = saved.length ? saved : undefined;
    memory = last.memory; pending = last.pending;
  }
  return { rows, last };
}
const names = (...messages: string[]) => talk(...messages).rows.map(r => r.data.name as string).sort();
const day = (r: Row) => { const d = new Date(r.data.date || r.data.timestamp); return Math.round((new Date(2026, 4, 13).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000); };

describe('zapisovanie jedla', () => {
  it.each([
    // kto to jedol
    ['na obed som mala halusky a syn si dal rezen s hranolkami', ['Bryndzové halušky (350 g)']],
    ['synovi som dala jablko a ja som mala hrušku', ['Hruška (160 g)']],
    ['ja som mala polievku a manžel guláš', ['Polievka (350 g)']],
    ['dal som si bryndzové halušky a kamarát pirohy', ['Bryndzové halušky (350 g)']],
    ['kamarát mal burger a ja pizzu', ['Pizza (350 g)']],
    ['dneska som zjedol pol pizze, druhu polku zjedol brat', ['Pizza (175 g)']],
    // čo sa nestalo
    ['mal som ísť na bicykel, ale pršalo', []],
    ['cvičil by som, ale nemám čas', []],
    ['skoro som si dal čokoládu ale odolal som', []],
    ['dnes ráno som nemal kašu ale praženicu z 3 vajec', ['Praženica (180 g)']],
    ['dal som si halušky, ale nie bryndzové, s kapustou', ['Strapačky s kapustou (350 g)']],
    ['dnes ráno som si dala kašu, nie ovsenú, ale krupicovú', ['Krupicová kaša (300 g)']],
    ['zjedol som tri štvrtiny pizze a zvyšok bude na zajtra', ['Pizza (263 g)']],
    // zlomky a balenia
    ['zjedol som štvrtinu pizze', ['Pizza (88 g)']],
    ['zjedol som dve tretiny pizze', ['Pizza (235 g)']],
    ['zjedol som polovicu hranoliek', ['Hranolky (65 g)']],
    ['zjedol som pol chleba', ['Chlieb (400 g)']],
    ['zjedol som čipsy, celé balenie 150 g', ['Čipsy (150 g)']],
    ['a lentilky jedno balenie', ['Lentilky (38 g)']],
    ['zjedol som pol balenia keksov', ['Keksy (50 g)']],
    // gramy na správnom mieste
    ['večera bola 150 g kuracie, nie 250', ['Kuracie prsia (150 g)']],
    ['dal som si losos na masle 200g', ['Losos (200 g)', 'Maslo (10 g)']],
    ['mal som ryžu basmati 70 g', ['Ryža (varená) (70 g)']],
    ['dal som si kurací rezeň prírodný 180g', ['Kuracie prsia (180 g)']],
    ['grécky jogurt 0% 200 g, med 20 g', ['Grécky jogurt, light (200 g)', 'Med (20 g)']],
    ['večeral som kurča kung pao s ryžou, asi pol kila to malo celé', ['Ryža (varená) (170 g)', 'Čína (mäso so zeleninou) (330 g)']],
    ['bryndzový chlieb s cibuľkou, 3 krajce, a žinčica 2 dl', ['Chlieb s bryndzou (240 g)', 'Cibuľa (80 g)', 'Žinčica (200 ml)']],
    // druh, nie jedlo navyše
    ['zjedol som celé balenie kuracej šunky (100 g) a k tomu 4 plátky eidamu', ['Syr eidam (80 g)', 'Šunka (100 g)']],
    ['kuracia nátierka a 2 rožky', ['Nátierka (40 g)', 'Rožok (90 g)']],
    ['ovsená kaša s banánom a škoricou, 45 g vločiek, 150 ml mlieka, pol banána', ['Banán (60 g)', 'Mlieko (150 ml)', 'Ovsené vločky (45 g)']],
    // vynechané slovo
    ['deti mali na veceru parky, ja som si dala jeden s horcicou a rozkom', ['Horčica (15 g)', 'Párky (50 g)', 'Rožok (45 g)']],
    ['žena mi zabalila do práce rezne s chlebom, zjedol som dva rezne a jeden krajec, zvyšný rezeň som dal kolegovi', ['Chlieb (50 g)', 'Vyprážaný rezeň (300 g)']],
    ['Upiekla som bábovku a neodolala som, zjedla som z nej dva krajčeky.', ['Bábovka (160 g)']],
    ['mau som gulas s knedlikma a dve piva v krcme', ['Guláš (300 g)', 'Knedľa (150 g)', 'Pivo (1000 ml)']],
    ['s manželom sme si dali jednu veľkú pizzu napoly a k tomu každý jedno pivo', ['Pivo (500 ml)', 'Pizza (245 g)']]
  ] as Array<[string, string[]]>)('%s', (message, expected) => expect(names(message)).toEqual([...expected].sort()));

  it('každý deň a každé jedlo dňa má vlastné záznamy', () => {
    const trip = talk('piatok: pizza, sobota: guláš, nedeľa: rezeň').rows;
    expect(trip.map(r => [r.data.name.split(' (')[0], day(r)])).toEqual([['Pizza', 5], ['Guláš', 4], ['Vyprážaný rezeň', 3]]);
    const meals = talk('včera som mala jogurt na raňajky a rezeň na obed').rows;
    expect(meals.map(r => [r.data.mealType, day(r)])).toEqual([['breakfast', 1], ['lunch', 1]]);
  });
});

describe('opravy v rozhovore', () => {
  it.each([
    [['dala som si horalku a kofolu', 'tú horalku nezapisuj, zjedol ju syn'], ['Kofola (500 ml)']],
    [['mal som hranolky a kolu', 'tie hranolky zjedol kamarát'], ['Cola (330 ml)']],
    [['zjedol som jogurt a jablko', 'jablko nezapisuj, zjedla ho dcéra'], ['Biely jogurt (150 g)']],
    [['včera na večeru som mala chlieb s maslom', 'nie, ten chlieb bol s masťou a cibuľou'], ['Chlieb (50 g)', 'Cibuľa (30 g)', 'Masť (10 g)']],
    [['zjedol som celú pizzu', 'vlastne sme mali aj tiramisu'], ['Pizza (350 g)', 'Tiramisu (130 g)']],
    [['mal som 3 palacinky s džemom', 'prepáč, boli 4 a s tvarohom'], ['Palacinky (280 g)', 'Tvaroh (60 g)']],
    [['mal som chlieb so syrom', 'ten syr bol tavený'], ['Chlieb (50 g)', 'Tavený syr (34 g)']],
    [['zjedla k tomu toast so syrom', 'bol to dvojitý toast'], ['Chlieb (100 g)', 'Syr eidam (40 g)']],
    [['mal som vločky 45 g a mlieko 150 ml', 'a miesto mlieka tam bola voda'], ['Ovsené vločky (45 g)', 'Voda (150 ml)']],
    [['zjedla som 1 žemľu', 'a tá žemľa bola grahamová'], ['Žemľa (60 g)']]
  ] as Array<[string[], string[]]>)('%s', (messages, expected) => expect(names(...messages)).toEqual([...expected].sort()));

  it('zmaže celé jedlo dňa a nič iné', () => {
    expect(names('na obed som mal guláš', 'na večeru som mal jogurt a chlieb', 'zmaž celú večeru')).toEqual(['Guláš (300 g)']);
    expect(names('na obed som mal guláš', 'na večeru som mal jogurt a chlieb', 'vymaž dnešný obed')).toEqual(['Biely jogurt (150 g)', 'Chlieb (50 g)']);
  });
});
