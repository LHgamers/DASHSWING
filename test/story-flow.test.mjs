import test from 'node:test'
import assert from 'node:assert/strict'
import { createMissions } from '../src/dash/missions.js'
import { CUTSCENES, LINES, STORY } from '../src/dash/data.js'
import { state, write } from '../src/dash/save.js'

test('the story campaign has dialogue and a playable first objective', () => {
  for (const mission of STORY) {
    assert.ok(CUTSCENES[mission.intro], `${mission.id} is missing its intro`)
    for (const shot of CUTSCENES[mission.intro].shots) assert.ok(LINES[shot.line], `${mission.id} is missing ${shot.line}`)
  }

  const save = state()
  const previousMissions = structuredClone(save.story.missions)
  const previousAct = save.story.act
  try {
    const missions = createMissions({ onCutscene: (_id, done) => done() })
    missions.start(STORY[0], 'story', { afterCutscene: false })
    missions.update(1, { x: 53, y: 220, z: 240 })
    assert.equal(save.story.missions.p1, true)
  } finally {
    save.story.missions = previousMissions
    save.story.act = previousAct
    write()
  }
})
