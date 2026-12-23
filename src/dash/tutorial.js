import * as THREE from 'three'
import './tutorial.css'

// Tutorial completion is remembered with a namespaced key. Every storage call
// is guarded so a blocked-storage browser still runs the tutorial.
const TUT_KEY = 'dashswing.tutorial.v2'
const TOUCH_CONTROLS = '.ink-controls'

export function tutorialDone() {
  try { return localStorage.getItem(TUT_KEY) === 'done' } catch { return false }
}

const touchDevice = () => {
  try { return matchMedia('(pointer: coarse)').matches } catch { return false }
}

// Steps are written for both kinds of player. `key` is the keyboard hint and
// `touch` the on-screen control the ring finds.
const STEPS = [
  { id: 'move', key: 'W A S D', touch: 'Left stick', text: 'Take a few steps to get moving' },
  { id: 'look', key: 'Mouse / arrows', touch: 'Right side of the screen', text: 'Turn the camera' },
  { id: 'jump', key: 'Space', touch: 'Jump', text: 'Jump once' },
  { id: 'swing', key: 'Hold E', touch: 'Hold Swing', text: 'Hold to catch a web' },
  { id: 'release', key: 'Release E', touch: 'Release Swing', text: 'Let go on the upswing' },
  { id: 'chain', key: 'Hold E twice', touch: 'Hold Swing twice', text: 'Catch two more webs' },
  { id: 'dive', key: 'Hold Q', touch: 'Hold Dive', text: 'Dive in the air' },
  { id: 'zip', key: 'Space in air', touch: 'Jump in air', text: 'Zip to the next roof' },
  { id: 'wall', key: 'Run at a wall', touch: 'Run into a wall', text: 'Run up a wall' }
]

export function createTutorial({ ctx, game, state, audio, toast, isReduced, onEnter, onExit }) {
  let active = false
  let overlay = null
  let step = 0
  let home = null
  let sawSwing = false
  let catches = 0
  let lastYaw = 0
  let skipped = false
  const reduced = () => { try { return !!isReduced?.() } catch { return false } }

  function clearOverlay() {
    if (overlay?.root) overlay.root.remove()
    overlay = null
  }

  function rememberHome() {
    try {
      const p = game.motor.position
      home = {
        p: [p.x, p.y, p.z],
        heading: game.motor.yaw,
        view: { yaw: game.lens.yaw, pitch: game.lens.pitch, zoom: game.lens.zoom }
      }
    } catch { home = null }
  }

  function returnHome() {
    if (!home) return
    try { game.reset({ position: home.p, heading: home.heading, view: home.view }) } catch {}
  }

  function buildOverlay() {
    const root = document.createElement('div')
    root.className = 'dash-tut-root'
    root.setAttribute('role', 'dialog')
    root.setAttribute('aria-live', 'polite')
    root.innerHTML = `
      <div class="dash-tut-card">
        <div class="dash-tut-dots"></div>
        <p class="dash-tut-kicker">TUTORIAL · ROSE</p>
        <p class="dash-tut-msg"></p>
        <p class="dash-tut-hint"></p>
        <div class="dash-tut-ring"></div>
        <p class="dash-tut-progress"></p>
        <div class="dash-tut-actions">
          <button class="dash-tut-skip" type="button">Skip this step</button>
          <button class="dash-tut-exit" type="button">Exit tutorial</button>
        </div>
      </div>`
    document.body.append(root)
    const o = {
      root,
      dots: root.querySelector('.dash-tut-dots'),
      msg: root.querySelector('.dash-tut-msg'),
      hint: root.querySelector('.dash-tut-hint'),
      ring: root.querySelector('.dash-tut-ring'),
      progress: root.querySelector('.dash-tut-progress'),
      skip: root.querySelector('.dash-tut-skip'),
      exit: root.querySelector('.dash-tut-exit')
    }
    for (let i = 0; i < STEPS.length; i++) {
      const d = document.createElement('span')
      d.className = 'dash-tut-dot'
      o.dots.append(d)
    }
    o.skip.addEventListener('click', () => { skipped = true })
    o.exit.addEventListener('click', () => { exit() })
    return o
  }

  function ringTarget(id) {
    const touch = touchDevice()
    if (touch) {
      const map = {
        move: '.stick', look: '.pad', jump: '[data-hold="jump"]', swing: '[data-hold="grip"]',
        release: '[data-hold="grip"]', chain: '[data-hold="grip"]', dive: '[data-hold="dive"]',
        zip: '[data-hold="jump"]', wall: null
      }
      const sel = map[id]
      return sel ? document.querySelector(TOUCH_CONTROLS + ' ' + sel) : null
    }
    return document.querySelector('.ink-route .map') || document.querySelector(TOUCH_CONTROLS)
  }

  function show() {
    if (!overlay) return
    const s = STEPS[step]
    const dots = overlay.dots.children
    for (let i = 0; i < dots.length; i++) dots[i].classList.toggle('dash-tut-dot-active', i <= step)
    overlay.msg.textContent = s.text
    overlay.hint.innerHTML = touchDevice()
      ? `Use <b>${s.touch}</b>`
      : `Press <b>${s.key}</b>`
    overlay.progress.textContent = `STEP ${step + 1} / ${STEPS.length}`
    const target = ringTarget(s.id)
    const card = overlay.root.querySelector('.dash-tut-card')?.getBoundingClientRect()
    if (target) {
      const r = target.getBoundingClientRect()
      const under = card && !(r.right < card.left || r.left > card.right || r.bottom < card.top || r.top > card.bottom)
      // A target with no size, or one behind the card, gets no ring: the
      // text stays clear.
      if (r.width < 8 || r.height < 8 || under || r.top < 0) {
        overlay.ring.style.display = 'none'
      } else {
        overlay.ring.style.display = 'block'
        overlay.ring.style.left = (r.left + r.width / 2 - 20) + 'px'
        overlay.ring.style.top = (r.top + r.height / 2 - 20) + 'px'
        overlay.ring.style.width = Math.max(46, r.width + 12) + 'px'
        overlay.ring.style.height = Math.max(46, r.height + 12) + 'px'
      }
    } else {
      overlay.ring.style.display = 'none'
    }
  }

  function reward() {
    try { audio.gesture() } catch {}
    try { if (state?.haptics && state?.pulse && !reduced()) state.pulse() } catch {}
  }

  function finish() {
    try { localStorage.setItem(TUT_KEY, 'done') } catch {}
    clearOverlay()
    active = false
    document.body.classList.remove('dash-tut')
    toast?.('Tutorial complete. Third person is the default view.', 2800)
    onExit?.()
  }

  function exit() {
    clearOverlay()
    active = false
    document.body.classList.remove('dash-tut')
    toast?.('Tutorial closed', 1200)
    onExit?.()
  }

  function start() {
    if (active) return
    if (!game?.motor || !game?.lens) { toast?.('Tutorial needs the game view', 1800); return }
    active = true
    step = 0
    sawSwing = false
    catches = 0
    skipped = false
    rememberHome()
    returnHome()
    lastYaw = game.lens.yaw || 0
    onEnter?.()
    document.body.classList.add('dash-tut')
    overlay = buildOverlay()
    show()
  }

  // What the game is doing, from the same signals the HUD uses.
  function read() {
    try {
      const l = game.listen()
      const a = game.motor.action || {}
      return {
        x: l.x, z: l.z, y: l.y, yaw: l.yaw ?? game.lens.yaw,
        mode: a.mode || l.mode, vy: l.vy ?? game.motor.velocity.y,
        swing: !!a.anchor, zip: a.move === 'zip', wall: a.mode === 'wall'
      }
    } catch { return null }
  }

  function stepped(cv) {
    if (step === 0) return Math.hypot(cv.x - home.p[0], cv.z - home.p[2]) > 5
    if (step === 1) {
      const d = Math.abs((cv.yaw ?? 0) - lastYaw)
      if (d > 0.4) return true
      return false
    }
    if (step === 2) return cv.mode === 'jump' || (cv.mode === 'air' && cv.vy > 2)
    if (step === 3) return cv.swing
    if (step === 4) {
      if (cv.swing) sawSwing = true
      return sawSwing && !cv.swing && cv.mode === 'air'
    }
    if (step === 5) {
      if (cv.swing && !sawSwing) { sawSwing = true; catches++ }
      else if (!cv.swing) sawSwing = false
      return catches >= 2
    }
    if (step === 6) return cv.mode === 'air' && cv.vy < -6
    if (step === 7) return cv.zip
    if (step === 8) return cv.wall
    return false
  }

  function next() {
    step += 1
    lastYaw = game.lens.yaw || lastYaw
    sawSwing = false
    if (step >= STEPS.length) return finish()
    // Keep the swing steps reachable: return to the start for swing practice.
    if (step === 3) returnHome()
    show()
  }

  function tick() {
    if (!active || !overlay) return
    const cv = read()
    if (!cv) return
    if (cv.y < -40) returnHome()
    if (skipped) { skipped = false; reward(); next() }
    else if (stepped(cv)) { reward(); next() }
    else { show() }
  }

  return {
    get active() { return active },
    get done() { return !active && tutorialDone() },
    start,
    exit,
    tick
  }
}

// A small celebration for callers that want one later.
export function tutorialConfetti(scene) {
  if (!scene) return null
  const group = new THREE.Group()
  group.name = 'Tutorial confetti'
  const mat = new THREE.MeshBasicMaterial({ color: 0xffbd75, transparent: true, opacity: 0.8, depthWrite: false })
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.8), mat)
    m.position.set((Math.random() - .5) * 6, Math.random() * 3, (Math.random() - .5) * 6)
    m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3)
    group.add(m)
  }
  scene.add(group)
  return group
}
