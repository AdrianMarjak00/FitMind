import { describe, expect, it } from 'vitest';
import { talk } from './talk';

/** Otázky, ktoré dávajú zmysel len s predošlou odpoveďou, a pár bežných otázok z nezávislej skúšky. */
const reply = (...messages: string[]) => talk(messages).last;
const saved = (r: any) => r.actions.filter((a: any) => a.kind === 'save');

describe('niť rozhovoru', () => {
  it.each([
    [['čo na večeru, max 500 kcal', 'daj mi recept na to prvé'], /Suroviny.*Postup/s],
    [['čo na večeru?', 'koľko by mi potom ešte ostalo kalórií?'], /Po jedle z návrhov/],
    [['čo si dám na raňajky zajtra', 'a na obed?'], /Tipy na obed/],
    [['mohol by som si dať 100 g čokolády?', 'a keď si dám len polovicu?'], /50 g/],
    [['mám doma vajcia, špenát a kus syra, čo z toho', 'nemám panvicu, len rúru'], /180 °C/],
    [['bolia ma kolená pri drepe', 'a čo miesto toho?'], /mostík/],
    [['napíš mi jedálniček na zajtra do 1800 kcal bez mäsa', 'vymeň obed', 'sprav mi z toho nákupný zoznam'], /tento jedálniček/],
    [['na ruky s činkami čo cvičiť doma', 'a na chrbát?'], /Chrbát s jednoručkami/],
    [['mám chuť na sladké, čo s tým?', 'niečo teplé by bolo'], /kakao/],
    [['mám celiakiu, môžem jesť kuskus?'], /lepok/], [['mám celiakiu, môžem jesť kuskus?', 'a pohánku?'], /^✅/]
  ] as Array<[string[], RegExp]>)('%s', (messages, want) => {
    const r = reply(...messages); expect(r.text).toMatch(want); expect(saved(r)).toHaveLength(0);
  });
  it('„dal som si to prvé“ zapíše suroviny návrhu', () => expect(saved(reply('čo na večeru?', 'dal som si to prvé')).length).toBeGreaterThan(1));
});

describe('vety z poslednej slepej skúšky', () => {
  const foods = (...m: string[]) => saved(reply(...m)).map((a: any) => `${a.data.name || a.data.type} ${a.data.duration || a.data.calories}`).join('; ');
  it.each([
    [['A včera som sa prešla len pol hodinky.'], /30/], [['sushi set napoly s kolegyňou, ja som mal 8 ks'], /240 g/],
    [['redbull 250ml, normalny s cukrom'], /^[^;]*$/], [['kroky dnes 11 200 podla hodiniek'], /Ch[oô]dza/],
    [['stihla som 20 minút jogy, kým spal'], /^Joga 20$/], [['3 platky eidamu a hrst hrozna'], /Hrozno \(75 g\)/],
    [['daj mi trening na nohy doma bez cinky', 'hotovo, trvalo mi to 35 min'], /35/],
    [['Kým v televízii bežali ranné správy, šliapala som dvadsať minút na stacionárnom bicykli.'], /^Bicykel 20$/],
    [['mal som celu quattro formaggi'], /^Pizza/]
  ] as Array<[string[], RegExp]>)('%s', (m, want) => expect(foods(...m)).toMatch(want));
  it('dopísaný pondelok', () => expect(talk(['dopis mi este pondelok, na olovrant som mal jablko']).day(2).join()).toMatch(/Jablko/));
  it.each([
    [['zjedla som 100 g čipsov', 'prečo je to tak veľa?'], /tuk/], [['koľko mi dnes ostáva bielkovín?', 'a čím ich mám dohnať?'], /tvaroh/],
    [['Beriem lieky na tlak, mám ich prestať brať?'], /nevysadzuj/], [['kojím, nie je 2200 kcal málo?'], /500 kcal/],
    [['už týždne len plačem, nič ma neteší a mám pocit že som zlá mama'], /lekárovi alebo psychológovi/], [['dnes som plakala'], /mrzí/]
  ] as Array<[string[], RegExp]>)('%s', (m, want) => expect(reply(...m).text).toMatch(want));
});

describe('bežné otázky', () => {
  it.each([
    ['večer strašne chrúmem čipsy pri telke, čo s tým mám robiť', /zvyk/], ['je 1200 kcal na deň pre mňa málo?', /udržanie váhy/],
    ['mám 62 rokov a chcela by som schudnúť, ale nemôžem behať lebo mám zlé koleno', /bez behu/], ['schudnem keď nebudem večerať?', /celý deň/],
    ['trénigový plán na 3 dni, cvičím doma s jednoručkami', /jednoručkami, 3×/], ['môžem dnes cvičiť keď som spal iba 7 hodín a včera behal?', /Áno, môžeš/],
    ['dal by som si gyros alebo kebab, čo je menšie zlo?', /najmenšie zlo/], ['po jedle ma páli záha, čo mám jesť', /záhy/],
    ['koľko mi dnes ostáva kalórií a bielkovín?', /kcal.*Bielkovín/s], ['porovnaj včerajšok s dneškom', /Včera a dnes/]
  ] as Array<[string, RegExp]>)('%s', (m, want) => { const r = reply(m); expect(r.text).toMatch(want); expect(saved(r)).toHaveLength(0); });
});
