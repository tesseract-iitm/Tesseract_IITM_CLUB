import assert from 'node:assert/strict';
import test from 'node:test';
import { maskWord, pickWordOptions } from './wordChoice.js';

test('offers three distinct words', () => {
  const options = pickWordOptions(['a', 'b', 'c', 'd', 'e'], new Set());
  assert.equal(options.length, 3);
  assert.equal(new Set(options).size, 3);
});

test('prefers words that have not been played in the room', () => {
  const options = pickWordOptions(['a', 'b', 'c', 'd', 'e'], new Set(['a', 'b']));
  assert.deepEqual([...options].sort(), ['c', 'd', 'e']);
});

test('falls back to played words when the unused ones run out', () => {
  const options = pickWordOptions(['a', 'b', 'c'], new Set(['a', 'b']));
  assert.equal(options[0], 'c');
  assert.deepEqual([...options].sort(), ['a', 'b', 'c']);
});

test('offers what is available when there are fewer words than options', () => {
  assert.deepEqual(pickWordOptions(['a'], new Set()), ['a']);
  assert.deepEqual(pickWordOptions([], new Set()), []);
});

test('hides letters but keeps spaces and hyphens', () => {
  assert.equal(maskWord('ice cream'), '___ _____');
  assert.equal(maskWord('t-shirt'), '_-_____');
});
