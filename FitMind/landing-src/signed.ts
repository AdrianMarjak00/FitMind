import { wasSignedIn } from '../src/app/services/signed-hint';

/** Prihlásenému úvod neponúka prihlásenie ani nový účet, ale cestu späť do appky. Keď značka neplatí, appka si prihlásenie vypýta sama. */
export function greetSignedIn(): void {
  if (!wasSignedIn()) return;
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href="/register"]')) {
    if (link.closest('footer li')) { link.closest('li')!.remove(); continue; }
    const text = [...link.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());
    if (text) text.textContent = 'Otvoriť appku';
    link.href = '/dashboard';
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href="/login"]')) {
    if (!link.closest('footer')) { link.remove(); continue; }
    link.textContent = 'Otvoriť appku';
    link.href = '/dashboard';
  }
}
