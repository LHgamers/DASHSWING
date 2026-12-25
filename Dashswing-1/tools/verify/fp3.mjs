import { chromium } from 'playwright'
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']})
const errors=[]
const page=await browser.newPage({viewport:{width:1280,height:800}})
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
page.on('pageerror',e=>errors.push('PAGEERROR '+e.message))
await page.goto('http://127.0.0.1:3000/',{waitUntil:'domcontentloaded',timeout:120000})
await page.waitForSelector('#dash-title',{state:'visible',timeout:120000})
await page.waitForTimeout(900)
await page.click('[data-title="new"]',{force:true})
await page.waitForTimeout(3500)
console.log('COUNTER:',await page.locator('#dash-hud .bluecount').innerText(),await page.locator('#dash-hud .bluecount').boundingBox())
console.log('BOUNDARY:',await page.evaluate(()=>globalThis.__dash._game.motor.action.boundary),'LIMIT:',JSON.stringify(await page.locator('.ink-controls output').innerText().catch(()=>'')))
// E from summit
await page.keyboard.down('e'); await page.waitForTimeout(1600)
console.log('E:',await page.evaluate(()=>{const a=globalThis.__dash._game.motor.action;return {mode:a.mode,anchor:!!a.anchor,tension:+(a.tension||0).toFixed(2)}}))
await page.keyboard.up('e')
// first person
await page.keyboard.press('c'); await page.waitForTimeout(900)
console.log('FP:',await page.evaluate(()=>{const g=globalThis.__dash._game,c=g.lens,cam=globalThis.__dash._ctx.camera;return {first:c.first,blend:+c.blend.toFixed(2),rot:[+cam.rotation.x.toFixed(2),+cam.rotation.y.toFixed(2),+cam.rotation.z.toFixed(2)],pos:[+cam.position.x.toFixed(1),+cam.position.y.toFixed(1),+cam.position.z.toFixed(1)]}}))
await page.screenshot({path:'out/shots/fp3-first.png',timeout:120000,animations:'disabled'}).catch(e=>console.log('shot',e.message))
console.log('ERRORS:',JSON.stringify(errors.slice(0,10)))
await browser.close()
