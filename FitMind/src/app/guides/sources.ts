import type { Lang } from '../moves/words';

/** Druh dôkazu, zoradený od najsilnejšieho. Čitateľ má vidieť, či ide o prehľad mnohých štúdií, alebo o jednu malú. */
export type Kind = 'review' | 'guideline' | 'study' | 'advice';
export const KINDS: Record<Kind, Record<Lang, string>> = {
  review: { sk: 'Prehľad štúdií', en: 'Review of studies' },
  guideline: { sk: 'Odborné odporúčanie', en: 'Expert guideline' },
  study: { sk: 'Jedna štúdia', en: 'Single study' },
  advice: { sk: 'Rada zdravotnej alebo štátnej inštitúcie', en: 'Advice from a public body or charity' }
};
export interface Source { kind: Kind; by: string; title: string; where: string; url: string; }

/**
 * Stránka každého zdroja bola 1. 1. 2027 porovnaná s tým, čo z neho tvrdíme. Pri anderson, behm a acsm09 to bol len abstrakt,
 * pri posture, flex a aha zhrnutie inštitúcie, nie celá práca.
 */
export const SOURCES = {
  burke: { kind: 'review', by: 'Burke a kol., 2021', title: 'Risk Factors for Injuries in Runners: A Systematic Review of Foot Strike Technique and Its Classification at Impact', where: 'Orthopaedic Journal of Sports Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8436320' },
  anderson: { kind: 'review', by: 'Anderson a kol., 2020', title: 'What are the Benefits and Risks Associated with Changing Foot Strike Pattern During Running?', where: 'Sports Medicine', url: 'https://pubmed.ncbi.nlm.nih.gov/31823338/' },
  heider: { kind: 'study', by: 'Heiderscheit a kol., 2011', title: 'Effects of Step Rate Manipulation on Joint Mechanics during Running', where: 'Medicine & Science in Sports & Exercise', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3022995' },
  cadence: { kind: 'review', by: 'Figueiredo a kol., 2025', title: 'The Influence of Running Cadence on Biomechanics and Injury Prevention: A Systematic Review', where: 'Cureus', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12440572/' },
  economy: { kind: 'review', by: 'Van Hooren a kol., 2024', title: 'The Relationship Between Running Biomechanics and Running Economy', where: 'Sports Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11127892' },
  spike: { kind: 'study', by: 'Frandsen a kol., 2025', title: 'How much running is too much? Identifying high-risk running sessions in a 5200-person cohort study', where: 'British Journal of Sports Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110' },
  shoes: { kind: 'review', by: 'Relph a kol., 2022', title: 'Running shoes for preventing lower limb running injuries in adults', where: 'Cochrane Database of Systematic Reviews', url: 'https://www.cochrane.org/evidence/CD013368_running-shoes-preventing-lower-limb-running-injuries-adults' },
  c25k: { kind: 'advice', by: 'NHS', title: 'Couch to 5K running plan', where: 'nhs.uk', url: 'https://www.nhs.uk/better-health/get-active/get-running-with-couch-to-5k/couch-to-5k-running-plan' },
  talk: { kind: 'advice', by: 'CDC', title: 'How to Measure Physical Activity Intensity', where: 'cdc.gov', url: 'https://www.cdc.gov/physical-activity-basics/measuring/index.html' },
  posture: { kind: 'advice', by: 'NHS South Tees', title: 'Posture Reformed (podľa Slater a kol., JOSPT 2019)', where: 'southtees.nhs.uk', url: 'https://www.southtees.nhs.uk/wp-content/uploads/2024/11/Posture-Reformed-A5-4pp-V2.pdf' },
  neck: { kind: 'review', by: 'Mahmoud a kol., 2019', title: 'The Relationship Between Forward Head Posture and Neck Pain: a Systematic Review and Meta-Analysis', where: 'Current Reviews in Musculoskeletal Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6942109' },
  breaks: { kind: 'advice', by: 'HSE', title: 'Work routine and breaks', where: 'hse.gov.uk', url: 'https://www.hse.gov.uk/Msd/dse/work-routine.htm' },
  desk: { kind: 'advice', by: 'HSE', title: 'Good posture when using display screen equipment', where: 'hse.gov.uk', url: 'https://www.hse.gov.uk/MSD/dse/good-posture.htm' },
  handling: { kind: 'advice', by: 'HSE', title: 'Good handling technique', where: 'hse.gov.uk', url: 'https://hse.gov.uk/msd/manual-handling/good-handling-technique.htm' },
  flex: { kind: 'review', by: 'Saraceni a kol., 2020', title: 'To Flex or Not to Flex? (zhrnutie Curtin University)', where: 'Journal of Orthopaedic & Sports Physical Therapy', url: 'https://www.curtin.edu.au/research/news/curtin-study-prompts-re-think-of-lifting-with-a-straight-back?type=media' },
  lifting: { kind: 'advice', by: 'Washmuth a kol., 2022', title: 'Lifting Techniques: Why Are We Not Using Evidence To Optimize Movement?', where: 'International Journal of Sports Physical Therapy', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8720246' },
  back: { kind: 'advice', by: 'NHS', title: 'Back pain', where: 'nhs.uk', url: 'https://www.nhs.uk/conditions/back-pain/' },
  who: { kind: 'guideline', by: 'WHO, 2020', title: 'WHO Guidelines on Physical Activity and Sedentary Behaviour', where: 'World Health Organization', url: 'https://www.ncbi.nlm.nih.gov/books/NBK566048/' },
  cadence100: { kind: 'review', by: 'Tudor-Locke a kol., 2018', title: 'How fast is fast enough? Walking cadence (steps/min) as a practical estimate of intensity in adults', where: 'British Journal of Sports Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6029645' },
  warm: { kind: 'advice', by: 'NHS', title: 'How to warm up before exercising', where: 'nhs.uk', url: 'https://www.nhs.uk/live-well/exercise/how-to-warm-up-before-exercising/' },
  behm: { kind: 'review', by: 'Behm a kol., 2016', title: 'Acute effects of muscle stretching on physical performance, range of motion, and injury incidence', where: 'Applied Physiology, Nutrition, and Metabolism', url: 'https://pubmed.ncbi.nlm.nih.gov/26642915/' },
  chaabene: { kind: 'review', by: 'Chaabene a kol., 2019', title: 'Acute Effects of Static Stretching on Muscle Strength and Power', where: 'Frontiers in Physiology', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6895680' },
  herman: { kind: 'review', by: 'Herman a kol., 2012', title: 'The effectiveness of neuromuscular warm-up strategies for preventing lower limb injuries during sports participation', where: 'BMC Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3408383' },
  bhf: { kind: 'advice', by: 'British Heart Foundation', title: 'Strength exercises', where: 'bhf.org.uk', url: 'https://www.bhf.org.uk/informationsupport/heart-matters-magazine/activity/strength-exercises' },
  ikeda: { kind: 'study', by: 'Ikeda a kol., 2009', title: 'The Valsalva Maneuver Revisited: the Influence of Voluntary Breathing on Isometric Muscle Strength', where: 'Journal of Strength and Conditioning Research', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2883611' },
  aha: { kind: 'guideline', by: 'American Heart Association, 2023', title: 'Resistance Exercise Training in Individuals With and Without Cardiovascular Disease (zhrnutie ACC)', where: 'Circulation', url: 'https://www.acc.org/Latest-in-Cardiology/ten-points-to-remember/2023/12/19/15/33/resistance-exercise-training' },
  acsm: { kind: 'guideline', by: 'ACSM, 2026', title: 'Resistance Training Prescription for Muscle Function, Hypertrophy, and Physical Performance in Healthy Adults', where: 'Medicine & Science in Sports & Exercise', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823' },
  acsm09: { kind: 'guideline', by: 'ACSM, 2009', title: 'Progression models in resistance training for healthy adults', where: 'Medicine & Science in Sports & Exercise', url: 'https://pubmed.ncbi.nlm.nih.gov/19204579/' }
} satisfies Record<string, Source>;
export type SourceId = keyof typeof SOURCES;
/** Údaj zdroja v jazyku stránky; názvy prác ostávajú v origináli. */
export const local = (text: string, lang: Lang): string => lang === 'sk' ? text : text.replace(' a kol.', ' et al.').replace('podľa Slater', 'after Slater').replace('zhrnutie Curtin University', 'summary by Curtin University').replace('zhrnutie ACC', 'summary by the ACC');
