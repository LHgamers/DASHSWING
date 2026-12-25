import { chromium } from 'playwright-core'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
const outDir = 'out/camps'
mkdirSync(outDir, { recursive: true })
const browser = await chromium.launch({ executablePath: ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync), headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
const errors = []
page.on('pageerror', e => errors.push(e.message))
try {
  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 300000 })
  await page.click('[data-title="new"]')
  for (let i = 0; i < 5; i++) {
    if (!(await page.evaluate(() => globalThis.__dash.cinema.active))) break
    await page.keyboard.down('Space'); await page.waitForTimeout(1100); await page.keyboard.up('Space'); await page.waitForTimeout(400)
  }
  const result = await page.evaluate(() => {
    const d = globalThis.__dash
    const towers = d._ctx.towers || []
    const actors = d._ctx.scene.getObjectByName('Roam thieves')?.children || []
    const top = shape => shape.maxY ?? (shape.y || 0) + (shape.h || 0) / 2
    const contains = (s, point) => {
      const c = Math.cos(s.yaw || 0), q = Math.sin(s.yaw || 0)
      const dx = point.x - s.x, dz = point.z - s.z
      const u = dx * c - dz * q, v = dx * q + dz * c
      const width = s.w ?? 2 * (s.r || 0), depth = s.d ?? 2 * (s.r || 0)
      return s.r ? Math.hypot(dx, dz) <= s.r : Math.abs(u) <= width / 2 && Math.abs(v) <= depth / 2
    }
    return {
      towerCount: towers.length,
      sample: towers.slice(0, 2).map(t => ({ x: t.x, y: t.y, z: t.z, w: t.w, h: t.h, d: t.d })),
      points: actors.map(actor => {
        const p = actor.position.toArray()
        const enclosing = towers.filter(t => (t.h || 0) > 3 && contains(t, actor.position))
          .sort((a, b) => top(b) - top(a)).map(t => ({ roof: top(t), tower: { x: t.x, y: t.y, z: t.z, w: t.w, h: t.h, d: t.d } }))
        return { at: p, ground: globalThis.__dash._game.motor.groundAt?.(p[0], p[2]) ?? null, enclosing: enclosing.slice(0, 3), embedded: enclosing.some(t => t.roof > p[1] + 1) }
      })
    }
  })
  result.errors = errors
  result.note = 'Observed live spawn points, not a completion or a normal-play claim.'
  console.log(JSON.stringify(result, null, 2))
  writeFileSync(`${outDir}/placement-original.json`, JSON.stringify(result, null, 2))
} finally { await browser.close() }
