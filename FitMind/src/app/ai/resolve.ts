import { Segment } from './clauses';
import { findActivities } from './detect-body';
import { FoodHit, UNITS, findFoods, tokenize } from './food-text';
import { norm, parseNumber, stem, tokens } from './text';
import { durations } from './time-text';

/**
 * Doplní, čo človek v ďalšej časti vety už nezopakoval:
 * „muž zjedol štyri kúsky pizze, ja len dva“ → „ja len dva kúsky pizze“,
 * „navarila som kapustnicu, na obed jeden tanier“ → „jeden tanier kapustnice“,
 * „jeden banán, vlastne dva“ → „dva banán“.
 */

const ATE = /\b(?:zjed\w*|jedol|jedla|dal\w*|mal|mala|dojed\w*|vypil\w*|pil|pila|zhlt\w*|spapal\w*|zvladl\w*|zvladol|ochutnal\w*)\b/;
const NOT_COUNT = /^(?:hod|min|dn|den|tyzd|kcal|kalor|kj|kg|km|krat|x$|h$|rok|eur|percent|%)/;
/** "jeden tanier", "celú porciu", "väčší kus", "polovicu": množstvo, pri ktorom chýba názov jedla */
const PART = /\b(?:(?:asi|len|iba|tak) )*(?:(?:\d+(?:\.\d+)?|jeden|jednu|jedno|dva|dve|tri|styri|pol|cel[uyea]|cely|par|zopar) )?(?:(?:vacs\w*|velk\w*|mal[yuae]|mens\w*|poriadn\w*|cel[uyea]|plny|plnu|pekny|dobr\w*|slusn\w*) )*(?:tanier\w*|porci\w*|misk\w*|misu|kus|kusy|kusok|kusky|krajec|krajce|platok|platky|hrncek|naberack\w*|polovicu|polovic\w*|stvrtin\w*)(?=$| (?:;|z (?:nej|neho|toho|nich)|som|a|aj|potom|na (?:ranajky|obed|veceru|desiatu|olovrant)|k (?:obedu|veceri)|este|plus|dnes|vcera)\b| ;)/;

const NUM = '\\d+(?:\\.\\d+)?|jeden|jedna|jednu|jedno|dva|dve|tri|styri|pat|sest';
/** "150 g kuracie, nie 250": za "nie" je číslo, ktoré neplatí. "nie 1 ale 2" ostáva na opravu nižšie. */
const NOT_THIS = new RegExp(`( ;)? (?:a )?nie (?:${NUM})(?: ?(?:g|gram\\w*|ml|kus\\w*|ks|x))?(?= *(?:;|$|lebo|bo\\b))`, 'g');
/** "kašu, nie ovsenú, ale krupicovú", "halušky, ale nie bryndzové, s kapustou", "3 deci polievky, brokolicovej" */
function describe(text: string): string {
  let t = text.replace(NOT_THIS, (all, _c, at: number) => new RegExp(`\\b(?:${NUM})\\b`).test(text.slice(0, at)) ? '' : all);
  const kind = (noun: string, adj: string) => { const plain = findFoods(noun).hits[0], own = findFoods(`${adj} ${noun}`).hits; return own.length === 1 && (!plain || own[0].item !== plain.item) && !findFoods(adj).hits.length; };
  t = t.replace(/\b([a-z]{4,}) ;? ?(?:ale )?nie ([a-z]{3,}(?:[uyaei]|ej|eho)) ;? ?(?:ale|len|iba) (?:tu |ta |to |ten )?([a-z]{4,}(?:[uyaei]|ej|eho))\b/g, (all, noun, _no, adj) => kind(noun, adj) ? `${adj} ${noun}` : all);
  t = t.replace(/\bhalusk\w*(?: ;)? (?:ale )?(?:nie|bez) bryndz\w*(?: ;)?(?: s (?:kyslou )?kapust\w*)?/g, 'halusky s kapustou');
  t = t.replace(/\b([a-z]{4,}) ; ([a-z]{4,}(?:ej|eho|ovu|ova|ovy))(?= ;| a | s |$)/g, (all, noun, adj) => findFoods(noun).hits.length && kind(noun, adj) ? `${adj} ${noun}` : all);
  t = t.replace(/ ; (?=(?:len|iba) (?:odhryz\w*|kusok|kustik|trochu)\b)/g, ' ');
  // "jeden krajec s maslom": krajec bez názvu je chlieb
  if (/\bz (?:nej|neho|nich|toho|tej|kolac\w*|babov\w*|zavin\w*|strud\w*|tort\w*|melon\w*|dyn\w*)\b/.test(t)) return t;
  return t.replace(/\b(kraj(?:ec|ce|cov|cek|ceky))\b(?= (?:s|so|a|;) |$| ;)/g, (all, w, at: number) => findFoods(t.slice(Math.max(0, at - 24), at)).hits.some(h => /chlieb|toast|vianock|bagret/.test(norm(h.item.name))) ? all : `${w} chleba`);
}

/** Oprava počtu v tej istej vete. */
export function recount(text: string): string {
  return describe(text).replace(/\b(\d+|jeden|jedna|jednu|jedno|dva|dve|tri|styri|pat|sest) ((?:[a-z]+ ){0,2}?[a-z]{3,}) ;? ?(?:vlastne|teda|pardon|oprava|alebo skor|ci skor|skor|nie ;|no nie|resp|respektive)(?: (?:uz|az|len|boli|to|bolo|ich|boli to))* (\d+|jeden|jedna|jednu|jedno|dva|dve|tri|styri|pat|sest)(?= *(?:;|$|lebo|bo\b|pretoze|kusy|ks))/g,
    (all, _a, food, b) => findFoods(food).hits.length ? `${b} ${food} ;` : all);
}

const wipe = (text: string, h: FoodHit) => text.slice(0, h.at) + ' '.repeat(h.end - h.at) + text.slice(h.end);

/** "hranolky som nechala deťom" ruší hranolky z predošlej časti, "len ten syr" je syr, ktorý už zaznel. */
function mentioned(parts: Segment[]): void {
  parts.forEach((p, i) => {
    if (!i || p.question || p.future) return;
    const before = parts.slice(0, i).filter(b => !b.question && !b.future && b.when.daysAgo === p.when.daysAgo);
    if (p.skip === 'negated' && /\b(?:nechal\w*|nedal\w*|nezjed\w*|nejed\w*|nemal\w*|vynechal\w*|vratil\w*|neochutnal\w*)\b/.test(p.text)) {
      const gone = findFoods(p.text).hits.map(h => h.item.name);
      for (const b of before) if (!b.skip) for (const h of findFoods(b.text).hits) if (gone.includes(h.item.name)) b.text = wipe(b.text, h);
      return;
    }
    if (p.skip) return;
    for (const h of findFoods(p.text).hits.reverse()) {
      if (h.explicit || !/\b(?:ten|ta|to|tu|tie|toho|tej|tych)(?: moj\w*| nas\w*)? $/.test(p.text.slice(0, h.at))) continue;
      const root = stem(tokens(p.text.slice(h.at, h.end))[0] || '');
      for (const b of before) {
        const was = findFoods(b.text).hits.find(x => tokens(b.text.slice(x.at, x.end)).some(w => stem(w) === root));
        if (!was) continue;
        const said = b.text.slice(was.at, was.end).trim();
        p.text = b.skip ? p.text.slice(0, h.at) + said + p.text.slice(h.end) : wipe(p.text, h);
        break;
      }
    }
  });
}

/** "deti mali párky, ja som si dala jeden s horčicou", "mám rada palacinky, dnes som si dala dve s nutelou" */
const JUST_COUNT = new RegExp(`\\b((?:dal|dala|mal|mala|zjedol|zjedla|zjem|vypil|vypila)(?: (?:som|si|len|iba|asi|tak|dnes))* )(${NUM})(?= (?:s|so) | ;|$)`);

export function fillIn(parts: Segment[]): void {
  parts.forEach(p => { p.text = recount(p.text); });
  mentioned(parts);
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.skip || p.question || p.future) continue;
    // "manžel mal pizzu, ja len šalát": sloveso platí aj pre mňa
    const other = parts[i - 1];
    if (other?.skip === 'other' && /\b(?:mal[ai]?|jed\w*|zjed\w*|pil[ai]?|vypil\w*|dal[ai]?|obedoval\w*|veceral\w*|ranajkoval\w*|objednal\w*)\b/.test(other.text) && /^(?:a |ale |no )?ja (?!som\b|mam\b|nie\b|nic\b)/.test(p.text) && !ATE.test(p.text) && findFoods(p.text).hits.length) p.text = p.text.replace(/\bja /, 'ja som mal ');
    p.text = p.text.replace(/\b(?:tak\w* )?stredne velk\w* (?=porci|tanier|misk)/g, '');
    const pieces = p.text.split(/( ; (?!(?:len|iba|asi|tak|ten|tie|tu|tiez) )| a (?=(?:\w+ )?(?:porciu|tanier|misku)(?: ;|$))| a potom | potom | a este | a (?=(?:som |ja |na )))/);
    for (let k = i ? 0 : 2; k < pieces.length; k += 2) pieces[k] = portion(pieces[k], p, parts, i, pieces.slice(0, k).join(''));
    p.text = pieces.join('');
  }
  // "so psom vonku 45 minút a včera pol hodiny": ten istý pohyb v iný deň
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i], b = parts[i - 1];
    if (p.skip || p.question || p.future || b.skip || b.question || p.when.daysAgo === b.when.daysAgo || !durations(p.text).length || tokens(p.text).length > 7) continue;
    if (findActivities(p.text).length || findFoods(p.text).hits.length || /\b(?:spal\w*|spanok|spank\w*|vah\w*)\b/.test(p.text)) continue;
    const act = findActivities(b.text).pop();
    if (act) p.text += ` ${act.item.aliases[act.item.aliases.length - 1]}`;
  }
}

/** Doplní do jedného úseku vety jedlo, o ktorom bola reč. */
function portion(text: string, p: Segment, parts: Segment[], index: number, own: string): string {
  const bare = JUST_COUNT.exec(text);
  if (bare && index && findFoods(text).hits.length) {
    for (const t of [own, ...parts.slice(0, index).reverse().map(x => x.text)]) {
      const hit = findFoods(t).hits.filter(h => h.item.piece).pop();
      if (hit) return `${text.slice(0, bare.index + bare[0].length)} ${t.slice(hit.at, hit.end).trim()}${text.slice(bare.index + bare[0].length)}`;
    }
  }
  if (findFoods(text).hits.length) return text;
  const verb = ATE.exec(text), me = /(?:^|; ?)(?:a |ale |no )?ja\b/.exec(text), dish = PART.exec(text);
  if (!verb && !me && !(dish && (p.meal || /\b(?:som|sme)\b/.test(p.text)))) return text;
  if (findActivities(text).length || /\b(?:spal\w*|spanok|vaz\w*|vah\w*|nalad\w*|stres\w*)\b/.test(text)) return text;
  // "jeden krajec" je chlieb, aj keď bola naposledy reč o rezni
  if (dish && /\bkraj(?:ec|c)/.test(dish[0])) return `${text.slice(0, dish.index + dish[0].length)} chleba${text.slice(dish.index + dish[0].length)}`;
  let word = '', unit = '';
  const earlier = [own, ...parts.slice(0, index).reverse().map(x => x.text)];
  // "zjedol som 4 knedle a stredne veľkú porciu": porcia patrí hlavnému jedlu
  const whole = !!dish && /\b(?:porci|tanier|misk|misu)/.test(dish[0]) && earlier.some(t => findFoods(t).hits.some(h => h.item.portion >= 250));
  for (const t of earlier) {
    if (word) break;
    const hit = findFoods(t).hits.filter(h => !whole || h.item.portion >= 250).pop();
    if (hit) {
      word = t.slice(hit.at, hit.end).trim();
      // "ramen na večeru, ale zjedol som len pol misky": druhá veta prvú spresňuje, nie je to ďalší tanier
      const from = parts.slice(0, index).find(x => x.text === t);
      if (from && !from.skip && !hit.explicit && /\bzjed\w*\b/.test(text) && /\b(?:len|iba|tak|asi|ale|pol\w*)\b/.test(text) && from.when.daysAgo === p.when.daysAgo) from.text = wipe(from.text, hit);
    }
    const said = /\b(?:\d+|jeden|jednu|dva|dve|tri|styri|pat|sest|sedem|osem) (kusk\w*|kusok|krajc\w*|platk\w*|pohar\w*|kopce\w*)\b/.exec(t);
    if (said && !unit) unit = said[1];
  }
  if (!word) return text;
  if (dish) {
    const end = dish.index + dish[0].length;
    return `${text.slice(0, end)} ${word}${text.slice(end)}`;
  }
  const from = verb ? verb.index : me!.index, toks = tokenize(text.slice(from));
  const at = toks.findIndex((t, k) => k > 0 && (parseNumber(t.t) !== null || /^(?:jednu|jeden|jedno)$/.test(t.t)) && !NOT_COUNT.test(toks[k + 1]?.t || ''));
  if (at < 0) return text;
  const next = toks[at + 1], owned = next && UNITS.has(stem(next.t)) && next.t !== 'a';
  const cut = from + (owned ? next!.i + next!.t.length : toks[at].i + toks[at].t.length);
  // "10 lekvárových" → "10 lekvárových pirohov"
  const kind = owned ? '' : /^ \w+(?:ych|ich)\b/.exec(text.slice(cut))?.[0] || '';
  return `${text.slice(0, cut)}${owned || !unit ? '' : ' ' + unit}${kind} ${word}${text.slice(cut + kind.length)}`;
}
