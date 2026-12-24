// Verejná stránka hrnca (landing/hrniec, landing/en/pot). Otvára ju aj človek, ktorý FitMind nepozná, preto je malá a bez účtu.
import { askSave } from '../src/app/pot/pending';
import { mountPot } from '../src/app/pot/ui';

const host = document.getElementById('hrniec-app')!;
const lang = document.documentElement.lang === 'en' ? 'en' : 'sk';

mountPot(host, {
  lang,
  linkBase: location.origin + location.pathname + '#',
  // denník je zatiaľ len po slovensky, anglická stránka ponúkne kópiu do iného denníka
  onSave: lang === 'sk' ? async (_, hash) => { askSave(hash); location.href = '/varim#' + hash; return false; } : undefined,
});

// prepnutie jazyka si nesie so sebou otvorený hrniec
const other = document.querySelector<HTMLAnchorElement>('[data-lang]');
other?.addEventListener('click', () => { other.hash = location.hash; });
