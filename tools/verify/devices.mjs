// Synthetic-standard-pad browser checks; not a physical-device measurement.
// Explicitly labelled isolated mechanics scenarios are not campaign runs.
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
const phase = process.argv[2] || 'controller'
const dir = `out/controller/${phase}`
mkdirSync(dir, { recursive: true })
const report = { phase, syntheticGamepad: true, checks: [], traces: [], errors: [], warnings: [], failures: [], expectedMediaCancels: [] }
const browser = await chromium.launch({ executablePath: process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync), headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
const context = await browser.newContext({ viewport: { width: 1440, height: 810 } })
await context.addInitScript(() => {
  globalThis.__qaPad = { connected: true, mapping: 'standard', index: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 })) }
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [globalThis.__qaPad] })
})
const page = await context.newPage()
let expectedMediaCancel = false
page.on('pageerror', e => report.errors.push(e.message))
page.on('console', m => {
  if (m.type() === 'error') report.errors.push(m.text())
  else if (m.type() === 'warning' && !/X3595|X4000|f_solar_pcf|gradient instruction/.test(m.text())) report.warnings.push(m.text())
})
page.on('response', r => { if (r.status() >= 400) report.failures.push(`${r.status()} ${r.url()}`) })
page.on('requestfailed', r => {
  if (expectedMediaCancel && r.resourceType() === 'media' && r.failure()?.errorText === 'net::ERR_ABORTED') report.expectedMediaCancels.push(r.url())
  else report.failures.push(`${r.failure()?.errorText} ${r.url()}`)
})
function check(name, ok, evidence) { report.checks.push({ name, ok: !!ok, evidence }) }
async function press(index, ms = 430) {
  await page.evaluate(index => {
    const button = globalThis.__qaPad.buttons[index]
    button.pressed = true; button.touched = true; button.value = 1
  }, index)
  await page.waitForTimeout(ms)
  await page.evaluate(index => {
    const button = globalThis.__qaPad.buttons[index]
    button.pressed = false; button.touched = false; button.value = 0
  }, index)
  await page.waitForTimeout(Math.max(ms / 2, 180))
}
async function skip() {
  for (let i = 0; i < 6; i++) {
    if (!(await page.evaluate(() => globalThis.__dash.cinema.active))) return
    await page.keyboard.down('Space'); await page.waitForTimeout(1100); await page.keyboard.up('Space'); await page.waitForTimeout(350)
  }
}
async function snapshot() {
  return page.evaluate(() => ({ hunt: globalThis.__dash.huntState, position: globalThis.__dash._game.motor.position.toArray(),
    mode: globalThis.__dash.mode, pose: globalThis.__dash._game.motor.action.mode, interaction: globalThis.__dash.interactionState, prompt: document.querySelector('#dash-hud .prompt')?.textContent }))
}
async function shot(name) { await page.screenshot({ path: `${dir}/${name}.png` }) }
try {
  await page.goto(process.env.DASH_URL || 'http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 300000 })
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await page.waitForTimeout(700)
  await press(13)
  const focused = await page.evaluate(() => document.activeElement?.dataset?.title)
  check('an already connected pad navigates to New Game', focused === 'new', focused)
  await press(0)
  await page.waitForTimeout(600)
  await skip()
  const mode = await page.evaluate(() => globalThis.__dash.mode)
  check('A starts New Game and the opening can be skipped', mode === 'hunt' && !(await page.evaluate(() => globalThis.__dash.titleOpen)), mode)
  await press(3)
  check('Y opens the map', await page.locator('#dash-map').isVisible())
  await press(13)
  const focus = await page.evaluate(() => document.activeElement?.textContent?.trim())
  check('D-pad focuses a useful map control', focus === 'Close', focus)
  await shot('map')
  await press(1)
  check('B closes the map through its app action', await page.locator('#dash-map').isHidden())

  // Isolated placement only: walk with normal motor inputs for every approach.
  const point = await page.evaluate(() => globalThis.__dash._ctx.scene.getObjectByName('Roam thieves')?.children[0]?.position.toArray())
  if (!point) throw Error('The hunt has no live opponent')
  await page.evaluate(at => globalThis.__dash._game.reset({ position: [at[0] + 2.4, at[1] + .3, at[2]], heading: 0, view: { yaw: 0, pitch: .2, zoom: 8 } }), point)
  await page.waitForTimeout(400)
  await page.evaluate(() => {
    const d = globalThis.__dash, game = d._game
    const target = d._ctx.scene.getObjectByName('Roam thieves').children[0].position
    for (let i = 0; i < 120; i++) {
      const p = game.motor.position, dx = target.x - p.x, dz = target.z - p.z, dist = Math.hypot(dx, dz)
      if (dist < 2.2) break
      const yaw = game.lens.yaw
      game.step({ x: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / dist, y: -(dx * Math.sin(yaw) + dz * Math.cos(yaw)) / dist,
        run: false, jump: false, jumpDown: false, dive: false, grip: false, gripDown: false, gripUp: false }, { dx: 0, dy: 0, span: 1 })
      d.frame(1 / 60)
    }
  })
  report.traces.push({ approach: await snapshot() })
  const prompt = await page.locator('#dash-hud .prompt kbd').textContent()
  check('interaction prompt matches the physical pad X button', prompt === 'X', prompt)
  await shot('approach')
  const before = await page.evaluate(() => globalThis.__dash.huntState.aura)
  for (let i = 0; i < 5; i++) {
    report.traces.push({ beforeHit: i + 1, ...(await snapshot()) })
    await press(2, 380)
    await page.waitForTimeout(250)
    report.traces.push({ afterHit: i + 1, ...(await snapshot()) })
    if ((await page.evaluate(() => globalThis.__dash.huntState.aura)) > before) break
  }
  const after = await page.evaluate(() => globalThis.__dash.huntState.aura)
  check('pad X completes an ordinary hunt encounter', after > before, { before, after })
  if (!(after > before)) {
    const diagnostic = await page.evaluate(() => {
      const before = globalThis.__dash.huntState
      const result = globalThis.__dash.interact()
      return { before, result, after: globalThis.__dash.huntState }
    })
    report.traces.push({ isolatedDirectCall: diagnostic })
  }

  // Separate grounded custom scenario; never claimed as campaign progress.
  await page.evaluate(() => {
    const d = globalThis.__dash
    d.startStoryMission({ id: 'controller-probe', title: 'Controller probe', act: 1, district: 'Local',
      steps: [{ type: 'takedown', at: [253, -18.6, -207], r: 20, count: 5, label: 'Controller combat' }] })
    d._game.reset({ position: [253, -18.4, -207], heading: 0, view: { yaw: 0, pitch: .2, zoom: 8 } })
  })
  await page.waitForTimeout(1500)
  for (let i = 0; i < 5; i++) { await press(2, 380); await page.waitForTimeout(350) }
  check('pad X completes the grounded combat probe',
    await page.evaluate(() => document.querySelector('#dash-hud')?.innerText.includes('CONTROLLER PROBE COMPLETE')))

  await skip()
  await page.keyboard.press('Escape')
  await page.waitForSelector('[data-dash-do="settings"]', { state: 'visible' })
  await page.click('[data-dash-do="settings"]')
  await page.waitForSelector('#dash-settings:not([hidden])')
  await page.click('[data-size="large"]')
  await page.click('[data-set="reducedMotion"] [data-on="1"]')
  check('large subtitles apply', (await page.locator('[data-size="large"]').getAttribute('aria-pressed')) === 'true')
  check('reduced motion applies', await page.evaluate(() => document.body.classList.contains('dash-reduced')))
  await page.keyboard.press('Escape')
  expectedMediaCancel = true
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 300000 })
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('dashswing:save')).settings)
  check('subtitles and reduced motion survive refresh', saved.subSize === 'large' && saved.reducedMotion === true)
  check('a returning session is offered', await page.locator('[data-title="continue"]').isVisible())
  await page.click('[data-title="tutorial"]')
  await page.waitForFunction(() => document.querySelector('.dash-tut-root')?.textContent.includes('Take a few steps to get moving'))
  const exerciseCount = await page.locator('.dash-tut-root').count()
  check('tutorial teaches movement without a missing gold ring', exerciseCount === 1)
  check('tutorial offers a working skip control', await page.locator('.dash-tut-exit').isVisible())
  await shot('tutorial')
  await page.locator('.dash-tut-exit').click()
  check('tutorial can be exited without a UI trap', (await page.locator('.dash-tut-root').count()) === 0)
  check('no application errors', report.errors.length === 0, report.errors)
  check('no application warnings', report.warnings.length === 0, report.warnings)
  check('no unexpected failed requests', report.failures.length === 0, report.failures)
} catch (error) {
  report.executionFailure = error.stack || String(error)
  report.traceOnError = await snapshot().catch(error => ({ error: error.message }))
  try { await shot('failure') } catch {}
} finally {
  writeFileSync(`${dir}/results.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
console.log(JSON.stringify(report, null, 2))
if (report.executionFailure || report.errors.length || report.failures.length || report.checks.some(item => !item.ok)) process.exitCode = 1
