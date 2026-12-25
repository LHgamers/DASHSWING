// Baseline / evidence capture: opens the running game in Chrome and saves a screenshot.
// Usage: node tools/verify/shot.mjs <url> <out.png> [waitSeconds]
import { chromium } from 'playwright-core'
import { existsSync } from 'node:fs'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const out = process.argv[3] || 'out/shots/baseline.png'
const wait = Number(process.argv[4] || 0)
const paths = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']
const executablePath = process.env.CHROME || paths.find(existsSync)
const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const logs = []
page.on('console', m => logs.push(m.type() + ': ' + m.text()))
page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message))
const t0 = Date.now()
await page.goto(url, { waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => document.getElementById('dash-title') && !document.getElementById('dash-title').hidden, { timeout: 240000 })
console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's')
if (wait) await page.waitForTimeout(wait * 1000)
await page.screenshot({ path: out })
const info = await page.evaluate(() => ({
  title: document.title,
  canvas: !!document.querySelector('canvas'),
  webgl: !!document.querySelector('canvas')?.getContext('webgl2'),
  dialogs: document.querySelectorAll('dialog').length
}))
console.log('info', JSON.stringify(info))
console.log('console lines', logs.length)
for (const l of logs.filter(l => !/^log:/.test(l)).slice(0, 25)) console.log('  ' + l)
await browser.close()
