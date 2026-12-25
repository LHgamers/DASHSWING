import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox']
})
mkdirSync('out/shots', { recursive: true })
const errors = []
async function open(viewport) {
  const page = await browser.newPage({ viewport })
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message))
  await page.goto('http://127.0.0.1:3000/', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForSelector('#dash-title', { state: 'visible', timeout: 120000 })
  await page.waitForTimeout(2500)
  return page
}

const page = await open({ width: 1280, height: 800 })
const titleText = await page.locator('#dash-title').innerText()
console.log('TITLE:', JSON.stringify(titleText.slice(0, 400)))
console.log('HAS_ROOK:', /Rook/.test(titleText), 'HAS_PC:', /PC controls/i.test(titleText), 'HAS_VERSION:', /(v1\.0|version 1)/i.test(titleText))
console.log('NAV:', await page.locator('#dash-title nav .dash-btn span').allInnerTexts())


// Tutorial opens and closes.
await page.click('[data-title="tutorial"]')
await page.waitForSelector('.dash-tut-card', { timeout: 15000 })
console.log('TUTORIAL_OPEN:', await page.locator('.dash-tut-card').isVisible())
console.log('TUTORIAL_TEXT:', (await page.locator('.dash-tut-card').innerText()).replace(/\n/g, ' | '))

await page.click('.dash-tut-exit')
await page.waitForTimeout(800)
console.log('TUTORIAL_CLOSED:', await page.locator('.dash-tut-card').count() === 0)
await page.waitForSelector('#dash-title', { state: 'visible', timeout: 10000 })

// Settings: FOV and camera.
await page.click('[data-title="settings"]')
await page.waitForSelector('#dash-settings:not([hidden])')
console.log('FOV_SLIDER:', await page.locator('[data-fov]').count(), 'CAMERA_ROW:', await page.locator('[data-set="camera"] button').allInnerTexts())
const fov = page.locator('[data-fov]')
await fov.fill('105')
await page.dispatchEvent('[data-fov]', 'input')
console.log('FOV_OUTPUT:', await page.locator('[data-fov] + output').innerText())
await page.click('[data-set="camera"] [data-on="1"]')
console.log('CAMERA_FIRST_TOAST:', await page.locator('#dash-hud .toast').innerText().catch(() => ''))

await page.click('[data-settings="close"]')
await page.click('[data-title="roam"]')
await page.waitForTimeout(5000)
console.log('ROAM_AURA:', await page.locator('#dash-hud .aura').isVisible(), await page.locator('#dash-hud .aura b').innerText())
console.log('ROAM_QUEST_HIDDEN:', await page.locator('#dash-hud .quest').isHidden())
console.log('TOUCH_PAD_VISIBLE_DESKTOP:', await page.locator('.ink-controls .pad').isVisible())

const roi = await page.evaluate(() => ({
  thieves: globalThis.__dash?._game ? undefined : undefined,
  dash: !!globalThis.__dash,
  ads: !!globalThis.__dash?.ads,
  camera: !!globalThis.__dash?._game?.lens,
  first: globalThis.__dash?._game?.lens?.first,
  blend: globalThis.__dash?._game?.lens?.blend,
  fov: globalThis.__dash?._game?.lens?.userFov
}))
console.log('STATE:', JSON.stringify(roi))
// Switch back to third person with C and check the blend target.
await page.keyboard.press('KeyC')
await page.waitForTimeout(900)
console.log('FIRST_AFTER_C:', await page.evaluate(() => globalThis.__dash?._game?.lens?.first), 'BLEND:', await page.evaluate(() => globalThis.__dash?._game?.lens?.blend))
await page.keyboard.press('KeyN')
await page.waitForTimeout(1200)
console.log('MAP_OPEN:', await page.locator('#dash-map').isVisible(), 'THIEF_LEGEND:', (await page.locator('.maplegend').innerText()).includes('Thief'))

await page.keyboard.press('Escape')
await page.waitForTimeout(400)
const body = await page.evaluate(() => document.body.innerText)
for (const bad of ['Rook', 'Sunflower v1.0', 'Sunset version 1', 'PC controls', 'City limit', 'Out of time', 'Failed:', 'Make a course', 'Publish']) {
  if (body.includes(bad)) console.log('FOUND_BAD:', bad)
}
await page.close()

// Mobile viewport with touch controls.
const mobile = await open({ width: 390, height: 844 })
console.log('MOBILE_NAV:', await mobile.locator('#dash-title nav .dash-btn span').allInnerTexts())

await mobile.click('[data-title="roam"]')
await mobile.waitForTimeout(4500)
console.log('MOBILE_PAD:', await mobile.locator('.ink-controls .pad').isVisible(), 'STICK:', await mobile.locator('.ink-controls .stick').isVisible())
console.log('MOBILE_TOUCH_BUTTONS:', await mobile.locator('.ink-controls [data-hold]').count())

await mobile.close()

console.log('CONSOLE_ERRORS:', errors.length)
for (const e of errors.slice(0, 10)) console.log('ERR:', e.slice(0, 220))
await browser.close()
