// Play DashSwing's story from a clean save with ordinary motor inputs.
// No localStorage injection, target teleports, game.reset, chapter skipping,
// direct mission completion or direct position/velocity writes are allowed.
// The realtime renderer is paused after first interaction so fixed simulation
// ticks can run faster than wall time; every tick still goes through game.step
// and dash.frame. Cutscenes are exited through the actual hold-Space control.
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { streetRoute } from './street-route.mjs'

const { values } = parseArgs({ options: {
  phase: { type: 'string', default: 'baseline' },
  url: { type: 'string', default: 'http://127.0.0.1:4173/' },
  runs: { type: 'string', default: '1' },
  max: { type: 'string', default: '0' },
  stepSeconds: { type: 'string', default: '180' }
} })
if (!/^[a-z0-9-]+$/i.test(values.phase)) throw Error('Invalid phase')
const outDir = `out/story/${values.phase}`
mkdirSync(outDir, { recursive: true })
const chrome = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
].find(existsSync)
if (!chrome) throw Error('Set CHROME to a Chrome/Chromium executable')
const browser = await chromium.launch({ executablePath: chrome, headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
const results = []

async function snapshot(page) {
  return page.evaluate(() => {
    const d = globalThis.__dash, g = d._game, p = g.motor.position
    return {
      mode: d.mode, cinema: d.cinema.active ? d.cinema.id : null,
      mission: d.missions.def?.id || null, index: d.missions.index,
      done: d.missions.done, label: d.missions.label, kind: d.missions.step?.type || null,
      progress: d.missions.progress, point: d.missions.point,
      position: [p.x, p.y, p.z], velocity: g.motor.velocity.toArray(),
      move: g.motor.action?.mode, heading: g.motor.yaw, view: g.lens.yaw,
      speed: Math.hypot(g.motor.velocity.x, g.motor.velocity.z), pending: d._ctx.island?.pending,
      story: JSON.parse(localStorage.getItem('dashswing:save') || '{}').story || null
    }
  })
}
async function skip(page) {
  for (let i = 0; i < 24; i++) {
    const active = await page.evaluate(() => globalThis.__dash.cinema.active)
    if (!active) return true
    await page.keyboard.down('Space')
    await page.waitForTimeout(1100)
    await page.keyboard.up('Space')
    await page.waitForTimeout(350)
  }
  return !(await page.evaluate(() => globalThis.__dash.cinema.active))
}

async function pilotBatch(page, seconds) {
  return page.evaluate(seconds => {
    const d = globalThis.__dash, game = d._game
    const qa = globalThis.__storyQA
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
    let elapsed = 0
    while (elapsed < seconds) {
      if (d.cinema.active) return { reason: 'cinema', elapsed }
      if (d.mode === 'roam' && !d.missions.active) return { reason: 'complete', elapsed }
      const def = d.missions.def, step = d.missions.step, target = d.missions.point
      if (!def || !step || !target) return { reason: 'no-objective', elapsed }
      const token = def.id + ':' + d.missions.index
      if (qa.token !== token) {
        qa.token = token
        qa.simulated = 0
        qa.best = Infinity
        qa.bestAt = 0
        qa.trace = []
        qa.climbUntil = 0
        qa.climbY = 0
        qa.pinSince = null
        qa.freeUntil = 0
        qa.score = Infinity
        return { reason: 'milestone', elapsed }
      }
      const p = game.motor.position, routing = qa.route?.[qa.routeIndex]
      const [tx, ty, tz] = routing || target.at
      const dx = tx - p.x, dz = tz - p.z, dy = ty - p.y
      const distance = Math.hypot(dx, dz), speed = Math.hypot(game.motor.velocity.x, game.motor.velocity.z)
      if (routing && distance < 44 && Math.abs(dy) < 45) {
        qa.routeIndex++
        qa.score = Infinity
        qa.bestAt = qa.simulated
        continue
      }
      const mode = game.motor.action?.mode
      if (!routing && ['takedown', 'boss', 'photo'].includes(step.type) && distance <= (target.r || 20) + 7 && Math.abs(dy) <= 25)
        return { reason: 'interact', elapsed }
      if (distance < qa.best - 8) { qa.best = distance; qa.bestAt = qa.simulated; qa.bestPosition = [p.x, p.y, p.z] }
      const score = Math.hypot(dx, dy, dz)
      if (score < (qa.score ?? Infinity) - 6) { qa.score = score; qa.best = distance; qa.bestAt = qa.simulated; qa.bestPosition = [p.x, p.y, p.z] }
      qa.trace.push({ t: qa.simulated, p: [p.x, p.y, p.z], mode, speed, distance, view: game.lens.yaw })
      if (qa.trace.length > 90) qa.trace.shift()
      if (qa.simulated - qa.bestAt > 55) return { reason: 'stalled', elapsed, trace: qa.trace, best: qa.best, bestAt: qa.bestAt }
      if (qa.simulated > Number(seconds)) return { reason: 'step-timeout', elapsed, trace: qa.trace, best: qa.best, bestAt: qa.bestAt }

      const wanted = Math.atan2(dx, dz)
      const error = wrap(wanted - game.lens.yaw - Math.PI)
      // Recovery follows the same release / re-catch and reverse-input
      // options available to a human who misses a roof or meets a wall.
      const recovering = qa.simulated - qa.bestAt > 6
      let turn = Math.max(-.075, Math.min(.075, error / (recovering ? 3 : 6)))
      let forward = 1, grip = true, jump = false, dive = false
      const radius = target.r || 20
      const fall = Math.sqrt(2 * Math.max(0, -dy) / 9.8)
      const letGo = Math.max(speed * fall * .95 + 10, Math.max(35, radius))
      if (dy < -radius * .5 && distance < letGo) grip = false
      if (distance < 80 && Math.abs(error) > 1.4 && mode !== 'wall') grip = false
      if ((mode === 'ground' || mode === 'land') && distance < letGo) {
        grip = false
        forward = distance > Math.max(4, radius * .28) ? 1 : 0
      }
      if (step.type === 'defend' && distance < radius * .65 && Math.abs(dy) < 20) {
        forward = 0; grip = false
      }
      if (['takedown', 'boss', 'photo'].includes(step.type) && distance < Math.max(6, radius * .45)) {
        forward = 0; grip = false
      }
      // Do not sail through the right street at the wrong height forever.
      // Break the swing and settle into the target's vertical band, or keep
      // climbing toward one above. This is the same release/dive recovery a
      // player uses after overshooting a rooftop.
      if (distance <= radius + 18 && Math.abs(dy) > 18 && mode !== 'ground' && mode !== 'land') {
        forward = dy > 0 ? 1 : 0; grip = dy > 0
        dive = dy < -45 && mode === 'air'
        qa.climbUntil = 0; qa.climbY = 0
      }
      if (recovering && qa.simulated % 4 < .35) { grip = false; jump = qa.simulated % 4 < .05; dive = false }
      if (mode === 'ground' && distance > 12 && distance < 50 && dy > 2) jump = qa.simulated % 3 < .04
      // Pinned against a facade: let go, back away from the wall, then make
      // a fresh approach. Repeatedly casting into the same wall is not a
      // course failure; remaining there without a recovery is a pilot stop.
      if (mode !== 'ground' && mode !== 'land' && distance > 35 && speed < 6) {
        qa.pinSince ??= qa.simulated
        if (qa.simulated - qa.pinSince > 1) { qa.freeUntil = qa.simulated + 1.1; qa.pinSince = null }
      } else qa.pinSince = null
      if (qa.freeUntil && qa.simulated < qa.freeUntil) {
        forward = qa.simulated < qa.freeUntil - .55 ? -1 : 1
        grip = false; dive = false; jump = false; turn = 0
      } else if (qa.freeUntil) qa.freeUntil = 0
      if (recovering && !(distance <= radius + 18 && dy < -18)) {
        qa.climbUntil ??= qa.simulated + 16
        qa.climbY ||= Math.max(180, ty + 80, p.y + 80)
      }
      if (qa.climbUntil && p.y < qa.climbY && qa.simulated < qa.climbUntil) {
        // Stay on the line through the hoist instead of releasing halfway
        // down the same facade. Once above the roofs, the normal waypoint
        // steering and altitude control resume.
        forward = 1; grip = true; dive = false; jump = false; turn = 0
      } else if (qa.climbUntil) { qa.climbUntil = 0; qa.climbY = 0 }
      if (recovering && (mode === 'ground' || mode === 'land') && dy < -20) {
        // A roof overshoot needs a small normal jump and a descent, not
        // another hoist into the wall beneath the next waypoint.
        qa.climbUntil = 0; qa.climbY = 0
        grip = false; dive = false; forward = 1
        jump = qa.simulated % 1.5 < .4
      }
      const input = { x: 0, y: forward, run: true, grip, jump, dive }
      const move = { ...input, gripDown: grip && !qa.heldGrip, gripUp: !grip && qa.heldGrip,
        jumpDown: jump && !qa.heldJump }
      qa.heldGrip = grip
      qa.heldJump = jump
      const look = { dx: turn, dy: 0, span: 1 }
      game.step(move, look)
      d.frame(1 / 60)
      qa.simulated += 1 / 60
      elapsed += 1 / 60
      // Keep the live GPU view and streamed-city requests advancing, without
      // changing simulation positions or bypassing worker arrival.
      if (Math.round(qa.simulated * 60) % 6 === 0) game.render(.1, false)
    }
    return { reason: 'batch', elapsed }
  }, seconds)
}

async function playRun(number) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 } })
  const page = await context.newPage()
  const errors = [], warnings = [], failures = [], events = []
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
    else if (m.type() === 'warning' && !/X3595|X4000|f_solar_pcf|gradient instruction/.test(m.text())) warnings.push(m.text())
  })
  page.on('response', r => { if (r.status() >= 400) failures.push(`HTTP ${r.status()} ${r.url()}`) })
  page.on('requestfailed', r => failures.push(`${r.failure()?.errorText || 'FAILED'} ${r.url()}`))
  const started = Date.now()
  let terminal = null
  try {
    await page.goto(values.url, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await page.waitForSelector('#dash-title:not([hidden])', { timeout: 300000 })
    const initialSave = await page.evaluate(() => localStorage.getItem('dashswing:save'))
    events.push({ event: 'fresh-launch', save: initialSave })
    if (initialSave && JSON.parse(initialSave).story?.missions && Object.keys(JSON.parse(initialSave).story.missions).length)
      throw Error('Story run was not unseeded')
    await page.click('[data-title="story"]')
    await page.waitForTimeout(300)
    if (!(await skip(page))) throw Error('Could not skip the opening through hold-Space')
    await page.waitForFunction(() => globalThis.__dash.missions.active && !globalThis.__dash.cinema.active, null, { timeout: 20000 })
    // Block only realtime's named paint callback. Other rAF users (including
    // hold-to-skip) continue normally, and game state is never rewritten.
    await page.evaluate(() => {
      const native = requestAnimationFrame.bind(globalThis)
      globalThis.__storyNativeRAF = native
      globalThis.requestAnimationFrame = callback => {
        if (callback.name === 'paint') { globalThis.__storyHeldPaint = callback; return -1 }
        return native(callback)
      }
      globalThis.__storyQA = { token: null, simulated: 0, best: Infinity, bestAt: 0, trace: [], heldGrip: false, heldJump: false }
    })
    let interactions = 0, batches = 0, finished = 0, empty = 0
    const seenCompleted = new Set()
    while (batches++ < 1400) {
      const before = await snapshot(page)
      const batch = await pilotBatch(page, Number(values.stepSeconds))
      const after = await snapshot(page)
      const savedCompleted = Object.entries(after.story?.missions || {}).filter(([, done]) => done).map(([id]) => id)
      if (savedCompleted.length !== finished) {
        for (const id of savedCompleted.filter(id => !seenCompleted.has(id))) {
          events.push({ event: 'mission-complete', id, story: after.story, interactions })
          seenCompleted.add(id)
          console.log('run ' + number + ' completed ' + id)
        }
        finished = savedCompleted.length
      }
      if (batch.reason === 'milestone') {
        empty = 0
        events.push({ event: 'objective', ...after })
        console.log(`run ${number} objective`, after.mission, after.index + 1, after.kind, after.label, after.point?.at, 'at', after.position.map(n => Math.round(n)))
        const route = after.pending !== undefined ? streetRoute(after.position, after.point?.at) : null
        await page.evaluate(route => { globalThis.__storyQA.route = route; globalThis.__storyQA.routeIndex = 0 }, route)
        if (values.max && Number(values.max) > 0 && after.index === 0 && after.mission) {
          // Stopping after N newly reached missions does not seed or skip any.
          const reached = new Set(events.filter(e => e.event === 'objective').map(e => e.mission)).size
          if (reached > Number(values.max)) { terminal = 'requested-stop'; break }
        }
        continue
      }
      if (batch.reason === 'interact') {
        await page.keyboard.press('KeyX')
        interactions++
        // Advance past the real interaction cooldown before asking again;
        // repeatedly pressing inside its window must not count as progress.
        await page.evaluate(() => {
          const d = globalThis.__dash, game = d._game, qa = globalThis.__storyQA
          for (let i = 0; i < 30 && !d.cinema.active; i++) {
            game.step({ x: 0, y: 0, run: false, grip: false, jump: false, gripDown: false, gripUp: !!qa.heldGrip, jumpDown: false }, { dx: 0, dy: 0, span: 1 })
            qa.heldGrip = qa.heldJump = false
            d.frame(1 / 60)
            if (i % 6 === 0) game.render(.1, false)
          }
        })
        continue
      }
      if (batch.reason === 'cinema') {
        const current = await snapshot(page)
        events.push({ event: 'cutscene', ...current })
        if (current.mission && current.done && !seenCompleted.has(completedId)) {
          seenCompleted.add(completedId)
          const completedId = current.mission
          await page.screenshot({ path: `${outDir}/run-${number}-${completedId}.png` })
          events.push({ event: 'mission-complete', id: completedId, story: current.story, interactions })
          finished = savedCompleted.length
        }
        if (!(await skip(page))) throw Error('Cutscene did not respond to hold-Space')
        await page.waitForTimeout(500)
        continue
      }
      if (batch.reason === 'complete') { terminal = 'story-complete'; break }
      if (batch.reason === 'step-timeout' || batch.reason === 'stalled') {
        terminal = batch.reason
        events.push({ event: terminal, ...after, pilot: batch })
        await page.screenshot({ path: `${outDir}/run-${number}-${terminal}.png` })
        break
      }
      if (batch.reason === 'no-objective') {
        // A mission's outro→next-intro handoff is a real 400 ms timer.
        await page.waitForTimeout(650)
        const waiting = await snapshot(page)
        if (waiting.mode === 'roam' && !waiting.mission) { terminal = 'story-complete'; break }
        if (!waiting.mission && !waiting.cinema && ++empty >= 8) {
          terminal = 'no-objective'
          events.push({ event: terminal, ...waiting, pilot: batch })
          await page.screenshot({ path: `${outDir}/run-${number}-${terminal}.png` })
          break
        }
        continue
      }
      empty = 0
      // Let worker tiles catch up with the ordinary player-driven travel and
      // allow the mission's own 400 ms next-chapter timer to fire.
      await page.waitForTimeout(60)
    }
    if (!terminal) terminal = 'driver-batch-limit'
    await page.waitForTimeout(500)
    const final = await snapshot(page)
    events.push({ event: 'final', terminal, ...final, interactions, finished })
    await page.screenshot({ path: `${outDir}/run-${number}-final.png` })
    return { run: number, terminal, interactions, finished, elapsedWallMs: Date.now() - started, final, errors, warnings, failures, events }
  } catch (error) {
    const final = await snapshot(page).catch(() => null)
    return { run: number, terminal: 'driver-error', message: error.stack || String(error), final, errors, warnings, failures, events }
  } finally {
    await context.close()
  }
}

try {
  for (let i = 0; i < Number(values.runs); i++) {
    const result = await playRun(i + 1)
    results.push(result)
    console.log('RUN RESULT', JSON.stringify({ run: result.run, terminal: result.terminal, finished: result.finished,
      interactions: result.interactions, elapsedWallMs: result.elapsedWallMs, errors: result.errors, failures: result.failures, message: result.message }))
    writeFileSync(`${outDir}/results.json`, JSON.stringify(results, null, 2))
  }
} finally {
  await browser.close()
}
if (results.some(r => r.terminal !== 'story-complete' && r.terminal !== 'requested-stop' || r.errors.length || r.failures.length)) process.exitCode = 1
