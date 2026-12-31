import { OTHERS } from './clauses';
import { norm } from './text';

/**
 * Rozbor pokynu na mazanie: čo má zmiznúť, čo má ostať a čo k mazaniu nepatrí.
 * Maže sa len to, čo je v časti „drop“. Keď časť vety nedáva zmysel, tréner sa opýta.
 */
export const DELETE = /\b(?:zmaz|vymaz|odstran|zrus|vyhod|odober|skrtni|vyskrtni|zahod)\w*|\bdaj (?:to |ten |tu |tie )?prec\b/;
/** Len pokyn, nie rozprávanie: "zmaž", "vymazať", ale nie "kolega vyhodil pečivo" */
export const ORDER = /\b(?:zmaz|vymaz|odstran|zrus|vyhod|odober|skrtni|vyskrtni|zahod)(?:te|at|it|nut)?\b|\bdaj (?:to |ten |tu |tie )?prec\b/;
/** "nemaž ryžu", "nechcem vymazať všetko" */
const HOLD = /\b(?:nemaz|nezmaz|nevymaz|nevymazavaj|neodstran|nevyhadz|nevyhod|nezrus|neskrt)\w*|\bnechcem (?:\w+ ){0,2}?(?:zmazat|vymazat|mazat|odstranit|vyhodit|zrusit)\b/;
const LEAVE = /\b(?:nechaj|nechajme|nechat|ponechaj|ponechat|nech (?:\w+ )?(?:ostane|zostane|ostanu|zostanu)|(?:ma|musi) (?:o|zo)stat)\b/;
const BUT = 'okrem|okem|okrme|okrm|krome|mimo|az na|s vynimkou|vynimk\\w*', EXCEPT = new RegExp(`^(?:${BUT})\\b`), EXCEPT_WORD = new RegExp(`^ *(?:${BUT}) `), CUT = new RegExp(` *\\/ *| (?=(?:ale|len|iba|no|a|aj|${BUT})\\b)`);
const OTHER = /\b(?:som|sme|si|bol[aoi]?|je|su|bude|co|aby|ak|ked|mam|mal[aoi]?|uprav|oprav|zmen|nastav|(?:zjed|vypi|dojed|dopi)\w*l[aio]?)\b/;

export interface DropPlan { drop: string[]; keep: string[]; /** vety okolo, ktoré nič nemažú */ other: string[]; /** povedal aj „nemaž“ */ held: boolean; /** nedá sa povedať, či to má zmiznúť alebo ostať */ unsure: boolean; }

export function dropPlan(message: string): DropPlan | null {
  const t = norm(message.replace(/[,;:!?()\n]|\.(?!\d)/g, ' / ')).replace(/\b(?:bo|lebo|pretoze|kedze|ved)\b[^/]*/g, ' ');
  if (!DELETE.test(t) && !HOLD.test(t)) return null;
  const parts = t.split(CUT).map(p => p.trim()).filter(Boolean);
  type Mode = 'drop' | 'keep' | 'other' | '';
  const modes: Mode[] = [], texts: string[] = [];
  let mode: Mode = '', held = false, unsure = false, holding = false;
  for (const part of parts) {
    const turn = /^(?:(?:a|no) )?(?:ale|len|iba|no)\b/.test(part), text = part.replace(/^(?:(?:a|aj|ale|len|iba|no) )+/, '');
    if (HOLD.test(part)) { mode = 'keep'; held = holding = true; }
    else if (LEAVE.test(part) || EXCEPT.test(part) || /^(?:(?:a|no|ale|len) )*nie\b|\bnie$/.test(part) && mode === 'drop') { mode = 'keep'; holding = false; }
    else if (DELETE.test(part)) { mode = 'drop'; holding = false; }
    else if (OTHER.test(part) && mode) mode = 'other';
    // "nechcem vymazať všetko, len ryžu", "nemaž ryžu ale kuracie"
    else if (turn && holding) { mode = 'drop'; holding = false; }
    // "zmaž všetko, len ryžu": nevedno, či ryžu zmazať alebo nechať
    else if (turn && mode === 'drop') unsure = true;
    modes.push(mode);
    texts.push(` ${text} `.replace(DELETE, ' ').replace(HOLD, ' ').replace(LEAVE, ' ').replace(EXCEPT_WORD, ' ').replace(/^ *nie | nie *$/g, ' ').replace(/ +/g, ' ').trim());
  }
  // "kuracie a ryžu nechaj, zmaž banán": začiatok bez slovesa patrí k prvému slovesu
  const first = modes.find(Boolean)!;
  for (let i = 0; i < modes.length && !modes[i]; i++) modes[i] = first;
  const of = (m: Mode) => texts.filter((x, i) => modes[i] === m && x);
  return { drop: of('drop'), keep: of('keep'), other: of('other'), held, unsure };
}

const PLAIN = new RegExp('^(?:vsetk\\w*|uplne|cel\\w*|den|dna|dni|dennik\\w*|zaznam\\w*|zapis\\w*|zapisan\\w*|polozk\\w*|jedl\\w*|jedol|zjed\\w*|jest|pil[ai]?|vypil\\w*|napoj\\w*|mal[aoi]?|dal[aoi]?|bol[aoi]?|je|su|som|sme|co|to|ten|tie|tu|ta|toto|si|sa|mi|me|z|zo|za|v|vo|na|od|do|k|s|so|po|pre|tam|tu|uz|a|aj|i|no|tak|nie|ok|hej|dobre|ahoj|teda|teraz|prave|hned|ihned|pekne|rychlo|vdaka|dik|radsej|nakoniec|vlastne|omylom|ups|hups|oj+|och|joj|uf|aha|fuj|pomyl\\w*|zle|sorry|pardon|prepac|prosim\\w*|dakujem|diky|mozes|vies|skus|chcem|potrebujem|treba|by|jedol\\w*|jedla|napisal\\w*|nahodil\\w*|pridal\\w*|dal\\w*|tento|dnes\\w*|vcera\\w*|predvcer\\w*|pondel\\w*|utor\\w*|stred\\w*|stvrt\\w*|piat\\w*|sobot\\w*|nedel\\w*|ranajk\\w*|ranajok|rano|rana|dopoludni\\w*|obed\\w*|naobed|vecer\\w*|desiat\\w*|olovrant\\w*|poobed\\w*|cvicen\\w*|trening\\w*|pohyb\\w*|aktivit\\w*|sport\\w*|prec|moj\\w*|\\d+|\\d+\\.\\d+)$');
const WHO = new RegExp(`^(?:${OTHERS})$`);
/** Slová, ktoré do pokynu „vymaž všetko z dneška“ nepatria: "z dnešnej chladničky, čo variť". */
export const strange = (full: string): string[] => full.replace(DELETE, ' ').split(' ').filter(w => w && w !== ';' && !PLAIN.test(w) && !WHO.test(w));
