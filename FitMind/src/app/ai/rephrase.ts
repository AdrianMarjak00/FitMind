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
    // "big mac menu": burger s hranolkami a nápojom
    .replace(/(^|[^\p{L}])((?:dvojit\p{L}* )?(?:big ?mac\p{L}*|whopper\p{L}*|(?:cheese|ham|chicken)?burger\p{L}*|mc ?chicken\p{L}*|nug+et\p{L}*|longer\p{L}*|twister\p{L}*|zinger\p{L}*))((?: \p{L}+)?) menu(?!\p{L})/giu, (_all, lead, food, kind) => `${lead}${food}${kind}, hranolky a kola`)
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
    // "dopíš mi ešte pondelok, na olovrant …": deň platí pre celý zvyšok
    .replace(/^\s*(?:dopíš|dopis|doplň|dopln)(?: mi)?(?: ešte| este)?(?: na| za| v| vo)? (pondelok|utorok|stredu|štvrtok|stvrtok|piatok|sobotu|nedeľu|nedelu|včera|vcera)\s*[,:]?\s*/iu, (_all, d) => /^v/i.test(d) ? `${d} ` : `${/^[šs]t/i.test(d) ? 'vo' : 'v'} ${d} `)
    // "…na raňajky, v aute ako vždy": miesto na jedle dňa nič nemení
    .replace(/,?\s+(?:(?:v|vo) (?:aute|práci|praci|vlaku|autobuse|škole|skole|posteli)|pri (?:linke|počítači|pocitaci|telke)|(?:po)?stojačky|postojacky|za pochodu)?\s*ako (?:vždy|vzdy|obvykle|zvyčajne|zvycajne)\s*[.!]?\s*$/iu, '')
    // "20 minút jogy, kým malý spal" nie je môj spánok
    .replace(/,?\s*k[ýy]m (?:(?!som )\p{L}+ ){0,2}(?:spal|spala|spali|spinkal|spinkala)(?! som)(?!\p{L})/giu, '')
    // "v televízii bežali správy"
    .replace(/((?:telev[íi]z|telk|r[áa]di|film|seri[áa]l|spr[áa]v|z[áa]pas|hudb)[^,.;]{0,30}?\s)be[žz]al[aoi]?(?! som)(?!\p{L})/giu, '$1boli')
    .replace(/(^|[^\p{L}])be[žz]al[aoi]?(?= (?!som )(?:\p{L}+ ){0,2}(?:telev|film|seri[áa]l|spr[áa]vy|z[áa]pas|reklam|hudba))/giu, '$1boli')
    .replace(/(^|[^\p{L}])(pol|štvrť|stvrt) ?hodink[yu]/giu, '$1$2 hodiny')
    // "redbull 250 ml, normálny s cukrom": druh nápoja, nie lyžička cukru
    .replace(/((?:red ?bull|monster|energe[ťt][áa]k|kol[auy]|col[auy]|pepsi|sprite|fant[auy])[^.;]*?)[, ]+(?:(?:norm[áa]ln|klasick|oby[čc]ajn)\p{L}* )?s cukrom(?!\p{L})/giu, '$1')
    // "kroky dnes 11 200 podľa hodiniek"
    .replace(/^\s*(dnes |včera |vcera )?kroky[: ]+(dnes |včera |vcera )?(\d{1,2})[ .]?(\d{3})(?!\d)(?: pod[ľl]a \p{L}+)?(?![^]*\?)/iu, (_all, a, b, n, k) => `${a || b || ''}som prešiel ${n}${k} krokov`)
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
