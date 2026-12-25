/**
 * Prepíše niekoľko ľudských zvratov na tvar, ktorý sa dá čítať po slovách,
 * ešte skôr než sa veta delí na časti. Pracuje s pôvodnou správou aj s diakritikou.
 */

const NUM = '(\\d{1,3}(?:[.,]\\d+)?)';
const value = (s: string) => parseFloat(s.replace(',', '.'));
const plain = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
const COOKED = '(?:na|u|do)?(?:varil|variel|piekl|smažil|smazil|robil|pripravil|chystal|spravil|urobil|priniesl|nosil|kúpil|kupil|objednal)(?:a|i|o)?';
const VESSEL = '(?:tanier\\p{L}*|mis[kôo]\\p{L}*|porci\\p{L}*|hrnček\\p{L}*|naberačk\\p{L}*)';

export function rephrase(message: string): string {
  if (message.length > 1500) return message;
  let m = message
    // "25 minút tam a 25 naspäť", "3 km tam a 3 km späť"
    .replace(new RegExp(`${NUM}\\s?(min\\p{L}*|hod\\p{L}*|km|kilomet\\p{L}*)\\s+tam\\s*(?:a|,|aj)\\s*(?:asi\\s+)?${NUM}\\s?(?:min\\p{L}*|hod\\p{L}*|km|kilomet\\p{L}*)?\\s*(?:nasp[äa]ť?t?|sp[äa]ť?t?|nazad|domov)(?!\\p{L})`, 'giu'),
      (_all, a, unit, b) => `${plain(value(a) + value(b))} ${unit}`)
    .replace(/(^|[^\p{L}])hodin[ua] a (?:pol|trištvrte|tristvrte)(?!\p{L})/giu, (all, lead) => `${lead}${/tri/i.test(all) ? 105 : 90} minút`)
    .replace(/(^|[^\p{L}])(?:hodin[ua] a (?:štvrť|stvrt))(?!\p{L})/giu, '$175 minút')
    // "liter a pol", "trištvrte litra", "kilo a pol"
    .replace(/(^|[^\p{L}])(?:jeden |1 )?lit(?:er|ra) a pol(?!\p{L})/giu, '$11,5 l')
    .replace(/(^|[^\p{L}])kilo a pol(?!\p{L})/giu, '$11,5 kg')
    .replace(/(^|[^\p{L}])(?:trištvrte|tristvrte|tri štvrte|tri stvrte)\s?(?:litra|l)(?!\p{L})/giu, '$1750 ml')
    // "3x 0,5 pivo", "2 x 0,3 l kofola"
    .replace(/(^|[^\p{L}\d.,])(\d{1,2})\s?[x×]\s?(0[.,]\d{1,2})(?:\s?(?:l|litra))?(?=\s)/giu, (_all, lead, n, l) => `${lead}${plain(+n * value(l))} l`)
    // "tá čokoláda je dobrá, dal som si celú tabuľku"
    .replace(/^(?:[^.;]*?[^\p{L}.;])?(?:čokolád|cokolad)\p{L}*[^.;]*?[,.;]\s*((?:dal|dala|zjedol|zjedla)[^.;]*?tabuľk\p{L}*)\s*[.!]?\s*$/iu, '$1 čokolády')
    // "halušky plus žinčica"
    .replace(/(\p{L}) plus (?=\p{L})(?!(?:jed|dv|tri|štyri|styri|p[äa]ť?t?|šesť|sest|sedem|osem|dev[äa]ť?t?|des[aä]ť?t?|pol|k)(?:\p{L}{0,3}) )/giu, '$1 a ');
  // "mamina navarila kapustnicu, dala som si plný hlboký tanier": tanier je tej kapustnice
  const dish = new RegExp(`(?:^|[^\\p{L}])(?:${COOKED})(?: (?:nám|nam|mi|dnes|k obedu|na obed|na večeru|na veceru))* ((?:\\p{L}+(?:ú|u|é|e|ý|y|í|i|ov[úu]) )?\\p{L}{4,})\\s*[,;.]([^;.]*?${VESSEL})(?=\\s*(?:$|[,;.!]|a |k |s |z toho))`, 'iu').exec(m);
  if (dish && !/^(?:som|sme|si|dnes|včera|vcera|obed|večeru|veceru|raňajky|ranajky|jedlo|nákup|nakup)$/i.test(dish[1]) && /(?:dal|zjedl|zjedol|mal|naložil|nalozil|nabral)/i.test(dish[2])) {
    const end = dish.index + dish[0].length;
    if (!/^\s*(?:z toho|toho)/.test(m.slice(end)) || true) m = `${m.slice(0, end)} ${dish[1]}${m.slice(end).replace(/^ (?:z toho|toho)/, '')}`;
  }
  return m;
}
