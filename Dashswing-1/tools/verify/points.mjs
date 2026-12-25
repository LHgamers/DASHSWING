// Measures real collision surfaces at every story/roam/NPC point.
import { chromium } from 'playwright-core'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync)
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
const logs = []
page.on('console', m => { if (m.type() === 'error') logs.push('ERR ' + m.text()) })
page.on('pageerror', e => logs.push('PAGEERR ' + e.message))
await page.goto(url, { waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => document.getElementById('dash-title') && !document.getElementById('dash-title').hidden, null, { timeout: 300000 })
await page.waitForSelector('#dash-title:not([hidden])', { timeout: 60000 })

const data = await import(pathToFileURL(process.cwd() + '/src/dash/data.js').href)
const pts = []
for (const m of data.STORY) for (const s of m.steps) {
  if (s.type === 'chase') s.at.forEach((p, i) => pts.push({ id: m.id + '.chase' + i, at: p, r: s.r }))
  else pts.push({ id: m.id + '.' + s.type, at: s.at, r: s.r, label: s.label })
}
for (const m of data.ROAM) for (const s of m.steps) {
  if (s.type === 'chase') s.at.forEach((p, i) => pts.push({ id: m.id + '.chase' + i, at: p, r: s.r }))
  else pts.push({ id: m.id + '.' + s.type, at: s.at, r: s.r, label: s.label })
}
for (const n of data.NPCS) pts.push({ id: 'npc.' + n.id, at: n.at, r: 2 })

const info = await page.evaluate(() => {
  const ctx = globalThis.__dash._ctx
  return { shapes: ctx.shapes?.length, towers: ctx.towers?.length, scene: ctx.scene.children.length, map: globalThis.__dash?._game ? 'ok' : 'no' }
})
console.log('ctx', JSON.stringify(info))

const results = await page.evaluate((pts) => {
  const ctx0 = globalThis.__dash._ctx
  const shapes = ctx0.shapes?.length ? ctx0.shapes : (ctx0.towers || [])
  const sample = shapes[0] ? Object.keys(shapes[0]) : []
  const sample2 = shapes.find(s => s.h > 50) || null
  function surfaceAt(x, z, nearY) {
    let best = null, anyNear = null
    for (const s of shapes) {
      if (s.player === false || s.dynamic) continue
      const w = s.w ?? 2 * (s.r || 0), d = s.d ?? 2 * (s.r || 0)
      if (w < 1 || d < 1) continue
      const c = Math.cos(s.yaw || 0), q = Math.sin(s.yaw || 0)
      const dx = x - s.x, dz = z - s.z
      const u = dx * c - dz * q, v = dx * q + dz * c
      const inside = s.r ? Math.hypot(dx, dz) <= s.r : Math.abs(u) <= w / 2 && Math.abs(v) <= d / 2
      if (!inside) continue
      const top = s.y + s.h / 2 + (s.slope || 0) * v
      const gap = Math.abs(top - nearY)
      if (gap < 10 && (!anyNear || gap < anyNear.gap)) anyNear = { top: +top.toFixed(1), tag: s.tag, gap: +gap.toFixed(1) }
      if (!best || top > best) best = top
    }
    return { top: best == null ? null : +best.toFixed(1), near: anyNear }
  }
  function nearestOpen(x, z, nearY, maxR = 34) {
    for (let r = 4; r <= maxR; r += 4) {
      for (let a = 0; a < 12; a++) {
        const ang = a / 12 * Math.PI * 2
        const sx = x + Math.cos(ang) * r, sz = z + Math.sin(ang) * r
        const s = surfaceAt(sx, sz, nearY)
        if (s.near) return { at: [+sx.toFixed(1), s.near.top, +sz.toFixed(1)], tag: s.near.tag, r }
      }
    }
    return null
  }
  const out = []
  for (const p of pts) {
    const [x, y, z] = p.at
    const s = surfaceAt(x, z, y)
    const row = { id: p.id, at: p.at, top: s.top, near: s.near }
    if (!s.near) row.open = nearestOpen(x, z, y)
    out.push(row)
  }
  return { out, sample, sample2 }
}, pts)
console.log("sample", JSON.stringify(results.sample), JSON.stringify(results.sample2).slice(0,300))
for (const r of results.out) {
  const status = r.near ? 'OK ' + r.near.tag + ' top=' + r.near.top + ' gap=' + r.near.gap : 'MISS (top=' + r.top + ')' + (r.open ? ' open@' + JSON.stringify(r.open.at) + ' r=' + r.open.r + ' ' + r.open.tag : ' none')
  console.log(r.id.padEnd(16), JSON.stringify(r.at).padEnd(18), status)
}
console.log('logs', logs.length, JSON.stringify(logs.slice(0, 5)))
await browser.close()
