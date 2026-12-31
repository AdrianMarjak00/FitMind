import { describe, expect, it } from 'vitest';
import { added, talk } from './talk';

/** Opravy už zapísaných vecí od druhej skupiny testerov: mení sa existujúci záznam, nikdy nevznikne druhý. */

const TODAY = ['Kuracie prsia (150 g)', 'Ovsená kaša (300 g)', 'Ryža (varená) (200 g)'];

describe('oprava záznamu, ktorý už v denníku je', () => {
  it.each([
    [['dnes som mala kuracie prsia 200 gramov nie 150'], ['Kuracie prsia (200 g)', 'Ovsená kaša (300 g)', 'Ryža (varená) (200 g)']],
    [['tú ryžu z dnešného obeda oprav na 120 gramov'], ['Kuracie prsia (150 g)', 'Ovsená kaša (300 g)', 'Ryža (varená) (120 g)']]
  ])('%s', (messages, day) => { expect(talk(messages as string[]).day()).toEqual(day); });

  it('jedlo zo včera', () => {
    const r = talk(['tá včerajšia pizza bola len polovica']);
    expect(r.day(1)).toContain('Pizza (150 g)');
    expect(r.day(1)).toHaveLength(4);
    expect(r.day()).toEqual(TODAY);
  });

  it('množstvo a jedlo dňa jednej položky z viacerých', () => {
    const start = 'dneska rano rozok s maslom a sunkou, na desiatu jablko, obed segedin s knedlou a teraz horalka';
    const all = talk([start]).day().length;
    const r = talk([start, 'ta horalka bola až po obede okolo tretej', 'segedínu bolo málo, tak dvesto gramov']);
    expect(r.day()).toHaveLength(all);
    expect(r.day()).toContain('Segedínsky guláš (200 g)');
    expect(r.entries.food.find((e: any) => /^Horalk/.test(e.name)).mealType).toBe('snack');
  });

  it('pohyb: minúty, deň, vzdialenosť', () => {
    const start = 'bol som hodinu na bicykli a pol hodiny plával';
    expect(talk([start, 'to plávanie bolo len dvadsať minút']).sport()).toEqual(expect.arrayContaining(['Bicykel 60', 'Plávanie 20']));
    const moved = talk([start, 'bicykel presuň na včera']);
    expect(moved.sport()).toEqual(['Plávanie 30']);
    expect(moved.sport(1)).toEqual(expect.arrayContaining(['Beh 35', 'Bicykel 60']));
    expect(talk(['bola som behat 5 km za 32 minut', 'beh bol len 4 km']).sport()).toEqual(['Beh 32']);
    expect(talk(['cvicil som dnes hrudnik a biceps 50 min', 'bolo to vcera nie dnes']).sport()).toEqual([]);
  });

  it('nálada, stres a váha', () => {
    const r = talk(['mám sa dnes super, nálada 9 z 10, stres žiadny', 'no vlastne tá nálada skôr 7']);
    expect(r.entries.mood.map((e: any) => e.score)).toEqual([7]);
    expect(r.entries.stress.map((e: any) => e.level)).toEqual([1]);
    expect(talk(['vážil som sa v pondelok a bolo to 82,9', 'a dnes ráno 82,6']).entries.weight.slice(-2).map((e: any) => e.weight)).toEqual([82.9, 82.6]);
    expect(talk(['dneska som mal v robote strašný stres, šéf nadával, nálada pod psa']).entries.mood).toHaveLength(1);
  });

  it('omylom zapísaný tréning a mazanie ďalšej položky', () => {
    expect(talk(['včera som nebol behať, to som zapísal omylom']).sport(1)).toEqual([]);
    expect(talk(['prosim ta vymaz ten rozok zo vcera', 'a banán tiež']).day(1)).toEqual(['Bryndzové halušky (350 g)', 'Pizza (300 g)']);
  });

  it('výmena jedla', () => {
    expect(added('zjedol som jablko', 'vymaž jablko a daj namiesto neho hrušku')).toEqual(['Hruška (160 g)']);
    expect(added('kebab v žemli a cola zero 0,33', 'kebab bol v tortille')).toEqual(['Cola Zero (330 ml)', 'Kebab (350 g)']);
    expect(added('k raňajkám som mala ešte rožok', 'pardon, nebol to rožok ale bageta, asi 120 g')).toEqual(['Bageta (120 g)']);
    expect(added('dala som si kávu a croissant', 'nie croissant, bol to šatôčka s tvarohom').join()).toMatch(/tvarohový koláč/);
  });

  it('vráti späť zrušený zápis', () => {
    expect(added('mal som guláš a chlieb', 'zruš posledný zápis')).toEqual([]);
    expect(added('mal som guláš a chlieb', 'zruš posledný zápis', 'vrat to spat')).toHaveLength(2);
  });

  it('nič nemení, keď sa človek len pýta alebo radí', () => {
    for (const s of ['nohy mám ako z dreva od nedeľného tréningu, mám dnes ísť alebo počkať', 'bola tá včerajšia pizza veľa?', 'čo by som mal zmeniť na dnešnom obede?', 'ako mám upraviť tú ryžu, aby nebola lepkavá']) {
      const r = talk([s]);
      expect([s, r.day(), r.day(1).length, r.sport(1)]).toEqual([s, TODAY, 4, ['Beh 35']]);
    }
  });
});

describe('množstvá tak, ako ich ľudia hovoria', () => {
  it.each([
    ['vypil som 3x 0,5 pivo a 2 borovičky', ['Borovička (80 ml)', 'Pivo (1500 ml)']],
    ['dve kofoly 0,3 a langoš so syrom', ['Kofola (600 ml)', 'Langoš so syrom (220 g)']],
    ['mala som k tomu kofolu, trištvrte litra', ['Kofola (750 ml)']],
    ['vypil som vodu liter a pol', ['Voda (1500 ml)']],
    ['Dal som si dva Lipánky', ['Lipánek (160 g)']]
  ])('%s', (message, names) => { expect(added(message as string)).toEqual(names); });

  it('hlboký tanier je tej kapustnice, zvyšok zjedol brat', () => {
    const got = added('mamina navarila kapustnicu, dala som si plny hlboky tanier a k tomu krajec chleba, potom este medovnik kusok, no a brat zjedol zvysok');
    expect(got.map(n => n.replace(/ \(.*/, ''))).toEqual(['Chlieb', 'Kapustnica', 'Medovník']);
  });

  it('čas tam aj späť, hodina a pol', () => {
    expect(talk(['išiel som pešo do roboty 25 minút tam a 25 naspäť']).sport()).toEqual(['Chôdza 50']);
    expect(talk(['poobede sme boli s deťmi sánkovať asi hodinu a pol']).sport()).toEqual(['Sánkovanie 90']);
  });

  it('na slová, ktoré nie sú jedlom, sa nepýta', () => {
    for (const s of ['minulý piatok som si dal na obed vyprážaný syr s hranolkami', 'Počuj, zjedol som guláš', 'Hanbím sa, zjedla som celú pizzu']) expect(talk([s]).last.text).not.toMatch(/ešte nepoznám/);
  });
});

describe('to isté a to, čo sa nestalo', () => {
  it('zopakuje len pomenované jedlo', () => {
    expect(added('na olovrant rožok, taký istý ako včera').join()).toMatch(/^Rožok/);
    expect(added('dobré ráno, na raňajky ovsená kaša s čučoriedkami, tú istú čo včera').map(n => n.split(' (')[0])).toEqual(['Ovsená kaša', 'Čučoriedky']);
  });

  it.each(['chcel som ísť do fitka ale nakoniec som ostal doma na gauči', 'mal som ist na plavanie ale zrusili to', 'obed som dnes vynechal, nemal som čas', 'včera som nič nepil, žiadny alkohol'])('%s', message => {
    const r = talk([message]);
    expect(r.last.intent).toBe('ok');
    expect(r.day()).toEqual(TODAY);
    expect(r.sport()).toEqual([]);
  });

  it('plán sa zapíše, až keď sa stane', () => {
    expect(added('večer si dám asi kurací šalát')).toEqual([]);
    expect(added('večer si dám asi kurací šalát', 'tak som si ho dal, aj s krutónmi')).toEqual(['Krutóny (20 g)', 'Šalát s kuracím mäsom (350 g)']);
  });

  it('koľko som vypila', () => {
    expect(talk(['vypila som pol litra vody', 'a este dve deci dzusu', 'kolko som dnes vypila']).last.text).toMatch(/0,7 l/);
  });
});
