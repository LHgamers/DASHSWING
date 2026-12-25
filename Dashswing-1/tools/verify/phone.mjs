// Isolated responsive/touch checks, reported individually. Emulation only:
// no physical phone is represented by this run.
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const outDir = `out/phone/${process.argv[2] || 'remediation'}`
mkdirSync(outDir, { recursive: true })
const report = { url: process.env.DASH_URL || 'http://127.0.0.1:4173/', emulated: true, cases: [], errors: [], failures: [], warnings: [], expectedCancellations: [] }
const browser = await chromium.launch({
  executablePath: process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync),
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']
})
async function shot(page, name) {
  const file = `${outDir}/${name}.png`
  await page.screenshot({ path: file })
  const data = readFileSync(file)
  return { file, pixels: [data.readUInt32BE(16), data.readUInt32BE(20)] }
}
async function begin(name, mobile, viewport) {
  const errors = [], warnings = [], failures = []
  const context = await browser.newContext({ viewport, ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) })
  const page = await context.newPage()
  let cancelMedia = false
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
    else if (m.type() === 'warning' && !/X3595|X4000|f_solar_pcf|gradient instruction/.test(m.text())) warnings.push(m.text())
  })
  page.on('response', r => { if (r.status() >= 400) failures.push(`${r.status()} ${r.url()}`) })
  page.on('requestfailed', r => {
    if (cancelMedia && r.resourceType() === 'media' && r.failure()?.errorText === 'net::ERR_ABORTED') report.expectedCancellations.push(r.url())
    else failures.push(`${r.failure()?.errorText} ${r.url()}`)
  })
  await page.goto(report.url, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 300000 })
  return { name, context, page, errors, warnings, failures, shots: [], checks: [], expectMediaCancellation() { cancelMedia = true } }
}
async function finish(test, checks) {
  test.checks.push(...checks)
  test.errors = test.errors.filter(Boolean)
  test.passed = !test.errors.length && !test.warnings.length && !test.failures.length && checks.every(check => check.ok)
  report.cases.push(test)
  report.errors.push(...test.errors)
  report.warnings.push(...test.warnings)
  report.failures.push(...test.failures)
  test.expectMediaCancellation()
  await test.context.close()
}
function check(name, ok, detail) { return { name, ok: !!ok, detail } }
try {
  {
    const t = await begin('portrait-phone', true, { width: 390, height: 844 })
    const state = await t.page.evaluate(() => ({ width: innerWidth, height: innerHeight,
      portrait: matchMedia('(orientation:portrait)').matches,
      coarse: matchMedia('(pointer:coarse)').matches,
      gate: getComputedStyle(document.querySelector('#dash-rotate')).display }))
    t.shots.push(await shot(t.page, 'portrait-gate'))
    t.state = state
    await finish(t, [check('portrait media', state.portrait && state.coarse), check('landscape gate', state.gate === 'flex')])
  }
  {
    const t = await begin('landscape-phone', true, { width: 844, height: 390 })
    t.shots.push(await shot(t.page, 'landscape-title'))
    await t.page.tap('[data-title="new"]')
    for (let i = 0; i < 6; i++) {
      if (!(await t.page.evaluate(() => globalThis.__dash.cinema.active))) break
      await t.page.keyboard.down('Space'); await t.page.waitForTimeout(1100); await t.page.keyboard.up('Space'); await t.page.waitForTimeout(400)
    }
    const before = await t.page.evaluate(() => globalThis.__dash._game.motor.position.toArray())
    await t.page.evaluate(() => {
      const canvas = document.querySelector('#scene')
      const send = (type, x, y) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true,
        pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1 }))
      send('pointerdown', 160, 250); send('pointermove', 185, 212)
      setTimeout(() => send('pointerup', 185, 212), 1100)
    })
    await t.page.waitForTimeout(1900)
    const after = await t.page.evaluate(() => globalThis.__dash._game.motor.position.toArray())
    const dx = after[0] - before[0], dz = after[2] - before[2], distance = Math.hypot(dx, dz)
    t.shots.push(await shot(t.page, 'landscape-play'))
    await t.page.keyboard.press('Escape')
    await t.page.click('[data-dash-do="settings"]')
    const tier = await t.page.locator('[data-tier="medium"]').getAttribute('aria-pressed')
    t.quality = await t.page.evaluate(() => globalThis.__dash.graphicsQuality)
    await t.page.locator('[data-size="large"]').scrollIntoViewIfNeeded()
    await t.page.click('[data-size="large"]')
    await t.page.locator('[data-set="reducedMotion"] [data-on="1"]').scrollIntoViewIfNeeded()
    await t.page.click('[data-set="reducedMotion"] [data-on="1"]')
    await t.page.click('[data-settings="close"]')
    const pauseRestored = await t.page.locator('.ink-controls dialog[open]').count() > 0
    await t.page.screenshot({ path: `${outDir}/landscape-settings.png` }).catch(error => t.errors.push(error.message))
    t.expectMediaCancellation()
    await t.page.reload({ waitUntil: 'domcontentloaded' })
    await t.page.waitForSelector('#dash-title:not([hidden])', { timeout: 300000 })
    const returning = await t.page.evaluate(() => ({ settings: JSON.parse(localStorage.getItem('dashswing:save')).settings,
      continueVisible: !document.querySelector('[data-title="continue"]').hidden,
      reduced: document.body.classList.contains('dash-reduced') }))
    t.shots.push(await shot(t.page, 'returning-save'))
    await finish(t, [
      check('touch movement is real', distance > 1, { before, after, distance }),
      check('adaptive medium label', tier === 'true'),
      check('closing settings restores the pause card', pauseRestored),
      check('reduced motion applied and retained', returning.reduced && returning.settings.reducedMotion === true),
      check('large subtitles retained', returning.settings.subSize === 'large'),
      check('returning hunt is offered', returning.continueVisible)
    ])
  }
  {
    const t = await begin('narrow-desktop', false, { width: 600, height: 780 })
    await t.page.click('[data-title="settings"]')
    await t.page.keyboard.press('Tab')
    const state = await t.page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth,
      focused: !!document.activeElement?.closest('#dash-settings'), gate: getComputedStyle(document.querySelector('#dash-rotate')).display }))
    t.shots.push(await shot(t.page, 'narrow-settings'))
    await t.page.keyboard.press('Escape')
    const closed = await t.page.locator('#dash-settings').isHidden()
    await finish(t, [check('no portrait gate on desktop', state.gate === 'none'),
      check('no horizontal overflow', state.width === state.scroll, state), check('keyboard focus', state.focused), check('Escape closes settings', closed)])
  }
} catch (error) {
  report.executionFailure = error.stack || String(error)
} finally {
  report.errors = report.errors.filter(Boolean)
  report.passed = !report.executionFailure && report.cases.every(c => c.passed)
  writeFileSync(`${outDir}/results.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
console.log(JSON.stringify(report, null, 2))
if (!report.passed) process.exitCode = 1
