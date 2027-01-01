import { expect, it } from 'vitest';
import { drumOffset } from './counter';

it('rests exactly on each digit', () => {
  expect([3, 2, 1, 0].map((place) => drumOffset(986, place))).toEqual([0, 9, 8, 6]);
  expect([3, 2, 1, 0].map((place) => drumOffset(1999, place))).toEqual([1, 9, 9, 9]);
});

it('carries a drum only during the last unit before it rolls over', () => {
  expect(drumOffset(999, 3)).toBe(0);
  expect(drumOffset(999.5, 3)).toBeCloseTo(0.5);
  expect(drumOffset(995, 2)).toBe(9);
});
