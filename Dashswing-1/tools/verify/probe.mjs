// One-off probe: ground heights at mission points + UI state.
import { chromium } from 'playwright-core'
import { existsSync, readFileSync, mkdirSync } from 'node:fs'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
mkdirSync('out/shots', { recursive: true })
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync)
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
const logs = []
page.on('console', m => { if (m.type() === 'error') logs.push('ERR ' + m.text()) })
page.on('pageerror', e => logs.push('PAGEERR ' + e.message))
const t0 = Date.now()
await page.goto(url, { waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => document.getElementById('dash-title') && !document.getElementById('dash-title').hidden, null, { timeout: 300000 })
await page.waitForSelector('#dash-title:not([hidden])', { timeout: 60000 })
console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's')
await page.screenshot({ path: 'out/shots/probe-title.png' })

// Collect at: points from data.js
const src = readFileSync('src/dash/data.js', 'utf8')
const pts = []
for (const m of src.matchAll(/id:\s*'([^']+)'[^\n]*\n(?:[^\n]*\n){0,6}?[^\n]*at:\s*(\[[^\n]*?\]\])/g)) {
  let at
  try { at = JSON.parse(m[2].replace(/(\d)\s*,\s*/g, '$1,')) } catch { continue }
  if (Array.isArray(at) && typeof at[0] === 'number') pts.push({ id: m[1], at })
  else if (Array.isArray(at) && Array.isArray(at[0])) for (const p of at) pts.push({ id: m[1], at: p })
}
console.log('points', pts.length, pts.map(p => p.id + '=' + p.at.join(',')).join(' | '))

const heights = await page.evaluate((pts) => {
  const g = globalThis.__dash._game
  const out = []
  for (const p of pts) {
    let top = null
    try {
      // highest supporting surface below 700 at x,z
      g.reset({ position: [p.at[0], 700, p.at[2]], heading: 0, view: { yaw: 0, pitch: 0.4, zoom: 7 } })
      const y = g.motor.position.y
      top = y < 650 ? +y.toFixed(1) : null
    } catch (e) { top = 'err ' + e.message }
    out.push({ id: p.id, at: p.at, top })
  }
  return out
}, pts)
for (const h of heights) {
  const dy = typeof h.top === 'number' ? (h.top - h.at[1]).toFixed(1) : 'n/a'
  console.log(h.id.padEnd(12), 'y=' + String(h.at[1]).padEnd(5), 'surface=' + String(h.top).padEnd(8), 'dy=' + dy)
}

// UI state on title
const titleInfo = await page.evaluate(() => ({
  buttons: [...document.querySelectorAll('#dash-title nav button')].filter(b => !b.hidden).map(b => b.innerText.replace(/\n/g, ' | ')),
  cityText: document.querySelector('#dash-title .press')?.textContent,
  hudDisplay: getComputedStyle(document.getElementById('dash-hud')).display,
  prompt: (() => { const p = document.querySelector('#dash-hud .prompt'); return { hidden: p.hidden, rect: p.getBoundingClientRect().toJSON(), display: getComputedStyle(p).display, op: getComputedStyle(p).opacity } })()
}))
console.log('title', JSON.stringify(titleInfo))

// Story start: capture opening cutscene after 900ms
await page.click('[data-title="story"]')
await page.waitForTimeout(1200)
const cs = await page.evaluate(() => ({
  cinema: getComputedStyle(document.getElementById('dash-cinema')).display,
  cinemaClass: document.getElementById('dash-cinema').className,
  card: document.querySelector('#dash-cinema .card')?.innerText,
  barTop: getComputedStyle(document.querySelector('#dash-cinema .bar.top')).transform,
  sub: document.querySelector('.dash-sub')?.innerText,
  subClass: document.querySelector('.dash-sub')?.className,
  titleHidden: document.getElementById('dash-title').hidden,
  titleClass: document.getElementById('dash-title').className
}))
console.log('intro', JSON.stringify(cs))
await page.screenshot({ path: 'out/shots/probe-intro.png' })

// Skip cutscenes to reach p1
for (let i = 0; i < 8; i++) {
  const a = await page.evaluate(() => globalThis.__dash.cinema.active)
  if (!a) break
  await page.keyboard.down('Space'); await page.waitForTimeout(1000); await page.keyboard.up('Space'); await page.waitForTimeout(500)
}
await page.waitForTimeout(800)
const p1 = await page.evaluate(() => ({
  active: globalThis.__dash.cinema.active, id: globalThis.__dash.cinema.id,
  mission: globalThis.__dash.missions.def?.id, step: globalThis.__dash.missions.step?.label,
  point: globalThis.__dash.missions.point, pos: globalThis.__dash._game.motor.position.toArray().map(n => +n.toFixed(1)),
  quest: document.getElementById('dash-hud').querySelector('.quest')?.innerText,
  questHidden: document.querySelector('#dash-hud .quest')?.hidden,
  promptHidden: document.querySelector('#dash-hud .prompt')?.hidden,
  wayHidden: document.querySelector('#dash-hud .way')?.hidden
}))
console.log('after intro', JSON.stringify(p1))
await page.screenshot({ path: 'out/shots/probe-p1.png' })

// Teleport near p1 target and see prompt/reach
const p1pt = p1.point?.at
if (p1pt) {
  await page.evaluate((p) => { globalThis.__dash._game.reset({ position: [p[0], p[1] + 2, p[2]], heading: 0, view: { yaw: 0, pitch: 0.4, zoom: 7 } }) }, p1pt)
  await page.waitForTimeout(600)
  const near = await page.evaluate(() => ({
    pos: globalThis.__dash._game.motor.position.toArray().map(n => +n.toFixed(1)),
    mission: globalThis.__dash.missions.def?.id, step: globalThis.__dash.missions.step?.label,
    quest: document.querySelector('#dash-hud .quest')?.innerText,
    prompt: (() => { const p = document.querySelector('#dash-hud .prompt'); const r = p.getBoundingClientRect(); const cs = getComputedStyle(p); return { hidden: p.hidden, cls: p.className, rect: [r.x | 0, r.y | 0, r.width | 0, r.height | 0], display: cs.display, op: cs.opacity, z: cs.zIndex, text: p.innerText } })(),
    hudHidden: document.getElementById('dash-hud').hidden, hudDisplay: getComputedStyle(document.getElementById('dash-hud')).display
  }))
  console.log('at target', JSON.stringify(near))
  await page.screenshot({ path: 'out/shots/probe-target.png' })
}

// Pause menu check
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
const pause = await page.evaluate(() => ({
  dialogs: [...document.querySelectorAll('.ink-controls, dialog[open]')].map(d => d.tagName + '.' + d.className),
  controlsClass: document.querySelector('.ink-controls')?.className,
  cardText: document.querySelector('.ink-controls dialog article')?.innerText,
  dashActions: document.querySelectorAll('.dash-actions').length
}))
console.log('pause', JSON.stringify(pause))
await page.screenshot({ path: 'out/shots/probe-pause.png' })
console.log('logs', logs.length, JSON.stringify(logs.slice(0, 8)))
await browser.close()
