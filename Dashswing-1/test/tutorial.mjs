import { chromium } from 'playwright-core'
import { existsSync, mkdirSync } from 'node:fs'
const url = process.argv[2] || 'http://127.0.0.1:3000/'
mkdirSync('out/shots', { recursive: true })
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync)
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] })
const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 } })
const page = await ctx.newPage()
const log = { errors: [], warnings: [], responses: [] }
page.on('console', m => { if (m.type() === 'error') log.errors.push(m.text()); else if (m.type() === 'warning') log.warnings.push(m.text()) })
page.on('pageerror', e => log.errors.push('PAGEERROR: ' + e.message))
page.on('response', r => { if (r.status() >= 400) log.responses.push(r.status() + ' ' + r.url()) })
const t0 = Date.now()
await page.goto(url, { waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => document.getElementById('dash-title') && !document.getElementById('dash-title').hidden, null, { timeout: 300000 })
const loadS = ((Date.now() - t0) / 1000).toFixed(1)
await page.waitForSelector('#dash-title:not([hidden])', { timeout: 60000 })
console.log('load', loadS)
const tutTitle = await page.locator('[data-title="tutorial"]').first()
await page.locator('[data-title="tutorial"]').first().click({ timeout: 6000 })
await page.waitForSelector('.dash-tut-root', { timeout: 120000 })
await page.waitForTimeout(600)
console.log('tutorial start')
