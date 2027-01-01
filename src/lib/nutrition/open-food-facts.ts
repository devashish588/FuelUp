// Packaged foods by barcode, from Open Food Facts (ODbL: attribution required,
// shown wherever a looked-up food is). Only the barcode, or the words someone chose to
// search online, leaves the device.
import type { FoodItem } from '@/lib/types';

const ENDPOINT = 'https://world.openfoodfacts.org/api/v2/product/';
const FIELDS = 'product_name,product_name_en,brands,quantity,serving_quantity,serving_size,nutriments';

export type NewFood = Omit<FoodItem, 'id' | 'created_at'>;
export type BarcodeResult =
  | { status: 'found'; food: NewFood }
  | { status: 'incomplete'; name: string }
  | { status: 'missing' }
  | { status: 'offline' };

/** Accepts EAN-8, UPC-A, EAN-13 and GTIN-14, and rejects a misread by its check digit. */
export function parseBarcode(raw: string): string | null {
  const code = raw.replace(/\D/g, '');
  if (![8, 12, 13, 14].includes(code.length)) return null;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((total, n, i) => total + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check ? code : null;
}

function nutrient(source: Record<string, unknown>, key: string): number | null {
  const value = Number(source[key]);
  return source[key] !== undefined && source[key] !== '' && Number.isFinite(value) && value >= 0 ? value : null;
}

const round = (n: number) => Math.round(n * 10) / 10;

export function foodFromProduct(barcode: string, product: Record<string, unknown>): BarcodeResult {
  const name = String(product.product_name || product.product_name_en || '').trim();
  const n = (product.nutriments ?? {}) as Record<string, unknown>;
  const kj = nutrient(n, 'energy-kj_100g') ?? nutrient(n, 'energy_100g');
  const kcal = nutrient(n, 'energy-kcal_100g') ?? (kj === null ? null : kj / 4.184);
  if (!name) return { status: 'missing' };
  if (kcal === null) return { status: 'incomplete', name };
  const serving = Number(product.serving_quantity);
  const sodium = nutrient(n, 'sodium_100g');
  const sugar = nutrient(n, 'sugars_100g');
  const isLiquid = /\b\d+([.,]\d+)?\s*(ml|cl|l)\b/i.test(String(product.quantity ?? ''));
  return {
    status: 'found',
    food: {
      name: name.slice(0, 200),
      brand: String(product.brands ?? '').split(',')[0].trim().slice(0, 200),
      serving_size: 100,
      serving_unit: isLiquid ? 'ml' : 'g',
      calories_per_serving: Math.round(kcal),
      protein_g: round(nutrient(n, 'proteins_100g') ?? 0),
      carbs_g: round(nutrient(n, 'carbohydrates_100g') ?? 0),
      fat_g: round(nutrient(n, 'fat_100g') ?? 0),
      fiber_g: round(nutrient(n, 'fiber_100g') ?? 0),
      sugar_g: sugar === null ? null : round(sugar),
      sodium_mg: sodium === null ? null : Math.round(sodium * 1000),
      barcode,
      is_custom: true,
      created_by: null,
      category: 'other',
      source: 'branded',
      source_id: `off:${barcode}`,
      aliases: [],
      count_weight_g: !isLiquid && Number.isFinite(serving) && serving > 0 ? round(serving) : null,
      food_state: 'prepared',
      preparation: '',
      serving_description: String(product.serving_size ?? '').slice(0, 200),
      is_estimated: false,
    },
  };
}

export async function lookupBarcode(barcode: string, fetcher: typeof fetch = fetch): Promise<BarcodeResult> {
  try {
    const response = await fetcher(`${ENDPOINT}${barcode}?fields=${FIELDS}`, { signal: AbortSignal.timeout(9000), credentials: 'omit' });
    if (response.status === 404) return { status: 'missing' };
    if (!response.ok) return { status: 'offline' };
    const body = (await response.json()) as { status?: number; product?: Record<string, unknown> };
    return body.product ? foodFromProduct(barcode, body.product) : { status: 'missing' };
  } catch {
    return { status: 'offline' };
  }
}

export type OnlineSearch = { status: 'ok'; foods: NewFood[] } | { status: 'offline' };

/** Packaged foods by name. Called when someone asks for it, not on every keystroke: the service allows few searches a minute. */
export async function searchOnline(query: string, fetcher: typeof fetch = fetch): Promise<OnlineSearch> {
  try {
    const params = new URLSearchParams({ search_terms: query.slice(0, 100), search_simple: '1', action: 'process', json: '1', page_size: '24', fields: `code,${FIELDS}` });
    const ask = () => fetcher(`https://world.openfoodfacts.org/cgi/search.pl?${params}`, { signal: AbortSignal.timeout(12000), credentials: 'omit' });
    let response = await ask();
    // The search is often briefly busy. One patient retry usually gets through.
    if (response.status === 503) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      response = await ask();
    }
    if (!response.ok) return { status: 'offline' };
    const body = (await response.json()) as { products?: Record<string, unknown>[] };
    const seen = new Set<string>();
    const foods = (body.products ?? []).flatMap((product) => {
      const result = foodFromProduct(String(product.code ?? ''), product);
      if (result.status !== 'found') return [];
      const key = `${result.food.name}|${result.food.brand}|${result.food.calories_per_serving}`.toLowerCase();
      if (seen.has(key)) return [];
      seen.add(key);
      return [result.food];
    });
    return { status: 'ok', foods };
  } catch {
    return { status: 'offline' };
  }
}
