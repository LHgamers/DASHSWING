import assert from 'node:assert/strict'
import test from 'node:test'
import { createMissions } from '../src/dash/missions.js'
import { STORY } from '../src/dash/data.js'

function mission(id) {
  const def = STORY.find(m => m.id === id)
  const m = createMissions({ onCutscene: (_id, done) => done(), onToast: () => {} })
  m.start(def, 'story', { afterCutscene: false })
  return { m, at: m.point.at }
}

test('an incoming strike is telegraphed and can be evaded with existing movement', () => {
  const { m, at } = mission('s3')
  const pos = { x: at[0], y: at[1], z: at[2] }
  m.update(2.1, pos)
  assert.ok(m.threat > 0, 'there is a readable warning before the strike')
  assert.equal(m.health, 3)
  m.update(1, pos, { evade: true })
  assert.equal(m.health, 3, 'jump/zip/swing clearance avoids the warned strike')
  m.update(5, pos)
  assert.equal(m.health, 2, 'standing grounded through the next strike has a cost')
})

test('boss hits land only in the vulnerable recovery window', () => {
  const { m, at } = mission('s3')
  const pos = { x: at[0], y: at[1], z: at[2] }
  assert.equal(m.interact(pos), false, 'shielded early attacks do not count')
  m.update(6, pos, { evade: true })
  assert.ok(m.vulnerable > 0)
  assert.equal(m.interact(pos), true)
  assert.equal(m.progress, 1)
})

test('combat interactions require reaching the encounter, not swinging through its district', () => {
  const { m, at } = mission('s2')
  const far = { x: at[0] + 28, y: at[1] + 10, z: at[2] }
  assert.equal(m.interact(far), false)
  assert.equal(m.progress, 0)
})

test('a timed-out chase resets its route and gives fair feedback instead of running at zero', () => {
  const notices = []
  const m = createMissions({
    onCutscene: (_id, done) => done(),
    onFail: reason => notices.push(reason),
    onToast: text => notices.push(text)
  })
  m.start({ id: 'timed-chase-test', title: 'Timed chase', steps: [
    { type: 'chase', at: [[0, 0, 0], [100, 0, 0]], time: .2, label: 'Catch the runners' }
  ] }, 'story', { afterCutscene: false })
  m.update(.1, { x: -100, y: 0, z: 0 })
  m.update(.15, { x: -100, y: 0, z: 0 })
  m.tickFail(1.1)
  assert.equal(m.progress, 0)
  assert.equal(m.point.at[0], 0)
  assert.ok(m.elapsed < .01, 'the retry timer begins again rather than staying expired')
  assert(notices.includes('retry'))
})
