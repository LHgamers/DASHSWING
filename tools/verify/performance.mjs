// Matched DashSwing loading and frame-time measurements on the production build.
// Usage: node tools/verify/performance.mjs --phase baseline [--url http://127.0.0.1:4173/]
// Run alone: other browsers and tests contend for the GPU and distort the result.
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { cpus, totalmem } from 'node:os'

const { values } = parseArgs({ options: {
  phase: { type: 'string', default: 'baseline' },
  url: { type: 'string', default: 'http://127.0.0.1:4173/' },
  traverse: { type: 'string', default: '12' }
} })
if (!/^[a-z0-9-]+$/i.test(values.phase)) throw Error('Invalid phase')
const outDir = 'out/perf'
mkdirSync(outDir, { recursive: true })
const chrome = process.env.CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
].find(existsSync)
if (!chrome) throw Error('Set CHROME to a Chrome/Chromium executable')
const version = execFileSync(chrome, ['--version'], { encoding: 'utf8' }).trim()
const args = ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']
const viewport = { width: 1440, height: 810 }
const url = values.url
const traverseSeconds = Math.max(0, Number(values.traverse) || 0)

function percentile(sorted, p) {
  if (!sorted.length) return null
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1))]
}
function summarizeFrames(values) {
  const frames = values.filter(n => Number.isFinite(n) && n > 0 && n < 1000).sort((a, b) => a - b)
  const elapsed = frames.reduce((a, b) => a + b, 0)
  return {
    samples: frames.length,
    fps: elapsed ? +(1000 * frames.length / elapsed).toFixed(2) : null,
    meanMs: frames.length ? +(elapsed / frames.length).toFixed(2) : null,
    p50Ms: percentile(frames, .5), p95Ms: percentile(frames, .95), p99Ms: percentile(frames, .99),
    maxMs: frames.at(-1) ?? null,
    over33Ms: frames.filter(n => n > 1000 / 30).length,
    over50Ms: frames.filter(n => n > 50).length
  }
}
async function instrument(page) {
  await page.addInitScript(() => {
    globalThis.__qaLongTasks = []
    globalThis.__qaFrames = []
    try {
      const observer = new PerformanceObserver(list => {
        for (const e of list.getEntries()) globalThis.__qaLongTasks.push({ start: e.startTime, duration: e.duration,
          attribution: e.attribution?.map(a => ({ name: a.name, containerType: a.containerType, containerName: a.containerName, containerSrc: a.containerSrc })) || [] })
      })
      observer.observe({ type: 'longtask', buffered: true })
    } catch { /* Long Tasks API is optional and reported as unsupported. */ }
    let previous = 0
    const frame = now => {
      if (previous && !document.hidden) globalThis.__qaFrames.push(now - previous)
      previous = now
      globalThis.__qaFrameHandle = requestAnimationFrame(frame)
    }
    globalThis.__qaFrameHandle = requestAnimationFrame(frame)
  })
  const errors = [], warnings = [], failures = []
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
    else if (m.type() === 'warning' && !/X3595|X4000|f_solar_pcf|gradient instruction/.test(m.text())) warnings.push(m.text())
  })
  page.on('response', r => { if (r.status() >= 400) failures.push(`HTTP ${r.status()} ${r.url()}`) })
  page.on('requestfailed', r => failures.push(`${r.failure()?.errorText || 'FAILED'} ${r.url()}`))
  return { errors, warnings, failures }
}
async function openMeasured(browser, warm, existingContext = null) {
  const context = existingContext || await browser.newContext({ viewport })
  const page = await context.newPage()
  const log = await instrument(page)
  const session = await context.newCDPSession(page)
  await session.send('Network.enable')
  await session.send('Network.setCacheDisabled', { cacheDisabled: !warm })
  const seen = new Map(), transferred = []
  session.on('Network.responseReceived', e => seen.set(e.requestId, { url: e.response.url, status: e.response.status, fromDiskCache: e.response.fromDiskCache }))
  session.on('Network.loadingFinished', e => transferred.push({ requestId: e.requestId, encodedDataLength: e.encodedDataLength, ...seen.get(e.requestId) }))
  return { context, page, log, session, transferred }
}
async function loadRun(browser, kind, sharedContext = null) {
  const { context, page, log, session, transferred } = await openMeasured(browser, kind === 'warm', sharedContext)
  const started = Date.now()
  let loadError = null
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await page.waitForSelector('#dash-title:not([hidden])', { timeout: 300000 })
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  } catch (e) {
    loadError = e.message
    if (sharedContext) await page.close()
    else await context.close()
    return { kind, loadError, ...log }
  }
  const result = await page.evaluate(() => {
    const resources = performance.getEntriesByType('resource')
    const measures = performance.getEntriesByType('measure').map(e => ({ name: e.name, start: e.startTime, duration: e.duration }))
    const resourceDetail = resources.map(e => ({ name: e.name, initiatorType: e.initiatorType, startTime: e.startTime, duration: e.duration,
      transferSize: e.transferSize, encodedBodySize: e.encodedBodySize, decodedBodySize: e.decodedBodySize }))
    const reduced = (key, list) => list.reduce((sum, e) => sum + (e[key] || 0), 0)
    const canvas = document.querySelector('#scene')
    const gl = canvas?.getContext('webgl2')
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    return {
      navigationMs: performance.now(),
      timeOrigin: performance.timeOrigin,
      resources: resources.length,
      resourceDetail,
      transferBytes: reduced('transferSize', resources),
      encodedBytes: reduced('encodedBodySize', resources),
      decodedBytes: reduced('decodedBodySize', resources),
      longTasks: globalThis.__qaLongTasks,
      measures,
      gpu: gl?.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || null,
      tier: globalThis.__dash?._ctx?.quality?.mode,
      early: globalThis.__dash?._ctx?.early,
      heap: performance.memory ? { used: performance.memory.usedJSHeapSize, total: performance.memory.totalJSHeapSize, limit: performance.memory.jsHeapSizeLimit } : null
    }
  })
  const initialTransfers = transferred.slice()
  let traversal = null
  if (traverseSeconds) {
    await page.click('[data-title="new"]')
    // Complete the opening through its real skip control, never by setting a save.
    for (let i = 0; i < 5; i++) {
      if (!(await page.evaluate(() => globalThis.__dash?.cinema?.active))) break
      await page.keyboard.down('Space'); await page.waitForTimeout(1100); await page.keyboard.up('Space'); await page.waitForTimeout(700)
    }
    await page.evaluate(() => { globalThis.__qaFrames.length = 0 })
    const before = await page.evaluate(() => globalThis.__dash._game.motor.position.toArray())
    await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyE')
    await page.waitForTimeout(traverseSeconds * 1000)
    await page.keyboard.up('KeyE'); await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW')
    const state = await page.evaluate(() => {
      const d = globalThis.__dash
      return { position: d._game.motor.position.toArray(), action: d._game.motor.action?.mode,
        draws: d._ctx.renderer.info.render.calls, triangles: d._ctx.renderer.info.render.triangles,
        quality: { mode: d._ctx.quality.mode, level: d._ctx.quality.level, scale: d._ctx.quality.scale },
        heap: performance.memory?.usedJSHeapSize ?? null, frames: globalThis.__qaFrames }
    })
    traversal = { seconds: traverseSeconds, before, after: state.position, action: state.action, draws: state.draws,
      triangles: state.triangles, quality: state.quality, heapUsed: state.heap, ...summarizeFrames(state.frames) }
  }
  await session.detach()
  if (sharedContext) await page.close()
  else await context.close()
  const cdpEncodedBytes = initialTransfers.reduce((a, b) => a + b.encodedDataLength, 0)
  const wallMs = Date.now() - started
  return { kind, wallMs, ...result, cdpEncodedBytes, responses: initialTransfers.length, traversal, ...log }
}

const runs = []
// Each cold run receives a new browser process and context, with HTTP cache
// disabled throughout the measured load. Nothing else runs beside it.
for (let i = 0; i < 3; i++) {
  const browser = await chromium.launch({ executablePath: chrome, headless: true, args })
  try { runs.push(await loadRun(browser, 'cold')) } finally { await browser.close() }
}
// One warmed HTTP cache serves three separately measured reload-like loads in
// new pages. The first page primes it and is not included in the results.
{
  const browser = await chromium.launch({ executablePath: chrome, headless: true, args })
  try {
    const shared = await browser.newContext({ viewport })
    const { page } = await openMeasured(browser, true, shared)
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 })
    await page.waitForSelector('#dash-title:not([hidden])', { timeout: 300000 })
    await page.close()
    for (let i = 0; i < 3; i++) runs.push(await loadRun(browser, 'warm', shared))
  } finally { await browser.close() }
}
const summary = {}
for (const kind of ['cold', 'warm']) {
  const group = runs.filter(r => r.kind === kind && !r.loadError)
  const values = group.map(r => r.navigationMs).sort((a, b) => a - b)
  summary[kind] = { navigationMs: { median: percentile(values, .5), min: values[0] ?? null, max: values.at(-1) ?? null },
    transferBytes: group.map(r => r.transferBytes), encodedBytes: group.map(r => r.encodedBytes), decodedBytes: group.map(r => r.decodedBytes),
    traversal: group.map(r => r.traversal && { fps: r.traversal.fps, p95Ms: r.traversal.p95Ms, p99Ms: r.traversal.p99Ms, maxMs: r.traversal.maxMs }) }
}
const environment = { recordedAt: new Date().toISOString(), url, chrome, browserVersion: version, chromeArgs: args, viewport,
  node: process.version, platform: process.platform, release: execFileSync('cmd', ['/c', 'ver'], { encoding: 'utf8' }).trim(),
  cpu: cpus()[0]?.model, memoryBytes: totalmem(), traverseSeconds }
const output = { phase: values.phase, environment, summary, runs }
writeFileSync(`${outDir}/${values.phase}.json`, JSON.stringify(output, null, 2))
console.log(JSON.stringify({ phase: values.phase, environment, summary,
  errors: runs.map(r => ({ kind: r.kind, loadError: r.loadError, errors: r.errors, failures: r.failures, warnings: r.warnings?.length })) }, null, 2))
if (runs.some(r => r.loadError || r.errors?.length || r.failures?.length)) process.exitCode = 1
