import assert from 'node:assert/strict'
import test from 'node:test'
import { createQuality } from '../src/quality.js'
import { tierOfMode } from '../src/dash/tiers.js'

// An adaptive mobile tier is not the high preset. Explicit player choices
// still describe the mode the player selected, not its fallback resolution.
test('adaptive labels describe the quality tier, not always HIGH', () => {
  const phone = createQuality({ tier: 'medium', mode: 'auto' })
  assert.equal(phone.mode, 'auto')
  assert.equal(phone.tier, 'medium')
  assert.equal(tierOfMode(phone.mode, phone.tier), 'medium')
  assert.equal(tierOfMode('auto', 'low'), 'low')
  assert.equal(tierOfMode('auto', 'high'), 'high')
})
test('explicit graphics choices are preserved by their labels', () => {
  assert.equal(tierOfMode('high', 'medium'), 'high')
  assert.equal(tierOfMode('medium', 'high'), 'medium')
  assert.equal(tierOfMode('low', 'high'), 'low')
  assert.equal(tierOfMode('max', 'low'), 'max')
})
