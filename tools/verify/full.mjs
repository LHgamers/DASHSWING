// NPC interaction, roam mission (start, takedown, complete), story ending,
// scenic loading shots and mobile viewport. Usage: node tools/verify/full.mjs [url]
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync } from 'node:fs'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const outDir = 'out/shots'
mkdirSync(outDir, { recursive: true })
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync)
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })

async function open({ init, viewport = { width: 1440, height: 810 }, mobile = false } = {}) {
  const ctx = await browser.newContext({ viewport, ...(mobile ? { hasTouch: true, isMobile: true } : {}) })
  if (init) await ctx.addInitScript(init)
  const page = await ctx.newPage()
  const log = { errors: [], warnings: [] }
  page.on('console', m => {
    if (m.type() === 'error') log.errors.push(m.text())
    else if (m.type() === 'warning' && !/X3595|X4000|f_solar_pcf|gradient instruction/.test(m.text())) log.warnings.push(m.text())
  })
  page.on('pageerror', e => log.errors.push('PAGEERROR: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 3).join('\n')))
  page.on('response', r => { if (r.status() >= 400) log.errors.push('HTTP ' + r.status() + ' ' + r.url()) })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.getElementById('dawn')?.classList.contains('ready'), null, { timeout: 300000 })
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 60000 })
  return { ctx, page, log }
}
const shot = async (page, name) => { await page.screenshot({ path: `${outDir}/${name}.png` }); console.log('shot', name) }
const skip = async page => { await page.keyboard.down('Space'); await page.waitForTimeout(1050); await page.keyboard.up('Space'); await page.waitForTimeout(550) }
async function untilNoCinema(page, tries = 10) {
  for (let i = 0; i < tries; i++) {
    const st = await page.evaluate(() => ({ active: globalThis.__dash.cinema.active, id: globalThis.__dash.cinema.id, mission: globalThis.__dash.missions.def?.id }))
    if (!st.active) return st
    await skip(page)
  }
  return page.evaluate(() => ({ active: globalThis.__dash.cinema.active, id: globalThis.__dash.cinema.id, mission: globalThis.__dash.missions.def?.id }))
}
async function tp(page, pos, view) {
  await page.evaluate(([p, v]) => { globalThis.__dash._game.reset({ position: p, heading: 0, view: v }) }, [pos, view || { yaw: 0.4, pitch: 0.3, zoom: 7 }])
  await page.waitForTimeout(500)
}

// ---- A: Roam + NPC + takedown mission ----
{
  const { ctx, page, log } = await open()
  await page.click('[data-title="roam"]')
  await page.waitForTimeout(1200)
  // NPC interaction first
  await tp(page, [60, 2, 100])
  await page.waitForTimeout(400)
  const p1 = await page.evaluate(() => ({ prompt: document.querySelector('#dash-hud .prompt')?.innerText, hidden: document.querySelector('#dash-hud .prompt')?.hidden }))
  console.log('npc prompt', JSON.stringify(p1))
  await shot(page, '18-npc-prompt')
  // Re-ground the player (the screenshot delay lets the hero fall) then talk at once.
  await tp(page, [60, 2, 100])
  await page.keyboard.press('KeyX')
  await page.waitForTimeout(700)
  console.log('npc dialogue', JSON.stringify(await page.evaluate(() => ({ active: globalThis.__dash.cinema.active, sub: document.querySelector('.dash-sub')?.innerText }))))
  await shot(page, '19-npc-dialogue')
  await untilNoCinema(page)
  for (let i = 0; i < 4; i++) { await page.waitForTimeout(500); if (!(await page.evaluate(() => globalThis.__dash.cinema.active))) break; await skip(page) }

  // Start roam mission from the map
  await page.keyboard.press('KeyN')
  await page.waitForTimeout(700)
  await page.locator('#dash-map .mission-list button', { hasText: 'Shop Front Trouble' }).click()
  await page.waitForTimeout(1300)
  await shot(page, '20-roam-intro')
  console.log('roam intro', JSON.stringify(await page.evaluate(() => ({ cinema: globalThis.__dash.cinema.id, sub: document.querySelector('.dash-sub')?.innerText }))))
  await untilNoCinema(page)
  await page.waitForTimeout(600)
  console.log('roam mission', JSON.stringify(await page.evaluate(() => ({ def: globalThis.__dash.missions.def?.id, step: globalThis.__dash.missions.step, kind: globalThis.__dash.missions.kind }))))
  await tp(page, [53, 3, 110])
  await page.waitForTimeout(700)
  await shot(page, '21-roam-takedown')
  const pr = await page.evaluate(() => document.querySelector('#dash-hud .prompt')?.innerText)
  console.log('takedown prompt', JSON.stringify(pr))
  let done = false
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('KeyX')
    await page.waitForTimeout(500)
    const st = await page.evaluate(() => ({ progress: globalThis.__dash.missions.progress, active: globalThis.__dash.missions.active, cinema: globalThis.__dash.cinema.id, done: globalThis.__dash.missions.done }))
    console.log('hit', i, JSON.stringify(st))
    if (st.done) { done = true; break }
  }
  await page.waitForTimeout(400)
  await shot(page, '22-roam-outro')
  await untilNoCinema(page)
  await page.waitForTimeout(400)
  console.log('roam save', JSON.stringify(await page.evaluate(() => JSON.parse(localStorage.getItem('dashswing:save') || '{}').roam)))

  // Scenic loading shots (HUD hidden with H)
  await tp(page, [95, 470, 290], { yaw: -0.5, pitch: 0.35, zoom: 8.6 })
  await page.keyboard.press('KeyH')
  await page.waitForTimeout(900)
  await shot(page, 'load-1-summit')
  await tp(page, [463, 35, 306], { yaw: 0.8, pitch: 0.25, zoom: 8 })
  await page.waitForTimeout(700)
  await shot(page, 'load-2-market')
  await tp(page, [219, 45, -464], { yaw: 2.1, pitch: 0.22, zoom: 8.6 })
  await page.waitForTimeout(700)
  await shot(page, 'load-3-bridge')
  await tp(page, [-193, 34, -42], { yaw: 0.2, pitch: 0.4, zoom: 8 })
  await page.keyboard.press('KeyH')
  await page.waitForTimeout(500)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  await shot(page, '23-pause-new')
  await page.keyboard.press('Escape')
  console.log('A errors', log.errors.length, JSON.stringify(log.errors.slice(0, 6)), 'warnings', log.warnings.length, 'done', done)
  await ctx.close()
}

// ---- B: story ending (seeded saves for s1..s7) ----
{
  const init = () => {
    try {
      localStorage.setItem('dashswing:save', JSON.stringify({ version: 2, settings: { opened: true }, story: { missions: { p1: true, s1: true, s2: true, s3: true, s4: true, s5: true, s6: true, s7: true }, last: 'story', act: 3 }, roam: { done: {} } }))
    } catch {}
  }
  const { ctx, page, log } = await open({ init })
  const btns = await page.evaluate(() => [...document.querySelectorAll('#dash-title nav button')].filter(b => !b.hidden).map(b => b.innerText.replace(/\n/g, ' | ')))
  console.log('seeded title buttons', JSON.stringify(btns))
  await page.click('[data-title="continue"]')
  await page.waitForTimeout(1000)
  // spawn beat, then s8 intro cutscene
  await untilNoCinema(page)
  await page.waitForTimeout(800)
  let st = await untilNoCinema(page)
  console.log('ending flow mission', JSON.stringify(await page.evaluate(() => ({ def: globalThis.__dash.missions.def?.id, step: globalThis.__dash.missions.step?.label }))))
  await shot(page, '24-story-s8')
  // First step: boss at [219,42,-464], count 3
  await tp(page, [219, 44, -464])
  for (let i = 0; i < 3; i++) { await page.keyboard.press('KeyX'); await page.waitForTimeout(500) }
  st = await page.evaluate(() => ({ step: globalThis.__dash.missions.step?.label, index: globalThis.__dash.missions.progress, cinema: globalThis.__dash.cinema.id }))
  console.log('after bridge hits', JSON.stringify(st))
  // Second step: [444,15,-685], count 1
  await tp(page, [444, 18, -685])
  await page.waitForTimeout(250)
  await shot(page, '25-story-final-hit')
  await tp(page, [444, 18, -685])
  await page.keyboard.press('KeyX')
  await page.waitForTimeout(900)
  console.log('after final hit', JSON.stringify(await page.evaluate(() => ({ cinema: globalThis.__dash.cinema.id, active: globalThis.__dash.cinema.active, sub: document.querySelector('.dash-sub')?.innerText }))))
  // Skip outro, then ending plays
  await skip(page)
  await page.waitForTimeout(900)
  st = await page.evaluate(() => ({ cinema: globalThis.__dash.cinema.id, active: globalThis.__dash.cinema.active, title: document.querySelector('#dash-cinema .card')?.innerText, sub: document.querySelector('.dash-sub')?.innerText }))
  console.log('ending', JSON.stringify(st))
  await shot(page, '26-ending')
  await untilNoCinema(page)
  await page.waitForTimeout(1200)
  console.log('post ending', JSON.stringify(await page.evaluate(() => ({
    save: JSON.parse(localStorage.getItem('dashswing:save') || '{}').story,
    quest: document.querySelector('#dash-hud .quest')?.innerText, mode: globalThis.__dash.mode
  }))))
  await shot(page, '27-post-ending')
  console.log('B errors', log.errors.length, JSON.stringify(log.errors.slice(0, 6)), 'warnings', log.warnings.length)
  await ctx.close()
}

// ---- C: mobile viewport ----
{
  const { ctx, page, log } = await open({ viewport: { width: 390, height: 844 }, mobile: true })
  await page.waitForTimeout(700)
  await shot(page, '28-mobile-title')
  await page.tap('[data-title="roam"]')
  await page.waitForTimeout(1600)
  await shot(page, '29-mobile-roam')
  console.log('mobile state', JSON.stringify(await page.evaluate(() => ({
    mode: globalThis.__dash.mode, quest: document.querySelector('#dash-hud .quest')?.innerText,
    tier: globalThis.__dash._ctx.quality.mode, touchClass: document.querySelector('.ink-controls')?.className
  }))))
  console.log('C errors', log.errors.length, JSON.stringify(log.errors.slice(0, 5)), 'warnings', log.warnings.length)
  await ctx.close()
}
await browser.close()
