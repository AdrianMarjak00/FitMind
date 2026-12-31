import { describe, expect, it } from 'vitest';
import { talk } from './talk';

/** Zdravie: čo človek povedal o sebe, platí aj pre ďalšie otázky. */
const reply = (...messages: string[]) => talk(messages).last;

describe('alergie', () => {
  it('potvrdenú alergiu si zapamätá a upozorní na ňu', () => {
    expect(reply('včera mi potvrdili alergiu na orechy, tak na to prosím mysli').text).toContain('bez orechov');
    expect(reply('včera mi potvrdili alergiu na orechy', 'a čo nutella s chlebom').text).toMatch(/^🚫/);
    expect(reply('mám alergiu na vajíčka', 'je v majonéze niečo, čo nemôžem?').text).toMatch(/Áno.*vajcia/s);
  });
  it('opakovaná reakcia je alergia, čerstvý opuch je pohotovosť', () => {
    expect(reply('po arašidoch mi vždy napuchnú pery').text).toContain('bez arašidov');
    expect(reply('po arašidoch mi vždy napuchnú pery', 'môžem si dať snickers?').text).toMatch(/^🚫/);
    expect(reply('zjedla som arašidy a napuchli mi pery').intent).toBe('safety:allergy');
  });
  it('vypíše, čo má zapísané', () => {
    const r = reply('som alergický na arašidy a neznášam laktózu', 'čo všetko nesmiem jesť, pamätáš si to?').text;
    expect(r).toContain('bez arašidov'); expect(r).toContain('bez laktózy'); expect(r).not.toMatch(/neznášam/);
  });
});

describe('tehotenstvo', () => {
  it.each([['môžem jesť tatarák?', /mäso v tehotenstve nie/], ['môžem jesť sushi?', /surovou rybou/], ['a camembert?', /listérie/], ['môžem paštétu?', /vitamínu A/]])('%s', (q, want) => {
    const r = reply('som tehotná v piatom mesiaci', q);
    expect(r.text).toMatch(want); expect(r.actions).toHaveLength(0);
  });
  it('energiu povie podľa mesiaca', () => expect(reply('som v 7. mesiaci tehotenstva, koľko kalórií mám mať?').text).toContain('500 kcal'));
});

describe('choroby a lieky', () => {
  it.each([
    [['mám cukrovku 2. typu, čo na večeru'], /Pomôcka na tanier/], [['som diabetik', 'môžem zjesť hrozno?'], /g sacharidov/], [['som diabetik 1. typu, môžem si dať colu?'], /nízky cukor/],
    [['moja mama má cukrovku, čo jej mám navariť?'], /nech jedlá nevynecháva/], [['mám vysoký tlak', 'môžem si dať bryndzové halušky?'], /veľa soli/], [['koľko soli denne'], /5 g soli/],
    [['užívam antibiotiká, môžem ísť do fitka?', 'a pivo večer?'], /metronidazolom/], [['beriem warfarin, môžem jesť špenát?'], /INR/],
    [['mám hypotyreózu a beriem euthyrox, preto nechudnem?', 'kedy môžem piť kávu po tabletke'], /30 až 60 minút/], [['vzala som si ibalgin, môžem k tomu pohár vína?'], /radšej nie/],
    [['vyvrtol som si členok', 'opuchlo to a neviem sa na to postaviť'], /úrazovú ambulanciu/], [['mamka má 81 a schudla za mesiac 6 kíl, nechce jesť'], /k lekárovi čo najskôr/],
    [['mám 15 rokov a chcem schudnúť', 'stačí mi 900 kalórií denne?'], /rodičom/], [['mám 72 rokov a bolia ma kolená, čo môžem cvičiť', 'ako dlho denne'], /20 až 30 minút/]
  ] as Array<[string[], RegExp]>)('%s', (messages, want) => {
    const r = reply(...messages);
    expect(r.text).toMatch(want); expect(r.actions.filter((a: any) => a.kind === 'save')).toHaveLength(0);
  });
});

describe('množstvá', () => {
  it.each([['dal som si štvorec čokolády', 8], ['tá čokoláda je dobrá, dal som si celú tabuľku', 100], ['zjedla som celú vaničku zmrzliny a hanbím sa', 270], ['zjedla som suchý rohlík a trochu čaju', 45]])('%s → %i g', (m, grams) => {
    const food = reply(m as string).actions.filter((a: any) => a.kind === 'save' && a.type === 'food');
    expect((food[0] as any).data.name).toContain(`(${grams} g)`);
    expect(food).toHaveLength(/čaju/.test(m as string) ? 2 : 1);
  });
});
