import assert from 'node:assert/strict'
import test from 'node:test'
import { gamepad } from '../src/game/input/gamepad.js'

// Connected while the city is still loading: initialization must notice the
// existing standard pad without waiting for a second connection event.
test('an already connected standard pad starts polling and can use the menu', t => {
  const descriptor = Object.getOwnPropertyDescriptor(navigator, 'getGamepads')
  const frames = [], calls = [], handlers = {}
  const originalRAF = globalThis.requestAnimationFrame, originalDocument = globalThis.document, originalWindow = globalThis.window
  const pad = { connected: true, mapping: 'standard', index: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] })
  globalThis.requestAnimationFrame = callback => { frames.push(callback); return frames.length }
  globalThis.document = { hasFocus: () => true, querySelector: () => null }
  globalThis.window = globalThis
  t.after(() => {
    if (descriptor) Object.defineProperty(navigator, 'getGamepads', descriptor)
    if (originalRAF === undefined) delete globalThis.requestAnimationFrame
    else globalThis.requestAnimationFrame = originalRAF
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  })
  const state = { paused: true, haptics: false }
  const held = Object.fromEntries(['grip', 'jump', 'dive'].map(name => [name, { set() {} }]))
  const ui = {
    device: 'gamepad',
    activity(kind) { calls.push(['activity', kind]) },
    navigate(step) { calls.push(['navigate', step]) },
    unplug() { calls.push(['unplug']) }
  }
  const on = (target, type, fn) => { handlers[type] = fn }
  gamepad(on, state, held, ui, () => {})
  assert.equal(frames.length, 1, 'initial discovery installs a frame without another connect event')
  assert.deepEqual(handlers.gamepadconnected instanceof Function, true)

  frames.shift()()
  pad.buttons[0].pressed = true
  pad.buttons[0].value = 1
  frames.shift()()
  assert(calls.some(call => call[0] === 'activity' && call[1] === 'controller'))
  assert(calls.some(call => call[0] === 'navigate' && call[1] === 0))
})
