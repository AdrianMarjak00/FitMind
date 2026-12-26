import { FoodChoice, checkFoodValues } from './food-search';

/**
 * Čiarové a QR kódy z obalov. Čistý TypeScript bez siete, aby sa dal testovať.
 */

/** Kontrolná číslica EAN-8, UPC-A, EAN-13 a GTIN-14. */
export function validGtin(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Jednotný tvar: UPC-A a GTIN-14 s nulou na začiatku → EAN-13. */
function toEan(code: string): string {
  if (code.length === 14 && code[0] === '0') return code.slice(1);
  return code.length === 12 ? '0' + code : code;
}

/**
 * Číslo výrobku z naskenovaného textu. QR kódy na obaloch bývajú obyčajný odkaz,
 * no čoraz častejšie "GS1 Digital Link" s číslom výrobku za /01/.
 */
export function productCode(raw: string): string | null {
  const text = raw.trim();
  const plain = text.replace(/[\s-]/g, '');
  if (validGtin(plain)) return toEan(plain);
  const gs1 = /(?:\/01\/|\(01\)|^\u001d?01)(\d{14}|\d{13}|\d{12}|\d{8})(?!\d)/.exec(text) || /^\u001d?01(\d{14})/.exec(text);
  return gs1 && validGtin(gs1[1]) ? toEan(gs1[1]) : null;
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Balenie "46 g", "6 x 40 g" alebo "0,33 l" → hmotnosť jedného kusu, 0 ak je to veľké balenie. */
function pieceOf(quantity: unknown, drink: boolean): number {
  const m = /(?:\d+\s*[x×]\s*)?(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)\b/.exec(String(quantity || '').toLowerCase().replace(',', '.'));
  if (!m) return 0;
  const size = Math.round(+m[1] * ({ kg: 1000, g: 1, ml: 1, cl: 10, l: 1000 } as Record<string, number>)[m[2]]);
  return drink ? (size >= 100 && size <= 500 ? size : 0) : (size >= 10 && size <= 250 ? size : 0);
}

/** Odpoveď Open Food Facts → jedlo na zápis. Bez kalórií vráti null, radšej ako nulu. */
export function fromOpenFoodFacts(code: string, product: any): FoodChoice | null {
  const n = product?.nutriments || {};
  const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g']);
  const kcal = num(n['energy-kcal_100g']) ?? (kj === null ? null : kj / 4.184);
  if (kcal === null) return null;
  const values = { kcal: Math.round(kcal), protein: num(n.proteins_100g) ?? 0, carbs: num(n.carbohydrates_100g) ?? 0, fats: num(n.fat_100g) ?? 0 };
  if (checkFoodValues(values, true)) return null; // databázu píšu ľudia, 800 g bielkovín na 100 g je preklep
  const title = [product.product_name_sk, product.product_name_cs, product.product_name, product.product_name_en]
    .map(t => String(t || '').replace(/\s+/g, ' ').trim()).find(t => t.length > 1);
  if (!title) return null;
  const brand = String(product.brands || '').split(',')[0].trim();
  const drink = /beverages|drinks|waters|sodas|juices|beers|wines/.test(
    (product.categories_tags || []).filter((c: string) => c !== 'en:plant-based-foods-and-beverages').join(' '));
  const piece = pieceOf(product.quantity, drink) || undefined;
  const serving = num(product.serving_quantity);
  return {
    name: brand && !title.toLowerCase().includes(brand.toLowerCase()) ? `${title}, ${brand}` : title,
    unit: drink ? 'ml' : 'g', drink, barcode: code,
    ...values,
    piece, amount: piece || (serving && serving <= 500 ? Math.round(serving) : drink ? 250 : 100)
  };
}
