// RenderBoy's retained link/logo helpers and the current LH Games branding.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { renderboy, RENDERBOY, LOGO } from '../src/renderboy.js'
import { credit } from '../src/game/input/ink.js'

const text = html => html.replace(/<[^>]+>/g,'')
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8')

test('the retained link helper leaves for RenderBoy in a tab of its own',()=>{
  assert.equal(RENDERBOY,'https://renderboy.dev/?ref=dashswing')
  const html = renderboy('here')
  assert.equal(html.match(/<a\b/g).length,1)
  assert.match(html,/^<a class="renderboy here" href="https:\/\/renderboy\.dev\/\?ref=dashswing" target="_blank" rel="noopener" data-pad>/)
  assert.equal(text(html),'Made with RenderBoy')
})

test('RenderBoy\'s retained logo comes first, drawn in whole cells and not read out',()=>{
  assert(renderboy('here').includes('data-pad>'+LOGO+'<span>'))
  assert.match(LOGO,/^<svg class="logo" aria-hidden="true" viewBox="0 0 36 33" shape-rendering="crispEdges">/)
  for (const [,d] of LOGO.matchAll(/ d="([^"]+)"/g)) assert.match(d,/^(M\d+ \d+h\d+v1h-\d+z)+$/)
})

test('loading and play show the current project branding',()=>{
  const page = read('index.html')
  const corner = page.match(/<div id="made-with"[^]*?<\/div>/)[0]
  assert(corner.includes('class="lhgames-brand"'))
  assert(corner.includes('<span>LH GAMES</span>'))
  assert(page.includes('<span id="dawn-lhgames">DASHSWING</span>'))
  assert(page.indexOf('id="dawn-percent"') < page.indexOf('id="dawn-lhgames"'))
  assert(page.indexOf('id="dawn-lhgames"') < page.indexOf('src="/src/main.js"'))
  const css = read('src/screen.css')
  assert.match(css,/#dawn-lhgames\{color:#[\da-f]{6}\}/)
  assert.match(css,/#dawn:not\(\.ready,\[hidden\]\)~#made-with,body:has\(dialog\[open\]\) #made-with\{visibility:hidden\}/)
  assert.match(css,/body:has\(\.ink-controls\.touch\):has\(#dawn:is\(\.ready,\[hidden\]\)\) #made-with\{display:none\}/)
  const live = read('src/game/live.js')
  for (const rule of ["font:italic 800 17px/1 'Barlow Condensed',sans-serif",'background:rgba(21,19,42,.72)','box-shadow:0 2px 10px rgba(0,0,0,.25)']) {
    assert(live.includes(rule),rule)
    assert(css.includes(rule),rule)
  }
})

test('the current card credit is plain LH Games text',()=>{
  assert.equal(credit,'<small class="credit">LH GAMES</small>')
  assert(!credit.includes('<a '))
})

test('the corner folds to its compact form with the count of players',()=>{
  const main = read('src/main.js')
  assert.match(main,/import \{[^}]*\bhold\b[^}]*\} from '\.\/game\/live\.js'/)
  assert.match(main,/setTimeout\(\(\)=>document\.getElementById\('made-with'\)\?\.classList\.add\('folded'\),hold\)/)
  const css = read('src/screen.css')
  assert.match(css,/#made-with\.folded span\{max-width:0;margin-left:0;opacity:0\}/)
})
