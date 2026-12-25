import { Segment } from './clauses';
import { UNITS, findFoods, tokenize } from './food-text';
import { parseNumber, stem } from './text';

/**
 * Doplní, čo človek v ďalšej časti vety už nezopakoval:
 * „muž zjedol štyri kúsky pizze, ja len dva“ → „ja len dva kúsky pizze“,
 * „jeden banán, vlastne dva“ → „dva banán“.
 */

const ATE = /\b(?:zjed\w*|jedol|jedla|dal\w*|mal|mala|dojed\w*|vypil\w*|pil|pila|zhlt\w*|spapal\w*|zvladl\w*|zvladol)\b/;
const NOT_COUNT = /^(?:hod|min|dn|den|tyzd|kcal|kalor|kg|km|krat|x$|h$|rok|eur|percent|%)/;

/** Oprava počtu v tej istej vete. */
export function recount(text: string): string {
  return text.replace(/\b(\d+|jeden|jedna|jednu|jedno|dva|dve|tri|styri|pat|sest) ((?:[a-z]+ ){0,2}?[a-z]{3,}) ;? ?(?:vlastne|teda|pardon|oprava|alebo skor|ci skor|skor|nie|no nie|ale nie|resp|respektive)(?: (?:nie|uz|az|len|boli|to|bolo|ich|boli to))* (\d+|jeden|jedna|jednu|jedno|dva|dve|tri|styri|pat|sest)(?= *(?:;|$|lebo|bo\b|pretoze|kusy|ks))/g,
    (all, _a, food, b) => findFoods(food).hits.length ? `${b} ${food} ;` : all);
}

export function fillIn(parts: Segment[]): void {
  parts.forEach(p => { p.text = recount(p.text); });
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i];
    if (p.skip || p.question || p.future || findFoods(p.text).hits.length) continue;
    const verb = ATE.exec(p.text), me = /(?:^|; ?)(?:a |ale |no )?ja\b/.exec(p.text);
    if (!verb && !me) continue;
    const from = verb ? verb.index : me!.index, toks = tokenize(p.text.slice(from));
    const at = toks.findIndex((t, k) => k > 0 && (parseNumber(t.t) !== null || /^(?:jednu|jeden|jedno)$/.test(t.t)) && !NOT_COUNT.test(toks[k + 1]?.t || ''));
    if (at < 0) continue;
    // posledné jedlo, o ktorom bola reč, aj keď ho jedol niekto iný alebo sa len uvarilo
    let word = '', unit = '';
    for (let k = i - 1; k >= 0 && !word; k--) {
      const hit = findFoods(parts[k].text).hits.pop();
      if (hit) word = parts[k].text.slice(hit.at, hit.end).trim();
      const said = /\b(?:\d+|jeden|jednu|dva|dve|tri|styri|pat|sest|sedem|osem) (kusk\w*|kusok|krajc\w*|platk\w*|pohar\w*|kopce\w*)\b/.exec(parts[k].text);
      if (said && !unit) unit = said[1];
    }
    if (!word) continue;
    const next = toks[at + 1], own = next && UNITS.has(stem(next.t)) && next.t !== 'a';
    const cut = from + (own ? next!.i + next!.t.length : toks[at].i + toks[at].t.length);
    // "10 lekvárových" → "10 lekvárových pirohov"
    const kind = own ? '' : /^ \w+(?:ych|ich)\b/.exec(p.text.slice(cut))?.[0] || '';
    p.text = `${p.text.slice(0, cut)}${own || !unit ? '' : ' ' + unit}${kind} ${word}${p.text.slice(cut + kind.length)}`;
  }
}
