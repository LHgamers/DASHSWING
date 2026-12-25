// Isolated interaction/mechanics probe, not a campaign playthrough.
// Uses a fresh profile and an explicitly local test mission to inspect the
// shipped takedown loop without judging traversal reachability in this run.
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
const url = process.argv[2] || 'http://127.0.0.1:4173/'
const phase = process.argv[3] || 'baseline'
const outDir = 'out/combat'
mkdirSync(outDir, { recursive: true })
const chrome = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync)
if (!chrome) throw Error('Set CHROME to a Chrome/Chromium executable')
const browser = await chromium.launch({ executablePath: chrome, headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
if (phase.includes('pad')) await page.addInitScript(() => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }))
  globalThis.__qaPad = { connected: true, mapping: 'standard', index: 0, axes: [0, 0, 0, 0], buttons }
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [globalThis.__qaPad] })
})
async function interact(page) {
  if (!phase.includes('pad')) return page.keyboard.press('KeyX')
  await page.evaluate(() => { globalThis.__qaPad.buttons[2].pressed = true; globalThis.__qaPad.buttons[2].value = 1 })
  await page.waitForTimeout(420)
  await page.evaluate(() => { globalThis.__qaPad.buttons[2].pressed = false; globalThis.__qaPad.buttons[2].value = 0 })
  await page.waitForTimeout(90)
}
const errors = [], warnings = [], failures = [], samples = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); else if (m.type() === 'warning' && !/X3595|X4000|f_solar_pcf|gradient instruction/.test(m.text())) warnings.push(m.text()) })
page.on('response', r => { if (r.status() >= 400) failures.push(`${r.status()} ${r.url()}`) })
const state = () => page.evaluate(() => {
  const d = globalThis.__dash
  return { mission: d.missions.def?.id, step: d.missions.step, progress: d.missions.progress, done: d.missions.done,
    health: d.missions.health ?? d._game.motor.health ?? null, telegraph: d.missions.threat, vulnerable: d.missions.vulnerable, mode: d._game.motor.action?.mode,
    position: d._game.motor.position.toArray(), hud: document.querySelector('#dash-hud')?.innerText,
    hasDefensiveAction: !!d._game.motor.action }
})
try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 300000 })
  await page.click('[data-title="story"]')
  for (let i = 0; i < 5; i++) {
    if (!(await page.evaluate(() => globalThis.__dash.cinema.active))) break
    await page.keyboard.down('Space'); await page.waitForTimeout(1100); await page.keyboard.up('Space'); await page.waitForTimeout(500)
  }
  await page.evaluate(() => {
    const d = globalThis.__dash
    d.startStoryMission({ id: 'interaction-probe', title: 'Interaction probe', act: 1, district: 'Local',
      steps: [{ type: 'takedown', at: [253, -18.6, -207], r: 20, count: 5, label: 'Web up the gang lookouts' }] })
    // This positioning is only for the isolated mechanics baseline; it is
    // never used by story-play.mjs or counted as campaign progression.
    d._game.reset({ position: [253, -18.4, -207], heading: 0, view: { yaw: 0, pitch: .2, zoom: 8 } })
  })
  await page.waitForTimeout(1500)
  samples.push({ event: 'arrival', ...(await state()) })
  await page.screenshot({ path: `${outDir}/${phase}-arrival.png` })
  await page.waitForTimeout(6500)
  samples.push({ event: 'wait-without-attacking', ...(await state()) })
  await page.screenshot({ path: `${outDir}/${phase}-wait.png` })
  for (let i = 0; i < 6; i++) {
    await interact(page)
    await page.waitForTimeout(500)
    samples.push({ event: 'interact', number: i + 1, ...(await state()) })
  }
  await page.screenshot({ path: `${outDir}/${phase}-final.png` })
  const result = { phase, isolatedMechanicsProbe: true, samples, errors, warnings, failures,
    interactionComplete: samples.some(sample => /✓ INTERACTION PROBE COMPLETE/.test(sample.hud || '')) }
  if (!result.interactionComplete) errors.push('The encounter did not finish through the probe inputs')
  writeFileSync(`${outDir}/${phase}.json`, JSON.stringify(result, null, 2))
  console.log(JSON.stringify(result, null, 2))
  if (errors.length || failures.length) process.exitCode = 1
} finally {
  await browser.close()
}
