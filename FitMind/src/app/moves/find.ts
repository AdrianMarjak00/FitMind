import { Clip, clipById } from './clips';

/**
 * Ktoré ukážky patria k názvu cviku z plánu alebo od trénera. Prvá zhoda platí, preto sú užšie názvy vyššie.
 * Čo tu nie je (beh, joga, dýchanie), ukážku nemá a appka ju neponúka.
 */
const RULES: Array<[RegExp, string]> = [
  [/bulharsk/, 'bulgarian'],
  [/stolick|podrep/, 'squat-box'],
  [/drepy? bez vahy/, 'squat'],
  [/leg press/, 'leg-press vypad:lunge'],
  [/drep/, 'squat squat-bar'],
  [/vypady? v chodzi/, 'lunge-walk'],
  [/vypad/, 'lunge'],
  [/vypony.*opor/, 'calf-support'],
  [/vypony/, 'calf-raise'],
  [/zakopavanie na kladke/, 'kickback'],
  [/zakopav/, 'leg-curl thrust:bridge thrust:hip-thrust'],
  [/mostik na jednej/, 'bridge-single'],
  [/hip thrust/, 'bridge hip-thrust'],
  [/mostik/, 'bridge'],
  [/mrtvy tah/, 'hinge rdl'],
  [/vystretej nohy/, 'leg-lift'],
  [/zdvihy noh/, 'leg-raise'],
  [/podhmat/, 'chin-up'],
  [/zhyb|stahovanie/, 'pull-up pulldown'],
  [/face pull/, 'face-pull'],
  [/pritahy kladky/, 'row-cable'],
  [/pritahy gumy/, 'row-band'],
  [/pritahy/, 'row-body row-bar gum:row-band'],
  [/superman/, 'superman'],
  [/tricepsove kliky/, 'dips'],
  [/stenu/, 'push-up-wall'],
  [/sikmej/, 'incline'],
  [/rozpaz/, 'fly'],
  [/klik|bench/, 'push-up bench'],
  [/nad hlavu/, 'pike press'],
  [/upazov/, 'lateral'],
  [/predpaz/, 'front-raise'],
  [/vytacanie/, 'rotation'],
  [/kladivov/, 'hammer'],
  [/triceps|stlacanie/, 'pushdown'],
  [/biceps/, 'curl'],
  [/plank.*bocny plank.*bird/, 'plank side-plank bird-dog'],
  [/bocny plank/, 'side-plank'],
  [/plank/, 'plank'],
  [/bird/, 'bird-dog'],
  [/dead bug bez/, 'dead-bug-legs'],
  [/dead bug/, 'dead-bug'],
  [/bicycle/, 'bicycle'],
  [/interval/, 'climber'],
  [/macac/, 'cat-cow'],
  [/ram(en|ien).*bok/, 'shoulder-roll'],
  [/clenka/, 'ankle'],
  [/strecing/, 'hip-flexor hamstring child']
];

const plain = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Ukážky k cviku, napríklad klik aj bench press pri „Bench press / kliky“. Prázdne = ukážku nemáme. */
export function clipsFor(name: string): Clip[] {
  const text = plain(name), rule = RULES.find(([re]) => re.test(text));
  if (!rule) return [];
  // „slovo:ukážka“ platí, len keď to slovo v názve naozaj je
  return rule[1].split(' ').map(part => part.split(':')).filter(p => p.length === 1 || text.includes(p[0]))
    .map(p => clipById(p[p.length - 1])).filter((c): c is Clip => !!c);
}
