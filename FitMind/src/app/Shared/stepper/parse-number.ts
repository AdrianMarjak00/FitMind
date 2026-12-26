/** Číslo tak, ako ho človek napíše: „1 000“, „7,5“, „80 kg“. null = nie je to číslo. */
export function parseNumber(raw: string): number | null {
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+))(?:g|ml|kg|h|min)?$/i.exec(String(raw).replace(/\s/g, '').replace(',', '.'));
  return m ? parseFloat(m[1]) : null;
}
