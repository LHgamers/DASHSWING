import assert from 'node:assert/strict'
import test from 'node:test'
import { placeCampPoints } from '../src/dash/targets.js'

test('thief camps use the player collision support, without changing their authored positions', () => {
  const authored = [[505, 1, 552], [463, 31, 306]]
  const calls = []
  const motor = { groundAt(x, z) { calls.push([x, z]); return x === 463 ? 41.11392784118652 : -19.2 } }
  assert.deepEqual(placeCampPoints(motor, authored), [[505, -19.2, 552], [463, 41.11392784118652, 306]])
  assert.deepEqual(authored, [[505, 1, 552], [463, 31, 306]])
  assert.deepEqual(calls, [[505, 552], [463, 306]])
})
test('camps without collision support are not presented as reachable', () => {
  assert.deepEqual(placeCampPoints({ groundAt: () => null }, [[505, 1, 552]]), [])
})
