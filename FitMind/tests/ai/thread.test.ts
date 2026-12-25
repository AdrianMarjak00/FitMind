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

describe('bežné otázky', () => {
  it.each([
    ['večer strašne chrúmem čipsy pri telke, čo s tým mám robiť', /zvyk/], ['je 1200 kcal na deň pre mňa málo?', /udržanie váhy/],
    ['mám 62 rokov a chcela by som schudnúť, ale nemôžem behať lebo mám zlé koleno', /bez behu/], ['schudnem keď nebudem večerať?', /celý deň/],
    ['trénigový plán na 3 dni, cvičím doma s jednoručkami', /jednoručkami, 3×/], ['môžem dnes cvičiť keď som spal iba 7 hodín a včera behal?', /Áno, môžeš/],
    ['dal by som si gyros alebo kebab, čo je menšie zlo?', /najmenšie zlo/], ['po jedle ma páli záha, čo mám jesť', /záhy/],
    ['koľko mi dnes ostáva kalórií a bielkovín?', /kcal.*Bielkovín/s], ['porovnaj včerajšok s dneškom', /Včera a dnes/]
  ] as Array<[string, RegExp]>)('%s', (m, want) => { const r = reply(m); expect(r.text).toMatch(want); expect(saved(r)).toHaveLength(0); });
});
