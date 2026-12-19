import assert from 'node:assert/strict';
import test from 'node:test';
import { digitPosition } from '../src/lib/rolling-count.ts';

test('a rolling digit moves continuously, including the carry from 09 to 10', () => {
  assert.deepEqual(digitPosition(8.5, 10), { digit: 0, fraction: 0 });
  assert.deepEqual(digitPosition(8.5, 1), { digit: 8, fraction: .5 });
  assert.deepEqual(digitPosition(9.75, 10), { digit: 0, fraction: .75 });
  assert.deepEqual(digitPosition(9.75, 1), { digit: 9, fraction: .75 });
  assert.deepEqual(digitPosition(10, 10), { digit: 1, fraction: 0 });
  assert.deepEqual(digitPosition(10, 1), { digit: 0, fraction: 0 });
});

test('every whole count settles on its exact digits including zero and extra places', () => {
  for (const count of [0, 2, 5, 12, 99, 100, 125, 1000]) {
    const text = String(count).padStart(2, '0');
    [...text].forEach((expected, index) => {
      const place = 10 ** (text.length - index - 1);
      assert.deepEqual(digitPosition(count, place), { digit: Number(expected), fraction: 0 });
    });
  }
});
