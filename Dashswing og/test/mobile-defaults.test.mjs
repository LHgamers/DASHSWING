import assert from 'node:assert/strict'
import test from 'node:test'

const data = new Map()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key)
  }
})
let coarse = true
globalThis.matchMedia = query => ({ matches: coarse && query === '(pointer:coarse)' })
const { bootDefaults, tierName } = await import('../src/dash/save.js?mobile-defaults-test')

test('mobile defaults to adaptive graphics and desktop defaults to adaptive High', () => {
  bootDefaults()
  assert.equal(localStorage.getItem('swing-quality'), 'auto')
  assert.equal(tierName(), 'medium')

  localStorage.removeItem('swing-quality-mobile-auto-v1')
  localStorage.setItem('swing-quality', 'high')
  bootDefaults()
  assert.equal(localStorage.getItem('swing-quality'), 'auto')

  localStorage.setItem('swing-quality', 'high')
  bootDefaults()
  assert.equal(localStorage.getItem('swing-quality'), 'high')

  localStorage.removeItem('swing-quality')
  coarse = false
  bootDefaults()
  assert.equal(localStorage.getItem('swing-quality'), 'auto')
  assert.equal(tierName(), 'high')

  localStorage.setItem('swing-quality', 'low')
  coarse = true
  bootDefaults()
  assert.equal(localStorage.getItem('swing-quality'), 'low')
})
