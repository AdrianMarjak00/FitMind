/**
 * Dátum napísaný po slovensky: „6. 12. 2026“, „6.12.26“, „6/12/2026“ alebo len „6. 12.“.
 * Bez roka je to posledný taký deň, ktorý už bol. null = dátum tam nie je.
 */
export function parseSkDate(raw: string, now = new Date()): Date | null {
  const text = String(raw).trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (iso) return real(+iso[1], +iso[2], +iso[3]);

  const m = /^(\d{1,2})\s*[.\/-]\s*(\d{1,2})\s*(?:[.\/-]\s*(\d{4}|\d{2})?)?\.?$/.exec(text);
  if (!m) return null;
  const day = +m[1], month = +m[2];
  if (m[3]) return real(m[3].length === 2 ? 2000 + +m[3] : +m[3], month, day);
  const date = real(now.getFullYear(), month, day);
  return date && date > now ? real(now.getFullYear() - 1, month, day) : date;
}

/** 31. 2. a podobné dni neexistujú, Date by ich potichu posunul. */
function real(year: number, month: number, day: number): Date | null {
  const d = new Date(year, month - 1, day);
  return d.getMonth() === month - 1 && d.getDate() === day ? d : null;
}
