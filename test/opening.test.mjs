import test from 'node:test'
import assert from 'node:assert/strict'
import { CUTSCENES, LINES, NPCS } from '../src/dash/data.js'

test('New Game opening gives Rose time to deliver the full monologue', () => {
  const opening = CUTSCENES.opening
  assert.equal(opening.title, undefined)
  assert.equal(opening.shots.length, 4)
  assert.ok(opening.shots.every(shot => !shot.line || LINES[shot.line]?.who === 'rook'))
  assert.deepEqual(opening.shots.map(shot => shot.line), ['open.1', 'open.2', 'open.3', 'open.4'])
  assert.ok(opening.shots.every(shot => shot.cam !== 'sky'))
  assert.ok(opening.shots.reduce((sum, shot) => sum + shot.dur, 0) >= 19)
})

test('every placed NPC has dialogue for every configured line', () => {
  for (const npc of NPCS) {
    for (const line of npc.lines) assert.ok(LINES[line], `${npc.id} is missing ${line}`)
  }
})
