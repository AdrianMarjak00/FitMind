import type { Verdict } from '../../guides/text';
import type { Lang } from '../../moves/words';

/** Popisky stránok s manuálmi. */
const sk = {
  title: 'Manuály', lead: 'Beh, sedenie, dvíhanie aj prvý deň vo fitku. Krátko, názorne a so zdrojmi.', all: 'Všetky manuály', moves: 'Ukážky cvikov', movesText: 'Ako presne robiť drep, klik a ďalšie cviky.',
  play: 'Prehrať', pause: 'Zastaviť', slow: 'Spomaliť', views: 'Čo ukazuje figurína', in: 'Nádych', out: 'Výdych', free: 'Dýchaj plynulo',
  tempo: 'Krokov za minútu', stepLength: 'dĺžka kroku', sound: 'Zvuk krokov', how: 'Ako na to', habit: 'Zaužívaná rada, nemáme k nej štúdiu',
  quiz: 'Pravda, alebo mýtus?', quizLead: 'Najprv si tipni, potom uvidíš, čo hovoria štúdie.', hit: 'Trafa.', miss: 'Tentoraz inak.', stop: 'Kedy prestať a ísť k lekárovi',
  sources: 'Odkiaľ to vieme', source: 'Zdroj', note: 'Manuál zhŕňa zdroje nižšie vlastnými slovami. Nenahrádza lekára, fyzioterapeuta ani trénera.', next: 'Ďalší manuál',
  plan: 'Plán na deväť týždňov', week: 'Týždeň', run: 'Beh', walk: 'Chôdza', min: 'min', each: 'Všetky tri behy v týždni sú rovnaké.', day: 'beh', total: 'Aj s 5 minútami chôdze na začiatku a na konci:', planBy: 'Podľa plánu NHS Couch to 5K.',
  weight: 'Kedy pridať váhu?', kg: 'Váha (kg)', goal: 'Plán opakovaní', done: 'Koľko šlo', same: 'Ostaň na tejto váhe, kým nespravíš aspoň o jedno opakovanie viac, než je plán.', fill: 'Vyplň všetky tri polia.', reps: 'Aj pol kila navyše by bolo viac ako 10 %. Ostaň na tejto váhe a pridaj ďalšie opakovanie.', add: 'Nabudúce skús', addNote: 'Ak také kotúče nemáš, ostaň na tejto váhe a pridaj opakovanie.'
};
export const UI: Record<Lang, typeof sk> = {
  sk,
  en: {
    title: 'Guides', lead: 'Running, sitting, lifting and your first day at the gym. Short, visual and with sources.', all: 'All guides', moves: 'Exercise demos', movesText: 'How to do squats, push-ups and more.',
    play: 'Play', pause: 'Pause', slow: 'Slow motion', views: 'What the figure shows', in: 'Breathe in', out: 'Breathe out', free: 'Keep breathing',
    tempo: 'Steps per minute', stepLength: 'step length', sound: 'Step sound', how: 'How to do it', habit: 'Common advice, we have no study for it',
    quiz: 'True or myth?', quizLead: 'Take a guess first, then see what the studies say.', hit: 'Spot on.', miss: 'Not this time.', stop: 'When to stop and see a doctor',
    sources: 'How we know', source: 'Source', note: 'This guide sums up the sources below in our own words. It does not replace a doctor, physiotherapist or trainer.', next: 'Next guide',
    plan: 'Nine-week plan', week: 'Week', run: 'Run', walk: 'Walk', min: 'min', each: 'All three runs this week are the same.', day: 'run', total: 'With 5 minutes of walking before and after:', planBy: 'Based on the NHS Couch to 5K plan.',
    weight: 'When to add weight?', kg: 'Weight', goal: 'Planned reps', done: 'Reps you did', same: 'Stay at this weight until you can do at least one rep more than planned.', fill: 'Fill in all three fields.', reps: 'Even the next half step would be more than 10%. Keep this weight and add another rep.', add: 'Next time try', addNote: 'If you do not have plates that small, keep the weight and add a rep.'
  }
};
export const VERDICTS: Record<Verdict, Record<Lang, string>> = {
  true: { sk: 'Pravda', en: 'True' }, myth: { sk: 'Mýtus', en: 'Myth' }, open: { sk: 'Nevie sa', en: 'Not clear' }
};
