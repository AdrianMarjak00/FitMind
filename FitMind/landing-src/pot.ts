// Verejná stránka hrnca (landing/hrniec, landing/en/pot). Otvára ju aj človek, ktorý FitMind nepozná, preto je malá a bez účtu.
import { askSave } from '../src/app/pot/pending';
import { mountPot } from '../src/app/pot/ui';

const host = document.getElementById('hrniec-app')!;
const lang = document.documentElement.lang === 'en' ? 'en' : 'sk';

mountPot(host, {
  lang,
  // s bodkou v adrese: stará verzia appky v prehliadači (service worker) ju pustí na server a nepošle človeka na prihlásenie
  linkBase: location.origin + location.pathname.replace(/\/(?:index\.html)?$/, '/index.html') + '#',
  // denník je zatiaľ len po slovensky, anglická stránka ponúkne kópiu do iného denníka
  onSave: lang === 'sk' ? async (_, hash) => {
    try { sessionStorage.removeItem('fm-demo'); } catch { /* súkromný režim */ }   // nie do vymysleného denníka ukážky
    askSave(hash, true);
    location.href = '/varim#' + hash;
    return false;
  } : undefined,
});

// „Preskočiť na hrniec“ nesmie prepísať adresu, je v nej celý recept
document.querySelector('a.skip')?.addEventListener('click', e => { e.preventDefault(); host.tabIndex = -1; host.focus(); host.scrollIntoView(); });

// prepnutie jazyka si nesie so sebou otvorený hrniec
const other = document.querySelector<HTMLAnchorElement>('[data-lang]');
other?.addEventListener('click', () => { other.hash = location.hash; });
