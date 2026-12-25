// DashSwing save layer. Imported FIRST in main.js.
//
// 1. Moves every existing localStorage key into the `dashswing:` namespace,
//    transparently: old code keeps calling localStorage with its old key, and
//    this shim maps it to `dashswing:<key>`. On first read the old value is
//    copied (migrated) to the new key and the old key is kept intact.
// 2. Gives DashSwing its own save helpers (settings, story/roam progress),
//    versioned with a schema number and a migration step.
// 3. Picks the first-run graphics mode: adaptive HIGH on desktop and
//    adaptive on weak/touch devices, with a one-time notice for the UI.

export const NS = 'dashswing:'
const SAVE_KEY = NS + 'save'
export const SAVE_VERSION = 2

const oldKeys = () => {
  try { return Object.keys(localStorage).filter(k => !k.startsWith(NS)) } catch { return [] }
}

let patched = false
function patchStorage() {
  if (patched || typeof localStorage === 'undefined' || typeof Storage === 'undefined') return
  patched = true
  const proto = Storage.prototype
  const real = { getItem: proto.getItem, setItem: proto.setItem, removeItem: proto.removeItem }
  const map = key => key == null ? key : (String(key).startsWith(NS) ? String(key) : NS + String(key))
  proto.getItem = function (key) {
    const k = map(key)
    let value = null
    try { value = real.getItem.call(this, k) } catch { return null }
    if (value === null && this === localStorage) {
      try {
        const old = real.getItem.call(this, String(key))
        if (old !== null) { real.setItem.call(this, k, old); value = old }
      } catch { /* storage full or private */ }
    }
    return value
  }
  proto.setItem = function (key, value) { return real.setItem.call(this, map(key), value) }
  proto.removeItem = function (key) {
    try { real.removeItem.call(this, map(key)) } catch {}
    // Old keys are never deleted: old saves stay intact for compatibility.
  }
  // Copy everything that exists now, once, before any game code reads it.
  for (const key of oldKeys()) {
    try {
      const value = real.getItem.call(localStorage, key)
      if (value !== null && real.getItem.call(localStorage, NS + key) === null) real.setItem.call(localStorage, NS + key, value)
    } catch {}
  }
}

function migrateSave(data) {
  // v1 -> v2: story and roam progress kept as sets; nothing to rewrite yet,
  // but the hook exists and every save carries its version.
  const d = { version: SAVE_VERSION, settings: {}, story: {}, roam: {}, ...(data || {}) }
  d.version = SAVE_VERSION
  if (!d.settings || typeof d.settings !== 'object') d.settings = {}
  if (!d.story || typeof d.story !== 'object') d.story = {}
  if (!d.roam || typeof d.roam !== 'object') d.roam = {}
  if (!d.story.missions || typeof d.story.missions !== 'object') d.story.missions = {}
  if (!d.roam.done || typeof d.roam.done !== 'object') d.roam.done = {}
  if (typeof d.aura !== 'number' || !Number.isFinite(d.aura)) d.aura = 0
  if (!d.explore || typeof d.explore !== 'object') d.explore = {}
  if (!Array.isArray(d.explore.circles)) d.explore.circles = []
  delete d.migratedFrom
  return d
}

export function loadSave() {
  let raw = null
  try { raw = localStorage.getItem(SAVE_KEY) } catch {}
  if (!raw) return migrateSave({})
  try { return migrateSave(JSON.parse(raw)) } catch { return migrateSave({}) }
}

let cache = null
export function state() {
  if (!cache) cache = loadSave()
  return cache
}

export function write() {
  if (!cache) return
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(cache)) } catch {}
}

export function setting(key, fallback) {
  const s = state().settings
  return Object.hasOwn(s, key) ? s[key] : fallback
}

export function setSetting(key, value) {
  state().settings[key] = value
  write()
}

// First-run tier choice and one-time notice. Runs before graphics.js reads
// its mode. Phones start in Auto; desktop keeps the full-quality default.
export function bootDefaults() {
  try {
    const mobile = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches
    const mode = localStorage.getItem('swing-quality')
    const mobileAuto = 'swing-quality-mobile-auto-v1'
    if (mode === null) localStorage.setItem('swing-quality', 'auto')
    if (mobile && localStorage.getItem(mobileAuto) === null) {
      if (mode === 'high') localStorage.setItem('swing-quality', 'auto')
      localStorage.setItem(mobileAuto, '1')
    }
  } catch {}
}

export function tierName() {
  try {
    const m = localStorage.getItem('swing-quality')
    if (m === 'max') return 'max'
    if (m === 'medium') return 'medium'
    if (m === 'low') return 'low'
    if (m === 'auto') return matchMedia('(pointer:coarse)').matches ? 'medium' : 'high'
    return 'high'
  } catch { return 'high' }
}

patchStorage()
bootDefaults()
