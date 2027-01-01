import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { foodFromProduct, lookupBarcode, parseBarcode } from './open-food-facts';

describe('parseBarcode', () => {
  it('accepts valid codes and rejects misreads', () => {
    expect(parseBarcode('3017620422003')).toBe('3017620422003'); // EAN-13
    expect(parseBarcode('0 36000 29145 2')).toBe('036000291452'); // UPC-A with spaces
    expect(parseBarcode('96385074')).toBe('96385074'); // EAN-8
    expect(parseBarcode('3017620422004')).toBeNull();
    expect(parseBarcode('12345')).toBeNull();
  });
});

describe('foodFromProduct', () => {
  it('maps per-100g values and turns the serving into a countable portion', () => {
    const result = foodFromProduct('1', {
      product_name: 'Masala Oats', brands: 'Acme, Other', quantity: '500 g', serving_quantity: '39', serving_size: '1 pack (39 g)',
      nutriments: { 'energy-kcal_100g': 401.6, proteins_100g: '10.25', carbohydrates_100g: 64, fat_100g: 9.3, sodium_100g: 0.9 },
    });
    expect(result).toMatchObject({ status: 'found', food: { name: 'Masala Oats', brand: 'Acme', serving_unit: 'g', calories_per_serving: 402, protein_g: 10.3, sodium_mg: 900, sugar_g: null, count_weight_g: 39, source: 'branded' } });
  });

  it('measures drinks in ml and converts kilojoules', () => {
    const result = foodFromProduct('1', { product_name: 'Cola', quantity: '330 ml', nutriments: { energy_100g: 180 } });
    expect(result).toMatchObject({ status: 'found', food: { serving_unit: 'ml', calories_per_serving: 43 } });
  });

  it('never logs a product without energy as zero calories', () => {
    expect(foodFromProduct('1', { product_name: 'Mystery bar', nutriments: {} })).toEqual({ status: 'incomplete', name: 'Mystery bar' });
  });
});

describe('lookupBarcode', () => {
  const respond = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
  it('tells "not in the database" apart from "could not check"', async () => {
    expect(await lookupBarcode('1', respond(404, {}))).toEqual({ status: 'missing' });
    expect(await lookupBarcode('1', respond(200, { status: 0 }))).toEqual({ status: 'missing' });
    expect(await lookupBarcode('1', respond(503, {}))).toEqual({ status: 'offline' });
    expect(await lookupBarcode('1', (async () => { throw new TypeError('network'); }) as typeof fetch)).toEqual({ status: 'offline' });
  });
});

it('serves the scanner engine that matches the installed package', () => {
  const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
  expect(hash('public/vendor/zxing_reader.wasm')).toBe(hash('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm'));
});
