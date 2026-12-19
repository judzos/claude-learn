import { test } from 'node:test'
import assert from 'node:assert/strict'

import recall from '../recall.js'
const read = { id: 1, kind: 'read', day: -12 }
const taught = { id: 1, kind: 'taught', day: -10 }
const right = { id: 1, kind: 'check', day: -9, correct: true, sure: true }
const advanced = { id: 2, kind: 'check', day: 0, correct: true, sure: true, uses: [1] }

test('Time dims recall without changing coverage or history', () => {
  const events = [read, taught, right]
  const now = recall(events, 1)
  const then = recall(events, 1, 60)
  assert.ok(now.light > then.light)
  assert.ok(then.read && then.taught)
  assert.equal(then.checks.length, 1)
  assert.equal(then.last, right)
})

test('Reading or receiving a lesson alone cannot count as recall', () => {
  assert.equal(recall([read], 1).label, 'Read only')
  assert.equal(recall([taught], 1).label, 'Taught, unchecked')
  assert.equal(recall([read, advanced], 1).support, 0)
  assert.equal(recall([advanced], 1).light, 0)
})

test('Multiple successful days matter more than repeating the same check', () => {
  const later = recall([right], 1, 30).light
  assert.equal(recall([right, right], 1, 30).light, later)
  assert.ok(recall([right, { ...right, day: -21 }], 1, 30).light > later)
})

test('Only supported, independently exercised prerequisites receive credit', () => {
  const later = recall([right], 1, 30).light
  assert.ok(recall([right, advanced], 1, 30).light > later)
  for (const diff of [{ hint: true }, { sure: false }, { correct: false }, { uses: [3] }]) {
    assert.equal(recall([right, { ...advanced, ...diff }], 1, 30).light, later)
  }
  assert.equal(recall([right, advanced, advanced], 1).support, 1)
})

test('An indirect success cannot override a direct miss', () => {
  const miss = { ...right, correct: false, day: -1 }
  assert.equal(recall([right, miss, advanced], 1).label, 'Recheck a confident miss')
  assert.equal(recall([right, miss, advanced], 1).support, 0)
  assert.equal(recall([right, advanced], 1, -1).support, 0)
})

test('Guessing and help retain weaker evidence than independent success', () => {
  for (const diff of [{ hint: true }, { sure: false }]) {
    assert.ok(recall([{ ...right, ...diff }], 1).light < recall([right], 1).light)
  }
})
