// Pass 4 verification: title layout, minimap setting + tap opens map,
// motion blur toggle, rewarded ad unlocks a skin, interstitial ad, Shift
// sprint + wall-run, and mobile (portrait rotate gate, landscape controls).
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
async function skipAll(page, n = 10) { for (let i = 0; i < n; i++) { if (!(await page.evaluate(() => globalThis.__dash.cinema.active))) return; await skip(page) } }
const tp = async (page, pos, view) => { await page.evaluate(([p, v]) => { globalThis.__dash._game.reset({ position: [p[0], p[1] + 0.6, p[2]], heading: 0, view: v }) }, [pos, view || { yaw: 0.4, pitch: 0.3, zoom: 7 }]); await page.waitForTimeout(500) }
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
  await page.waitForTimeout(900)
  console.log('A title overlaps', JSON.stringify(await overlaps(page, ['#dash-title nav .dash-btn', '#dash-title .foot', '#dash-title .brand', '#dash-title .tag'])))
  await shot(page, 'p5-01-title')
  await page.click('[data-title="newgame"]')
  await page.waitForTimeout(2400)
  await skipAll(page); await page.waitForTimeout(600); await skipAll(page); await page.waitForTimeout(600)

  // ---- Settings: minimap on/off + tap minimap opens map ----
  await page.keyboard.press('KeyO'); await page.waitForTimeout(600)
  console.log('A settings rows', JSON.stringify(await page.evaluate(() => ({ minimap: !!document.querySelector('[data-set="minimap"]'), motion: !!document.querySelector('[data-set="motionBlur"]'), tiers: document.querySelectorAll('[data-tier]').length }))))
  await page.click('[data-set="minimap"] [data-on="1"]'); await page.waitForTimeout(500)
  await page.click('[data-settings="close"]'); await page.waitForTimeout(500)
  const mmOn = await page.evaluate(() => { const m = document.querySelector('.ink-route .map'); const r = m.getBoundingClientRect(); return { off: document.body.classList.contains('dash-map-off'), disp: getComputedStyle(m).display, rect: [r.x | 0, r.y | 0, r.width | 0, r.height | 0], save: JSON.parse(localStorage.getItem('dashswing:save') || '{}').settings?.minimap, pe: getComputedStyle(m).pointerEvents } })
  console.log('A minimap on', JSON.stringify(mmOn))
  await shot(page, 'p5-02-minimap-on')
  await page.click('.ink-route .map'); await page.waitForTimeout(700)
  console.log('A minimap click -> map', JSON.stringify(await page.evaluate(() => ({ mapOpen: !document.querySelector('#dash-map').hidden, settingsOpen: !document.querySelector('#dash-settings').hidden }))))
  await shot(page, 'p5-03-map-from-minimap')
  await page.keyboard.press('Escape'); await page.waitForTimeout(400)
  await page.keyboard.press('KeyO'); await page.waitForTimeout(500)
  await page.click('[data-set="minimap"] [data-on="0"]'); await page.waitForTimeout(400)
  await page.click('[data-settings="close"]'); await page.waitForTimeout(400)
  console.log('A minimap off', JSON.stringify(await page.evaluate(() => ({ off: document.body.classList.contains('dash-map-off'), disp: getComputedStyle(document.querySelector('.ink-route .map')).display, save: JSON.parse(localStorage.getItem('dashswing:save') || '{}').settings?.minimap }))))

  // ---- Motion blur on/off + fast camera move screenshot ----
  await page.keyboard.press('KeyO'); await page.waitForTimeout(500)
  await page.click('[data-set="motionBlur"] [data-on="1"]'); await page.waitForTimeout(400)
  console.log('A motion blur on', JSON.stringify(await page.evaluate(() => ({ save: JSON.parse(localStorage.getItem('dashswing:save') || '{}').settings?.motionBlur, pressed: document.querySelector('[data-set="motionBlur"] [data-on="1"]')?.getAttribute('aria-pressed') }))))
  await page.click('[data-settings="close"]'); await page.waitForTimeout(400)
  // Whip the camera between two views quickly; capture mid-move with blur on.
  for (let i = 0; i < 6; i++) { await page.evaluate(i => { const g = globalThis.__dash._game; globalThis.__dash._game.lens.reset({ yaw: 0.4 + i * 0.5, pitch: 0.3, zoom: 7 }) }, i); await page.waitForTimeout(70) }
  await shot(page, 'p5-04-motion-blur-on')
  await page.keyboard.press('KeyO'); await page.waitForTimeout(500)
  await page.click('[data-set="motionBlur"] [data-on="0"]'); await page.waitForTimeout(400)
  await page.click('[data-settings="close"]'); await page.waitForTimeout(400)
  const mbOff = await page.evaluate(() => ({ save: JSON.parse(localStorage.getItem('dashswing:save') || '{}').settings?.motionBlur, pressed: document.querySelector('[data-set="motionBlur"] [data-on="0"]')?.getAttribute('aria-pressed') }))
  console.log('A motion blur off', JSON.stringify(mbOff))

  // ---- Ads: rewarded ad unlocks Ember skin ----
  await page.keyboard.press('Escape'); await page.waitForTimeout(600)
  await page.locator('.ink-controls dialog button', { hasText: 'Character' }).first().click(); await page.waitForTimeout(700)
  const panel = await page.evaluate(() => ({ open: !!document.querySelector('.outfits'), swatches: [...document.querySelectorAll('.outfits .swatch[data-outfit]')].map(b => [b.dataset.outfit, b.getAttribute('aria-disabled'), b.innerText.replace(/\n/g, ' ').slice(0, 40)]) }))
  console.log('A character panel', JSON.stringify(panel))
  await page.click('.outfits .swatch[data-outfit="ember"]'); await page.waitForTimeout(400)
  const lockUI = await page.evaluate(() => ({ say: document.querySelector('.outfit-say')?.innerText, adBtn: !!document.querySelector('.outfit-ad') }))
  console.log('A locked skin ui', JSON.stringify(lockUI))
  await shot(page, 'p5-05-skin-locked')
  await page.click('.outfit-ad'); await page.waitForTimeout(700)
  console.log('A rewarded ad open', JSON.stringify(await page.evaluate(() => ({ adOpen: document.querySelector('#dash-ad')?.open, sub: document.querySelector('#dash-ad-sub')?.textContent, claimDisabled: document.querySelector('[data-ad="claim"]')?.disabled, claimText: document.querySelector('[data-ad="claim"]')?.textContent }))))
  await shot(page, 'p5-06-rewarded-ad')
  await page.waitForTimeout(5000)
  console.log('A rewarded claim ready', JSON.stringify(await page.evaluate(() => ({ claimDisabled: document.querySelector('[data-ad="claim"]')?.disabled, claimText: document.querySelector('[data-ad="claim"]')?.textContent }))))
  await page.click('[data-ad="claim"]'); await page.waitForTimeout(900)
  console.log('A skin unlocked', JSON.stringify(await page.evaluate(() => ({ adOpen: document.querySelector('#dash-ad')?.open, say: document.querySelector('.outfit-say')?.innerText, emberPressed: document.querySelector('.outfits .swatch[data-outfit="ember"]')?.getAttribute('aria-pressed'), emberDisabled: document.querySelector('.outfits .swatch[data-outfit="ember"]')?.getAttribute('aria-disabled'), record: localStorage.getItem('dashswing:swing-character') }))))
  await shot(page, 'p5-07-skin-unlocked')
  await page.click('.outfits .back'); await page.waitForTimeout(400)
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)

  // ---- Interstitial ad (timer check + overlay + skip/complete) ----
  console.log('A ad timing', JSON.stringify(await page.evaluate(() => ({ every: globalThis.__dash.ads.INTERSTITIAL_EVERY, secs: globalThis.__dash.ads.AD_SECONDS, network: !!document.querySelector('#dash-ad') }))))
  await page.evaluate(() => { globalThis.__adResult = 'pending'; globalThis.__dash.ads.interstitial().then(v => { globalThis.__adResult = v }) })
  await page.waitForTimeout(800)
  console.log('A interstitial open', JSON.stringify(await page.evaluate(() => ({ adOpen: document.querySelector('#dash-ad')?.open, claimDisabled: document.querySelector('[data-ad="claim"]')?.disabled, text: document.querySelector('[data-ad="claim"]')?.textContent, result: globalThis.__adResult }))))
  await shot(page, 'p5-08-interstitial-ad')
  await page.waitForTimeout(4800)
  await page.click('[data-ad="claim"]'); await page.waitForTimeout(500)
  console.log('A interstitial done', JSON.stringify(await page.evaluate(() => ({ adOpen: document.querySelector('#dash-ad')?.open, result: globalThis.__adResult }))))

  // ---- Shift sprint on ground + wall-run ----
  const spawn = await page.evaluate(() => globalThis.__dash._game.motor.position.toArray())
  const speedTest = async shift => {
    await tp(page, spawn, { yaw: 0.4, pitch: 0.3, zoom: 7 })
    await page.keyboard.down('KeyW'); if (shift) await page.keyboard.down('ShiftLeft')
    let max = 0
    for (let i = 0; i < 12; i++) { await page.waitForTimeout(90); const v = await page.evaluate(() => globalThis.__dash._game.listen().speed || 0); if (v > max) max = v }
    await page.keyboard.up('KeyW'); if (shift) await page.keyboard.up('ShiftLeft')
    await page.waitForTimeout(200)
    return +max.toFixed(1)
  }
  const walkSpeed = await speedTest(false), runSpeed = await speedTest(true)
  console.log('A ground speed', JSON.stringify({ walk: walkSpeed, shiftRun: runSpeed }))
  // Wall-run: find a street-level tower and run straight at its face with Shift held.
  const wallSpot = await page.evaluate(() => {
    const d = globalThis.__dash, c = d._ctx
    const list = (c.towers || []).filter(t => { const base = t.y - t.h / 2; const w = t.w ?? 2 * t.r, dd = t.d ?? 2 * t.r; return Math.abs(base + 19) < 3.5 && w >= 14 && w <= 34 && dd >= 14 && dd <= 34 && !t.r && Math.abs(t.x) < 1800 && Math.abs(t.z) < 1800 && !t.yaw && !t.slope })
    for (const t of list) {
      const z = t.z + (t.d ?? 2 * t.r) / 2 + 3.2
      if (c.waterAt && (c.waterAt(t.x, z) || c.waterAt(t.x, t.z + (t.d ?? 2 * t.r) / 2 + 1.5))) continue
      return { x: +t.x.toFixed(1), z: +z.toFixed(1), top: +(t.y + t.h / 2).toFixed(1), base: +(t.y - t.h / 2).toFixed(1), face: +(t.z + (t.d ?? 2 * t.r) / 2).toFixed(1) }
    }
    return null
  })
  console.log('A wall spot', JSON.stringify(wallSpot))
  if (wallSpot) {
    await page.evaluate(s => { globalThis.__dash._game.reset({ position: [s.x, s.base + 0.5, s.z], heading: 0, view: { yaw: 0, pitch: 0.2, zoom: 7 } }) }, wallSpot)
    await page.waitForTimeout(500)
    await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW')
    const modes = new Set(); let maxY = -999, minZ = 999
    for (let i = 0; i < 26; i++) {
      await page.waitForTimeout(90)
      const s = await page.evaluate(() => { const g = globalThis.__dash._game, p = g.motor.position; return { mode: g.motor.action?.mode, sub: g.motor.action?.move, y: p.y, z: p.z, z0: p.z } })
      if (s.mode) modes.add(s.mode); if (s.y > maxY) maxY = s.y
      if (s.z < minZ) minZ = s.z
    }
    await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft')
    await shot(page, 'p5-09-wallrun')
    console.log('A wallrun', JSON.stringify({ modes: [...modes], maxY: +maxY.toFixed(1), minZ: +minZ.toFixed(1), spot: wallSpot }))
  }

  console.log('A errors', log.errors.length, JSON.stringify(log.errors.slice(0, 6)), 'warnings', log.warnings.length, JSON.stringify(log.warnings.slice(0, 3)))
  await ctx.close()
}

// ================= B: portrait phone -> rotate gate =================
{
  const { ctx, page, log } = await open({ viewport: { width: 390, height: 844 }, mobile: true })
  await page.waitForTimeout(600)
  console.log('B portrait gate', JSON.stringify(await page.evaluate(() => { const r = document.querySelector('#dash-rotate'); const cs = getComputedStyle(r); const b = r.getBoundingClientRect(); return { display: cs.display, rect: [b.x | 0, b.y | 0, b.width | 0, b.height | 0], text: r.innerText.replace(/\n/g, ' | ') } })))
  await shot(page, 'p5-10-portrait-rotate')
  console.log('B portrait errors', log.errors.length, JSON.stringify(log.errors.slice(0, 3)))
  await ctx.close()
}

// ================= C: landscape phone -> controls =================
{
  const { ctx, page, log, loadS } = await open({ viewport: { width: 844, height: 390 }, mobile: true })
  console.log('C landscape load seconds', loadS)
  await page.waitForTimeout(700)
  await shot(page, 'p5-11-landscape-title')
  console.log('C title', JSON.stringify(await page.evaluate(() => ({ gate: getComputedStyle(document.querySelector('#dash-rotate')).display, overlaps: document.querySelectorAll('#dash-title nav .dash-btn').length, btns: [...document.querySelectorAll('#dash-title nav .dash-btn')].map(b => [b.dataset.title, !!b.getClientRects().length, Math.round(b.getBoundingClientRect().top)]) }))))
  await page.tap('[data-title="newgame"]'); await page.waitForTimeout(2500)
  await skipAll(page); await page.waitForTimeout(600); await skipAll(page); await page.waitForTimeout(700)
  const st0 = await page.evaluate(() => ({ touch: !!document.querySelector('.ink-controls.touch'), p: globalThis.__dash._game.motor.position.toArray().map(n => +n.toFixed(1)), pauseBtn: !!document.querySelector('.ink-controls .pause'), swing: !!document.querySelector('[data-hold]') }))
  console.log('C in game', JSON.stringify(st0))
  await shot(page, 'p5-12-landscape-play')
  // Drag the left joystick with touch pointer events and check the hero moves.
  await page.evaluate(() => {
    const c = document.querySelector('canvas')
    const w = innerWidth, h = innerHeight
    const fire = (type, x, y) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 11, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 }))
    fire('pointerdown', w * 0.16, h * 0.72)
    let i = 0
    window.__joy = setInterval(() => { i++; fire('pointermove', w * 0.16 + 32, h * 0.72 - 30 - i * 2) }, 40)
    setTimeout(() => { clearInterval(window.__joy); fire('pointerup', w * 0.16 + 32, h * 0.4) }, 1400)
  })
  await page.waitForTimeout(1700)
  const st1 = await page.evaluate(() => ({ p: globalThis.__dash._game.motor.position.toArray().map(n => +n.toFixed(1)), speed: +(globalThis.__dash._game.listen().speed || 0).toFixed(1), mode: globalThis.__dash._game.motor.action?.mode }))
  console.log('C after joystick drag', JSON.stringify({ before: st0.p, after: st1.p, speed: st1.speed, mode: st1.mode, moved: +Math.hypot(st1.p[0] - st0.p[0], st1.p[2] - st0.p[2]).toFixed(1) }))
  await shot(page, 'p5-13-landscape-controls')
  console.log('C hud overlaps', JSON.stringify(await overlaps(page, ['#dash-hud .quest', '#dash-hud .prompt', '#dash-hud .toast', '.ink-route .map', '.ink-controls .pause', '.ink-controls .music'])))
  console.log('C landscape errors', log.errors.length, JSON.stringify(log.errors.slice(0, 6)), 'warnings', log.warnings.length)
  await ctx.close()
}
await browser.close()
