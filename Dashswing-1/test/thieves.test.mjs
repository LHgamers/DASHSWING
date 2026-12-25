import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createThieves } from '../src/dash/thieves.js'

test('a thief can alert again after the player leaves and returns', () => {
  const notices = []
  const game = { motor: { position: new THREE.Vector3() } }
  const thieves = createThieves({
    ctx: { scene: new THREE.Scene() },
    game,
    makeFigure: () => ({ group: new THREE.Group() }),
    toast: message => notices.push(message),
    save: {}
  })
  thieves.spawn(1, new THREE.Vector3(1000, 0, 1000))
  const target = thieves.list[0].at
  const close = new THREE.Vector3(target[0] + 10, target[1], target[2])
  const far = new THREE.Vector3(target[0] + 40, target[1], target[2])

  thieves.update(.016, close)
  thieves.update(.016, far)
  thieves.update(.016, close)

  assert.equal(notices.filter(message => message === 'Thief alerted · close the gap').length, 2)
})
