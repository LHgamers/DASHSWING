import assert from 'node:assert/strict'
import test from 'node:test'
import { gamepad } from '../src/game/input/gamepad.js'

test('B closes a Dash modal through the app action, not a synthetic keyboard event', t => {
  const descriptor = Object.getOwnPropertyDescriptor(navigator, 'getGamepads')
  const original = Object.fromEntries(['requestAnimationFrame', 'document', 'window', 'KeyboardEvent', 'dispatchEvent'].map(key => [key, globalThis[key]]))
  const frames = [], actions = []
  const pad = { connected: true, mapping: 'standard', index: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }
  const root = { classList: { contains: name => name === 'modal' } }
  globalThis.window = globalThis
  globalThis.document = { hasFocus: () => true, querySelector: selector => selector === '#dash-cinema.on .skip' ? null : root }
  globalThis.KeyboardEvent = class { constructor(type, options) { this.type = type; Object.assign(this, options) } }
  globalThis.dispatchEvent = () => { throw Error('controller input must not switch the prompt to keyboard') }
  globalThis.requestAnimationFrame = callback => { frames.push(callback); return frames.length }
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] })
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
    if (descriptor) Object.defineProperty(navigator, 'getGamepads', descriptor)
  })
  const held = Object.fromEntries(['grip', 'jump', 'dive'].map(key => [key, { set() {} }]))
  const ui = { device: 'controller', activity() { this.device = 'controller' }, navigate() {}, unplug() {} }
  gamepad(() => {}, { paused: true }, held, ui, action => actions.push(action))
  frames.shift()()
  pad.buttons[1].pressed = true
  pad.buttons[1].value = 1
  frames.shift()()
  assert.deepEqual(actions, ['dashBack'])
  assert.equal(ui.device, 'controller')
})
