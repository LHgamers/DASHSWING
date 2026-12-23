// Pass 5 quick check (port 3000): loading screen, Roam start + auto-start
// mission, NPC talk, scrollable settings + saved settings, motion blur,
// minimap tap, mobile landscape controls + portrait gate.
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync } from 'node:fs'
const url = process.argv[2] || 'http://127.0.0.1:3000/'
mkdirSync('out/shots', { recursive: true })
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync)
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
async function open({ viewport = { width: 1440, height: 810 }, mobile = false, init = null } = {}) {
  const ctx = await browser.newContext({ viewport, ...(mobile ? { hasTouch: true, isMobile: true } : {}) })
  if (init) await ctx.addInitScript(init)
  const page = await ctx.newPage()
  const log = { errors: [], warnings: [] }
  page.on('console', m => { if (m.type() === 'error') log.errors.push(m.text()); else if (m.type() === 'warning' && !/X3595|X4000|f_solar_pcf|gradient instruction/.test(m.text())) log.warnings.push(m.text()) })
  page.on('pageerror', e => log.errors.push('PAGEERROR: ' + e.message))
  page.on('response', r => { if (r.status() >= 400) log.errors.push('HTTP ' + r.status() + ' ' + r.url()) })
  const t0 = Date.now()
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.getElementById('dawn')?.classList.contains('ready'), null, { timeout: 300000 })
  const loadS = ((Date.now() - t0) / 1000).toFixed(1)
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 60000 })
  return { ctx, page, log, loadS }
}
const shot = async (page, name) => { await page.screenshot({ path: `out/shots/${name}.png` }); console.log('shot', name) }
const skip = async page => { await page.keyboard.down('Space'); await page.waitForTimeout(1000); await page.keyboard.up('Space'); await page.waitForTimeout(400) }
async function skipAll(page, n = 10) { for (let i = 0; i < n; i++) { if (!(await page.evaluate(() => globalThis.__dash.cinema.active))) return; await skip(page) } }

// ---------- A: desktop ----------
{
  const { ctx, page, log, loadS } = await open()
  console.log('A load seconds', loadS)
  console.log('A loader', JSON.stringify(await page.evaluate(() => ({ progressTag: document.getElementById('dawn-progress')?.tagName, svgInside: !!document.querySelector('#dawn-progress svg, #dawn-progress path'), barFill: !!document.querySelector('#dawn-progress .bar-fill'), tipSize: getComputedStyle(document.getElementById('dawn-tip')).fontSize }))))
  await page.waitForTimeout(500)
  await page.click('[data-title="newgame"]'); await page.waitForTimeout(2400)
  await skipAll(page); await page.waitForTimeout(600); await skipAll(page); await page.waitForTimeout(600)
  console.log('A roam', JSON.stringify(await page.evaluate(() => ({ mode: globalThis.__dash.mode, def: globalThis.__dash.missions.def?.id || null }))))

  // Roam activity: go to the nearest activity's first point; it should start and advance.
  const target = await page.evaluate(() => {
    const d = globalThis.__dash, p = d._game.motor.position
    const done = JSON.parse(localStorage.getItem('dashswing:save') || '{}').roam?.done || {}
    let best = null, bd = 1e9
    for (const r of d._data.roam) {
      if (done[r.id]) continue
      const s = r.steps[0]
      const at = s.type === 'chase' ? s.at[0] : s.at
      const dd = Math.hypot(p.x - at[0], p.z - at[2])
      if (dd < bd) { bd = dd; best = { id: r.id, title: r.title, type: r.type, stepType: s.type, at, r: s.r || 20 } }
    }
    return best
  })
  console.log('A nearest roam', JSON.stringify(target))
  await page.evaluate(t => { globalThis.__dash._game.reset({ position: [t.at[0], t.at[1] + 0.8, t.at[2]], heading: 0, view: { yaw: 0.4, pitch: 0.3, zoom: 7 } }) }, target)
  await page.waitForTimeout(900)
  let roam = await page.evaluate(() => ({ active: globalThis.__dash.missions.active, def: globalThis.__dash.missions.def?.id || null, kind: globalThis.__dash.missions.kind, step: globalThis.__dash.missions.step?.label || null, cinema: globalThis.__dash.cinema.id, cinemaOn: globalThis.__dash.cinema.active }))
  if (roam.cinemaOn) { await skipAll(page); await page.waitForTimeout(900); roam = await page.evaluate(() => ({ active: globalThis.__dash.missions.active, def: globalThis.__dash.missions.def?.id || null, kind: globalThis.__dash.missions.kind, step: globalThis.__dash.missions.step?.label || null, index: globalThis.__dash.missions.index, saved: JSON.parse(localStorage.getItem('dashswing:save') || '{}').roam })) }
  console.log('A roam auto-start', JSON.stringify(roam))
  await shot(page, 'p6-01-roam-mission')

  // NPC: teleport to the NPC, press X, expect subtitle.
  const npc = await page.evaluate(() => globalThis.__dash._data.npcs[0])
  await page.evaluate(n => { globalThis.__dash._game.reset({ position: [n.at[0] + 0.5, n.at[1] + 0.6, n.at[2] + 0.5], heading: 0, view: { yaw: 0.3, pitch: 0.25, zoom: 6 } }) }, npc)
  await page.waitForTimeout(700)
  const beforeTalk = await page.evaluate(() => ({ prompt: document.querySelector('#dash-hud .prompt')?.classList.contains('show'), text: document.querySelector('#dash-hud .prompt')?.innerText.replace(/\n/g, ' ') }))
  await page.keyboard.press('KeyX'); await page.waitForTimeout(600)
  console.log('A npc', JSON.stringify({ beforeTalk, talking: await page.evaluate(() => globalThis.__dash.cinema.talking), sub: await page.evaluate(() => document.querySelector('.dash-sub')?.innerText.replace(/\n/g, ' | ')) }))

  // Settings: scrollable, minimap + motion blur, saved, then reload to confirm persistence.
  await page.keyboard.press('KeyO'); await page.waitForTimeout(600)
  const scroll = await page.evaluate(() => { const s = document.querySelector('#dash-settings .sheet'); const before = s.scrollTop; s.scrollTop = 9999; return { sh: s.scrollHeight, ch: s.clientHeight, overflowY: getComputedStyle(s).overflowY, before, after: s.scrollTop } })
  console.log('A settings scroll', JSON.stringify(scroll))
  await page.click('[data-set="minimap"] [data-on="1"]'); await page.waitForTimeout(300)
  await page.click('[data-set="motionBlur"] [data-on="1"]'); await page.waitForTimeout(300)
  await page.click('[data-settings="close"]'); await page.waitForTimeout(500)
  console.log('A after settings', JSON.stringify(await page.evaluate(() => ({ saved: JSON.parse(localStorage.getItem('dashswing:save') || '{}').settings, mmOff: document.body.classList.contains('dash-map-off') }))))
  // Whip the camera while motion blur is on, capture two frames for trail check.
  await page.keyboard.down('KeyA'); await page.waitForTimeout(250); await page.keyboard.up('KeyA')
  await shot(page, 'p6-02-motion-blur-on')
  // Minimap tap -> full map.
  await page.click('.ink-route .map'); await page.waitForTimeout(600)
  console.log('A minimap tap', JSON.stringify(await page.evaluate(() => ({ mapOpen: !document.querySelector('#dash-map').hidden }))))
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  console.log('A errors', log.errors.length, JSON.stringify(log.errors.slice(0, 5)), 'warnings', log.warnings.length)

  // Reload: custom settings should still be saved.
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.getElementById('dawn')?.classList.contains('ready'), null, { timeout: 300000 })
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 60000 })
  await page.waitForTimeout(600)
  const cont = await page.evaluate(() => ({ contDisabled: document.querySelector('[data-title="continue"]')?.disabled, mmOff: document.body.classList.contains('dash-map-off') }))
  await page.click('[data-title="continue"]'); await page.waitForTimeout(900)
  await page.keyboard.press('KeyO'); await page.waitForTimeout(600)
  const persisted = await page.evaluate(() => ({ mm: document.querySelector('[data-set="minimap"] [data-on="1"]')?.getAttribute('aria-pressed'), mb: document.querySelector('[data-set="motionBlur"] [data-on="1"]')?.getAttribute('aria-pressed'), saved: JSON.parse(localStorage.getItem('dashswing:save') || '{}').settings }))
  console.log('A reload persisted', JSON.stringify({ cont, persisted }))
  console.log('A reload errors', log.errors.length, JSON.stringify(log.errors.slice(0, 5)))
  await ctx.close()
}

// ---------- B: portrait gate ----------
{
  const { ctx, page, log } = await open({ viewport: { width: 390, height: 844 }, mobile: true })
  console.log('B portrait gate', JSON.stringify(await page.evaluate(() => ({ display: getComputedStyle(document.querySelector('#dash-rotate')).display, text: document.querySelector('#dash-rotate').innerText.replace(/\n/g, ' | ') }))))
  console.log('B errors', log.errors.length)
  await ctx.close()
}

// ---------- C: landscape phone controls ----------
{
  const { ctx, page, log, loadS } = await open({ viewport: { width: 844, height: 390 }, mobile: true })
  console.log('C load', loadS)
  await page.tap('[data-title="newgame"]'); await page.waitForTimeout(2600)
  await skipAll(page); await page.waitForTimeout(600); await skipAll(page); await page.waitForTimeout(700)
  const p0 = await page.evaluate(() => globalThis.__dash._game.motor.position.toArray())
  await page.evaluate(() => {
    const c = document.querySelector('canvas'), w = innerWidth, h = innerHeight
    const fire = (type, x, y) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 11, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 }))
    fire('pointerdown', w * 0.16, h * 0.72)
    let i = 0
    const t = setInterval(() => { i++; fire('pointermove', w * 0.16 + 32, h * 0.72 - 30 - i * 2) }, 40)
    setTimeout(() => { clearInterval(t); fire('pointerup', w * 0.16 + 32, h * 0.4) }, 1400)
  })
  await page.waitForTimeout(1800)
  const p1 = await page.evaluate(() => ({ p: globalThis.__dash._game.motor.position.toArray(), touch: !!document.querySelector('.ink-controls.touch'), buttons: document.querySelectorAll('.ink-controls [data-hold], .ink-controls .swing, .ink-controls .jump').length }))
  console.log('C controls', JSON.stringify({ touch: p1.touch, moved: +Math.hypot(p1.p[0] - p0[0], p1.p[2] - p0[2]).toFixed(1), jumped: +(p1.p[1] - p0[1]).toFixed(1) }))
  await shot(page, 'p6-03-mobile-landscape')
  console.log('C errors', log.errors.length, JSON.stringify(log.errors.slice(0, 4)))
  await ctx.close()
}
await browser.close()
