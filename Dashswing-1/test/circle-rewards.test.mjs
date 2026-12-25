import assert from 'node:assert/strict'
import test from 'node:test'
import { closet } from '../src/game/closet.js'

// Regression: the visible Find 10 blue circles requirement used to do
// nothing. It must work on the initial read and when the tenth arrives in
// play, without lowering the rope colours' separate requirements.
test('ten blue circles open Ember now and after a return, once', () => {
  let found = 0
  const data = {}
  const store = {
    get: key => data[key] ?? null,
    set: (key, value) => { data[key] = String(value) }
  }
  const c = closet({ store, circles: () => found })
  assert.equal(c.list.find(o => o.set.id === 'ember').open, false)
  assert.deepEqual(c.choose('ember').locked, 'Find 10 blue circles')

  found = 3
  assert.equal(c.dye('gold').id, 'gold')
  found = 9
  assert.equal(c.list.find(o => o.set.id === 'ember').open, false)
  found = 10
  assert.equal(c.list.find(o => o.set.id === 'ember').open, true)
  assert.equal(c.choose('ember').set.id, 'ember')
  assert.equal(c.web.id, 'gold')
  assert.deepEqual(JSON.parse(data['dashswing:swing-character'] ?? data['swing-character']).won, ['finish'])

  const returned = closet({ store, circles: () => found })
  assert.equal(returned.list.find(o => o.set.id === 'ember').open, true)
  assert.equal(returned.worn.id, 'ember')
  assert.equal(returned.choose('ember').set.id, 'ember')
  assert.equal(JSON.parse(data['dashswing:swing-character'] ?? data['swing-character']).won.length, 1)
})
