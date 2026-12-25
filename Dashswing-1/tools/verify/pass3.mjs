// Pass 3 verification: title (Continue / New Game / locked Story Mode, no
// hero line), New Game entry animation + opening + Roam, story scripts via
// API (p1 -> s1 -> s2), waypoint, NPC prompt/talk/collision, pause menu,
// settings (motion blur), original water at MAX/HIGH/LOW, perf numbers,
// text overlap checks, mobile.
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync } from 'node:fs'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
mkdirSync('out/shots', { recursive: true })
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync)
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })

async function open({ viewport = { width: 1440, height: 810 }, mobile = false } = {}) {
  const ctx = await browser.newContext({ viewport, ...(mobile ? { hasTouch: true, isMobile: true } : {}) })
  const page = await ctx.newPage()
  const log = { errors: [], warnings: [] }
  page.on('console', m => {
    if (m.type() === 'error') log.errors.push(m.text())
    else if (m.type() === 'warning' && !/X3595|X4000|f_solar_pcf|gradient instruction/.test(m.text())) log.warnings.push(m.text())
  })
  page.on('pageerror', e => log.errors.push('PAGEERROR: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 3).join('\n')))
  page.on('response', r => { if (r.status() >= 400) log.errors.push('HTTP ' + r.status() + ' ' + r.url()) })
  const t0 = Date.now()
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.getElementById('dash-title') && !document.getElementById('dash-title').hidden, null, { timeout: 300000 })
  const loadS = ((Date.now() - t0) / 1000).toFixed(1)
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 60000 })
  return { ctx, page, log, loadS }
}
const shot = async (page, name) => { await page.screenshot({ path: `out/shots/${name}.png` }); console.log('shot', name) }
const skip = async page => { await page.keyboard.down('Space'); await page.waitForTimeout(1000); await page.keyboard.up('Space'); await page.waitForTimeout(450) }
async function skipAll(page, n = 10) {
  for (let i = 0; i < n; i++) {
    if (!(await page.evaluate(() => globalThis.__dash.cinema.active))) return
    await skip(page)
  }
}
async function tp(page, pos, view) {
  await page.evaluate(([p, v]) => { globalThis.__dash._game.reset({ position: [p[0], p[1] + 0.6, p[2]], heading: 0, view: v }) }, [pos, view || { yaw: 0.4, pitch: 0.3, zoom: 7 }])
  await page.waitForTimeout(500)
}
const overlaps = (page, sels) => page.evaluate(sels => {
  const out = [], rects = []
  for (const s of sels) for (const n of document.querySelectorAll(s)) {
    if (n.hidden || !n.getClientRects().length) continue
    const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue
    const r = n.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue
    if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue
    rects.push({ s, r })
  }
  const contains = (x, y) => x.left <= y.left + 1 && x.top <= y.top + 1 && x.right >= y.right - 1 && x.bottom >= y.bottom - 1
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i].r, b = rects[j].r
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
    if (w > 6 && h > 6 && !contains(a, b) && !contains(b, a)) out.push([rects[i].s, rects[j].s, Math.round(w), Math.round(h)])
  }
  return out
}, sels)

// ================= A: desktop =================
{
  const { ctx, page, log, loadS } = await open()
  console.log('A load seconds', loadS)
  await page.waitForTimeout(700)
  const title = await page.evaluate(() => ({
    buttons: [...document.querySelectorAll('#dash-title nav .dash-btn')].map(b => [b.dataset.title, b.querySelector('span')?.textContent, b.querySelector('small')?.textContent, b.disabled]),
    heroLine: !!document.querySelector('#dash-title .hero-line'), heroText: document.body.innerText.includes("doesn't sleep"),
    minimapOff: document.body.classList.contains('dash-map-off')
  }))
  console.log('A title', JSON.stringify(title))
  console.log('A title overlaps', JSON.stringify(await overlaps(page, ['#dash-title nav .dash-btn'])))
  await shot(page, 'p4-01-title')
  const ng = page.locator('[data-title="newgame"]')
  const b0 = await ng.boundingBox(); await ng.hover(); await page.waitForTimeout(280); const b1 = await ng.boundingBox()
  console.log('A hover', JSON.stringify({ dy: +(b1.y - b0.y).toFixed(1), dx: +(b1.x - b0.x).toFixed(1) }))

  // ---- New Game: entry animation + full opening -> Roam ----
  await ng.click()
  await page.waitForTimeout(480)
  console.log('A entry start', JSON.stringify(await page.evaluate(() => ({ veil: !!document.querySelector('#dash-enter'), cls: document.body.classList.contains('dash-entering'), titleLeaving: document.querySelector('#dash-title').classList.contains('leaving'), strips: document.querySelectorAll('#dash-enter .enter-web path').length, card: document.querySelector('#dash-enter .enter-card b')?.innerText }))))
  await shot(page, 'p4-02-entry-web')
  await page.waitForTimeout(620)
  await shot(page, 'p4-03-entry-split')
  await page.waitForFunction(() => !document.querySelector('#dash-enter'), null, { timeout: 4000 })
  console.log('A entry end', JSON.stringify(await page.evaluate(() => ({ veil: !!document.querySelector('#dash-enter'), cls: document.body.classList.contains('dash-entering'), titleHidden: document.querySelector('#dash-title').hidden, cinema: globalThis.__dash.cinema.id, active: globalThis.__dash.cinema.active, saved: JSON.parse(localStorage.getItem('dashswing:save') || '{}').story }))))
  await skipAll(page); await page.waitForTimeout(700); await skipAll(page); await page.waitForTimeout(700)
  console.log('A after new game', JSON.stringify(await page.evaluate(() => ({ mode: globalThis.__dash.mode, def: globalThis.__dash.missions.def?.id || null, cinema: globalThis.__dash.cinema.active, questHidden: document.querySelector('#dash-hud .quest')?.hidden, toast: document.querySelector('#dash-hud .toast')?.innerText, pos: globalThis.__dash._game.motor.position.toArray().map(n => +n.toFixed(1)), saved: JSON.parse(localStorage.getItem('dashswing:save') || '{}').story }))))
  await shot(page, 'p4-04-roam-start')
  console.log('A hud overlaps', JSON.stringify(await overlaps(page, ['#dash-hud .quest', '#dash-hud .prompt', '#dash-hud .way', '#dash-hud .toast', '.ink-route .map'])))

  // ---- Story scripts via API (still present, locked in UI) ----
  await page.evaluate(() => globalThis.__dash.startStoryMission(globalThis.__dash._data.story[0], true))
  await page.waitForTimeout(700); await skipAll(page); await page.waitForTimeout(600)
  const p1 = await page.evaluate(() => ({ mission: globalThis.__dash.missions.def?.id, step: globalThis.__dash.missions.step?.label, point: globalThis.__dash.missions.point?.at, r: globalThis.__dash.missions.point?.r, quest: document.querySelector('#dash-hud .quest')?.innerText.replace(/\n/g, ' | '), track: document.querySelector('#dash-hud .quest .track i')?.style.width, pos: globalThis.__dash._game.motor.position.toArray().map(n => +n.toFixed(1)) }))
  console.log('A p1', JSON.stringify(p1))
  await shot(page, 'p4-05-p1-quest')
  const dir = await page.evaluate(() => { const d = globalThis.__dash, g = d._game, pt = d.missions.point.at, p = g.motor.position; return { pos: [p.x, p.y, p.z], pt } })
  const faceYaw = Math.atan2(-(dir.pt[0] - dir.pos[0]), -(dir.pt[2] - dir.pos[2]))
  let wayOn = null, pitchUsed = 0
  for (const pitch of [0.25, 0.5, 0.8, 1.0, 1.2, 1.35]) {
    await page.evaluate(([y, pt]) => { globalThis.__dash._game.lens.reset({ yaw: y, pitch: pt, zoom: 7 }) }, [faceYaw, pitch]); await page.waitForTimeout(320)
    const w = await page.evaluate(() => ({ show: document.querySelector('#dash-hud .way')?.classList.contains('show'), hidden: document.querySelector('#dash-hud .way')?.hidden }))
    if (w.show) { wayOn = w; pitchUsed = pitch; break }
  }
  if (!wayOn) wayOn = { show: false }
  await page.evaluate(([y, pt]) => { globalThis.__dash._game.lens.reset({ yaw: y + Math.PI, pitch: pt, zoom: 7 }) }, [faceYaw, pitchUsed]); await page.waitForTimeout(350)
  const wayOff = await page.evaluate(() => ({ show: document.querySelector('#dash-hud .way')?.classList.contains('show'), hidden: document.querySelector('#dash-hud .way')?.hidden }))
  console.log('A waypoint target', JSON.stringify(wayOn), 'pitch', pitchUsed, 'away', JSON.stringify(wayOff))
  await tp(page, p1.point); await page.waitForTimeout(700)
  console.log('A after reaching p1', JSON.stringify(await page.evaluate(() => ({ cinema: globalThis.__dash.cinema.id, active: globalThis.__dash.cinema.active, def: globalThis.__dash.missions.def?.id, p: globalThis.__dash._game.motor.position.toArray().map(n => +n.toFixed(1)) }))))
  await skipAll(page); await page.waitForTimeout(1400); await skipAll(page); await page.waitForTimeout(700)
  const s1 = await page.evaluate(() => ({ def: globalThis.__dash.missions.def?.id, step: globalThis.__dash.missions.step?.label, point: globalThis.__dash.missions.point?.at, saved: JSON.parse(localStorage.getItem('dashswing:save') || '{}').story }))
  console.log('A s1 started', JSON.stringify(s1))
  if (s1.def === 's1') {
    for (let i = 0; i < 3; i++) {
      const pt = await page.evaluate(() => globalThis.__dash.missions.point?.at); if (!pt) break
      await tp(page, pt); await page.waitForTimeout(700)
      if (await page.evaluate(() => globalThis.__dash.cinema.active)) { await skipAll(page); await page.waitForTimeout(600) }
    }
    await skipAll(page); await page.waitForTimeout(1300); await skipAll(page); await page.waitForTimeout(700)
    console.log('A after s1', JSON.stringify(await page.evaluate(() => ({ def: globalThis.__dash.missions.def?.id, step: globalThis.__dash.missions.step?.label, saved: JSON.parse(localStorage.getItem('dashswing:save') || '{}').story }))))
  }

  // ---- NPC ----
  const npc = await page.evaluate(() => globalThis.__dash._data.npcs[0])
  console.log('A npc0', JSON.stringify({ name: npc.name, at: npc.at }))
  await tp(page, npc.at, { yaw: 0.3, pitch: 0.25, zoom: 6 }); await page.waitForTimeout(700)
  console.log('A npc prompt', JSON.stringify(await page.evaluate(() => { const p = document.querySelector('#dash-hud .prompt'); const cs = getComputedStyle(p); return { cls: p.className, opacity: cs.opacity, text: p.innerText.replace(/\n/g, ' '), pos: globalThis.__dash._game.motor.position.toArray().map(n => +n.toFixed(1)) } })))
  await shot(page, 'p4-06-npc-prompt')
  await tp(page, npc.at, { yaw: 0.3, pitch: 0.25, zoom: 6 }); await page.keyboard.press('KeyX'); await page.waitForTimeout(600)
  console.log('A npc talk', JSON.stringify(await page.evaluate(() => ({ cinemaActive: globalThis.__dash.cinema.active, talking: globalThis.__dash.cinema.talking, sub: document.querySelector('.dash-sub')?.innerText.replace(/\n/g, ' | '), subShow: document.querySelector('.dash-sub')?.classList.contains('show'), mode: globalThis.__dash._game.motor.action?.mode, pos: globalThis.__dash._game.motor.position.toArray().map(n => +n.toFixed(1)) }))))
  await shot(page, 'p4-07-npc-talk')

  // ---- Pause + settings + motion blur ----
  await page.keyboard.press('Escape'); await page.waitForTimeout(600)
  console.log('A pause', JSON.stringify(await page.evaluate(() => ({ dialogs: document.querySelectorAll('.ink-controls dialog[open]').length, hasMake: /Make a course/i.test(document.body.innerText), mapBtn: !!document.querySelector('[data-dash-do="map"]'), setBtn: !!document.querySelector('[data-dash-do="settings"]') }))))
  console.log('A pause overlaps', JSON.stringify(await overlaps(page, ['.ink-controls dialog[open] button', '.ink-controls dialog[open] h2'])))
  await shot(page, 'p4-08-pause')
  await page.click('[data-dash-do="settings"]'); await page.waitForTimeout(600)
  console.log('A settings from pause', JSON.stringify(await page.evaluate(() => ({ open: !document.querySelector('#dash-settings').hidden, pauseOpen: !!document.querySelector('.ink-controls dialog[open]'), tierBtns: document.querySelectorAll('#dash-settings [data-tier]').length, motionRow: !!document.querySelector('[data-set="motionBlur"]'), exportBtn: !!document.querySelector('[data-settings="export"]') }))))
  await shot(page, 'p4-09-settings')
  console.log('A settings overlaps', JSON.stringify(await overlaps(page, ['#dash-settings .dash-actions .dash-btn', '#dash-settings h2', '#dash-settings .sub'])))
  await page.click('[data-tier="max"]'); await page.waitForTimeout(500)
  await page.click('[data-set="motionBlur"] [data-on="1"]'); await page.waitForTimeout(400)
  console.log('A motion blur on', JSON.stringify(await page.evaluate(() => ({ save: JSON.parse(localStorage.getItem('dashswing:save') || '{}').settings?.motionBlur, pressed: document.querySelector('[data-set="motionBlur"] [data-on="1"]')?.getAttribute('aria-pressed'), tier: globalThis.__dash._ctx.quality.mode }))))
  await page.click('[data-settings="close"]'); await page.waitForTimeout(400)

  // ---- Water: real shoreline view, original shader from the backup ----
  const spot = await page.evaluate(() => {
    const c = globalThis.__dash._ctx
    let best = null
    for (let a = 0; a < 16; a++) {
      const ang = a / 16 * Math.PI * 2, dx = Math.sin(ang), dz = Math.cos(ang)
      for (let r = 300; r < 4000; r += 8) {
        const x = dx * r, z = dz * r
        if (c.waterAt(x, z) && !c.waterAt(x - dx * 25, z - dz * 25)) {
          const cand = { x: +(x - dx * 25).toFixed(1), z: +(z - dz * 25).toFixed(1), yaw: +Math.atan2(-dx, -dz).toFixed(3), r }
          if (!best || r < best.r) best = cand
          break
        }
      }
    }
    return best
  })
  console.log('A shore spot', JSON.stringify(spot))
  const goWater = async (yawAdd = 0, pitch = 0.16, zoom = 8.6) => {
    await page.evaluate(([s, ya, p, z]) => { globalThis.__dash._game.reset({ position: [s.x, -18, s.z], heading: 0, view: { yaw: s.yaw + ya, pitch: p, zoom: z } }) }, [spot, yawAdd, pitch, zoom])
    await page.waitForTimeout(2200)
  }
  await goWater(); await shot(page, 'p4-10-water-max-a'); await page.waitForTimeout(1500); await shot(page, 'p4-11-water-max-b')
  await page.keyboard.press('KeyO'); await page.waitForTimeout(500)
  console.log('A water max pos', JSON.stringify(await page.evaluate(() => ({ p: globalThis.__dash._game.motor.position.toArray().map(n => +n.toFixed(1)), water: globalThis.__dash._ctx.waterAt(globalThis.__dash._game.motor.position.x, globalThis.__dash._game.motor.position.z) }))))
  // FPS with motion blur ON (swing-like camera movement via reset loop is not a fair FPS test; just check errors + still frame).
  await page.keyboard.press('KeyO'); await page.waitForTimeout(500)
  await page.click('[data-settings="close"]'); await page.waitForTimeout(300)

  for (const [tier, name] of [['high', 'high'], ['medium', 'medium'], ['low', 'low']]) {
    await page.keyboard.press('KeyO'); await page.waitForTimeout(500)
    await page.click(`[data-tier="${tier}"]`); await page.waitForTimeout(400)
    await page.click('[data-settings="close"]'); await page.waitForTimeout(300)
    await goWater(); await shot(page, `p4-12-water-${name}`)
  }

  // ---- Perf: HIGH FPS + renderer.info + debug overlay (motion blur off) ----
  await page.keyboard.press('KeyO'); await page.waitForTimeout(500)
  await page.click('[data-tier="high"]'); await page.waitForTimeout(400)
  await page.click('[data-set="motionBlur"] [data-on="0"]'); await page.waitForTimeout(300)
  await page.click('[data-set="debug"] [data-on="1"]'); await page.waitForTimeout(300)
  await page.click('[data-settings="close"]'); await page.waitForTimeout(300)
  await page.evaluate(() => { globalThis.__dash._game.reset({ position: [0, 461, 300], heading: 0, view: { yaw: 0.4, pitch: 0.45, zoom: 8 } }) })
  await page.waitForTimeout(2500)
  const perf = await page.evaluate(() => new Promise(res => {
    const r = globalThis.__dash._ctx.renderer
    let n = 0, worst = 0, last = performance.now(); const t0 = last
    const tick = () => {
      const now = performance.now(), dt = now - last; last = now
      if (n > 0 && dt > worst) worst = dt
      n++
      if (now - t0 < 4000) requestAnimationFrame(tick)
      else res({ fps: +(n / ((now - t0) / 1000)).toFixed(1), worstMs: +worst.toFixed(1), calls: r.info.render.calls, tris: r.info.render.triangles, geos: r.info.memory.geometries, tex: r.info.memory.textures, programs: r.info.programs?.length, debug: document.querySelector('#dash-debug')?.textContent })
    }
    requestAnimationFrame(tick)
  }))
  console.log('A perf', JSON.stringify(perf))
  await shot(page, 'p4-13-debug-overlay')
  console.log('A errors', log.errors.length, JSON.stringify(log.errors.slice(0, 6)), 'warnings', log.warnings.length, JSON.stringify(log.warnings.slice(0, 3)))
  await ctx.close()
}

// ================= B: mobile =================
{
  const { ctx, page, log, loadS } = await open({ viewport: { width: 390, height: 844 }, mobile: true })
  console.log('B mobile load seconds', loadS)
  await page.waitForTimeout(700)
  console.log('B title overlaps', JSON.stringify(await overlaps(page, ['#dash-title nav .dash-btn'])))
  await shot(page, 'p4-14-mobile-title')
  await page.tap('[data-title="newgame"]')
  await page.waitForTimeout(480)
  await shot(page, 'p4-15-mobile-entry')
  await page.waitForTimeout(2200)
  console.log('B entry', JSON.stringify(await page.evaluate(() => ({ veil: !!document.querySelector('#dash-enter'), titleHidden: document.querySelector('#dash-title').hidden, cinema: globalThis.__dash.cinema.id, active: globalThis.__dash.cinema.active }))))
  await skipAll(page); await page.waitForTimeout(700); await skipAll(page); await page.waitForTimeout(600)
  console.log('B state', JSON.stringify(await page.evaluate(() => ({ mode: globalThis.__dash.mode, tier: globalThis.__dash._ctx.quality?.mode, level: globalThis.__dash._ctx.quality?.level, scale: globalThis.__dash._ctx.quality?.scale, def: globalThis.__dash.missions.def?.id || null, touch: document.querySelector('.ink-controls')?.className, mapOff: document.body.classList.contains('dash-map-off') }))))
  console.log('B hud overlaps', JSON.stringify(await overlaps(page, ['#dash-hud .quest', '#dash-hud .prompt', '#dash-hud .way', '.ink-route .map'])))
  await shot(page, 'p4-16-mobile-play')
  const mperf = await page.evaluate(() => new Promise(res => {
    let n = 0, worst = 0, last = performance.now(); const t0 = last
    const tick = () => { const now = performance.now(), dt = now - last; last = now; if (n > 0 && dt > worst) worst = dt; n++; if (now - t0 < 3000) requestAnimationFrame(tick); else res({ fps: +(n / ((now - t0) / 1000)).toFixed(1), worstMs: +worst.toFixed(1) }) }
    requestAnimationFrame(tick)
  }))
  console.log('B mobile perf', JSON.stringify(mperf))
  console.log('B errors', log.errors.length, JSON.stringify(log.errors.slice(0, 6)), 'warnings', log.warnings.length, JSON.stringify(log.warnings.slice(0, 3)))
  await ctx.close()
}
await browser.close()
