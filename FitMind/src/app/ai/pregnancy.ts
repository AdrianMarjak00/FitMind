import { WAITING, justBorn } from './acute';
import { CoachContext } from './context';
import { healthTold } from './health';
import { norm, tokens } from './text';

/** Čo sa z rozhovoru zapíše do profilu o tehotenstve a dojčení. Do profilu ide len to, čo žena naozaj oznámila. */

export type Ended = 'pregnant' | 'nursing' | '';
export interface Baby { fields: Record<string, unknown>; text?: string; /** neistota: "som tehotná?" */ maybe?: boolean; }

const CHILD = '(?:babatk\\w*|dieta\\b|dietatk\\w*|babo\\b|drobc\\w*)';
/** "mala som interrupciu", nie "je interrupcia legálna?" */
const ENDED = '\\b(?:mala|bola|prekonala|absolvovala|isla) som (?:\\w+ ){0,3}?(?:interrupci|umel\\w* prerus|prerusen\\w* tehot)\\w*|\\bsom (?:\\w+ )?(?:mala|bola|po) (?:\\w+ ){0,3}?(?:interrupci|umel\\w* prerus|prerusen\\w* tehot)\\w*|\\bpo interrupcii\\b';
const LOSS = new RegExp(`${ENDED}|\\bmimomaternicov\\w*|\\bmam za sebou (?:\\w+ )?potrat\\b|\\bpo potrate\\b|\\bzlyhalo (?:\\w+ ){0,3}?srdiecko|\\bsrdiecko (?:\\w+ ){0,4}?(?:zlyhalo|prestalo|dobilo|uz nebije)|\\bpotratil\\w*|\\b(?:mala|prezila|prekonala) som (?:\\w+ )?potrat\\b|\\bsom (?:mala|prezila|prekonala) (?:\\w+ )?potrat\\b|\\b(?:spontann|samovoln|zamlknut)\\w* (?:potrat|tehotenstv)\\w*|\\b(?:prisla|prisli) (?:som|sme) (?:\\w+ )?o (?:\\w+ )?(?:${CHILD}|tehotenstvo)|\\bo (?:\\w+ )?${CHILD} (?:som|sme) (?:\\w+ )?pris(?:la|li)\\b|\\b(?:stratila som|stratili sme|som stratila|sme stratili) (?:\\w+ )?(?:${CHILD}|tehotenstvo)|\\b(?:babatk\\w*|dieta|plod) (?:mi |nam |v brusku )*(?:zomrel\\w*|umrel\\w*)`);
const LONG_AGO = /\b(?:pred (?:\w+ )?(?:rok\w*|mesiac\w*)|vlani|kedysi|v minulosti|minuly rok|raz som)\b/;
const THEIRS = /\b(?:sestra|sestre|kamaratk\w*|kamosk\w*|manzelk\w*|zena|dcera|svagrin\w*|kolegyn\w*|frajerk\w*|priatelk\w*|sesternic\w*|susedk\w*|mama)\b/;
export const lostBaby = (t: string): boolean => LOSS.test(t) && !LONG_AGO.test(t) && !(THEIRS.test(t) && !/\bsom\b/.test(t));

const NEGATIVE = (t: string, on: boolean) => /\btest\w*/.test(t) && /\bnegativn\w*/.test(t) && (/\btehot/.test(t) || on && !/\b(?:covid|antigen|krv|drog|chripk)\w*/.test(t));
/** Čo práve skončilo: tehotenstvo alebo dojčenie. */
export function ended(t: string, on: boolean): Ended {
  if (/\bnie som (?:uz |ani )?tehotn|\bporodila som\b|\bsom (?:uz )?porodila\b|\bnecakam(?:e)? (?:uz |ziadne )?(?:babatk|dieta|babo|drobc)/.test(t) || NEGATIVE(t, on)) return 'pregnant';
  return /\b(?:uz )?(?:nedojcim|nekojim)\b|\b(?:dojcit|kojit) som (?:uz )?prestala\b|\bprestala som (?:uz )?(?:dojcit|kojit)\b|\b(?:odstavila som|som (?:uz )?odstavila|odstavili sme) (?:uz |nase |nasu |moje |mojho )*(?:mal\w*|diet\w*|babatk\w*|syn\w*|dcer\w*|drobc\w*)/.test(t) ? 'nursing' : '';
}

/** "som v 20 týždni": o diéte ani programe reč nie je */
const WEEK = /\bsom (?:uz |teraz |prave |momentalne )?v (\d{1,2}|\w+om) (tyzdni|mesiaci)\b/;
export function weekOf(t: string, ctx: CoachContext): string {
  const m = WEEK.exec(t);
  if (!m || ctx.profile?.gender === 'male' || /\b(?:diet|program|plan|tren|cvic|chud|schud|vyzv|kurz|post|skol|prac|robot|rekonval|liec|challeng|keto|po )\w*/.test(t)) return '';
  const n = +m[1];
  return n && (n > (m[2] === 'mesiaci' ? 9 : 42) || m[2] === 'tyzdni' && n < 3) ? '' : m[0];
}

const TOLD = /\bsom (?:\w+ ){0,3}?(?:tehotn|gravid|tehul|v tehu|v druhom stave)\w*|\bsom (?:\w+ )?v [\w.]+ (?:mesiaci|tyzdni|trimest\w*)|\botehotnela som\b|\bsom otehotnela\b|\bmoj\w* tehotenstv|\b(?:dojcim|kojim)\b|\bsom (?:\w+ )?(?:po porode|sestonedel\w*)|^(?:tehotna|gravidna)\b/;
const UNSURE = /\b(?:asi|mozno|myslim ze|bojim sa ze|co ak|ak|ked|keby|by|ako) (?:uz )?som\b|\b(?:bola|budem) (?:som )?(?:\w+ )?tehotn|\b(?:som|ked) (?:\w+ )?bola (?:\w+ )?tehotn/;
const MAYBE = /\b(?:nie som si (?:\w+ )?ist\w*|neviem|netusim|zist\w*|nevedela som) (?:\w+ )?ci (?:(?:uz|nie|nahodou|vobec) )*(?:som|nie som)? ?(?:(?:uz|nahodou|vobec) )*tehotn|\bsom (?:\w+ )?tehotn\w* (?:alebo|ci)\b/;
/** "som tehotná?" sa pýta, "som tehotná, môžem jesť syr?" oznamuje */
function wonders(message: string, t: string): boolean {
  if (MAYBE.test(t)) return true;
  return (message.match(/[^,;.!?\n]*\?/g) || []).map(norm).some(q => /\b(?:tehotn|gravidn)/.test(q) && /^(?:(?:a|ale|prosim|co|ze|teda|ci) )*(?:nie )?(?:som|mozem byt|mohla by som byt|nebudem)\b/.test(q) && !/\b(?:mozem (?!byt)|smiem|kolko|ako|da sa|mam|treba)/.test(q));
}

const RESUME = /\b(?:chcem|chcela by som|mozeme|mozes|mozem|som pripravena) (?:\w+ ){0,3}?(?:pokracovat|chudnut|schudnut|zacat|pocitat)\b.*\b(?:normalne|dalej|znova|zase|zas|opat|ako predtym)\b|\b(?:chcem|mozeme|mozem) (?:\w+ ){0,3}?(?:normalne|dalej|znova|zase|zas|opat|ako predtym)\b.*\b(?:pokracovat|chudnut|schudnut|zacat|pocitat)\b|\b(?:pocitaj|rataj|zapni) (?:\w+ ){0,2}?(?:normalne|znova|zase|zas|opat)\b/;

/** `text` je hotová odpoveď, inak sa odpovedá na zvyšok správy. */
export function pregnancyChange(message: string, full: string, over: Ended, ctx: CoachContext): Baby | null {
  const p = ctx.profile || {}, on = !!p['pregnant'], nursing = on && !!p['nursing'], lost = !!p['recovering'], short = tokens(full).length <= 9, man = p['gender'] === 'male', own = !man || /\b(?:mala|bola|prekonala|absolvovala|isla|potratila) som\b|\bsom (?:\w+ )?(?:mala|bola|prekonala|absolvovala|potratila)\b|\bmam za sebou\b/.test(full);
  const off = { pregnant: false, nursing: false, ...(lost ? { recovering: false } : {}) };
  if (lostBaby(full)) {
    const text = '💚 Je mi to veľmi ľúto. Nie je to tvoja vina a nemusíš teraz nič zvládať ani plniť.\n\n' +
      '  • objednaj sa ku **gynekológovi**, nech ťa skontroluje, ak si u neho ešte nebola\n  • pri silnom krvácaní, horúčke, veľkej bolesti brucha alebo keď sa ti točí hlava, volaj hneď **155**\n  • s cvičením počkaj, kým ti ho nepovolí; jedz pravidelne a oddychuj, ako potrebuješ. Keď ti bude ťažko, Linka dôvery Nezábudka **0800 800 566** je nonstop a zadarmo\n\n';
    // o ukončení tehotenstva nehovorí ako o strate, nevie, ako to žena prežíva
    if (own && new RegExp(ENDED).test(full)) return { fields: { pregnant: true, nursing: false, recovering: true }, text: '💚 Ďakujem, že mi to píšeš. Dopraj si teraz pokoj, nemusíš nič zvládať ani plniť.\n\n  • choď na kontrolu ku **gynekológovi** v termíne, ktorý ti dali; ak žiadny nemáš, objednaj sa\n  • pri silnom krvácaní, horúčke, veľkej bolesti brucha alebo keď sa ti točí hlava, volaj hneď **155**\n  • s cvičením počkaj, kým ti ho nepovolí, dovtedy stačí krátka chôdza; jedz pravidelne a pi\n  • keď ti bude ťažko, Linka dôvery Nezábudka **0800 800 566** je nonstop a zadarmo\n\nDeficit ti teraz počítať nebudem. Keď budeš chcieť pokračovať ako predtým, napíš mi „chcem pokračovať normálne“.' };
    return !own ? { fields: {}, text: '💚 Je mi to veľmi ľúto. Buďte teraz spolu a nič nemusíte zvládať hneď. Pri silnom krvácaní, horúčke alebo závratoch volajte **155**, kontrola u **gynekológa** je dôležitá, aj keď sa cíti dobre.\n\nKeď vám bude ťažko, Linka dôvery Nezábudka **0800 800 566** je nonstop a zadarmo, aj pre teba.' }
      : { fields: { pregnant: true, nursing: false, recovering: true }, text: `${text}Deficit ti teraz počítať nebudem. Keď budeš chcieť pokračovať ako predtým, napíš mi „chcem pokračovať normálne“.` };
  }
  if (wonders(message, full)) return { fields: {}, maybe: true, text: '🤰 To ti cez chat nepoviem, ukáže to **tehotenský test** z lekárne alebo **gynekológ**. Test je najspoľahlivejší od prvého dňa vynechanej menštruácie.\n\nKým to nevieš, nepi alkohol, nefajči a nedrž prísnu diétu. Pri silnej bolesti brucha alebo krvácaní volaj gynekológa alebo **155**.\n\nDo profilu som nič nezapísal. Keď to budeš vedieť isto, napíš mi „som tehotná“ alebo „nie som tehotná“.' };
  if (lost && RESUME.test(full)) return { fields: off, text: '💚 Dobre, denný cieľ ti počítam zase podľa profilu. Choď na to pomaly a cvičenie si nechaj odobriť **gynekológom**. Keby toho bolo veľa, stačí napísať a uberieme.' };
  if (over && on && short) {
    if (over === 'nursing') return nursing ? { fields: off, text: '✅ Dobre, dojčenie už nerátam a denný cieľ ti počítam zase podľa profilu. Ak chceš chudnúť, choď na to pomaly a najprv sa poraď s **lekárom**.' }
      : { fields: {}, text: '👍 Dobre, s dojčením nerátam. V profile máš tehotenstvo, preto ti deficit ďalej nepočítam. Ak už tehotná nie si, napíš mi „už nie som tehotná“.' };
    if (/\bporodil/.test(full)) return { fields: { pregnant: true, nursing: true }, text: '💚 Gratulujem! Teraz hlavne oddychuj a jedz pravidelne. Deficit ti zatiaľ nepočítam, telo sa hojí a pri dojčení potrebuje viac.\n\nAk nedojčíš, napíš mi „nedojčím“ a upravím to.' };
    return { fields: off, text: '✅ Dobre, tehotenstvo už nerátam a denný cieľ ti počítam zase podľa profilu. Ak dojčíš, napíš mi „dojčím“ a deficit ti počítať nebudem.' };
  }
  if (!on && over === 'pregnant' && short && !/\bporodil/.test(full) && !/\?/.test(message)) return { fields: {}, text: '👍 Dobre, s tehotenstvom nerátam.' };
  const later = ctx.memory?.baby;
  if (later && (!on || later['recovering'] && !lost)) return { fields: later };
  if (man && WAITING.test(full)) return short && /\bcakame\b/.test(full) && !/\?|\b(?:co|ako|kolko|mozem\w*)\b/.test(`${message} ${full}`) ? { fields: {}, text: '💚 Gratulujem vám! Tvoj denný cieľ sa tým nemení. Ak bude appku používať aj budúca mama, nech si založí vlastný profil a napíše mi „som tehotná“.' } : null;
  const week = weekOf(full, ctx);
  if (week && !on) {
    const fields = { pregnant: true, nursing: false };
    return short && !/\?/.test(message) && !/\btehot/.test(full) ? { fields, text: '🤰 Rozumiem to tak, že si tehotná. Zapamätal som si to a deficit ti počítať nebudem, ani v ďalších rozhovoroch.\n\nJedz pravidelne, alkohol, surové mäso a nepasterizované syry vynechaj a koľko pribrať, ti povie **gynekológ**. Ak som to pochopil zle, napíš mi „nie som tehotná“.' } : { fields };
  }
  // "čo jesť v tehotenstve?" ani "asi som tehotná" sa do profilu nezapíše, stačí to na tento rozhovor
  const told = (TOLD.test(full) || WAITING.test(full) || !man && justBorn(full)) && !UNSURE.test(full) ? healthTold(full) : [], now = told.includes('pregnant') ? 'pregnant' : told.includes('nursing') ? 'nursing' : '';
  if (!now || on && !lost && nursing === (now === 'nursing')) return null;
  return { fields: { pregnant: true, nursing: now === 'nursing', ...(lost ? { recovering: false } : {}) } };
}
