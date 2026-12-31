/** Číslo tak, ako ho človek napíše: „1 000“, „7,5“, „80 kg“, v gramoch aj „0,5 kg“. null = nie je to číslo v jednotke poľa. */
export function parseNumber(raw: string, unit = ''): number | null {
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+))(g|ml|kg|l|h|min)?$/i.exec(String(raw).replace(/\s/g, '').replace(',', '.'));
  if (!m) return null;
  const n = parseFloat(m[1]), typed = (m[2] || unit).toLowerCase();
  if (typed === unit.toLowerCase()) return n;
  return typed + '>' + unit === 'kg>g' || typed + '>' + unit === 'l>ml' ? n * 1000 : null;
}
