// =============================================
// FuelUp - Food match scoring (single source of truth)
// Used by the calorie store search AND the Phase 8 AI food resolver so
// both rank candidates identically. Scores are deterministic resolver
// signals (not AI confidence): exact > prefix > substring > weak.
// =============================================
import type { FoodItem } from '@/lib/types';

export function normalizeFoodQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface ScoredFood {
  food: FoodItem;
  score: number;
}

/**
 * Deterministic match score for one food against a normalized query.
 * preparationHint (e.g. 'cooked') adds a small tie-break boost when it
 * appears in the food's name/preparation — never the deciding factor alone.
 */
export function scoreFoodMatch(food: Pick<FoodItem, 'name' | 'brand' | 'aliases' | 'category' | 'preparation'>, normalizedQuery: string, preparationHint?: string | null): number {
  const name = (food.name || '').toLowerCase();
  if (!name || !normalizedQuery) return 0;
  let score = 0;
  if (name === normalizedQuery || (food.aliases ?? []).some((a) => a.toLowerCase() === normalizedQuery)) {
    score = 100;
  } else if (name.startsWith(normalizedQuery)) {
    score = 30;
  } else if (name.includes(normalizedQuery)) {
    score = 20;
  } else {
    const brand = (food.brand ?? '').toLowerCase();
    const aliases = (food.aliases ?? []).map((a) => a.toLowerCase());
    const category = (food.category ?? '').toLowerCase();
    if (brand.includes(normalizedQuery) || aliases.some((a) => a.includes(normalizedQuery)) || (category !== '' && category.includes(normalizedQuery))) {
      score = 10;
    }
  }
  if (score > 0 && preparationHint) {
    const hint = preparationHint.trim().toLowerCase();
    const haystack = `${name} ${(food.preparation ?? '').toLowerCase()}`;
    if (hint !== '' && haystack.includes(hint)) score += 5;
  }
  return score;
}

const words = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
/** "eggs" and "egg", "berries" and "berry". */
const stem = (word: string) => (word.length > 4 && word.endsWith('ies') ? `${word.slice(0, -3)}y` : word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word);

/** Small typos: one slip in a short word, two in a long one. Swapped neighbours count once. */
export function closeEnough(a: string, b: string): boolean {
  const allowed = Math.min(a.length, b.length) >= 7 ? 2 : Math.min(a.length, b.length) >= 4 ? 1 : 0;
  if (a === b) return true;
  if (allowed === 0 || a[0] !== b[0] || Math.abs(a.length - b.length) > allowed) return false;
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length] <= allowed;
}

/** Looser than scoreFoodMatch, for a person typing: words in any order, plurals, typos, and near misses last. */
function looseScore(food: FoodItem, asked: string[]): number {
  const have = [food.name, food.brand, food.preparation ?? '', food.food_state ?? '', ...(food.aliases ?? [])].flatMap(words).map(stem);
  let score = 0, found = 0;
  for (const word of asked) {
    if (have.some((h) => h === word)) { score += 3; found++; }
    else if (word.length >= 2 && have.some((h) => h.startsWith(word))) { score += 2; found++; }
    else if (have.some((h) => closeEnough(h, word))) { score += 1; found++; }
  }
  if (found === asked.length) return 11 + (score / (asked.length * 3)) * 8;
  // "grilled chicken" still offers chicken.
  return found >= asked.length / 2 ? (found / asked.length) * 5 : 0;
}

/** Ranked search over a food list (store search + resolver share this). */
export function searchFoods(foods: FoodItem[], query: string, limit = 20): ScoredFood[] {
  const q = normalizeFoodQuery(query);
  if (!q) return [];
  const asked = words(q).map(stem);
  const scored: ScoredFood[] = [];
  for (const food of foods) {
    const score = Math.max(scoreFoodMatch(food, q), asked.length > 0 ? looseScore(food, asked) : 0);
    if (score > 0) scored.push({ food, score });
  }
  scored.sort((a, b) => b.score - a.score || a.food.name.length - b.food.name.length || a.food.name.localeCompare(b.food.name));
  // Partial matches only fill the gap when nothing matched properly.
  const best = scored[0]?.score ?? 0;
  return scored.filter((s) => best <= 5 || s.score > 5).slice(0, limit);
}
