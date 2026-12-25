import assert from 'node:assert/strict'
import test from 'node:test'
import { register } from 'node:module'

// Vite supplies URLs for these binary assets in a browser build.
register(`data:text/javascript,export async function load(u,c,n){return u.includes(".glb?url")?{format:"module",source:"export default 'model.glb'",shortCircuit:true}:n(u,c)}`)
const { deferModels } = await import('../src/dash/assets.js')

function environment({ idle = true } = {}) {
  const old = Object.fromEntries(['requestAnimationFrame', 'requestIdleCallback', 'setTimeout'].map(k => [k, globalThis[k]]))
  const frames = [], callbacks = [], timers = []
  globalThis.requestAnimationFrame = fn => frames.push(fn)
  if (idle) globalThis.requestIdleCallback = fn => callbacks.push(fn)
  else delete globalThis.requestIdleCallback
  globalThis.setTimeout = fn => timers.push(fn)
  return { frames, callbacks, timers, restore: () => {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  } }
}

test('optional models wait for two visible frames, then idle work', t => {
  const e = environment()
  t.after(e.restore)
  let called = 0
  deferModels(() => called++)
  assert.equal(called, 0)
  e.frames.shift()()
  assert.equal(called, 0)
  e.frames.shift()()
  assert.equal(called, 0)
  assert.equal(e.callbacks.length, 1)
  e.callbacks.shift()()
  assert.equal(called, 1)
})

test('a browser without requestIdleCallback uses a later task, not startup', t => {
  const e = environment({ idle: false })
  t.after(e.restore)
  let called = 0
  deferModels(() => called++)
  e.frames.shift()()
  e.frames.shift()()
  assert.equal(called, 0)
  assert.equal(e.timers.length, 1)
  e.timers.shift()()
  assert.equal(called, 1)
})
