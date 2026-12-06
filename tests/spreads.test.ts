import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spreadsOf } from '../src/lib/spreads.ts'

test('single and double page', () => {
  assert.deepEqual(spreadsOf(3, false, true), [[0], [1], [2]])
  assert.deepEqual(spreadsOf(5, true, true), [[0], [1, 2], [3, 4]])
  assert.deepEqual(spreadsOf(5, true, false), [[0, 1], [2, 3], [4]])
  assert.deepEqual(spreadsOf(0, true, true), [])
})

test('wide pages are shown alone and pairs start again after them', () => {
  assert.deepEqual(spreadsOf(8, true, true, new Set([2, 3])), [[0], [1], [2], [3], [4, 5], [6, 7]])
  assert.deepEqual(spreadsOf(7, true, false, new Set([3])), [[0, 1], [2], [3], [4, 5], [6]])
})
