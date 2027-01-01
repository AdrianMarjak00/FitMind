import { Lang } from '../../moves/words';

/** Popisky obrazoviek s cvikmi. */
export const UI: Record<Lang, Record<'title' | 'lead' | 'all' | 'area' | 'gear' | 'none' | 'play' | 'pause' | 'slow' | 'time' | 'right' | 'wrong' | 'watch' | 'in' | 'out' | 'free' | 'main' | 'also' | 'close' | 'above' | 'note' | 'steps' | 'back' | 'variant' | 'video' | 'videoBy' | 'figure' | 'youtube', string>> = {
  sk: {
    title: 'Ako správne cvičiť', lead: 'Ťukni na cvik. Figurína ti ukáže pohyb, svaly, ktoré pracujú, aj najčastejšie chyby.',
    all: 'Všetko', area: 'Časť tela', gear: 'S čím cvičíš', none: 'Taký cvik tu zatiaľ nemám. Skús iný výber.',
    play: 'Prehrať', pause: 'Zastaviť', slow: 'Spomaliť', time: 'Posúvať pohyb ručne', right: 'Správne', wrong: 'Chyba', watch: 'Na čo si dať pozor',
    in: 'Nádych', out: 'Výdych', free: 'Dýchaj plynulo', main: 'Pracuje najmä', also: 'Pomáha', close: 'Zavrieť', above: 'Pohľad zhora',
    note: 'Ukážka je všeobecná. Keď pri cviku niečo bolí, prestaň.', steps: 'Postup', back: 'Späť na tréning', variant: 'Ktorá verzia cviku',
    video: 'Pozrieť skutočné video', videoBy: 'YouTube, po anglicky:', figure: 'Späť na animáciu', youtube: 'Otvoriť na YouTube'
  },
  en: {
    title: 'How to do it right', lead: 'Tap an exercise. The figure shows the movement, the working muscles and the most common mistakes.',
    all: 'All', area: 'Body part', gear: 'Equipment', none: 'No exercise like that yet. Try another filter.',
    play: 'Play', pause: 'Pause', slow: 'Slow motion', time: 'Move through the exercise by hand', right: 'Correct', wrong: 'Mistake', watch: 'Watch out for',
    in: 'Breathe in', out: 'Breathe out', free: 'Keep breathing', main: 'Main muscles', also: 'Helping', close: 'Close', above: 'View from above',
    note: 'This is a general guide. Stop if anything hurts.', steps: 'Steps', back: 'Back to FitMind', variant: 'Version of the exercise',
    video: 'Watch a real video', videoBy: 'YouTube:', figure: 'Back to the animation', youtube: 'Open on YouTube'
  }
};
