import assert from 'node:assert/strict'
import test from 'node:test'
import { STORY, ROAM, NPCS } from '../src/dash/data.js'
import { snapTargets } from '../src/dash/targets.js'

test('target snapping puts objectives on real roofs and people on open ground, idempotently', () => {
  const original = { story: structuredClone(STORY), roam: structuredClone(ROAM), npcs: structuredClone(NPCS) }
  try {
    NPCS[0].at = [53, 1, 240]
    const ctx = {
      towers: [{ x: 53, y: 50, z: 240, w: 20, h: 400, d: 20, tag: 'building' }],
      waterAt: () => false
    }
    snapTargets(ctx)
    assert.deepEqual(STORY[0].steps[0].at, [53, 250.9, 240])
    assert.equal(NPCS[0].at[1], -18.6)
    assert(Math.abs(NPCS[0].at[0] - 53) > 10 || Math.abs(NPCS[0].at[2] - 240) > 10)
    const before = JSON.stringify(STORY)
    snapTargets(ctx)
    assert.equal(JSON.stringify(STORY), before)
  } finally {
    STORY.splice(0, STORY.length, ...original.story)
    ROAM.splice(0, ROAM.length, ...original.roam)
    NPCS.splice(0, NPCS.length, ...original.npcs)
  }
})
