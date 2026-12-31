import { Injectable, inject } from '@angular/core';
import { CustomFood } from '../ai/context';
import { fromOpenFoodFacts } from '../ai/barcode';
import { CatalogFile, catalogSize, loadCatalog } from '../ai/food-catalog';
import { FoodChoice } from '../ai/food-search';
import { FitDataService } from './fit-data.service';

/** [kód, názov, kcal, bielkoviny, sacharidy, tuky, kus, nápoj] – vytvára scripts/build-food-catalog.mjs */
type CodeRow = [string, string, number, number, number, number, number, number];

const OFF = 'https://world.openfoodfacts.org/api/v2/product/';
const OFF_FIELDS = 'product_name,product_name_sk,product_name_cs,product_name_en,brands,quantity,serving_quantity,categories_tags,nutriments';

/** Katalóg výrobkov a vyhľadanie podľa čiarového kódu. Všetko bez platených služieb. */
@Injectable({ providedIn: 'root' })
export class FoodLookupService {
  private data = inject(FitDataService);
  private catalogLoading: Promise<void> | null = null;
  private codes: Promise<Map<string, CodeRow>> | null = null;

  /** Katalóg (public/data/foods.json) sa sťahuje raz, pri prvom hľadaní alebo správe trénerovi. */
  ensureCatalog(): Promise<void> {
    if (catalogSize() > 0) return Promise.resolve();
    this.catalogLoading ??= fetch('data/foods.json')
      .then(res => res.ok ? res.json() : Promise.reject(new Error('HTTP ' + res.status)))
      .then((file: CatalogFile) => { loadCatalog(file); })
      .catch(err => {
        console.warn('[jedlo] katalóg sa nepodarilo načítať', err);
        this.catalogLoading = null;   // skúsi sa znova pri ďalšom hľadaní
      });
    return this.catalogLoading;
  }

  /**
   * Výrobok podľa čísla z obalu: najprv vlastné uložené, potom kódy v appke
   * (fungujú aj bez internetu) a nakoniec živá databáza Open Food Facts.
   * null = výrobok nikto nepozná; chyba = nedalo sa opýtať (bez internetu).
   */
  async byCode(userId: string, code: string): Promise<FoodChoice | null> {
    const own = (await this.data.getCustomFoods(userId).catch(() => [] as CustomFood[])).find(f => f.barcode === code && f.per100);
    if (own?.per100) return { name: own.name, unit: own.drink ? 'ml' : 'g', drink: own.drink, barcode: code, ...own.per100, amount: own.serving || 100, piece: own.serving };

    const row = (await this.loadCodes()).get(code);
    if (row) {
      const [, name, kcal, protein, carbs, fats, piece, drink] = row;
      return { name, unit: drink ? 'ml' : 'g', drink: !!drink, barcode: code, kcal, protein, carbs, fats, piece: piece || undefined, amount: piece || (drink ? 250 : 100) };
    }

    // AbortSignal.timeout staršie iPhony (iOS 14 a 15) nemajú
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 10000);
    const res = await fetch(`${OFF}${code}.json?fields=${OFF_FIELDS}`, { signal: stop.signal }).finally(() => clearTimeout(timer));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const body = await res.json();
    return body.status === 1 ? fromOpenFoodFacts(code, body.product) : null;
  }

  private loadCodes(): Promise<Map<string, CodeRow>> {
    this.codes ??= fetch('data/codes.json')
      .then(res => res.ok ? res.json() : Promise.reject(new Error('HTTP ' + res.status)))
      .then((file: { items: CodeRow[] }) => new Map(file.items.map(r => [r[0], r])))
      .catch(() => { this.codes = null; return new Map(); });
    return this.codes;
  }
}
