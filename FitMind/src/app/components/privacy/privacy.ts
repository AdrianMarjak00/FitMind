import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

/** Ochrana súkromia. Musí sedieť s tým, čo appka naozaj robí: pri zmene dát uprav aj text a dátum. */
@Component({
  selector: 'app-privacy',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="page">
      <article class="container privacy">
        <h1 class="title-lg">Ochrana súkromia</h1>
        <p class="lead">Čo o tebe FitMind ukladá, kde to je a ako to zmažeš. Platí od 1. januára 2027.</p>

        <h2>Kto za FitMind zodpovedá</h2>
        <p>Prevádzkovateľ webu a aplikácie FitMind, kontakt: <a href="mailto:fitmind.supp&#64;gmail.com">fitmind.supp&#64;gmail.com</a>. Na túto adresu píš všetko, čo sa týka tvojich údajov.</p>

        <h2>Čo ukladáme</h2>
        <ul>
          <li><strong>Účet:</strong> e-mail, meno a priezvisko. Heslo spravuje Firebase Authentication, my ho nevidíme. Pri prihlásení cez Google dostaneme od Googlu e-mail, meno a odkaz na profilovú fotku.</li>
          <li><strong>Profil:</strong> vek, pohlavie, výška, váha, cieľ, úroveň aktivity a, ak ich doplníš, zdravotné obmedzenia, spôsob stravovania a fotku. Keď trénerovi napíšeš o tehotenstve, dojčení alebo strate tehotenstva, zapamätá si to, aby ti neznižoval príjem jedla.</li>
          <li><strong>Denník:</strong> jedlo, pohyb, spánok, váha, nálada a stres, ktoré si zapíšeš.</li>
          <li><strong>Zbierka:</strong> ktoré jedlá si už mal, v ktorých dňoch si niečo zapísal a splnené týždenné úlohy. Vzniká z denníka a vidíš ju len ty.</li>
          <li><strong>Jedálniček a tréning:</strong> ako si si ich nastavil, čo máš v nákupnom zozname kúpené a ktoré cviky máš hotové.</li>
          <li><strong>Rozhovory s trénerom</strong> a jedlá, ktoré si ho naučil.</li>
          <li><strong>Recenzie:</strong> ak nejakú napíšeš, je verejná aj s menom, ktoré k nej uvedieš.</li>
        </ul>
        <p>Váha, spánok, nálada či zdravotné obmedzenia sú údaje o zdraví. Spracúvame ich iba s tvojím súhlasom, ktorý dávaš pri registrácii, a iba na to, aby appka vedela rátať a radiť. Súhlas odvoláš zmazaním účtu.</p>

        <h2>Kde údaje sú</h2>
        <p>V databáze Google Firebase, ktorá pre nás údaje uchováva ako sprostredkovateľ. Google ich môže spracúvať aj mimo Európskej únie, na základe štandardných zmluvných doložiek. K tvojmu denníku sa cez appku dostaneš len ty.</p>
        <p>Tréner beží priamo v tvojom zariadení. Tvoje správy neposielame žiadnej firme s umelou inteligenciou. Ak si v chate zapneš rozšírený model, raz sa stiahne z verejného úložiska a ďalej tiež beží u teba.</p>

        <h2>Skenovanie obalov</h2>
        <p>Obraz z kamery ostáva v zariadení, nikam ho neposielame ani neukladáme. Ak výrobok nie je v našej databáze, pošleme číslo kódu službe <a href="https://world.openfoodfacts.org/privacy" rel="noopener">Open Food Facts</a>. Tá pritom vidí tvoju IP adresu, ale nie to, kto si.</p>

        <h2>Videá k cvikom</h2>
        <p>Animácie cvikov sú naše a bežia u teba. Skutočné video je z YouTube a načíta sa, až keď ťukneš na Pozrieť skutočné video. Vtedy Google uvidí tvoju IP adresu a to, čo pozeráš, a prehrávač si môže uložiť údaje do zariadenia. Platia preň <a href="https://policies.google.com/privacy" rel="noopener">pravidlá Googlu</a>. Tvoj denník ani účet FitMind mu neposielame.</p>

        <h2>Odkaz na hrniec</h2>
        <p>Keď rozdelíš hrniec, jeho názov, suroviny a dátum varenia sú zapísané priamo v odkaze, za znakom #. Túto časť prehliadač na náš server neposiela a my ju neukladáme. Prečíta ju každý, komu odkaz pošleš. Koľko si kto nabral, nevidíme my ani kuchár. Rozpísaný hrniec a zoznam tvojich posledných hrncov ostávajú len v prehliadači, v ktorom varíš, a zo zoznamu ich vieš odstrániť.</p>

        <h2>Reklama a sledovanie</h2>
        <p>Nemáme reklamy, neposielame údaje na marketing a nepoužívame sledovacie cookies. V zariadení si ukladáme len to, čo treba na prihlásenie, prácu bez internetu a tvoje nastavenia. Kópia denníka v zariadení sa zmaže, keď sa odhlásiš. Ak sa odhlásiš bez internetu, ostane v ňom, kým sa znova neprihlásiš a tvoje zápisy sa neodošlú.</p>

        <h2>Ako dlho</h2>
        <p>Kým máš účet. Keď ho zmažeš, zmaže sa profil, denník, zbierka, jedálniček, rozhovory aj naučené jedlá. Zo záloh Googlu zmiznú najneskôr do 180 dní.</p>

        <h2>Tvoje práva</h2>
        <ul>
          <li><strong>Stiahnuť si údaje:</strong> v <a routerLink="/settings">Profile</a> dolu, tlačidlo Stiahnuť údaje.</li>
          <li><strong>Opraviť ich:</strong> v Profile a v Prehľade.</li>
          <li><strong id="zmazanie">Zmazať účet:</strong> v Profile dolu, tlačidlo Zmazať účet. Ak sa nevieš prihlásiť, napíš nám z e-mailu, na ktorý je účet vedený.</li>
          <li><strong>Zmazať recenziu:</strong> recenzie nie sú prepojené s účtom, preto nám o jej zmazanie napíš.</li>
          <li><strong>Namietať alebo sa sťažovať:</strong> nám, alebo Úradu na ochranu osobných údajov SR (dataprotection.gov.sk).</li>
        </ul>

        <h2>Vek</h2>
        <p>Účet si môžeš založiť od 16 rokov. Nie je to zdravotnícka pomôcka a nenahrádza lekára.</p>

        <p class="back">
          @if (signedIn()) { <a routerLink="/dashboard">Späť do appky</a> } @else { <a href="/">Späť na úvod</a> }
        </p>
      </article>
    </section>
  `,
  styles: [`
    .privacy { max-width: 760px; padding-block: 48px 80px; }
    h1 { margin: 0 0 16px; }
    .lead { color: var(--fm-text-soft); font-size: 1.125rem; line-height: 1.55; margin: 0 0 40px; }
    h2 { margin: 40px 0 12px; font-size: 1.375rem; font-weight: 600; letter-spacing: -0.02em; }
    p, li { max-width: 68ch; line-height: 1.65; color: var(--fm-text-soft); }
    p { margin: 0 0 14px; }
    ul { margin: 0 0 14px; padding-left: 20px; display: grid; gap: 8px; }
    strong { color: var(--fm-text); font-weight: 600; }
    a { color: var(--fm-primary); text-underline-offset: 3px; }
    .back { margin-top: 40px; }
  `]
})
export class PrivacyComponent {
  readonly signedIn = toSignal(inject(AuthService).getCurrentUser());
  constructor() { inject(Title).setTitle('Ochrana súkromia | FitMind'); }
}
