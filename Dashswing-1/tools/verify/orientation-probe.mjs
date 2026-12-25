import { chromium } from 'playwright-core'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const browser = await chromium.launch({
  executablePath: ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(existsSync),
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader']
})
mkdirSync('out/orientation', { recursive: true })
const errors = []
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  const page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(process.env.DASH_URL || 'http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForSelector('#dash-title:not([hidden])', { timeout: 300000 })
  const report = await page.evaluate(() => ({
    inner: [innerWidth, innerHeight], outer: [outerWidth, outerHeight],
    screen: [screen.width, screen.height], document: [document.documentElement.clientWidth, document.documentElement.clientHeight],
    portrait: matchMedia('(orientation:portrait)').matches,
    coarse: matchMedia('(pointer:coarse)').matches,
    viewportMeta: document.querySelector('meta[name="viewport"]')?.content,
    rotateDisplay: getComputedStyle(document.querySelector('#dash-rotate')).display,
    source: Array.from(document.styleSheets).map(s => s.href),
    titleVisible: !document.querySelector('#dash-title').hidden
  }))
  await page.screenshot({ path: 'out/orientation/portrait-probe.png' })
  const image = readFileSync('out/orientation/portrait-probe.png')
  report.png = [image.readUInt32BE(16), image.readUInt32BE(20)]
  report.errors = errors
  console.log(JSON.stringify(report, null, 2))
  writeFileSync('out/orientation/results.json', JSON.stringify(report, null, 2))
} finally { await browser.close() }
