import { chromium } from 'playwright'
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']})
const page=await browser.newPage({viewport:{width:1280,height:800}})
const errors=[]; page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
await page.goto('http://127.0.0.1:3000/',{waitUntil:'domcontentloaded',timeout:120000})
await page.waitForSelector('#dash-title',{state:'visible',timeout:120000})
await page.waitForTimeout(800)
await page.screenshot({path:'out/shots/final-title.png',timeout:120000,animations:'disabled'}).catch(()=>{})
await page.click('[data-title="new"]',{force:true})
await page.waitForTimeout(8000)
const P=()=>page.evaluate(()=>{const g=globalThis.__dash._game,a=g.motor.action,p=g.motor.position;return {x:+p.x.toFixed(1),y:+p.y.toFixed(1),z:+p.z.toFixed(1),mode:a.mode,anchor:!!a.anchor,boundary:a.boundary}})
console.log('SPAWN',JSON.stringify(await P()))
console.log('LIMIT',JSON.stringify(await page.locator('.ink-controls output').innerText().catch(()=>'')))
console.log('COUNTER',await page.locator('#dash-hud .bluecount').innerText(),JSON.stringify(await page.locator('#dash-hud .bluecount').boundingBox()))
// walk
const p0=await P(); await page.keyboard.down('w'); await page.waitForTimeout(1200); await page.keyboard.up('w'); const p1=await P()
console.log('WALK',Math.hypot(p1.x-p0.x,p1.z-p0.z).toFixed(1),p1.mode)
// run
await page.keyboard.down('Shift'); await page.keyboard.down('w'); await page.waitForTimeout(1000); await page.keyboard.up('w'); await page.keyboard.up('Shift'); const p2=await P()
console.log('SHIFT',Math.hypot(p2.x-p1.x,p2.z-p1.z).toFixed(1))
// jump + first person
await page.keyboard.press('Space'); await page.waitForTimeout(300)
await page.keyboard.press('c'); await page.waitForTimeout(800)
console.log('FP',await page.evaluate(()=>{const g=globalThis.__dash._game,cam=globalThis.__dash._ctx.camera;return {first:g.lens.first,blend:+g.lens.blend.toFixed(2),rot:[+cam.rotation.x.toFixed(2),+cam.rotation.y.toFixed(2),+cam.rotation.z.toFixed(2)]}}))
await page.screenshot({path:'out/shots/final-first.png',timeout:120000,animations:'disabled'}).catch(()=>{})
await page.keyboard.press('c'); await page.waitForTimeout(300)
// settings + pause
await page.keyboard.press('o'); await page.waitForTimeout(400)
console.log('SETTINGS',await page.locator('#dash-settings').isVisible().catch(()=>false))
await page.keyboard.press('Escape'); await page.waitForTimeout(300)
await page.keyboard.press('Escape'); await page.waitForTimeout(400)
console.log('PAUSED',await page.evaluate(()=>globalThis.__dash._game.state.paused))
await page.keyboard.press('Escape'); await page.waitForTimeout(300)
console.log('RESUMED',await page.evaluate(()=>globalThis.__dash._game.state.paused))
// fall toward the city, then web
await page.keyboard.down('w'); await page.waitForTimeout(2600)
let hit=null
await page.keyboard.down('e')
for(let i=0;i<8;i++){await page.waitForTimeout(350); const s=await P(); if(s.anchor){hit=s;break}}
await page.keyboard.up('e'); await page.keyboard.up('w')
console.log('SWING',JSON.stringify(hit||await P()))
console.log('ERRORS',JSON.stringify(errors.slice(0,8)))
await browser.close()
