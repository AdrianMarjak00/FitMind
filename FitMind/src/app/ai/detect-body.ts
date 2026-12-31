import { Segment } from './clauses';
import { CoachContext, currentWeight, num, thinGoal } from './context';
import { ACTIVITIES, ActivityItem } from './exercise-db';
import { ACTIVITY_INDEX, UNITS, blank, findFoods, matchAt, tokenize } from './food-text';
import { Parse, entryDate, note } from './parse';
import { norm, parseNumber, round, stem, withinOneEdit } from './text';
import { durations, sleepSpan } from './time-text';

/** Číta z vety váhu, spánok, náladu, stres a pohyb. */

// ------------------------------------------------------------
// Váha
// ------------------------------------------------------------

const LIFT = /\b(?:bench\w*|benci|drep\w*|mrtv\w* tah\w*|cink\w*|jednoruc\w*|zavaz\w*|zdvih\w*|kotuc\w*|osk\w*|seri\w*|opakovan\w*|tlak\w* na|legpress\w*|kettlebel\w*)\b/;

export function detectWeight(p: Parse, ctx: CoachContext): void {
  // americká váha: 182 libier je 82,6 kg
  if (/\b(?:va[hz]\w*|navazil\w*|mam)\b/.test(p.work)) {
    p.work = p.work.replace(/\b(\d{2,3}(?:\.\d+)?) ?(?:lbs?|libier|libr\w*|libie|funt\w*|pound\w*)\b/g, (_all, n) => `${round(parseFloat(n) * 0.45359, 1)} kg`);
  }
  const t = p.work;
  if (/cielov|chcem vazit|chcel\w* by som vazit|\bvazim si\b/.test(t) || LIFT.test(t)) return;
  const previous = currentWeight(ctx);
  const scale = /\b(?:vazim|vazil\w*|vaz[ie]m sa|navazil\w*|odvazil\w*|odvazit|zvazil\w*|vazen\w*|hmotnost\w*|vah[auey]|vahou|vaha|na vahe)\b/.test(t);
  const DAY = '(?:(?:dnes|dneska|rano|vecer|teraz|vcera|predvcerom|uz|a|po|noci|zobudeni|nalacno|na lacno|zapis|zapisem|prosim|po \\w+(?:iach|koch|enke)|v|vo|stredu|pondelok|utorok|stvrtok|piatok|sobotu|nedelu) )*';
  const ONLY = new RegExp(`^${DAY}\\d{2,3}(?:\\.\\d+)? ?(?:kg|kil\\w*)(?: a (?:pol|\\d{1,3} (?:g|gram\\w*)))?(?: (?:dnes|dneska|rano|vecer|teraz|vcera|nalacno))*$`);
  const NUMBER = new RegExp(`^${DAY}\\d{2,3}(?:\\.\\d+)?$`), WAS = new RegExp(`^${DAY}(?:som (?:mal|mala|bol na|bola na)|(?:mal|mala) som) \\d{2,3}(?:\\.\\d+)? ?(?:kg|kil\\w*)(?: (?:rano|vecer|nalacno|zabud\\w* .*))?$`);
  // "65,9 dnes ráno": desatinné číslo a ráno, nič iné vo vete nie je
  const MORNING = /^(?:(?:dnes|dneska|vcera) )*(?:rano |nalacno )*\d{2,3}\.\d{1,2}(?: (?:dnes|dneska|vcera|rano|nalacno|kg))*$/, ALONE = /^\d{2,3}\.\d{1,2}$/;
  const only = ONLY.test(t.trim()) || MORNING.test(p.whole.trim()) && /\b(?:rano|nalacno)\b/.test(p.whole) || ALONE.test(p.whole.trim()) && previous > 0 && Math.abs(parseFloat(p.whole) - previous) / previous < 0.06 || WAS.test(t.trim()) && /\d ?(?:kg|kil)/.test(t), weighed = p.actions.some(a => a.kind === 'save' && a.type === 'weight');
  const change = /\b(?:schud\w*|zhod\w*|pribral\w*|nabral\w*|dole)\b/.test(t);
  const re = /\b(\d{2,3}(?:\.\d+)?)(?: ?(kg|kil\w*))?(?: a (pol\b|\d{1,3} ?(?:g|gram\w*|deka|dkg)\b))?/g;
  let m: RegExpExecArray | null, best: { index: number; length: number; value: number } | null = null;
  while ((m = re.exec(t))) {
    let value = parseFloat(m[1]);
    if (value < 30 || value > 300) continue;
    // "vážim 95 kg a mám 185 cm": výška nie je váha
    if (!m[2] && (/^ ?(?:cm|centim)/.test(t.slice(m.index + m[1].length)) || /\b(?:vysk[auy]|meriam|vysok[ay]) (?:\w+ )?$/.test(t.slice(0, m.index)))) continue;
    const next = tokenize(t.slice(m.index + m[1].length))[0];
    if (!m[2] && next && (UNITS.has(next.s) || /^(?:min|h$|hod|km|krok|kcal|kalor|%|x$|\/\d)/.test(next.t))) continue;
    if (m[3]) value += /^pol/.test(m[3]) ? 0.5 : parseFloat(m[3]) / (/d/.test(m[3].replace(/\d/g, '')) ? 100 : 1000);
    const before = t.slice(0, m.index);
    const says = /\b(?:mam|vazim|som|bol\w* som|ukaz\w*|vaha|vahe|vahu|je|mal\w*|na)\s+(?:som |uz |teraz |dnes |dneska |rano |presne |okolo |asi |len |iba |zase |stale |na |sa |o )*$/.test(before);
    const near = previous ? Math.abs(value - previous) / previous < 0.12 : true;
    const said = scale || only || (m[2] && says && /\bmam\b|\bsom na\b/.test(before)) || (says && near && previous && (m[1].includes('.') || change || !!m[2]) && /\bmam\b|\buz\b|\bsom na\b/.test(before));
    // "83 kil, spánok 6 hodín", "v piatok som mal 83,6 kg, v nedeľu 83,5": bez slova váha, ale blízko poslednej
    const piece = (t.slice(0, m.index).split(';').pop()! + t.slice(m.index).split(';')[0]).trim(), close = previous > 0 && Math.abs(value - previous) / previous < 0.08;
    const plain = close && (ONLY.test(piece) || WAS.test(piece) || weighed && NUMBER.test(piece));
    const drop = change && m[1].includes('.') && /^\d{2,3}\.\d{1,2}(?: ?(?:kg|kil\w*))?$/.test(piece);
    if (!said && !plain && !drop || (change && !says && !scale && !drop)) continue;
    // "z 84 na 82": platí posledné číslo
    best = { index: m.index, length: m[0].length, value: round(value, 2) };
  }
  if (!best) return;
  const value = best.value;
  p.work = blank(p.work, best.index, best.length);
  p.work = p.work.replace(/\b(?:vazim|vazil\w*|vah[auey]|na vahe)\b/g, w => ' '.repeat(w.length));

  p.actions.push({
    kind: 'save', type: 'weight', label: `Váha ${value} kg`,
    data: { weight: value, date: entryDate(ctx, p.when) }
  });
  let line = `⚖️ Váha: ${value} kg`;
  if (previous && Math.abs(previous - value) >= 0.1) {
    const diff = round(value - previous, 1);
    line += ` (${diff > 0 ? '+' : ''}${diff} kg oproti poslednému údaju)`;
  }
  note(p, line);
  const target = num(ctx.profile?.targetWeight), tall = num(ctx.profile?.height) / 100;
  if (previous && Math.abs(previous - value) / previous > 0.15) p.tips.push(`🤔 Oproti ${previous} kg je to veľký rozdiel. Ak je to preklep, napíš „vymaž to“.`);
  if (tall && value / (tall * tall) < 18.5) {
    p.tips.push('💚 Pri tvojej výške je to **podváha**, ďalej už nechudni. Ak váha klesla rýchlo alebo sama od seba, objednaj sa k **lekárovi**; keby ťa jedlo alebo váha trápili, **Chuť žiť 0800 221 080** poradí zadarmo a anonymne.');
  } else if (target && !thinGoal(ctx)) {
    const left = round(value - target, 1);
    p.tips.push(Math.abs(left) < 0.5
      ? `🎯 Si na svojej cieľovej váhe ${target} kg. Výborne!`
      : `Do cieľovej váhy ${target} kg ti ${left > 0 ? 'ostáva zhodiť' : 'chýba'} ${Math.abs(left)} kg.`);
  }
}

// ------------------------------------------------------------
// Spánok
// ------------------------------------------------------------

function saveSleep(p: Parse, ctx: CoachContext, hours: number, words: string): void {
  let quality = hours >= 8 ? 'excellent' : hours >= 7 ? 'good' : hours >= 6 ? 'fair' : 'poor';
  if (/zle|slabo|mizern|hrozn|prerusovan|budil|zobudz|nekvalitn|nevyspat/.test(words)) quality = 'poor';
  else if (/vyborn|super|skvel|ako babatko|tvrdo/.test(words)) quality = 'excellent';
  else if (/dobre|kvalitn/.test(words)) quality = hours >= 6 ? 'good' : 'fair';
  const sk: Record<string, string> = { excellent: 'výborná kvalita', good: 'dobrá kvalita', fair: 'priemerná kvalita', poor: 'slabá kvalita' };
  p.actions.push({
    kind: 'save', type: 'sleep', label: `Spánok ${hours} h`,
    data: { hours, quality, date: entryDate(ctx, p.when) }
  });
  note(p, `😴 Spánok: ${hours} h (${sk[quality]})`);
  if (hours < 6) p.tips.push('Krátky spánok zvyšuje hlad a zhoršuje výkon – dnes si daj ľahší tréning a skús ísť spať skôr.');
  else if (hours >= 7 && hours <= 9) p.tips.push('To je ideálne pásmo na regeneráciu. 👌');
}

/** "Včera som išla spať o 22 a dnes vstávala o 6" – prechádza cez dve časti správy. */
export function detectNight(p: Parse, parts: Segment[], ctx: CoachContext): void {
  let joined = '';
  const at = parts.map(s => { const from = joined.length; joined += s.text + ' ; '; return from; });
  const span = sleepSpan(joined);
  if (!span) return;
  const end = span.index + span.length;
  const last = parts.filter((s, i) => at[i] < end && !s.skip).pop();
  if (!last || last.question || last.future) return;
  // "včera som spal od 23 do 7" je včerajšia noc, "dnes vstával" dnešná
  p.when = /\bvcera\b/.test(last.text) && !/\bdnes/.test(joined.slice(span.index, end)) && last === parts[0] && !/\b(?:vsta|zobud|budi)/.test(last.text) ? last.when : { daysAgo: 0, label: 'dnes' };
  saveSleep(p, ctx, span.hours, joined);
  parts.forEach((s, i) => {
    const from = Math.max(0, span.index - at[i]), to = Math.min(s.text.length, end - at[i]);
    if (to > from) s.text = blank(s.text, from, to - from);
  });
}

export function detectSleep(p: Parse, ctx: CoachContext): void {
  if (p.actions.some(a => a.kind === 'save' && a.type === 'sleep')) return;
  const word = /\b(spal|spala|naspal|naspala|vyspal\w*|pospal\w*|spanok|spanku|spanie|spim|prespal\w*|vyspany|vyspata)\b/.exec(p.work) ||
    // "včerajšia noc 7,5 h", "v noci len štyri hodinky"
    (!p.question && durations(p.work).some(d => d.minutes >= 90 && d.minutes <= 840) && !findActivities(p.work).length && !/\b(?:prac\w*|robil\w*|nocn\w*|sofer\w*|cest\w*|jazd\w*|cakal\w*|hral\w*|pozeral\w*)\b/.test(p.work) ? /\bnoc[iu]?\b/.exec(p.work) : null);
  if (!word) return;
  // "spím osem hodín, a predsa som unavený" hovorí o zvyku, "aspoň jednu noc nad sedem hodín" je otázka na denník
  if (word[0] === 'spim' && /\b(?:predsa|aj tak|napriek|stale|vzdy|bezne|kazd\w*|zvycajne|normalne|vacsinou|denne|nestaci|priemerne)\b/.test(p.full)) return;
  if (!/^(?:na|vy|pre|po)?spal/.test(word[0]) && /\b(?:tento tyzden|tento mesiac|aspon (?:jednu|raz))\b/.test(p.work)) return;

  // najbližší údaj o hodinách za slovom (alebo tesne pred ním)
  let best: { index: number; length: number; hours: number } | null = null;
  for (const d of durations(p.work)) {
    const distance = d.index >= word.index ? d.index - word.index : (word.index - d.index) + 25;
    if (distance <= 60 && (!best || distance < Math.abs(best.index - word.index))) best = { index: d.index, length: d.length, hours: round(d.minutes / 60, 2) };
  }
  if (!best) {
    const bare = /\b(?:spal|spala|naspal|naspala|spanok|spim|vyspal\w*)\s+(?:som |sa |dnes |dneska |vcera |v noci |asi |len |iba |okolo |tak |cca |sotva |necelych )*(\d+(?:\.\d+)?|dve|tri|styri|pat|sest|sedem|osem|devat|desat)( a pol)?\b/.exec(p.work);
    if (bare) {
      const word: Record<string, number> = { dve: 2, tri: 3, styri: 4, pat: 5, sest: 6, sedem: 7, osem: 8, devat: 9, desat: 10 };
      best = { index: bare.index, length: bare[0].length, hours: (word[bare[1]] ?? parseFloat(bare[1])) + (bare[2] ? 0.5 : 0) };
    }
  }
  if (!best) {
    if (!p.question && /\b(spal|spala|naspal|naspala|vyspal|vyspala)\b/.test(p.work)) {
      p.asks.push('Koľko hodín si spal? Napíš napríklad „spal som 7 hodín“ a zapíšem to.');
    }
    return;
  }
  if (best.hours <= 0 || best.hours > 16 || (p.question && !/\b(spal|spala|naspal|naspala)\b/.test(p.work))) return;
  p.work = blank(p.work, best.index, best.length);
  p.work = blank(p.work, word.index, word[0].length);
  saveSleep(p, ctx, best.hours, p.full);
}

// ------------------------------------------------------------
// Nálada a stres
// ------------------------------------------------------------

const MOOD_WORDS: Array<[RegExp, number]> = [
  [/hrozn|strasn|otras|na dne|najhors|na nic|pod psa/, 2],
  [/\bzle\b|\bzla\b|\bzlu\b|smutn|mizern|nanic|depres|nahnevan|podrazden|na hovno|\bbieda\b/, 3],
  [/unaven|nic moc|slab|bez energie|vycerpan|zmozen|ospal/, 4],
  [/\bok\b|okej|normaln|ujde|priemern|tak tak|neutral|v pohode/, 5],
  [/velmi dobr|vyborn|skvel|super|uzasn|fantastick|paradn|stastn|nadsen|bomba|perfektn/, 9],
  [/dobr|fajn|pohod|prijemn|spokojn|vesel/, 7]
];

/** "stres osem z desiatich", "nálada šesť" */
const TENTHS: Record<string, string> = { jednotk: '1', dvojk: '2', trojk: '3', stvork: '4', patk: '5', sestk: '6', sedmick: '7', osmick: '8', devatk: '9', deviatk: '9', desiatk: '10', nul: '1' };
/** "nálada štyri z piatich" → "nálada 8/10" */
const FIFTHS = /\b([1-5])\s*(?:\/|z|zo)\s*(?:5|piatich)\b/g;
const outOfTen = (t: string) => t.replace(FIFTHS, (_all, n) => `${+n * 2}/10`);
/** "stres na sedmičku" → "stres na 7" */
const marks = (t: string) => t.replace(/\b(jednotk|dvojk|trojk|stvork|patk|sestk|sedmick|osmick|devatk|deviatk|desiatk|nul)(?:u|a|e|y|ove|ovy|ova)\b/g, (_all, w) => TENTHS[w]);
const WORDS_10 = /\b(?:jedna|dva|tri|styri|pat|sest|sedem|osem|devat|desat)\b/g;

export function detectMood(p: Parse, ctx: CoachContext): void {
  // "napätie 2/10" a "som nervózna, zapíš vyšší stres" je stres
  if (!/stres/.test(p.work)) p.work = p.work.replace(/\b(?:napatie|napatia|nervozita|nervozitu)\b/g, w => 'stres'.padEnd(w.length));
  if (/\bnalad|stres/.test(p.work)) p.work = outOfTen(marks(p.work).replace(WORDS_10, w => String(parseNumber(w))));
  const word = /\b(nalad\w*|citim sa|mam sa(?! \w+(?:at|it|iet|ut)\b)|citil\w* som sa|som sa citil\w*)\b/.exec(p.work) || (p.question ? null : /\b(?:dnes|dneska) som (?:\w+ )?(?=(?:v pohode|stastn\w*|spokojn\w*|vesel\w*|podrazden\w*|nahnevan\w*)\b)/.exec(p.work));
  if (!word) return;
  let score: number | null = null;
  const own = p.work.slice(word.index);
  const scale = /(\d+(?:\.\d+)?)\s*(?:\/|z|zo)\s*(?:10|desat\w*)\b/.exec(own) || /(\d+(?:\.\d+)?)\s*(?:\/|z|zo)\s*(?:10|desat\w*)\b/.exec(p.work);
  const bare = /\bnalad\w*\s+(?:je |bola |mam |dnes |dneska |na |tak |asi |skor |vcera )*(\d+(?:\.\d+)?)\b/.exec(p.work);
  if (scale) { score = parseFloat(scale[1]); p.work = p.work.replace(scale[0], ' '.repeat(scale[0].length)); }
  else if (bare) { score = parseFloat(bare[1]); p.work = blank(p.work, bare.index, bare[0].length); }
  else if (!p.question) {
    const found = MOOD_WORDS.find(([re]) => re.test(p.work.replace(/stres\w*/g, '')));
    if (found) score = found[1];
  }
  if (score === null || score < 1 || score > 10) return;
  score = Math.round(score);
  p.work = blank(p.work, word.index, word[0].length);
  p.actions.push({
    kind: 'save', type: 'mood', label: `Nálada ${score}/10`,
    data: { score, date: entryDate(ctx, p.when) }
  });
  note(p, `${score >= 7 ? '😊' : score >= 5 ? '😐' : '😔'} Nálada: ${score}/10`);
  if (score <= 4) p.tips.push('Mrzí ma, že to dnes nie je ono. Krátka prechádzka vonku alebo ľahký pohyb zvyknú pomôcť – a pokojne mi napíš, čo ťa trápi.');
  else if (score >= 8) p.tips.push('Paráda, takú energiu sa oplatí využiť na dobrý tréning. 💪');
}

export function detectStress(p: Parse, ctx: CoachContext): void {
  const word = /\b(?:vy|pre|ne)?stres\w*/.exec(p.work);
  if (!word) return;
  let level: number | null = null;
  const own = p.work.slice(word.index);
  const scale = /(\d+(?:\.\d+)?)\s*(?:\/|z|zo)\s*(?:10|desat\w*)\b/.exec(own) || /(\d+(?:\.\d+)?)\s*(?:\/|z|zo)\s*(?:10|desat\w*)\b/.exec(p.work);
  const bare = /\bstres\w*\s+(?:je |bol |mam |dnes |dneska |na |tak |asi |urovne |uroven |nizky |nizke |vysoky |vysoke )*(\d+(?:\.\d+)?)\b/.exec(p.work);
  if (scale) { level = parseFloat(scale[1]); p.work = p.work.replace(scale[0], ' '.repeat(scale[0].length)); }
  else if (bare) { level = parseFloat(bare[1]); p.work = blank(p.work, bare.index, bare[0].length); }
  else if (!p.question) {
    if (/\bziadn\w* stres|\bstres\w* (?:\w+ )?ziadn|\bbez stresu|nulov/.test(p.work)) level = 1;
    else if (/^ne/.test(word[0]) || /maly|nizk|ziadn|minimal/.test(p.work)) level = 2;
    else if (/\bvyss\w*/.test(p.work)) level = 7;
    else if (/velk|vysok|siln|obrovsk|hrozn|extrem|strasn|riadn|totaln|velmi|uplne|poriadn/.test(p.work)) level = 8;
    else if (/stredn|miern|trochu|trosku/.test(p.work)) level = 5;
    else if (/som (?:\w+ ){0,2}v strese|mam (?:\w+ ){0,2}stres|stresuj|vystresovan|prestresovan|bol\w* som v strese/.test(p.work)) level = 7;
  }
  if (level === null || level < 1 || level > 10) return;
  level = Math.round(level);
  const src = /\b(?:z|zo|kvoli|pre|v)\s+(?:tej |toho |tych |ten |tu )?(prac\w*|skol\w*|rodin\w*|penaz\w*|vztah\w*|skusk\w*|sef\w*|deadlin\w*|zdrav\w*)/.exec(p.work);
  p.work = blank(p.work, word.index, word[0].length);
  const data: any = { level, date: entryDate(ctx, p.when) };
  if (src) data.source = src[1];
  p.actions.push({ kind: 'save', type: 'stress', label: `Stres ${level}/10`, data });
  note(p, `😰 Stres: ${level}/10`);
  if (level >= 7) p.tips.push('Skús dýchanie 4-7-8 (nádych 4 s, zadrž 7 s, výdych 8 s) a krátku prechádzku. Keď budeš chcieť, napíš „ako znížiť stres“.');
}

// ------------------------------------------------------------
// Pohyb
// ------------------------------------------------------------

const SINGLE = ACTIVITIES.flatMap(item => item.aliases.map(a => norm(a)).filter(a => !a.includes(' ') && a.length >= 7).map(a => ({ s: stem(a), item })));
const byName = (name: string) => ACTIVITIES.find(a => a.name === name)!;

export interface ActivityHit { item: ActivityItem; tok: number; start: number; end: number; }

/** Aktivity v texte aj s jedným preklepom v dlhšom slove. */
export function findActivities(text: string): ActivityHit[] {
  const toks = tokenize(text), found: ActivityHit[] = [];
  for (let i = 0; i < toks.length; i++) {
    const hit = matchAt(ACTIVITY_INDEX, toks, i);
    if (hit) {
      const last = toks[i + hit.stems.length - 1];
      found.push({ item: hit.item, tok: i, start: toks[i].i, end: last.i + last.t.length });
      i += hit.stems.length - 1;
      continue;
    }
    if (toks[i].t.length < 7) continue;
    if (/^(?:plakal|nezaspal|zaspal|kracat|skakan)/.test(toks[i].t)) continue;
    const near = SINGLE.find(a => a.s[0] === toks[i].s[0] && withinOneEdit(a.s, toks[i].s));
    if (near && !findFoods(toks[i].t).hits.length) found.push({ item: near.item, tok: i, start: toks[i].i, end: toks[i].i + toks[i].t.length });
  }
  return found;
}

const DID = /\b((bol|bola) som( si)?|som (bol|bola|si dal\w*|dal\w*|mal|mala|absolvoval\w*|prisiel|prisla|sa bol|sa bola)|jsem (byl|byla)|(isiel|isla|siel|sla) som|som (sa |si )?(isiel|isla|siel|sla)|(dal|dala) som si|absolvoval\w*|mam za sebou|odcvicil\w*|zabehol|zabehla|odtrenoval\w*|stihol som|stihla som|mal\w* som|prave som|ja|(?:odkrut|zvlad|dotiah|stih|sprav|urob|makal|odmak|vyslap|preslap|skakal|dokopal|dovliek|zabral|naloz|prekonal|hral|tancoval|nahanal|vybeh|vysl|vysiel|vyliez|zdolal|pretrpel|prezil|skocil|zasl|zasiel|zacvic|absolvov|potrap|zahral)\w* (?:som|sme)|(?:som|sme) (?:si |sa |dnes |vcera |rano |konecne |tam )*(?:odkrut|zvlad|dotiah|stih|sprav|urob|makal|odmak|vyslap|preslap|skakal|dokopal|dovliek|zabral|naloz|prekonal|hral|tancoval|nahanal|vybeh|vysl|vysiel|vyliez|zdolal|pretrpel|prezil|skocil|zasl|zasiel|zacvic|absolvov|potrap|zahral)\w*)\b/;

/** Trvanie z kilometrov: podľa času ("za 27:30"), tempa ("v tempe 5:30"), rýchlosti, inak bežným tempom. */
function paced(text: string, distance: number, item: ActivityItem): number {
  const usual = item.speed || 8;
  const total = /\b(?:za|cas|case|casom) (?:asi |cca |presne |necelych )*(\d{1,3}(?:\.\d+)?)\b(?! ?(?:km|kg|g\b|min|h\b|hod|eur|kcal|dn|den|tyz|mes|sek))/.exec(text);
  if (total) {
    // 2:05 môžu byť hodiny aj minúty: platí to, čo dáva zmysel pri tejto vzdialenosti
    for (const minutes of [+total[1], +total[1] * 60]) {
      const speed = distance / minutes * 60;
      if (speed >= usual * 0.35 && speed <= usual * 2.3) return minutes;
    }
  }
  const speed = /(\d{1,2}(?:\.\d+)?) ?(?:km\/h|km za hod\w*)/.exec(text);
  if (speed && +speed[1] >= 2) return distance / +speed[1] * 60;
  const pace = /\b(?:temp\w*|po) (?:okolo |asi |priemerne |bolo |mal\w* som )*(\d{1,2}(?:\.\d+)?)\b(?! ?(?:min|km|h\b))/.exec(text) || /\b(\d{1,2}(?:\.\d+)?) ?(?:min\w*)? ?(?:\/|na) ?(?:1 )?(?:km|kilometer)\b/.exec(text);
  if (pace && +pace[1] >= 2.5 && +pace[1] <= 20 && usual <= 10) return distance * +pace[1];
  return distance / usual * 60;
}

interface Measure { index: number; length: number; minutes: number; rank: number; }

const PARTIES = /\b(?:chrbat|biceps\w*|triceps\w*|nohy|zadok|hrudnik|prsia|ramena|brucho|legday|leg day|push|pull|core|vrch tela|spodok tela)\b/;
const LIFTED = /\b(?:\d{1,2}|dve|tri|styri|pat|sest) (?:seri\w*|x|krat) (?:po )?(?:\d{1,3}|pat|sest|osem|desat)? ?(?:klik\w*|drep\w*|brus\w*|zhyb\w*|plank\w*)|\b(?:\d{1,3}) (?:klikov|drepov|brusakov|zhybov|anglicakov)\b|\b(?:plank\w*|klik\w*|drep\w*|brus\w*|zhyb\w*|bench\w*|mrtv\w* tah\w*|vypad\w*)\b.{0,24}\b(?:\w+krat|\d{1,2} ?x|\w+ seri\w*|\d+ min\w*|minut\w*)\b|\b(?:bench\w*|drep\w*|squat\w*|mrtv\w* tah\w*|deadlift\w*|biceps\w*|triceps\w*|ramena|veslo\w*|zhyb\w*|klik\w*|tlak\w*|leg press|pritah\w*)\b.{0,14}\b\d ?x ?\d{1,2}\b/;
export function detectExercise(p: Parse, ctx: CoachContext): void {
  // "koľkokrát som bol v posilňovni?", "behala som tento týždeň vôbec?" je otázka na denník
  if (p.future || p.question && !durations(p.work).length && !/\d ?(?:km|kilomet|krok)/.test(p.work)) return;
  // "koľko spálim: bicykel 20 km?" sa len pýta, nič neodcvičil
  if (p.question && /\b(?:kolko|kelo)\b.*\b(?:spal\w*|kcal|kalori\w*|energi\w*|to da|da to|dol[eu])\b/.test(p.work) && !/\b(?:som|sme|dnes|vcera|rano|uz|mam|bol[ai]?)\b/.test(p.work)) return;
  // "vydržím bežať 2 minúty" hovorí o kondícii, nie o tréningu
  if (/\b(?:vydrzim|nevydrzim|zvladnem|zabehnem|ubehnem|odcvicim|nevladzem|spotit|nutnych|partak)\b/.test(p.work) && !/\b(?:som|sme)\b/.test(p.work)) return;
  // "prihlásili sme sa na beh", "stála som pred dverami fitka": k pohybu ešte neprišlo
  if (/\bprihlasil\w*\b|\bpred (?:dvermi|dverami|vchodom|budovou)\b/.test(p.full) && !/\b(?:odcvicil\w*|zacvicil\w*|odbehol|odbehl\w*|zabehol|zabehl\w*)\b/.test(p.work)) return;
  // "autobus meškal 30 minút": čakanie nie je pohyb
  const text = p.work.replace(/\b(?:\d+|pol) ?(?:min\w*|hod\w*) (?:cas\w*|voln\w*)\b|\b(?:ziadn\w*|bez|nemam|nemame) (?:\w+ )?(?:cink\w*|fitk\w*|posilnov\w*|gym\w*|nacin\w*|vybaven\w*)\b/g, w => ' '.repeat(w.length)).replace(/\b(?:meska\w*|caka\w*|zdrza\w*)(?: \w+){0,3}? (?:\d+(?:\.\d+)?|pol|par) ?(?:min|hod)\w*/g, w => ' '.repeat(w.length)), toks = tokenize(text);
  let found = findActivities(text);
  const km = /\b(\d+(?:\.\d+)?|pol|jeden|dva|tri|styri|pat|sest|sedem|osem|devat|desat|jedenast|dvanast|patnast|dvadsat|tridsat)\s*(?:km|kilomet\w*|kilak\w*)\b(?!\/h| za hod)/g, steps = /(\d{3,6})\s*krok\w*/g;
  // "išla 5 km", "prešiel som 8 kilometrov" bez pomenovanej aktivity je chôdza
  if (!found.length) {
    const walked = /\b(?:pre|na|za)?(?:siel|sla|isiel|isla|chodil|chodila|kracal|kracala|slapal|slapala)\b|\bprejst\b|\bpres(?:iel|la) (?:som )?sa\b|\bsa (?:\w+ )?pres(?:iel|la)\b/.exec(text);
    if (walked && (km.test(text) || steps.test(text) || (/\b(?:prejst|prechadz)|\bpres(?:iel|la) (?:som )?sa\b|\bsa (?:\w+ )?pres(?:iel|la)\b/.test(text) && durations(text).length))) {
      found = [{ item: byName('Chôdza'), tok: toks.findIndex(t => t.i === walked.index), start: walked.index, end: walked.index + walked[0].length }];
    }
    km.lastIndex = 0; steps.lastIndex = 0;
  }
  // "hotovo, chrbát a biceps", "bench 3x8 80 kg": odcvičené partie sú silový tréning
  let sure = false, sets = 0, reps = 0;
  const strength = !p.question && LIFTED.test(text) && !/^0 |\b0 (?:klik|zhyb|drep)/.test(text) && !/\b(?:ako|alebo|ci|chcem|kolko|plan|navrhni|je lepsie)\b/.test(text);
  if (strength) {
    // "drepy 4x10", "5 sérií po 5": z počtu sérií sa dá odhadnúť čas aj s oddychom
    for (const s of text.matchAll(/\b(\d{1,2}) ?x ?\d{1,3}\b|\b(\d{1,2}|\w+) (?:seri\w*|krat)\b|\b(tri|styri|pat|sest)krat\b/g)) sets += Math.min(10, parseNumber(s[1] || s[2] || s[3]) ?? 1);
    // "cvičil som 3 série po 20 klikov": všeobecné cvičil nepridáva hodinu tréningu
    if (found.some(f => f.item.name === 'Kalistenika') && !/\d ?kg\b/.test(text)) found = found.filter(f => f.item.name !== 'Silový tréning' || !/^(?:od|za)?cvic(?:il|ila|ili)$/.test(text.slice(f.start, f.end)));
    if (found.length && found.every(f => f.item.name === 'Kalistenika')) sure = true;
    // "60 klikov": asi 20 opakovaní za minútu
    if (!sets) for (const r of text.matchAll(/\b(\w+) (?:\w+(?:ych|ich) )?(?:klik|drep|zhyb|brusak|brucho?lah|sklapac|skracov|anglic|burpee|vypad|vyskok|jumping|sit ?up|push ?up|pull ?up|squat|dip)\w*/g)) reps += parseNumber(r[1]) ?? 0;
  }
  if (!found.length && !p.question && (PARTIES.test(text) && /\b(?:hotov\w*|odcvicen\w*|odmakan\w*|odjazden\w*|splnen\w*|za sebou|done|padl\w*|nalozen\w*)\b/.test(text) || strength)) {
    const at = text.search(LIFTED.test(text) ? LIFTED : PARTIES), word = Math.max(0, toks.findIndex(t => t.i >= at));
    found = [{ item: byName('Silový tréning'), tok: word, start: toks[word].i, end: toks[word].i + toks[word].t.length }];
    sure = true;
  }
  // "dnes nohy hodina", "makala som nohy 45 minút": partia s časom je silový tréning
  const part = !found.length && !p.question && PARTIES.exec(text);
  if (part && durations(text).length === 1 && text.trim().split(/\s+/).length <= 8 && (/\b(?:maka\w*|odmaka\w*|dal\w*|robil\w*|cvic\w*|posil\w*|trening\w*|fitk\w*|gym\w*)\b/.test(text) || text.trim().split(/\s+/).length <= 5) &&
    !/\b(?:bol\w*|masaz\w*|masir\w*|opuch\w*|trpn\w*|stuh\w*|vylozen\w*|hore|v (?:tepl|stud)\w*|ako|ci|chcem|budem|pojdem|zajtra|kurac\w*|moriak\w*|piect|peci\w*|varit)\b/.test(p.full)) {
    found = [{ item: byName('Silový tréning'), tok: Math.max(0, toks.findIndex(t => t.i >= part.index)), start: part.index, end: part.index + part[0].length }];
    sure = true;
  }
  if (!found.length) return;
  // "silový tréning vo fitku", "bola som sa prejsť na prechádzke" je jedna aktivita
  found = found.filter((f, i) => !found.some((g, j) => j < i && g.item === f.item && !/;| a |\d/.test(text.slice(g.end, f.start))));
  // drepy so 100 kg alebo kliky v posilňovni sú jeden silový tréning, nie ďalší pohyb
  if (found.some(f => f.item.name === 'Silový tréning') || (LIFT.test(text) && /\d ?kg\b/.test(text))) {
    const gym = byName('Silový tréning');
    found = found.map(f => f.item.name === 'Kalistenika' ? { ...f, item: gym } : f);
  }
  // všeobecné "cvičil som" pri konkrétnej aktivite nič nepridáva
  const special = found.filter(f => f.item.name !== 'Silový tréning');
  if (special.length) found = found.filter(f => f.item.name !== 'Silový tréning' || !/^(?:trening\w*|cvic\w*|odcvic\w*|workout\w*)$/.test(text.slice(f.start, f.end)) || /\d/.test(text.slice(f.end, f.end + 12)));

  const measures: Measure[] = durations(text).map(d => ({ ...d, rank: 0 }));
  let m: RegExpExecArray | null;
  while ((m = km.exec(text))) measures.push({ index: m.index, length: m[0].length, minutes: -(parseNumber(m[1]) ?? 0), rank: 1 });
  const race = /\b(pol)?maraton\w*/.exec(text);
  if (race && !/serial|film|netflix/.test(text)) measures.push({ index: race.index, length: race[0].length, minutes: race[1] ? -21.1 : -42.2, rank: 1 });
  const took = /\b(?:trval\w*|zabral\w*) (?:(?:mi|nam|to|asi|len|iba|cca|okolo|presne) )*(\d{1,3})(?= *(?:$|;| a ))/.exec(text);
  if (took) measures.push({ index: took.index, length: took[0].length, minutes: +took[1], rank: 0 });
  while ((m = steps.exec(text))) measures.push({ index: m.index, length: m[0].length, minutes: parseFloat(m[1]) / 100, rank: 2 });
  // "nachodených 12 000 krokov": dve slová, ale len jeden údaj, je to jedna chôdza
  found = found.filter((f, i) => i === 0 || measures.length > 1 || !found.slice(0, i).some(g => g.item === f.item));

  const weight = currentWeight(ctx) || 75;
  let intensity: 'low' | 'medium' | 'high' = 'medium';
  if (/lahk|pomal|volne|zlahka|regenerac|rekreac/.test(text)) intensity = 'low';
  else if (/intenziv|tvrd|rychl|naplno|tazk|narocn|svizn|poriadn/.test(text)) intensity = 'high';
  const factor = intensity === 'low' ? 0.8 : intensity === 'high' ? 1.2 : 1;

  // každý údaj patrí k najbližšej aktivite; cez čiarku alebo inú aktivitu je to ďalej
  const pairs = found.flatMap((f, fi) => measures.map((x, xi) => {
    const after = x.index >= f.end, gap = after ? text.slice(f.end, x.index) : text.slice(x.index + x.length, f.start);
    const crossed = found.some((g, gi) => gi !== fi && (after ? g.start >= f.end && g.end <= x.index : g.start >= x.index + x.length && g.end <= f.start));
    return { fi, xi, cost: gap.length + (gap.includes(';') ? 40 : 0) + (/ a /.test(` ${gap} `) ? 25 : 0) + (crossed ? 500 : 0) };
  })).filter(q => q.cost < 400).sort((a, b) => a.cost - b.cost);
  const own: Measure[][] = found.map(() => []), taken = new Set<number>();
  for (const q of pairs) {
    if (taken.has(q.xi) || own[q.fi].some(x => x.rank === measures[q.xi].rank)) continue;
    taken.add(q.xi); own[q.fi].push(measures[q.xi]);
  }

  // "hodinky ukazujú 410 kcal" sú spálené kalórie, nie jedlo
  let watch: number | null = null;
  const burnedAt = /(\d{2,4})\s*(?:kcal|kalori\w*|kal)\b/.exec(text);
  if (burnedAt && (/hodink|garmin|watch|apka|aplikac|spalil|spalen|podla|trenazer|pas ukaz|ukaz/.test(text) || !findFoods(blank(text, burnedAt.index, burnedAt[0].length)).hits.length)) watch = parseFloat(burnedAt[1]);

  const logged = new Set<string>();
  found.forEach((f, idx) => {
    if (logged.has(f.item.name)) return;
    const before = toks.slice(Math.max(0, f.tok - 5), f.tok).map(t => t.t).join(' ');
    if (/\b(po|pred|bez|okrem|namiesto)$/.test(before)) return;
    // "mal som deň voľna od tréningu", "dal som si pauzu od behu"
    if (/\b(?:voln\w*|pauz\w*|oddych\w*|prestavk\w*|pokoj\w*) (?:od|z) ?(?:\w+)?$/.test(before)) return;
    if (/\b(na|do|z|zo)$/.test(before) && !own[idx].length && !DID.test(before)) return;

    const word = toks[f.tok].t;
    const pastVerb = /[aeiouy](?:l|la|li)$/.test(word) && !/bal$/.test(word) || /^(?:zabehol|prebehol|odbehol)$/.test(word) || (/bal$/.test(word) && (p.dated || DID.test(before)));
    const did = sure || DID.test(before) || DID.test(text.slice(Math.max(0, f.start - 30), f.start));
    const time = own[idx].find(x => x.rank === 0), distance = own[idx].find(x => x.rank === 1), walked = own[idx].find(x => x.rank === 2);
    let hit = time || distance || walked;
    // "dnes plávala 45": číslo bez jednotky hneď za aktivitou sú minúty
    if (!hit) {
      const bare = /^ (?:som |si |sa |dnes |asi |cca |tak |len |iba |okolo )*(\d{1,3})(?= *(?:$|;| a ))/.exec(text.slice(f.end));
      if (bare && +bare[1] >= 5 && +bare[1] <= 300) hit = { index: f.end, length: bare[0].length, minutes: +bare[1], rank: 0 };
    }
    // "dvadsať minút stepper a potom dvadsaťpäť veslo": druhé číslo sú tiež minúty
    if (!hit && !pastVerb) {
      const lead = /(?:^|; ?|a |potom )(\d{1,3}) $/.exec(text.slice(0, f.start));
      if (lead && +lead[1] >= 5 && +lead[1] <= 180 && (p.actions.some(a => a.kind === 'save' && a.type === 'exercise') || measures.some(x => x.rank === 0))) hit = { index: f.start - lead[1].length - 1, length: lead[1].length, minutes: +lead[1], rank: 0 };
    }
    if (p.question && !pastVerb && !did) return;
    if (!hit && !pastVerb && !did) return;

    let minutes = hit ? hit.minutes < 0 ? paced(text, -hit.minutes, f.item) : hit.minutes : sets && sure ? Math.min(60, Math.max(5, sets * 3)) : reps >= 5 && f.item.name === 'Kalistenika' ? Math.min(90, Math.max(1, Math.round(reps / 20))) : f.item.defaultMin;
    minutes = Math.round(minutes);
    if (minutes <= 0 || minutes > 900) return;
    own[idx].forEach(x => { p.work = blank(p.work, x.index, x.length); });
    if (hit) p.work = blank(p.work, hit.index, hit.length);
    p.work = blank(p.work, f.start, f.end - f.start);
    logged.add(f.item.name);

    let burned = Math.round(f.item.met * factor * weight * (minutes / 60));
    if (watch !== null && found.length === 1 && burnedAt) { burned = Math.round(watch); p.work = blank(p.work, burnedAt.index, burnedAt[0].length); }
    p.actions.push({
      kind: 'save', type: 'exercise', label: `${f.item.name} ${minutes} min`,
      data: { type: f.item.name, duration: minutes, intensity, caloriesBurned: burned, ...(walked ? { steps: Math.round(walked.minutes * 100) } : {}), date: entryDate(ctx, p.when) }
    });
    note(p, `🏃 ${f.item.name}: ${minutes} min, ${watch !== null && found.length === 1 ? '' : 'približne '}${burned} kcal` +
      (hit ? '' : ' (trvanie som odhadol – ak to bolo inak, napíš mi koľko minút)'));
  });
}
