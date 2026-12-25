// DashSwing end-to-end evidence capture (headless Chrome via playwright-core).
// Usage: node tools/verify/flow.mjs [url]
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync } from 'node:fs'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const outDir = 'out/shots'
mkdirSync(outDir, { recursive: true })
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync)
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 } })
const page = await ctx.newPage()
const errors = [], warnings = []
page.on('console', m => {
  if (m.type() === 'error') errors.push(m.text())
  else if (m.type() === 'warning' && !/X3595|X4000|f_solar_pcf|gradient instruction/.test(m.text())) warnings.push(m.text())
})
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message))
page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()) })
const shot = async name => { await page.screenshot({ path: `${outDir}/${name}.png` }); console.log('shot', name) }

const t0 = Date.now()
await page.goto(url, { waitUntil: 'domcontentloaded' })
// Loading screen and intro evidence (early and later).
await page.waitForTimeout(1500)
await shot('01-loading-early')
const intro = await page.evaluate(() => {
  const root = document.getElementById('lh-intro')
  const video = root?.querySelector('video')
  const box = root?.getBoundingClientRect()
  return {
    visible:!!root && !root.hidden,
    playing:!!video && !video.paused && video.currentTime > 0,
    source:video?.currentSrc || '',
    coversViewport:!!box && box.width === innerWidth && box.height === innerHeight,
    aboveLoading:!!root && +getComputedStyle(root).zIndex > +getComputedStyle(document.getElementById('dawn')).zIndex
  }
})
if (!intro.visible || !intro.playing || !intro.coversViewport || !intro.aboveLoading)
  throw Error('LH Games intro did not play as a full-screen overlay above loading: '+JSON.stringify(intro))
console.log('intro overlay',JSON.stringify(intro))
await page.click('[data-intro-sound]')
if (await page.locator('#lh-intro video').evaluate(video=>video.muted))
  throw Error('Intro sound control did not unmute the video')
await page.click('[data-intro-skip]')
if (!(await page.locator('#lh-intro').evaluate(node=>node.hidden)))
  throw Error('Intro skip control did not dismiss the overlay')
const stage = await page.evaluate(() => ({
  pct: document.getElementById('dawn-percent')?.textContent,
  stage: document.getElementById('dawn-stage')?.textContent,
  shots: document.querySelectorAll('#dawn-shots .shot').length,
  activeShotImages: [...document.querySelectorAll('#dawn-shots .shot')].filter(n => n.style.backgroundImage).length,
  logo: document.getElementById('dawn-logo')?.textContent
}))
if (stage.activeShotImages < 1 || stage.activeShotImages > 2)
  throw Error(`Expected only current/outgoing loading images, got ${stage.activeShotImages}`)
console.log('loading state', JSON.stringify(stage))
await page.waitForTimeout(6000)
await shot('02-loading-mid')
await page.waitForFunction(() => document.getElementById('dawn')?.classList.contains('ready'), null, { timeout: 240000 })
console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's')
await page.waitForSelector('#dash-title:not([hidden])', { timeout: 60000 })
await page.waitForTimeout(800)
await shot('03-title')
console.log('title state', JSON.stringify(await page.evaluate(() => ({
  title: document.title,
  heading: document.querySelector('#dash-title h1')?.textContent,
  buttons: [...document.querySelectorAll('#dash-title nav button')].filter(b => !b.hidden).map(b => b.textContent.trim()),
  canvas: !!document.querySelector('canvas'),
  audioEl: (() => { try { return globalThis.__dash?.audio?.track } catch { return null } })()
}))))

// Settings
await page.click('[data-title="settings"]')
await page.waitForTimeout(400)
await shot('04-settings')
const settingsInfo = await page.evaluate(() => ({
  tiers: [...document.querySelectorAll('[data-tier]')].map(b => b.dataset.tier + ':' + b.getAttribute('aria-pressed')),
  track: [...document.querySelectorAll('[data-track]')].map(b => b.dataset.track + ':' + b.getAttribute('aria-pressed')),
  note: document.querySelector('[data-tier-note]')?.textContent.slice(0, 90)
}))
console.log('settings', JSON.stringify(settingsInfo))
if (!settingsInfo.track.includes('invincible:false')) throw Error('Invincible soundtrack option is missing')
await page.click('[data-track="invincible"]')
await page.waitForFunction(() => globalThis.__dash?.audio?.track === 'invincible')
await page.waitForFunction(() => globalThis.__dash?.audio?.playing, null, {timeout:30000})
const invincible = await page.evaluate(() => ({
  track:globalThis.__dash.audio.track,
  source:globalThis.__dash.audio.element?.currentSrc || '',
  ready:globalThis.__dash.audio.element?.readyState
}))
if (!/\.mp3$/.test(new URL(invincible.source).pathname))
  throw Error('Invincible audio was not loaded: '+JSON.stringify(invincible))
console.log('invincible track',JSON.stringify(invincible))
// Switch to Sunflower
await page.click('[data-track="sunflower"]')
await page.waitForTimeout(1200)
const audioInfo = await page.evaluate(async () => {
  const d = globalThis.__dash
  const el = [...document.querySelectorAll('audio')][0]
  return { track: d?.audio?.track, stored: localStorage.getItem('dashswing:save'), music: d?.audio ? true : false }
})
console.log('audio after sunflower', JSON.stringify(audioInfo).slice(0, 300))
await shot('05-settings-sunflower')
// Switch tier to MAX
await page.click('[data-tier="max"]')
await page.waitForTimeout(700)
console.log('tier after max', await page.evaluate(() => ({ mode: globalThis.__dash?._ctx?.quality?.mode, stored: localStorage.getItem('dashswing:swing-quality') })))
await shot('06-settings-max')
// Switch back to Sunflower default for now
await page.click('[data-track="default"]')
await page.click('[data-tier="high"]')
await page.waitForTimeout(300)
await page.click('[data-settings="close"]')
await page.waitForTimeout(300)

// New Game: the current non-story mode is the thief / blue-circle hunt.
await page.click('[data-title="new"]')
await page.waitForTimeout(700)
// Exercise the player's hold-Space skip rather than bypassing a cutscene in
// code. The opening chains into a short spawn beat.
for (let i = 0; i < 5; i++) {
  if (!(await page.evaluate(() => globalThis.__dash.cinema.active))) break
  await page.keyboard.down('Space'); await page.waitForTimeout(1100); await page.keyboard.up('Space')
  await page.waitForTimeout(700)
}
await page.waitForTimeout(800)
await shot('07-hunt-start')
console.log('roam state', JSON.stringify(await page.evaluate(() => ({
  dash: globalThis.__dash? { holding: globalThis.__dash.holding, mode: globalThis.__dash.mode, titleOpen: globalThis.__dash.titleOpen } : null,
  quest: document.querySelector('#dash-hud .quest')?.innerText,
  way: document.querySelector('#dash-hud .way')?.className,
  prompt: document.querySelector('#dash-hud .prompt')?.innerText
}))))

// Map
await page.keyboard.press('KeyN')
await page.waitForTimeout(700)
await shot('08-map')
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
console.log('map closed', await page.evaluate(() => document.getElementById('dash-map').hidden))

// Pause menu
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
await shot('09-pause')
console.log('pause buttons', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.ink-controls dialog article .actions button')].filter(b => !b.hidden).map(b => b.textContent.trim()))))
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

// Movement: hold W and check we move
const before = await page.evaluate(() => { const p = globalThis.__dash._game.motor.position; return [p.x, p.y, p.z] })
await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); await page.keyboard.up('KeyW')
const after = await page.evaluate(() => { const p = globalThis.__dash._game.motor.position; return [p.x, p.y, p.z] })
console.log('movement', JSON.stringify({ before, after }))
await shot('10-hunt-moved')

// Debug overlay on via settings
await page.keyboard.press('KeyO')
await page.waitForTimeout(400)
await page.click('[data-set="debug"] [data-on="1"]')
await page.click('[data-settings="close"]')
await page.waitForTimeout(1600)
await shot('11-debug-overlay')
console.log('debug text', (await page.evaluate(() => document.getElementById('dash-debug')?.textContent))?.replace(/\n/g, ' | '))

console.log('ERRORS', errors.length, errors.slice(0, 10))
console.log('WARNINGS', warnings.length, warnings.slice(0, 5))
await browser.close()
