// External models made in Blender and imported from Sketchfab.
// The thief figure and the Nepal flag are loaded once, after the first
// frame, so they never slow the loading screen.
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import thiefUrl from '../../assets/models/thief_sf.glb?url'
import flagUrl from '../../assets/models/nepal_flag_sf.glb?url'
import benchUrl from '../../assets/models/bench_ph.glb?url'

const loader = new GLTFLoader()
const cache = new Map()

function load(url, done, failed) {
  if (cache.has(url)) { done(cache.get(url)); return }
  loader.load(url, gltf => {
    cache.set(url, gltf.scene)
    done(gltf.scene)
  }, undefined, () => {
    failed?.()
    if (!failed && typeof globalThis.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      globalThis.dispatchEvent(new CustomEvent('dashswing:optional-model-error', { detail: url }))
    }
  })
}

// Two animation frames put the title and first control in front of the
// player before inexpensive idle work starts.
export function deferModels(start) {
  const idle = () => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(start, { timeout: 1500 })
    else setTimeout(start, 0)
  }
  requestAnimationFrame(() => requestAnimationFrame(idle))
}

export function loadThiefModel(done, failed) { deferModels(() => load(thiefUrl, done, failed)) }
export function loadFlagModel(done, failed) { deferModels(() => load(flagUrl, done, failed)) }
export function loadBenchModel(done, failed) { deferModels(() => load(benchUrl, done, failed)) }
