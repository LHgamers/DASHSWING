// DashSwing mission runtime: story missions and roam activities. Data-driven
// from data.js. No XP, levels, currency or timers that punish play outside
// missions. Progress is completion only, saved by id.
import { STORY, ROAM, LINES } from './data.js'
import { state, write } from './save.js'
import { createEncounter } from './encounter.js'
import { pointOnPath } from './path.js'

const dist = (a, b) => Math.hypot(a.x - b[0], a.y - b[1], a.z - b[2])
// Horizontal distance, plus a vertical band of 20 m: landing on the roof or
// street under a marker always counts, even when the marker sits a little
// high over the floor.
const floorDist = (a, b) => Math.hypot(a.x - b[0], a.z - b[2])
const inBand = (a, b) => Math.abs((a.y ?? 0) - b[1]) <= 20
export const nearPoint = (a, b, r, extra = 0) => floorDist(a, b) <= r + extra && inBand(a, b)

export function storyDone(id) { return !!state().story.missions[id] }
export function roamDone(id) { return !!state().roam.done[id] }
export function storyComplete() { return STORY.every(m => storyDone(m.id)) }
export function nextStory() { return STORY.find(m => !storyDone(m.id)) || null }
export function storyUnlocked(m) {
  if (storyDone(m.id)) return true
  const i = STORY.indexOf(m)
  return i === 0 || STORY.slice(0, i).every(x => storyDone(x.id))
}

export function createMissions({ onCutscene, onToast, onComplete, onFail, onFinish, onObjective, onDamage }) {
  let run = null // {def, kind, step, index, progress, elapsed, limit, chase, failAt, hold}
  let failTimer = 0
  const combat = createEncounter({ onDamage: health => onDamage?.(health, run?.def) })

  function start(def, kind, { afterCutscene = true } = {}) {
    run = { def, kind, index: 0, progress: 0, elapsed: 0, limit: 0, chase: 0, hold: 0, done: false }
    const begin = () => {
      if (!run || run.def !== def) return
      initStep()
      onObjective?.(run)
    }
    if (afterCutscene && def.intro) onCutscene(def.intro, begin)
    else begin()
  }

  function initStep() {
    const s = run.def.steps[run.index]
    run.progress = 0
    run.elapsed = 0
    run.hold = 0
    run.chase = 0
    run.limit = s.time || 0
    run.failTimer = 0
    combat.reset(s)
  }

  function point() {
    if (!run || run.done) return null
    const s = run.def.steps[run.index]
    if (!s) return null
    if (s.type === 'chase') {
      if (s.runner) return { at: pointOnPath(s.at, run.elapsed * (s.speed || 10)), r: s.r || 20 }
      const p = s.at[run.chase] || s.at[s.at.length - 1]
      return { at: p, r: s.r || 20 }
    }
    return { at: s.at, r: s.r || 20 }
  }

  function label() {
    if (!run || run.done) return ''
    const s = run.def.steps[run.index]
    if (!s) return ''
    if (s.type === 'boss' && combat.vulnerable > 0) return `${s.label} · Counter (${run.progress + 1}/${s.count})`
    if (s.type === 'boss' || s.type === 'takedown' || s.type === 'defend') {
      if (combat.threat > 0) return `${s.label} · Incoming — jump or swing clear`
    }
    if (s.type === 'chase' || s.type === 'takedown' || s.type === 'boss') {
      const total = s.type === 'chase' ? s.at.length : s.count
      const n = s.type === 'chase' ? run.chase + 1 : run.progress + 1
      return `${s.label} (${n}/${total})`
    }
    if (s.type === 'defend') return `${s.label} (${Math.max(0, Math.ceil(s.hold - run.hold))}s)`
    return s.label
  }

  function extra() {
    if (!run || run.done) return ''
    const s = run.def.steps[run.index]
    if (!s) return ''
    if (run.limit) {
      const left = Math.max(0, run.limit - run.elapsed)
      return `${Math.ceil(left)}s`
    }
    return ''
  }

  // Press interact (X) near the marker: takedown, boss, photo.
  function interact(pos) {
    if (!run) return false
    const s = run.def.steps[run.index]
    if (!['takedown', 'boss', 'photo'].includes(s.type)) return false
    const p = point()
    if (!p || !nearPoint(pos, p.at, p.r, 9)) return false
    if (s.type !== 'photo') {
      // A district is not a hitbox. Fight at arm's reach, with enough height
      // clearance to see and respond to the incoming attack.
      if (floorDist(pos, p.at) > 6.5 || Math.abs((pos.y ?? 0) - p.at[1]) > 5) return false
      if (!combat.interact()) { onToast?.('Shielded · counter after the strike'); return false }
    }
    run.progress++
    onObjective?.(run, true)
    if (s.type === 'photo' || run.progress >= s.count) advance()
    return true
  }

  function advance() {
    const def = run.def
    run.index++
    if (run.index < def.steps.length) { initStep(); onObjective?.(run); return }
    // Mission complete.
    const kind = run.kind
    if (kind === 'story') { state().story.missions[def.id] = true; state().story.act = Math.max(state().story.act || 0, def.act || 0) }
    else state().roam.done[def.id] = true
    write()
    run.done = true
    const done = run
    const finish = () => {
      run = null
      onComplete?.(kind, def)
      onFinish?.(kind, def)
    }
    if (def.outro) onCutscene(def.outro, finish)
    else finish()
  }

  function fail(reason) {
    const def = run.def
    if (!run.failTimer) run.failTimer = 1
    onFail?.(reason, def)
  }

  function retry() {
    if (!run) return false
    const def = run.def, kind = run.kind
    run = null
    start(def, kind, { afterCutscene: false })
    onToast?.('Retry')
    return true
  }

  function stop() { run = null }

// Called every frame with the player's world position.
  function update(dt, pos, actions = {}) {
    if (!run || run.done) return
    const s = run.def.steps[run.index]
    const p = point()
    const d = floorDist(pos, p.at)
    const inZone = d <= p.r + 2 && Math.abs((pos.y ?? 0) - p.at[1]) <= 24
    run.elapsed += dt
    let changed = false
    switch (s.type) {
      case 'reach':
        if (inZone) advance()
        break
      case 'collect':
        if (inZone) advance()
        break
      case 'takedown':
      case 'boss': {
        // Warnings, counters, hit recovery and stun use the small encounter
        // model. Progress still comes from the ordinary interact control.
        if (combat.update(dt, pos, p.at, actions) === 'stunned') {
          initStep()
          onFail?.('stunned', run.def)
          changed = true
        }
        break
      }
      case 'timed':
        if (inZone) advance()
        else if (run.limit && run.elapsed >= run.limit) {
          if (!failTimer) { failTimer = 1; fail('retry'); }
        }
        break
      case 'chase': {
        if (run.limit && run.elapsed >= run.limit) { fail('retry'); break }
        if (s.runner && nearPoint(pos, p.at, p.r)) { advance(); break }
        const cp = s.at[run.chase]
        if (nearPoint(pos, cp, p.r)) {
          run.chase++
          changed = true
          if (run.chase >= s.at.length) advance()
        }
        break
      }
      case 'photo':
        // Handled by interact(); show prompt near the zone.
        break
      case 'defend':
        if (combat.update(dt, pos, p.at, actions) === 'stunned') {
          initStep()
          onFail?.('stunned', run.def)
          changed = true
          break
        }
        if (inZone) {
          run.hold += dt
          if (run.hold >= s.hold) advance()
          else changed = true
        }
        break
    }
    if (changed && run) onObjective?.(run)
  }

  // Countdown fail timer so a failed timed step restarts quickly.
  function tickFail(dt) {
    if (!run) return
    if (run.failTimer > 0) {
      run.failTimer -= dt
      if (run.failTimer <= 0 && run) {
        run.failTimer = 0
        const s = run.def.steps[run.index]
        initStep()
        onToast?.('Try that step again')
      }
    }
  }

  return {
    start, update, interact, retry, stop, tickFail,
    get active() { return !!run }, get def() { return run?.def || null }, get kind() { return run?.kind || null },
    get point() { return point() }, get label() { return label() }, get extra() { return extra() },
    get step() { return run && !run.done ? run.def.steps[run.index] : null },
    get done() { return !!run?.done },
    get progress() { return run ? run.progress : 0 },
    get index() { return run ? run.index : 0 },
    get stepCount() { return run && run.def ? run.def.steps.length : 0 },
    get stepProgress() {
      if (!run || run.done) return 0
      const s = run.def.steps[run.index]
      if (!s) return 0
      if (s.type === 'takedown' || s.type === 'boss' || s.type === 'photo') return Math.min(1, run.progress / Math.max(1, s.count || 1))
      if (s.type === 'chase') return Math.min(1, run.chase / Math.max(1, s.at.length))
      if (s.type === 'defend') return Math.min(1, run.hold / Math.max(.01, s.hold))
      return 0
    },
    get health() { return run && !run.done && ['takedown','boss','defend'].includes(run.def.steps[run.index]?.type) ? combat.health : null },
    get threat() { return run && !run.done ? combat.threat : 0 },
    get vulnerable() { return run && !run.done && run.def.steps[run.index]?.type === 'boss' ? combat.vulnerable : 0 },
    get vulnerableOpenings() { return run && !run.done && run.def.steps[run.index]?.type === 'boss' ? combat.vulnerableOpenings : 0 },
    get protected() { return run && !run.done && run.def.steps[run.index]?.type === 'boss' ? combat.protected : false },
    get combatRadius() { return combat.radius },
    get elapsed() { return run ? run.elapsed : 0 }
  }
}
