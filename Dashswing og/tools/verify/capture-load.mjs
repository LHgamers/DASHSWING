// Captures real in-game screenshots for the DashSwing loading slideshow at
// MAX tier with the HUD hidden. Writes 1600x900 JPEGs to assets/loading/.
// Usage: node tools/verify/capture-load.mjs [url]
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync } from 'node:fs'
import sharp from 'sharp'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
mkdirSync('assets/loading', { recursive: true })
mkdirSync('out/shots/loading', { recursive: true })
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync)
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } })
await ctx.addInitScript(() => { try { localStorage.setItem('dashswing:swing-quality', 'max') } catch {} })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => errors.push(e.message))
await page.goto(url, { waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => document.getElementById('dawn')?.classList.contains('ready'), null, { timeout: 300000 })
await page.waitForSelector('#dash-title:not([hidden])', { timeout: 60000 })
await page.click('[data-title="roam"]')
await page.waitForTimeout(1500)
// Hide the HUD (H key) so the shots are clean.
await page.keyboard.press('KeyH')
await page.waitForTimeout(1200)

const SPOTS = [
  { name: '04-avenue', pos: [53, 225, 240], view: { yaw: 0.05, pitch: 0.34, zoom: 8.8 } },
  { name: '05-downtown', pos: [253, 14, -207], view: { yaw: 0.7, pitch: 0.3, zoom: 8.6 } },
  { name: '06-market', pos: [463, 38, 306], view: { yaw: 1.2, pitch: 0.28, zoom: 8.2 } },
  { name: '07-river', pos: [299, 56, 405], view: { yaw: 2.2, pitch: 0.22, zoom: 9 } },
  { name: '08-bridge', pos: [219, 52, -464], view: { yaw: 2.7, pitch: 0.24, zoom: 8.8 } },
  { name: '09-farbank', pos: [444, 22, -685], view: { yaw: 3.1, pitch: 0.3, zoom: 8.8 } },
  { name: '10-station', pos: [-193, 40, -42], view: { yaw: 0.3, pitch: 0.42, zoom: 8.4 } },
  { name: '11-westside', pos: [-193, 6, 257], view: { yaw: 1.5, pitch: 0.3, zoom: 8.6 } },
  { name: '12-waterfront', pos: [135, 6, 405], view: { yaw: 3.4, pitch: 0.25, zoom: 8.6 } },
  { name: '13-sunset', pos: [94, 46, -329], view: { yaw: 4.2, pitch: 0.2, zoom: 9 } }
]
for (const s of SPOTS) {
  await page.evaluate(([p, v]) => { globalThis.__dash._game.reset({ position: p, heading: 0, view: v }) }, [s.pos, s.view])
  await page.waitForTimeout(1300)
  const file = `out/shots/loading/${s.name}.png`
  await page.screenshot({ path: file })
  await sharp(file).resize(1600, 900).jpeg({ quality: 80 }).toFile(`assets/loading/${s.name}.jpg`)
  console.log('captured', s.name)
}
console.log('errors', errors.length, errors.slice(0, 3))
await browser.close()
