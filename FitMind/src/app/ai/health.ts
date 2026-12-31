import { heartTrouble, justBorn, pregnantMe } from './acute';
import { norm } from './text';

/**
 * Zdravotné okolnosti, na ktoré treba myslieť aj o pár správ neskôr:
 * z profilu (zdravotné obmedzenia) a z toho, čo človek napísal v tomto rozhovore.
 */
export type Health = 'pregnant' | 'nursing' | 'heart' | 'pressure' | 'kidney' | 'diabetes' | 'eating' | 'minor' | 'recovering';

/** V rozhovore sa pamätá aj vek do 18 („age14“) a to, že človek je na keto diéte („keto“). */
export const heardAge = (heard: string[] | undefined): number => +((heard || []).map(h => /^age(\d+)$/.exec(h)?.[1]).find(Boolean) || 0);
const KETO = /\b(?:som|idem|drzim|davam|skusam|mam|zacal\w* som|prechadzam) (?:teraz |uz |stale |momentalne |prisn\w* |na )*(?:keto|low ?carb|nizkosacharid)\w*|\bjem (?:len |teraz )*(?:keto|low ?carb|nizkosacharid)\w*/;
/** Lieky na cholesterol, pri ktorých prekáža grapefruit. */
export const STATIN = /\b(?:\w*statin\w*|sortis|crestor|torvacard|liek\w* na (?:\w+ )?cholesterol\w*|tabletk\w* na (?:\w+ )?cholesterol\w*)\b/;
/** Čo platí pre ďalšie odpovede, hoci to nie je choroba. */
export function habitsTold(t: string, age: number): string[] {
  const out: string[] = [];
  if (age >= 8 && age < 18 && !/\b(?:syn\w*|dcer\w*|diet\w*|brat\w*|sestr\w*|kamarat\w*)\b/.test(t)) out.push(`age${age}`);
  if (KETO.test(t) && !/\b(?:nie som|uz nie|nechcem|co je|oplati|mam skusit)\b/.test(t)) out.push('keto');
  // lieky a okolnosti, na ktoré sa ďalšia otázka pýta len krátko: „a pivo večer?“
  if (!OTHER.test(t) && !/\b(?:nemam|neberiem|uz neberiem|dobral\w* som)\b/.test(t)) {
    if (/\b(?:uzivam|beriem|mam|dostal\w*|predpisal\w*) (?:\w+ ){0,3}?antibiotik\w*/.test(t)) out.push('antibiotics');
    if (/\bwarfar\w*/.test(t)) out.push('warfarin');
    if (/\b(?:beriem|uzivam|mam)\b/.test(t) && STATIN.test(t)) out.push('statin');
    if (/\beuthyrox\w*|\bletrox\w*|\blevotyrox\w*|\bhypotyre\w*/.test(t)) out.push('thyroid');
    if (/\b(?:kramy|menstruaci[aue]|menzes|merina)\b/.test(t) && /\b(?:mam|zacal\w*|dostala|prisl\w*|bol\w*)\b/.test(t) && !/\bmeska|\bvynech|\bnemam/.test(t)) out.push('period');
  }
  return out;
}

const OTHER = /\b(?:mama|mamka|otec|oco|ocko|manzel\w*|muz|zena|frajer\w*|priatel\w*|brat|sestra|syn|dcera|babka|dedo|kamarat\w*|kolega|kolegyna|svokr\w*|sef\w*)\b(?! som\b)(?: \w+){0,4}? (?:ma|je|mal|mala|trpi|dojci|berie)\b/;
/** „kamarátka vracia po jedle“: reč je o niekom inom. */
export const aboutOther = (t: string): boolean => /\b(?:mama|mamu|mame|mamk\w*|otec|otc\w*|babk\w*|ded(?:o|k\w*)|svokr\w*|manzel\w*|frajer\w*|priatel\w*|brat\w*|sestr\w*|syn\w*|dcer\w*|kamarat\w*|kamos\w*|koleg\w*|spoluziac\w*)\b/.test(t);
const NURSING = /\b(?:dojcim|kojim|po porode|sestonedel\w*|dojcen\w*|kojen\w*)\b/;
const RULES: Array<[Health, RegExp]> = [
  ['pressure', /\b(?:mam|mavam|trpim na|beriem lieky na|liecim sa na|diagnostikoval\w* mi|zistili mi|mi zistili|mi potvrdili) (?:\w+ )?(?:vysok\w* |zvysen\w* )?(?:krvn\w* )?(?:tlak\b(?! \d)|hypertenz\w*)/],
  ['kidney', /\b(?:mam|trpim na|po|liecim sa na) (?:\w+ ){0,2}?(?:chor|poskoden|slab|zl|jedn)\w* oblick\w*|\b(?:ochoreni\w*|chorob\w*|zlyhan\w*|zlyhav\w*|zapal\w*|kamen\w*) (?:\w+ )?oblic\w*|\boblickov\w* (?:kamen|nedostatoc|choro)\w*|\bdialyz\w*|\bproblem\w* s oblick\w*/],
  ['diabetes', /\b(?:mam|trpim na|zistili mi|mi zistili|potvrdili mi|mi potvrdili|diagnostikovali mi) (?:\w+ ){0,2}?(?:cukrovk\w*|diabet\w*)|\bsom (?:\w+ )?(?:diabeti\w*|cukrovkar\w*)|\b(?:mam|zistili mi|mi zistili) (?:\w+ )?(?:vysok|zvysen)\w* cukor\b|\b(?:pich\w* si|beriem|davam si) (?:\w+ )?(?:inzulin\w*|metformin\w*)/]
];
/** Vysoký tlak sa musí povedať ako vysoký, „mám tlak v práci“ ním nie je. */
const HIGH = /\b(?:vysok|zvysen)\w*|\bhypertenz|\blieky? na (?:\w+ )?tlak/;

export function healthTold(t: string): Health[] {
  if (OTHER.test(t)) return [];
  const out = RULES.filter(([id, re]) => re.test(t) && (id !== 'pressure' || HIGH.test(t)) && !/\bnemam\b/.test(t)).map(([id]) => id);
  if (heartTrouble(t) && /\b(?:mam|som|mal|mala|po|prekonal\w*|trpim)\b/.test(t)) out.push('heart');
  if (pregnantMe(t)) out.push('pregnant');
  else if ((NURSING.test(t) || justBorn(t)) && !/\bneko?jim\b|\bnedojcim\b/.test(t)) out.push('nursing');
  return out;
}

export function healthOf(profile: any, heard: string[] = []): Set<Health> {
  const out = new Set<Health>(heard.filter(h => !/^(?:age\d+|keto|antibiotics|warfarin|thyroid|period|statin)$/.test(h)) as Health[]);
  if (heardAge(heard)) out.add('minor');
  // uložené z rozhovoru, platí aj v novom
  if (profile?.recovering) out.add('recovering');
  else if (profile?.pregnant) out.add(profile.nursing ? 'nursing' : 'pregnant');
  // povedané trénerovi v niektorom z minulých rozhovorov (limits.ts)
  if (profile?.trainingLimits?.includes?.('tlak')) out.add('pressure');
  if (profile?.trainingLimits?.includes?.('cukor')) out.add('diabetes');
  const lines: any[] = Array.isArray(profile?.medicalConditions) ? profile.medicalConditions : profile?.medicalConditions ? [profile.medicalConditions] : [];
  for (const line of lines) {
    const t = norm(String(line));
    if (/\btehot|\bgravid/.test(t)) out.add('pregnant');
    if (/\bdojc|\bkoj/.test(t)) out.add('nursing');
    if (heartTrouble(t) || /\bsrdc/.test(t)) out.add('heart');
    if (/\btlak|\bhypertenz/.test(t) && !/\bnizk/.test(t)) out.add('pressure');
    if (/\boblic/.test(t)) out.add('kidney');
    if (/\bcukrovk|\bdiabet|\binzulin/.test(t) && !/\bv rodine/.test(t)) out.add('diabetes');
    if (/\banorex|\bbulim|\bporuch\w* prijmu/.test(t)) out.add('eating');
  }
  return out;
}
