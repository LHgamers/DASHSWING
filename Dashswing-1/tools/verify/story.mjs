// Story mode, cutscenes, subtitles, mission flow, sunflower audio and old-save
// migration checks. Usage: node tools/verify/story.mjs [url]
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync } from 'node:fs'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const outDir = 'out/shots'
mkdirSync(outDir, { recursive: true })
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync)
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })

async function open({ init } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 } })
  if (init) await ctx.addInitScript(init)
  const page = await ctx.newPage()
  const log = { errors: [], warnings: [] }
  page.on('console', m => {
    if (m.type() === 'error') log.errors.push(m.text())
    else if (m.type() === 'warning' && !/X3595|X4000|f_solar_pcf|gradient instruction/.test(m.text())) log.warnings.push(m.text())
  })
  page.on('pageerror', e => log.errors.push('PAGEERROR: ' + e.message))
  page.on('response', r => { if (r.status() >= 400) log.errors.push('HTTP ' + r.status() + ' ' + r.url()) })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.getElementById('dash-title') && !document.getElementById('dash-title').hidden, null, { timeout: 240000 })
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 60000 })
  return { ctx, page, log }
}
const shot = async (page, name) => { await page.screenshot({ path: `${outDir}/${name}.png` }); console.log('shot', name) }

// ---- A: Sunflower audio live + persistence ----
{
  const { ctx, page, log } = await open()
  await page.click('[data-title="settings"]')
  await page.waitForTimeout(400)
  await page.click('[data-track="sunflower"]')
  await page.waitForTimeout(1800)
  const a = await page.evaluate(() => {
    const d = globalThis.__dash
    return { track: d.audio.track, playing: d.audio.playing, volume: d.audio.volume, time: d.audio.currentTime, musicOn: d.audio ? undefined : null }
  })
  console.log('sunflower live', JSON.stringify(a))
  await shot(page, '12-sunflower-settings')
  // reload to check persistence
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.getElementById('dash-title') && !document.getElementById('dash-title').hidden, null, { timeout: 240000 })
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 60000 })
  console.log('after reload', JSON.stringify(await page.evaluate(() => ({ track: globalThis.__dash.audio.track, stored: JSON.parse(localStorage.getItem('dashswing:save') || '{}')?.settings?.soundtrack }))))
  console.log('A errors', log.errors.slice(0, 5), 'warnings', log.warnings.length)
  await ctx.close()
}

// ---- B: Story Mode start, cutscenes, subtitles, mission start + completion ----
{
  const { ctx, page, log } = await open()
  await page.click('[data-title="story"]')
  await page.waitForTimeout(1500)
  await shot(page, '13-cutscene-start')
  console.log('cutscene', JSON.stringify(await page.evaluate(() => ({
    active: globalThis.__dash.cinema.active, id: globalThis.__dash.cinema.id,
    titleCard: document.querySelector('#dash-cinema .card')?.innerText,
    sub: document.querySelector('.dash-sub')?.innerText,
    bars: document.querySelector('#dash-cinema')?.className
  }))))
  // Hold Space to skip the opening
  await page.keyboard.down('Space'); await page.waitForTimeout(1100); await page.keyboard.up('Space')
  await page.waitForTimeout(900)
  await shot(page, '14-cutscene-spawn')
  console.log('after skip', JSON.stringify(await page.evaluate(() => ({ active: globalThis.__dash.cinema.active, id: globalThis.__dash.cinema.id, sub: document.querySelector('.dash-sub')?.innerText }))))
  await page.keyboard.down('Space'); await page.waitForTimeout(1100); await page.keyboard.up('Space')
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(700)
    const st = await page.evaluate(() => ({ active: globalThis.__dash.cinema.active, id: globalThis.__dash.cinema.id, mission: globalThis.__dash.missions.def?.id, step: globalThis.__dash.missions.step?.label }))
    console.log('flow', i, JSON.stringify(st))
    if (st.mission) break
    if (st.active) { await page.keyboard.down('Space'); await page.waitForTimeout(1100); await page.keyboard.up('Space') }
  }
  await shot(page, '15-story-mission')
  console.log('mission hud', JSON.stringify(await page.evaluate(() => document.querySelector('#dash-hud .quest')?.innerText)))
  // Teleport to the first objective's target to complete p1.
  const before = await page.evaluate(() => ({ pos: [...globalThis.__dash._game.motor.position.toArray()], def: globalThis.__dash.missions.step }))
  console.log('before teleport', JSON.stringify(before))
  await page.evaluate(() => {
    const d = globalThis.__dash
    d._game.reset({ position: [53, 222, 240], heading: 0 })
  })
  await page.waitForTimeout(1200)
  await shot(page, '16-story-complete-step')
  console.log('after teleport', JSON.stringify(await page.evaluate(() => ({
    cinema: globalThis.__dash.cinema.id, active: globalThis.__dash.cinema.active,
    save: JSON.parse(localStorage.getItem('dashswing:save') || '{}').story,
    quest: document.querySelector('#dash-hud .quest')?.innerText
  }))))
  // Skip outro + next intro, then check s1 is active
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(700)
    const st = await page.evaluate(() => ({ active: globalThis.__dash.cinema.active, id: globalThis.__dash.cinema.id, mission: globalThis.__dash.missions.def?.id }))
    console.log('flow2', i, JSON.stringify(st))
    if (st.mission === 's1' && !st.active) break
    if (st.active) { await page.keyboard.down('Space'); await page.waitForTimeout(1100); await page.keyboard.up('Space') }
  }
  await shot(page, '17-story-mission-s1')
  console.log('s1 hud', JSON.stringify(await page.evaluate(() => document.querySelector('#dash-hud .quest')?.innerText)))
  console.log('B errors', log.errors.slice(0, 8), 'warnings', log.warnings.length)
  await ctx.close()
}

// ---- C: old save migration ----
{
  const { ctx, page, log } = await open({ init: () => { try { localStorage.setItem('swing-quality', 'low'); localStorage.setItem('swing-racer', JSON.stringify([1])) } catch {} } })
  const m = await page.evaluate(() => ({
    mode: globalThis.__dash._ctx.quality.mode,
    newQuality: localStorage.getItem('dashswing:swing-quality'),
    oldQuality: localStorage.getItem('swing-quality'),
    newRacer: localStorage.getItem('dashswing:swing-racer'),
    oldRacer: localStorage.getItem('swing-racer')
  }))
  console.log('migration', JSON.stringify(m))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.getElementById('dash-title') && !document.getElementById('dash-title').hidden, null, { timeout: 240000 })
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 60000 })
  const after = await page.evaluate(() => ({ mode: globalThis.__dash._ctx.quality.mode, newQuality: localStorage.getItem('dashswing:swing-quality') }))
  console.log('migration after reload', JSON.stringify(after))
  console.log('C errors', log.errors.slice(0, 5))
  await ctx.close()
}
await browser.close()
