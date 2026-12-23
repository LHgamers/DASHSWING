import assert from 'node:assert/strict'
import test from 'node:test'
import { createMotor } from '../src/game/motor.js'

// Read-only support queries must agree with the player's collision geometry,
// not with the original smaller city's authored roof/street coordinates.
test('support lookup finds a real roof and the ordinary street', () => {
  const motor = createMotor({ shapes: [{ x: 0, y: 5, z: 0, w: 12, h: 10, d: 12 }] })
  assert.equal(motor.groundAt(0, 0), 10)
  assert.equal(motor.groundAt(500, 500), -19.2)
})

test('support lookup rejects water and moving supports', () => {
  const motor = createMotor({ crossing: true, waterAt: x => x > 80,
    shapes: [{ x: 0, y: 5, z: 0, h: 10, w: 12, d: 12, dynamic: true, tag: 'car' }] })
  assert.equal(motor.groundAt(500, 500), null)
})
