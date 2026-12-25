import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']
})
mkdirSync('out/shots', { recursive: true })
const errors = []
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
page.on('console', m => { if (m.type()==='error') errors.push(m.text()) })
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message))
await page.goto('http://127.0.0.1:3000/', { waitUntil:'domcontentloaded', timeout:120000 })
await page.waitForSelector('#dash-title', { state:'visible', timeout:120000 })
await page.waitForTimeout(2000)
const titleText = await page.locator('#dash-title').innerText()
console.log('TITLE:', JSON.stringify(titleText.replace(/\n/g,' | ').slice(0,300)))
console.log('NAV:', await page.locator('#dash-title nav .dash-btn').evaluateAll(ns=>ns.map(n=>({t:n.innerText.replace(/\n/g,' '),disabled:n.disabled,hidden:n.hidden}))))
console.log('BACKDROP:', await page.locator('#dash-title .char-bg').evaluate(n=>getComputedStyle(n).backgroundImage.slice(0,60)))
await page.screenshot({ path:'out/shots/p7-title.png', timeout:120000, animations:'disabled' }).catch(e=>console.log('SHOT_FAIL', e.message))
// tutorial card geometry: no overlapping text lines
await page.click('[data-title="tutorial"]')
await page.waitForSelector('.dash-tut-card', { timeout:15000 })
const geo = await page.locator('.dash-tut-card').evaluate(card=>{
  const kids=[...card.children].filter(n=>n.getClientRects().length)
  const rects=kids.map(n=>({c:n.className, top:n.getBoundingClientRect().top, bottom:n.getBoundingClientRect().bottom}))
  let overlap=[]
  for(let i=1;i<rects.length;i++) if(rects[i].top < rects[i-1].bottom-0.5) overlap.push([rects[i-1].c,rects[i].c])
  return {rects,overlap,card:card.getBoundingClientRect().toJSON()}
})
console.log('TUTORIAL_GEO:', JSON.stringify(geo))
await page.screenshot({ path:'out/shots/p7-tutorial.png', timeout:120000, animations:'disabled' }).catch(e=>console.log('SHOT_FAIL', e.message))
await page.click('.dash-tut-exit')
await page.waitForTimeout(700)
// settings
await page.click('[data-title="settings"]')
await page.waitForSelector('#dash-settings:not([hidden])')
console.log('SETTINGS_ROWS:', await page.locator('#dash-settings [data-set]').evaluateAll(ns=>ns.map(n=>n.dataset.set)))
console.log('MINIMAP_TOGGLES:', await page.locator('[data-set="minimap"]').count(), 'MOTION:', await page.locator('[data-set="motionBlur"]').count())
await page.click('[data-settings="close"]')
// new game
await page.click("[data-title=\"new\"]", { force: true })
await page.waitForTimeout(6000)
console.log('HUD_BLUE:', await page.locator('#dash-hud .bluecount').isVisible(), await page.locator('#dash-hud .bluecount b').innerText().catch(()=>'?'))
console.log('AURA_HUNT:', await page.locator('#dash-hud .aura').isVisible())
console.log('MAP_CLICK_OPEN:', await page.evaluate(()=>!!document.querySelector('.ink-route .map')))
await page.screenshot({ path:'out/shots/p7-hunt.png', timeout:120000, animations:'disabled' }).catch(e=>console.log('SHOT_FAIL', e.message))
// minimap opens full map
const mapBtn = await page.locator('.ink-route .map').first()
if (await mapBtn.count()) { await mapBtn.click({ force:true }); await page.waitForTimeout(800); console.log('FULL_MAP_OPEN:', await page.locator('#dash-map').isVisible()) }
// roam clean
await page.evaluate(()=>{ const d=globalThis.__dash; d?.openTitle?.() })
await page.waitForTimeout(700)
await page.click('[data-title="roam"]')
await page.waitForTimeout(3000)
console.log('ROAM_AURA_HIDDEN:', !(await page.locator('#dash-hud .aura').isVisible()), 'ROAM_QUEST_HIDDEN:', await page.locator('#dash-hud .quest').isHidden())
console.log('ERRORS:', JSON.stringify(errors.slice(0,12)))
await browser.close()
