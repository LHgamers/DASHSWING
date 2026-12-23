import assert from 'node:assert/strict'
import test from 'node:test'
import { pointOnPath } from '../src/dash/path.js'
import { createMissions } from '../src/dash/missions.js'
import { STORY } from '../src/dash/data.js'
import { state, write } from '../src/dash/save.js'

test('a courier follows its path and is caught at its moving position', () => {
  const route = [[0, 0, 0], [10, 0, 0], [10, 0, 20]]
  assert.deepEqual(pointOnPath(route, 5), [5, 0, 0])
  assert.deepEqual(pointOnPath(route, 15), [10, 0, 5])
  assert.deepEqual(pointOnPath(route, 999), route.at(-1))

  const save = state(), before = structuredClone(save.story)
  try {
    const m = createMissions({ onCutscene: (_id, done) => done() })
    m.start(STORY.find(def => def.id === 's5'), 'story', { afterCutscene: false })
    const first = [...m.point.at]
    m.update(1, { x: -10000, y: 0, z: 0 })
    const moving = m.point.at
    assert.notDeepEqual(moving, first)
    const pos = { x: moving[0], y: moving[1], z: moving[2] }
    m.update(.001, pos)
    assert.equal(save.story.missions.s5, true)
  } finally {
    save.story = before
    write()
  }
})
