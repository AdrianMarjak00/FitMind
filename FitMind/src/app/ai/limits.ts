import { aboutOther } from './health';

/**
 * Na čo má tréningový plán brať ohľad. Človek to povie trénerovi raz
 * („bolí ma koleno“, „tlak mám 165 na 100“), uloží sa to do profilu a platí to
 * v Tréningoch aj v ďalších rozhovoroch, kým nepovie, že to prešlo.
 */
export type Limit = 'koleno' | 'chrbát' | 'rameno' | 'ruka' | 'členok' | 'tlak' | 'cukor';

interface Rule { word: string; /** „beriem ohľad na …“ */ on: string; /** čo napísať, keď to prejde */ gone: string; }
export const LIMITS: Record<Limit, Rule> = {
  'koleno': { word: '(?:kolen\\w*)', on: 'koleno', gone: 'koleno ma už nebolí' },
  'chrbát': { word: '(?:chrb\\w*|kriz(?:e|och|a|ami)?|platnick\\w*|seknut\\w*)', on: 'chrbát', gone: 'chrbát ma už nebolí' },
  'rameno': { word: '(?:ramen\\w*|plec\\w*)', on: 'rameno', gone: 'rameno ma už nebolí' },
  'ruka': { word: '(?:zapast\\w*|lak(?:et|t\\w*))', on: 'zápästie alebo lakeť', gone: 'ruka ma už nebolí' },
  'členok': { word: '(?:clen(?:ok|k\\w*)|achil\\w*|pat[ayu]\\b)', on: 'členok', gone: 'členok ma už nebolí' },
  'tlak': { word: '(?:(?:krvn\\w* )?tlak\\w*)', on: 'vysoký tlak', gone: 'tlak už mám v poriadku' },
  'cukor': { word: '(?:cukor|cukrovk\\w*|glykemi\\w*)', on: 'vysoký cukor', gone: 'cukor už mám v poriadku' }
};
const ALL = Object.keys(LIMITS) as Limit[];
const PAINS: Limit[] = ['koleno', 'chrbát', 'rameno', 'ruka', 'členok'];

export const limitsOf = (profile: any): Limit[] => (Array.isArray(profile?.trainingLimits) ? profile.trainingLimits : []).filter((l: any) => ALL.includes(l));
export const isPain = (l: Limit): boolean => PAINS.includes(l);

const HURTS = '(?:boli|bolia|bolelo|bolela|boleli|bolieva|bolievaju|pobolieva\\w*|picha|pichlo|puka|opuch\\w*)', OVER = /\b(?:uz (?:\w+ ){0,3}?(?:neboli\w*|nebolia|v poriadku|ok|dobr\w*|zdrav\w*|nemam)|(?:neboli|nebolia)\b(?: \w+){0,3} uz|prestal\w* (?:ma )?boliet|je uz (?:v poriadku|ok|dobr\w*))/;

/** Čo človek práve povedal o sebe. Svalovica po tréningu ani bolesť niekoho iného sa neráta. */
export function limitsTold(t: string): Limit[] {
  if (OVER.test(t) || aboutOther(t) || /\bsvalovic\w*|\bnemam\b|\bneboli\b|\bnebolia\b|\baby\b.*\bneboleli?\b|\bkeby\b|\bco (?:ak|ked)\b/.test(t)) return [];
  const out = PAINS.filter(l => {
    const w = LIMITS[l].word;
    return new RegExp(`\\b${HURTS}\\b(?: (?:ma|mi|nas|trochu|velmi|dost|stale|zase|opat|prave|lave|pravy|lavy|prava|lava|obe|v|vo|to|spodn\\w*))* ${w}|\\b${w}(?: \\w+){0,2}? (?:ma |mi |stale |velmi |trochu |dost )*${HURTS}\\b|\\b(?:mam|operovan\\w*|po operacii|zranen\\w*|zranil\\w* som si|vyvrtnut\\w*|vyvrtol som si|poranen\\w*) (?:si )?(?:\\w+ )?(?:chor\\w* |zl\\w* |bolav\\w* |zranen\\w* |vyskocen\\w* |po operacii )${w}|\\b(?:operacia|operacii|zranen\\w*|poranen\\w*|vyvrtnut\\w*|vyskocen\\w*) ${w}`).test(t);
  });
  const bp = /\btlak\b(?: \w+){0,3}? (\d{2,3}) ?(?:na|\/|lomeno) ?(\d{2,3})\b/.exec(t);
  if (bp && (+bp[1] >= 140 || +bp[2] >= 90) && +bp[1] < 260 || /\b(?:mam|mavam|zistili mi|mi zistili|beriem lieky na|liecim sa na|trpim na) (?:\w+ )?(?:vysok\w*|zvysen\w*) (?:krvn\w* )?tlak\b|\bliek\w* na (?:vysok\w* )?tlak\b|\bmam hypertenz\w*/.test(t)) out.push('tlak');
  if (/\b(?:mam|zistili mi|mi zistili|trpim na|povedal\w* (?:mi )?(?:\w+ )?mam) (?:\w+ )?(?:vysok\w* cukor|zvysen\w* cukor|cukrovk\w*|diabet\w*)|\bsom (?:\w+ )?(?:diabetik\w*|cukrovkar\w*)|\b(?:beriem|picham si|davam si|uzivam) (?:\w+ )?(?:metformin\w*|inzulin\w*)/.test(t)) out.push('cukor');
  return out;
}

/** „koleno ma už nebolí“, „tlak už mám v poriadku“: z uložených vráti tie, ktoré prešli. */
export function limitsGone(t: string, saved: Limit[]): Limit[] {
  if (!saved.length || !OVER.test(t) || /\?|\b(?:kedy|ak|keby|neviem)\b/.test(t)) return [];
  const named = saved.filter(l => new RegExp(`\\b${LIMITS[l].word}|${l === 'ruka' ? '\\bruk[ay]\\b' : '(?!)'}`).test(t));
  return named.length ? named : /^(?:uz (?:ma )?(?:to |nic )?(?:neboli|nebolia)|(?:to )?(?:ma )?uz (?:to )?neboli|uz ma nic neboli)\b/.test(t) ? saved.filter(isPain) : [];
}

export const limitNames = (list: Limit[]): string => list.map(l => LIMITS[l].on).join(', ').replace(/, ([^,]+)$/, ' a $1');
