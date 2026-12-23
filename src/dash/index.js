// DashSwing layer: title menu, settings, audio switcher, cutscenes,
// subtitles, story + roam missions, NPCs, map, HUD markers, debug overlay
// and the loading slideshow. Everything uses the game's existing theme.
import './dash.css'
import * as THREE from 'three'
import { createDashAudio } from './audio.js'
import { createCinema } from './cinema.js'
import { createVoice } from './voice.js'
import { createMissions, nextStory, storyUnlocked, storyDone, roamDone, storyComplete } from './missions.js'
import { STORY as STORY_DEFS, ROAM, NPCS, TIPS, LINES, SPEAKERS, ACTS } from './data.js'
import { TIERS, TIER_ORDER, modeOf, tierOfMode } from './tiers.js'
import { setting, setSetting, state as saveState, write as saveWrite, tierName } from './save.js'
import { footprints } from '../game/routes/minimap.js'
import { createTutorial } from './tutorial.js'
import { createThieves } from './thieves.js'
import { createAds } from './ads.js'
import { createCircles } from './circles.js'
import { loadThiefModel, loadFlagModel, loadBenchModel } from './assets.js'
import { snapTargets } from './targets.js'
// ---------------------------------------------------------------------------
// Loading screen: real in-game screenshots (assets/loading) + rotating tips.
// ---------------------------------------------------------------------------
const LOAD_SHOTS = (() => {
  try {
    const mods = import.meta.glob('../../assets/loading/*.{jpg,jpeg,png,webp}', { eager: true, import: 'default', query: '?url' })
    return Object.keys(mods).sort().map(k => mods[k])
  } catch { return [] }
})()

function initLoading() {
  const dawn = document.getElementById('dawn')
  if (!dawn) return
  const shots = document.getElementById('dawn-shots'), tip = document.getElementById('dawn-tip')
  if (shots && LOAD_SHOTS.length) {
    shots.replaceChildren(...LOAD_SHOTS.map((src, i) => {
      const node = document.createElement('div')
      node.className = `shot${i === 0 ? ' on' : ''}`
      node.dataset.src = src
      return node
    }))
    const nodes = [...shots.children]
    let at = 0
    nodes[0].style.backgroundImage = `url("${nodes[0].dataset.src}")`
    setInterval(() => {
      if (!nodes.length || dawn.classList.contains('ready') || !document.body.contains(shots)) return
      const previous = nodes[at]
      previous.classList.remove('on')
      at = (at + 1) % nodes.length
      const next = nodes[at]
      next.style.backgroundImage = `url("${next.dataset.src}")`
      next.classList.add('on')
      setTimeout(() => {
        if (!previous.classList.contains('on')) previous.style.removeProperty('background-image')
      }, 1500)
    }, 5200)
  }
  if (tip) {
    let i = Math.floor(Math.random() * TIPS.length)
    const set = () => { if (!dawn.classList.contains('ready')) tip.textContent = 'TIP · ' + TIPS[i % TIPS.length] }
    set()
    setInterval(() => { i++; set() }, 6000)
  }
}
initLoading()

// ---------------------------------------------------------------------------
const SUB_SPEAKER = who => SPEAKERS[who] || { name: who, color: '#ffedcf', filter: '' }
const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n }

export function createDash({ ctx, game, ui, state, actions, sound, gfx, low, mapName, wardrobe, tutorial }) {
  const { npcs: placedNPCs } = snapTargets(ctx)
  const root = el('div', 'dash-layer')
  root.id = 'dash-layer'
  document.body.append(root)

  // ---- Cinematic layer ----
  const cinemaRoot = el('div')
  cinemaRoot.id = 'dash-cinema'
  document.body.append(cinemaRoot)
  const audio = createDashAudio(sound, text => toast(text))
  const voice = createVoice()
  const cinema = createCinema({
    root: cinemaRoot,
    onStart: () => { clearEnemyMeshes?.(); clearCollectible?.() },
    onEnd: () => { applySubOptions(); audio.duck(false); voice.stop() },
    onLine: (line, id) => {
      audio.duck(true)
      if (id === 'open.1') voice.play(id)
      else if (!id?.startsWith('open.')) voice.play(id)
    }
  })

  let reduced = !!setting('reducedMotion', false)
  function applyReduced() { document.body.classList.toggle('dash-reduced', reduced) }
  function applyMinimap() { document.body.classList.toggle('dash-map-off', !setting('minimap', true)) }
  function applySubOptions() {
    cinema.options({ size: setting('subSize', 'medium'), bg: setting('subBg', true), names: setting('subNames', true) })
  }
  applyReduced(); applySubOptions(); applyMinimap()

  // -------------------------------------------------------------------------
  // HUD
  // -------------------------------------------------------------------------
  const hud = el('div')
  hud.id = 'dash-hud'
  hud.innerHTML = `
    <div class="quest" hidden>
      <div class="qbar"></div>
      <div class="qbody">
        <div class="qtop"><div class="tag"></div><div class="dist"></div></div>
        <div class="name"></div><div class="goal"></div>
      </div>
    </div>
    <button class="prompt" type="button" hidden><kbd>X</kbd><span></span></button>
    <div class="toast" role="status" aria-live="polite"></div>
    <div class="way" hidden>
      <svg class="arrow" viewBox="0 0 26 26"><path d="M13 2l9 20-9-5-9 5z" fill="#ffbd75" stroke="#161328" stroke-width="2"/></svg>
      <div class="pin"><svg viewBox="0 0 34 34">
        <path class="pulse" d="M17 1l6 10h-4v9h-4v-9h-4z" fill="#ffbd75"/>
        <circle cx="17" cy="25" r="4.5" fill="none" stroke="#ffedcf" stroke-width="2"/>
        <circle cx="17" cy="25" r="1.8" fill="#ff5367"/>
      </svg></div>
      <div class="far"></div>
    </div>
    <div class="aura" hidden><span>AURA</span><b>0</b></div>
    <div class="combat" hidden>
      <div class="combat-line"><span class="hearts" role="meter" aria-label="Mission health" aria-valuemin="0" aria-valuemax="3"></span><span class="combat-note"></span></div>
      <div class="charge"><b></b></div>
      <small>Jump or swing clear · X strike</small>
    </div>
    <div class="blueway" hidden><svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="7" fill="none" stroke="#4bd6ff" stroke-width="2.4"/><circle cx="13" cy="13" r="2.4" fill="#eaffff"/></svg><em></em></div>
    <div class="mapdots"></div>
    <div class="hintline"></div>
    <div class="swingglitch" aria-hidden="true"></div>
    <div class="vignette-hit"></div>`
  document.body.append(hud)
  const qBox = hud.querySelector('.quest'), qTag = hud.querySelector('.quest .tag'), qName = hud.querySelector('.quest .name'),
    qGoal = hud.querySelector('.quest .goal'), qDist = hud.querySelector('.quest .dist'),
    promptEl = hud.querySelector('.prompt'), promptTxt = promptEl.querySelector('span'),
    toastEl = hud.querySelector('.toast'), wayEl = hud.querySelector('.way'), wayPin = wayEl.querySelector('.pin'),
    wayArrow = wayEl.querySelector('.arrow'), wayFar = wayEl.querySelector('.far'),
    dotsLayer = hud.querySelector('.mapdots'), hintEl = hud.querySelector('.hintline'), hitEl = hud.querySelector('.vignette-hit'),
    auraEl = hud.querySelector('.aura'), auraNum = auraEl.querySelector('b'),
    combatEl = hud.querySelector('.combat'), combatHearts = combatEl.querySelector('.hearts'),
    combatNote = combatEl.querySelector('.combat-note'), combatCharge = combatEl.querySelector('.charge b'),
    combatHint = combatEl.querySelector('small'),
    blueWay = hud.querySelector('.blueway'), blueWayTxt = blueWay.querySelector('em')
  const wayVec = new THREE.Vector3()
  let toastTimer = 0
  function toast(text, ms = 2400) {
    toastEl.textContent = text
    toastEl.classList.add('show')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms)
  }
  function hint(text, ms = 2600) {
    if (reduced) return
    hintEl.textContent = text
    hintEl.classList.add('show')
    clearTimeout(hintEl._t)
    hintEl._t = setTimeout(() => hintEl.classList.remove('show'), ms)
  }
  function hitFlash() {
    hitEl.classList.add('hit')
    setTimeout(() => hitEl.classList.remove('hit'), 70)
  }

  // -------------------------------------------------------------------------
  // Title menu
  // -------------------------------------------------------------------------
  const title = el('div')
  title.id = 'dash-title'
  const webBg = `<svg class="web-bg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g>${[[1600, 40, 900, 860], [1600, 40, 520, 860], [1600, 40, 980, 420], [1600, 40, 1240, 720], [1600, 40, 300, 420], [1600, 40, 760, 120], [1600, 40, 1400, 360]].map(([x0, y0, x1, y1]) => `<path d="M${x0} ${y0} L${x1} ${y1}"/>`).join('')}
      ${[120, 230, 340, 450, 560, 670, 780].map(r => `<path d="M${1600 - r} ${40 + r * .18} Q${1600 - r * .82} ${40 + r * .5} ${1600 - r * .62} ${40 + r * .86}"/>`).join('')}</g>
  </svg>`
  title.innerHTML = `${webBg}
    <div class="char-bg" aria-hidden="true"></div>
    <div class="brand">
      <div class="kicker">LH Games presents</div>
      <h1 class="neon" data-text="DASHSWING"><span class="neon-main">DASH<b>SWING</b></span></h1>
      <div class="tag">A painted city at dusk</div>
    </div>
    <nav>
      <button class="dash-btn main" data-title="story" type="button"><span>Story Mode</span><small>8-chapter campaign</small></button>
      <button class="dash-btn main" data-title="new" type="button"><span>New Game</span></button>
      <button class="dash-btn main" data-title="continue" type="button" hidden><span>Continue</span><small></small></button>
      <button class="dash-btn" data-title="settings" type="button"><span>Settings</span></button>
      <button class="dash-btn" data-title="tutorial" type="button"><span>Tutorial</span></button>
      <button class="dash-btn" data-title="credits" type="button"><span>Credits</span></button>
    </nav>
    <div class="hero-line">“The city doesn't sleep. It swings.”</div>
    <div class="title-fx" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="--x:${(i * 7.3 + 4) % 96}vw;--s:${3 + (i % 4) * 2}px;--d:${8 + (i % 5) * 2.4}s;--dl:${-i * 1.7}s"></i>`).join('')}</div>`
  // Title uses no image/UI artwork; keep the live painted city as the
  // background and avoid image-based menu surfaces.
  title.style.removeProperty('--portrait')
  document.body.append(title)
  let titleOpen = true
  const continueBtn = title.querySelector('[data-title="continue"]')
  const storyBtn = title.querySelector('[data-title="story"]')
  function paintTitle() {
    const s = saveState()
    const complete = storyComplete()
    const continuingStory = s.story.last === 'story' && !complete
    storyBtn.querySelector('span').textContent = complete ? 'Replay Story' : 'Story Mode'
    storyBtn.querySelector('small').textContent = complete ? 'Play all chapters again' : '8-chapter campaign'
    const played = continuingStory || s.story.last === 'hunt' || s.story.last === 'roam' || (s.aura || 0) > 0
    continueBtn.hidden = !played
    continueBtn.querySelector('span').textContent = continuingStory ? 'Continue Story' : 'Continue'
    continueBtn.querySelector('small').textContent = continuingStory ? (nextStory()?.title || 'Campaign') : 'Thief hunt'
  }
  paintTitle()

  // The tutorial owns its overlay and reads the same live signals as the HUD.
  // Interstitial ads: every 300 s of active play. Never over the title, a
  // cutscene, a settings sheet or the pause card.
  const ads = createAds({
    toast,
    isBlocked: () => blocking() || !!state.paused || !!ui.hide,
    pause: () => { try { if (!state.paused) actions.togglePause?.() } catch {} },
    resume: () => { try { if (state.paused) actions.togglePause?.() } catch {} }
  })

  const tut = createTutorial({
    ctx, game, state, audio, toast,
    isReduced: () => reduced,
    onEnter: () => closeTitle(),
    onExit: () => openTitle()
  })

  function closeTitle() {
    if (!titleOpen) return
    titleOpen = false
    document.body.classList.add('dash-playing')
    title.classList.add('leaving')
    setTimeout(() => { title.hidden = true }, 500)
    audio.gesture()
  }
  function openTitle() {
    titleOpen = true
    title.hidden = false
    title.classList.remove('leaving')
    paintTitle()
  }

  // -------------------------------------------------------------------------
  // Settings modal, credits modal, map modal
  // -------------------------------------------------------------------------
  const settingsModal = el('div', 'dash-modal')
  settingsModal.id = 'dash-settings'
  settingsModal.hidden = true
  settingsModal.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="dash-settings-h">
      <h2 id="dash-settings-h">Game <span>Settings</span></h2>
      <div class="sub">Changes apply at once and are saved in this browser.</div>
      <h3>Audio</h3>
      <div class="dash-row"><div class="lbl">Soundtrack<small>Choose the game's score or a song</small></div>
        <div class="dash-choice" data-set="soundtrack">
          <button type="button" data-track="default">Default Soundtrack</button>
          <button type="button" data-track="sunflower">Theme Song</button>
          <button type="button" data-track="invincible">DEAF KEV - Invincible</button>
        </div></div>
      <div class="dash-row"><div class="lbl">Master volume</div><label class="dash-slider"><input type="range" min="0" max="100" data-vol="master"><output></output></label></div>
      <div class="dash-row"><div class="lbl">Music volume</div><label class="dash-slider"><input type="range" min="0" max="100" data-vol="music"><output></output></label></div>
      <div class="dash-row"><div class="lbl">Sound effects volume</div><label class="dash-slider"><input type="range" min="0" max="100" data-vol="sfx"><output></output></label></div>
      <h3>Graphics</h3>
      <div class="dash-tiers" data-set="tier">${TIER_ORDER.map(t => `<button type="button" class="dash-choice-btn" data-tier="${t}"><b>${TIERS[t].name}</b><small>${TIERS[t].shadows}</small></button>`).join('')}</div>
      <div class="dash-row"><div class="lbl">Brightness<small>Lift dark streets to suit your screen</small></div><label class="dash-slider"><input type="range" min="80" max="160" data-brightness><output></output></label></div>
      <div class="dash-row"><div class="lbl">Motion blur<small>Adjust the strength of the speed trail</small></div><label class="dash-slider"><input type="range" min="0" max="100" data-motion-blur><output></output></label></div>
      <h3>Interface</h3>
      <div class="dash-row"><div class="lbl">Minimap<small>Show the corner map in play</small></div><div class="dash-choice" data-set="minimap">
        <button type="button" data-on="1">On</button><button type="button" data-on="0">Off</button></div></div>
      <div class="dash-row"><div class="lbl">Character<small>Open outfit and character choices</small></div><div class="dash-choice">
        <button type="button" data-character-customize="open">Customize character</button></div></div>
      <div class="dash-row"><div class="lbl">Character presets<small>Ad-unlocked saved loadouts</small></div><div class="dash-choice">
        <button type="button" data-preset="save">Save current preset</button><button type="button" data-preset="load">Load preset</button><button type="button" data-preset="unlock">Watch ad to unlock</button></div></div>
      <div class="dash-row"><div class="lbl">Controls<small>Remap jump, swing and dive</small></div>
        <label>Jump <select data-control="jump"><option value="Space">Space</option><option value="KeyK">K</option><option value="KeyJ">J</option></select></label>
        <label>Swing <select data-control="grip"><option value="KeyE">E</option><option value="KeyL">L</option><option value="KeyI">I</option></select></label>
        <label>Dive <select data-control="dive"><option value="KeyQ">Q</option><option value="KeyM">M</option><option value="KeyN">N</option></select></label></div>
      <h3>Subtitles</h3>
      <div class="dash-row"><div class="lbl">Size</div><div class="dash-choice" data-set="subSize">
        <button type="button" data-size="small">Small</button><button type="button" data-size="medium">Medium</button><button type="button" data-size="large">Large</button></div></div>
      <div class="dash-row"><div class="lbl">Backing plate</div><div class="dash-choice" data-set="subBg">
        <button type="button" data-on="1">On</button><button type="button" data-on="0">Off</button></div></div>
      <div class="dash-row"><div class="lbl">Speaker names</div><div class="dash-choice" data-set="subNames">
        <button type="button" data-on="1">On</button><button type="button" data-on="0">Off</button></div></div>
      <h3>Accessibility &amp; tools</h3>
      <div class="dash-row"><div class="lbl">Reduced motion<small>Fewer UI and loading animations</small></div><div class="dash-choice" data-set="reducedMotion">
        <button type="button" data-on="1">On</button><button type="button" data-on="0">Off</button></div></div>
      <div class="dash-row"><div class="lbl">Debug overlay<small>FPS, draw calls, culled meshes</small></div><div class="dash-choice" data-set="debug">
        <button type="button" data-on="1">On</button><button type="button" data-on="0">Off</button></div></div>
      <h3>Camera</h3>
      <div class="dash-row"><div class="lbl">View<small>Third person is the default</small></div><div class="dash-choice" data-set="camera">
        <button type="button" data-on="0">Third person</button><button type="button" data-on="1">First person</button></div></div>
      <div class="dash-row"><div class="lbl">Field of view<small>How wide the camera sees</small></div>
        <label class="dash-slider"><input type="range" min="40" max="120" data-fov><output></output></label></div>
      <div class="dash-actions">
        <button class="dash-btn" type="button" data-settings="reset">Reset defaults</button>
        <button class="dash-btn primary" type="button" data-settings="close">Close</button>
      </div>
    </div>`
  document.body.append(settingsModal)

  const creditsModal = el('div', 'dash-modal dash-credits')
  creditsModal.id = 'dash-credits'
  creditsModal.hidden = true
  creditsModal.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="dash-credits-h">
      <h2 id="dash-credits-h">Dash<span>Swing</span> · Credits</h2>
      <div class="sub">A free browser game in a painted city at dusk.</div>
      <h3>Game</h3>
      <p>Design, code, shaders, city generation and audio synthesis: original project (MIT License). DashSwing upgrade layer: same project, MIT License.</p>
      <h3>Music</h3>
      <p>Default soundtrack: synthesized for the game (no samples). Theme Song: supplied by the project owner. Invincible: DEAF KEV (NCS Release), supplied with the project.</p>
      <h3>Characters</h3>
      <p>Rose, Mara Quill, Lowlight and all story characters are original to DashSwing. Base character rigs (Renderpeople, not included in this repository) remain under their publisher's license.</p>
      <h3>Data &amp; libraries</h3>
      <p>Island tiles: NYC Open Data, City of New York Terms of Use. Three.js (MIT), Vite (MIT), Barlow / Barlow Condensed fonts (SIL OFL), meshoptimizer (MIT). Kai's head: ICT Face Model (MIT). Refused-words list: LDNOOBW (CC BY 4.0).</p>
      <h3>External art assets</h3>
      <p>Imported models: Thief by UB artist (Sketchfab, CC BY 4.0), Flag of Nepal by TBnNepal (Sketchfab, CC BY 4.0), Modular Street Seating by Stuart Attenborrow (Poly Haven, CC0). See CREDITS.md for links.</p>
      <div class="dash-actions"><button class="dash-btn primary" type="button" data-credits="close">Close</button></div>
    </div>`
  document.body.append(creditsModal)

  const mapModal = el('div', 'dash-modal')
  mapModal.id = 'dash-map'
  mapModal.hidden = true
  mapModal.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="dash-map-h">
      <h2 id="dash-map-h">City <span>Map</span></h2>
      <div class="sub">Drag to pan, wheel or pinch to zoom, click the map to set a custom waypoint. Markers show the active story objective, blue circles, thieves, NPCs and your waypoint.</div>
      <div class="mapwrap" tabindex="0"><canvas></canvas></div>
      <div class="maplegend">
        <span><i style="background:#4bd6ff"></i>Blue circle</span>
        <span><i style="background:#ff5367"></i>Thief</span>
        <span><i style="background:#ff8f7c"></i>Story objective</span>
        <span><i style="background:#ffedcf"></i>NPC</span>
        <span><i style="background:#fff;box-shadow:0 0 0 1px #ff5367"></i>Your waypoint</span>
        <span><i style="background:#ffbd75"></i>Player</span>
      </div>
      <div class="mapbar">
        <button class="dash-btn" type="button" data-map="here">Center on me</button>
        <button class="dash-btn" type="button" data-map="clear">Clear waypoint</button>
        <button class="dash-btn primary" type="button" data-map="close">Close</button>
      </div>
      <div class="mission-list"></div>
    </div>`
  document.body.append(mapModal)

  // Track last story mode / roam for Continue.
  const modeState = { mode: null } // 'story' | 'roam'
  let newGameMovementAudio = false

  // ---- Settings painting ----
  const modalOpen = () => !settingsModal.hidden || !creditsModal.hidden || !mapModal.hidden
  let settingsFromTitle = false
  let settingsReturnToPause = false
  function paintSettings() {
    const track = audio.track
    for (const b of settingsModal.querySelectorAll('[data-track]')) b.setAttribute('aria-pressed', String(b.dataset.track === track))
    const vols = audio.volumes
    for (const input of settingsModal.querySelectorAll('[data-vol]')) {
      const v = Math.round((vols[input.dataset.vol] ?? .9) * 100)
      input.value = v
      input.parentElement.querySelector('output').textContent = v + '%'
    }
    const tier = gfx.quality.mode === 'auto' ? tierName() : tierOfMode(gfx.quality.mode, gfx.quality.tier)
    for (const b of settingsModal.querySelectorAll('[data-tier]')) b.setAttribute('aria-pressed', String(b.dataset.tier === tier))
    const set = (sel, val) => { for (const b of settingsModal.querySelectorAll(sel)) b.setAttribute('aria-pressed', String(b.dataset.on === String(val))) }
    set('[data-set="subBg"] [data-on]', setting('subBg', true) ? '1' : '0')
    set('[data-set="subNames"] [data-on]', setting('subNames', true) ? '1' : '0')
    set('[data-set="reducedMotion"] [data-on]', reduced ? '1' : '0')
    set('[data-set="debug"] [data-on]', setting('debug', false) ? '1' : '0')
    set('[data-set="camera"] [data-on]', setting('camFirst', false) ? '1' : '0')
    const blurInput = settingsModal.querySelector('[data-motion-blur]')
    if (blurInput) {
      blurInput.value = Math.round(setting('motionBlurStrength', .55) * 100)
      blurInput.parentElement.querySelector('output').textContent = blurInput.value + '%'
    }
    const brightnessInput = settingsModal.querySelector('[data-brightness]')
    if (brightnessInput) {
      brightnessInput.value = Math.round(setting('brightness', 120))
      brightnessInput.parentElement.querySelector('output').textContent = brightnessInput.value + '%'
    }
    set('[data-set="minimap"] [data-on]', setting('minimap', true) ? '1' : '0')
    const fovInput = settingsModal.querySelector('[data-fov]')
    if (fovInput) {
      fovInput.value = setting('fov', 80)
      const out = fovInput.parentElement.querySelector('output')
      if (out) out.textContent = Math.round(setting('fov', 80)) + '°'
    }
    const size = setting('subSize', 'medium')
    for (const b of settingsModal.querySelectorAll('[data-size]')) b.setAttribute('aria-pressed', String(b.dataset.size === size))
    const map = (() => { try { return JSON.parse(setting('controlMap', '{}')) } catch { return {} } })()
    for (const select of settingsModal.querySelectorAll('[data-control]')) {
    if (map[select.dataset.control]) select.value = map[select.dataset.control]
    }
  }
  function openSettings(fromTitle = false) {
    settingsFromTitle = fromTitle
    settingsReturnToPause = !fromTitle && !!state.paused
    if (settingsReturnToPause) actions.togglePause?.()
    creditsModal.hidden = true
    mapModal.hidden = true
    settingsModal.hidden = false
    paintSettings()
    audio.gesture()
    const sheet = settingsModal.querySelector('.sheet')
    sheet.scrollTop = 0
    settingsModal.querySelector('[data-settings="close"]').focus({ preventScroll: true })
    sheet.scrollTop = 0
  }
  function closeSettings() {
    settingsModal.hidden = true
    if (settingsReturnToPause) {
      settingsReturnToPause = false
      if (!titleOpen) actions.togglePause?.()
    }
    if (settingsFromTitle && titleOpen) title.querySelector('[data-title="settings"]').focus()
    else if (!titleOpen) ui.menu?.card && document.querySelector('.ink-controls [data-do="resume"]')?.focus()
  }
  function applyTier(tier) {
    const mode = modeOf(tier)
    try { localStorage.setItem('swing-quality', mode === 'auto' ? 'high' : mode) } catch {}
    setSetting('tierChosen', true)
    try { gfx.quality.setMode(mode === 'auto' ? 'auto' : mode) } catch {}
    paintSettings()
    toast('Graphics: ' + TIERS[tier].name)
  }

  // Settings events
  settingsModal.addEventListener('click', e => {
    const t = e.target.closest('button')
    if (!t) { if (e.target === settingsModal) closeSettings(); return }
    audio.gesture()
    if (t.dataset.preset === 'unlock') {
      const bridge = globalThis.DashAdMob || globalThis.DashAdNetwork
      Promise.resolve(bridge?.showRewarded ? bridge.showRewarded({ placement: 'character-preset', adUnitId: 'ca-app-pub-2017814965503508/1960996965' }) : true).then(ok => {
        if (!ok) return
        setSetting('presetUnlocked', true)
        toast('Character preset slot unlocked', 2200)
      })
      return
    }
    if (t.dataset.preset === 'save') {
      if (!setting('presetUnlocked', false)) { toast('Watch the ad to unlock a preset slot', 2200); return }
      setSetting('characterPreset', JSON.stringify({ person: wardrobe.person?.id || 'rook', outfit: wardrobe.worn?.id || 'default', web: wardrobe.web?.id || 'default' }))
      toast('Character preset saved', 1800)
      return
    }
    if (t.dataset.preset === 'load') {
      try {
        const preset = JSON.parse(setting('characterPreset', 'null'))
        if (preset) toast('Preset: ' + preset.person + ' · ' + preset.outfit, 2200)
      } catch {}
      return
    }
    if (t.dataset.track) { audio.setTrack(t.dataset.track, true); paintSettings(); return }
    if (t.dataset.tier) { applyTier(t.dataset.tier); return }
    if (t.dataset.size) { setSetting('subSize', t.dataset.size); applySubOptions(); paintSettings(); return }
    if (t.dataset.characterCustomize) {
      closeSettings()
      setTimeout(() => actions.character?.(), 120)
      toast('Character customization', 1400)
      return
    }
    if (t.dataset.on != null) {
      const group = t.closest('[data-set]').dataset.set
      const val = t.dataset.on === '1'
      if (group === 'reducedMotion') { reduced = val; setSetting('reducedMotion', val); applyReduced() }
      else if (group === 'camera') {
        setSetting('camFirst', val)
        try { game.lens.first = val } catch {}
        toast(val ? 'Camera: first person' : 'Camera: third person')
      }
      else if (group === 'minimap') { setSetting('minimap', val); applyMinimap() }
      else if (group === 'debug') { setSetting('debug', val); debugEl.hidden = !val }
      else { setSetting(group, val); applySubOptions() }
      paintSettings(); return
    }
    if (t.dataset.settings === 'close') return closeSettings()
    if (t.dataset.settings === 'reset') {
      for (const k of ['volMaster', 'volMusic', 'volSfx', 'soundtrack', 'subSize', 'subBg', 'subNames', 'reducedMotion', 'debug', 'debugPersist', 'fov', 'camFirst', 'motionBlur', 'motionBlurStrength', 'brightness', 'minimap']) {
        delete saveState().settings[k]
      }
      saveWrite()
      audio.setVolumes({ master: .9, music: .85, sfx: .9 }); audio.setTrack('default')
      try { ctx.setExposure?.(1.2) } catch {}
      reduced = false; applyReduced(); applySubOptions(); paintSettings()
      return
    }
    if (e.target === creditsModal) closeCredits()
  })
  settingsModal.addEventListener('input', e => {
    const brightness = e.target.closest('[data-brightness]')
    if (brightness) {
      const percent = Math.max(80, Math.min(160, Number(brightness.value) || 120))
      setSetting('brightness', percent)
      brightness.parentElement.querySelector('output').textContent = percent + '%'
      try { ctx.setExposure?.(percent / 100) } catch {}
      return
    }
    const blur = e.target.closest('[data-motion-blur]')
    if (blur) {
      const strength = Number(blur.value) / 100
      setSetting('motionBlurStrength', strength)
      setSetting('motionBlur', strength > 0)
      blur.parentElement.querySelector('output').textContent = blur.value + '%'
      try { ctx.setMotionBlur?.(strength) } catch {}
      return
    }
    const control = e.target.closest('[data-control]')
    if (control) {
      let map = {}
      try { map = JSON.parse(setting('controlMap', '{}')) } catch {}
      map[control.dataset.control] = control.value
      setSetting('controlMap', JSON.stringify(map))
      return
    }
    const fov = e.target.closest('[data-fov]')
    if (fov) {
      const v = Math.max(40, Math.min(120, Number(fov.value) || 80))
      setSetting('fov', v)
      fov.parentElement.querySelector('output').textContent = Math.round(v) + '°'
      try { game.lens.userFov = v } catch {}
      return
    }
    const input = e.target.closest('[data-vol]')
    if (!input) return
    const v = Number(input.value) / 100
    audio.setVolumes({ [input.dataset.vol]: v })
    input.parentElement.querySelector('output').textContent = Math.round(v * 100) + '%'
  })
  function openCredits() { settingsModal.hidden = true; mapModal.hidden = true; creditsModal.hidden = false; creditsModal.querySelector('[data-credits="close"]').focus() }
  function closeCredits() { creditsModal.hidden = true; if (titleOpen) title.querySelector('[data-title="credits"]').focus() }
  creditsModal.addEventListener('click', e => {
    if (e.target === creditsModal || e.target.closest('[data-credits="close"]')) closeCredits()
  })

  // -------------------------------------------------------------------------
  // Full map
  // -------------------------------------------------------------------------
  const mapWrap = mapModal.querySelector('.mapwrap'), mapCanvas = mapModal.querySelector('canvas')
  const mapView = { x: 60, z: 0, scale: 0.35, drag: null, blocks: null }
  let mapReturnToPause = false
  let customWp = null
  function buildMapBlocks() {
    if (mapView.blocks) return
    try {
      // Manhattan keeps its towers (src/game/routes.js); the island city has
      // its collision shapes. Either gives footprints for the map.
      let blocks = ctx.towers?.length ? footprints(ctx.towers) : new Float32Array(0)
      if (!blocks.length) blocks = footprints(ctx.shapes || [])
      mapView.blocks = blocks
    } catch { mapView.blocks = new Float32Array(0) }
  }
  function mapPoints() {
    const pts = []
    for (const t of thieves.points) pts.push({ kind: 'thief', at: t.at, label: 'Thief', id: t.id })
    for (const c of circles.points) pts.push({ kind: 'circle', at: c.at, label: 'Blue circle', id: c.id })
    if (modeState.mode === 'story' && missions.active && missions.point) {
      pts.push({ kind: 'story', at: missions.point.at, label: missions.def?.title || 'Story objective', next: true })
    }
    for (const n of NPCS) pts.push({ kind: 'npc', at: n.at, label: n.name })
    if (customWp) pts.push({ kind: 'wp', at: [customWp[0], 0, customWp[1]], label: 'Waypoint' })
    return pts
  }
  function paintMap() {
    const W = mapWrap.clientWidth, H = mapWrap.clientHeight
    if (!W || !H) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    mapCanvas.width = Math.round(W * dpr); mapCanvas.height = Math.round(H * dpr)
    const c = mapCanvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.fillStyle = '#191632'; c.fillRect(0, 0, W, H)
    const s = mapView.scale, ox = W / 2 - mapView.x * s, oz = H / 2 - mapView.z * s
    // City blocks from the collision shapes, colored by height band.
    const blocks = mapView.blocks
    if (blocks && blocks.length) {
      for (let i = 0; i < blocks.length; i += 6) {
        const x = blocks[i], z = blocks[i + 1], w = blocks[i + 2], d = blocks[i + 3], yaw = blocks[i + 4], h = blocks[i + 5]
        const sx = ox + x * s, sz = oz + z * s, ww = w * 2 * s, dd = d * 2 * s
        if (sx + ww < -40 || sx - ww > W + 40 || sz + dd < -40 || sz - dd > H + 40) continue
        c.save(); c.translate(sx, sz); c.rotate(-yaw)
        c.fillStyle = h > 150 ? '#e896aa' : h > 80 ? '#b082be' : h > 30 ? '#8070a8' : '#5c5678'
        c.fillRect(-ww / 2, -dd / 2, ww, dd); c.restore()
      }
    }
    // Roads guide lines along the main avenue grid.
    c.strokeStyle = '#ffedcf14'; c.lineWidth = 1
    for (let gx = -400; gx <= 800; gx += 220) { c.beginPath(); c.moveTo(ox + gx * s, 0); c.lineTo(ox + gx * s, H); c.stroke() }
    for (let gz = -900; gz <= 700; gz += 220) { c.beginPath(); c.moveTo(0, oz + gz * s); c.lineTo(W, oz + gz * s); c.stroke() }
    // Markers
    const p = game.motor.position
    for (const pt of mapPoints()) {
      const px = ox + pt.at[0] * s, py = oz + pt.at[2] * s
      if (px < -20 || px > W + 20 || py < -20 || py > H + 20) continue
      c.save(); c.translate(px, py)
      if (pt.kind === 'thief') {
        c.fillStyle = '#ff5367'
        c.beginPath(); c.arc(0, 0, 5, 0, Math.PI * 2); c.fill()
        c.strokeStyle = '#fff3dc'; c.lineWidth = 1.5; c.stroke()
        c.restore(); continue
      }
      if (pt.kind === 'circle') {
        c.strokeStyle = '#4bd6ff'; c.lineWidth = 2.4
        c.beginPath(); c.arc(0, 0, 5.5, 0, Math.PI * 2); c.stroke()
        c.fillStyle = '#eaffff'; c.beginPath(); c.arc(0, 0, 1.6, 0, Math.PI * 2); c.fill()
        c.restore(); continue
      }
      if (pt.kind === 'story' || pt.kind === 'storyDone') {
        c.fillStyle = pt.done ? '#ff8f7c66' : '#ff8f7c'
        c.beginPath(); c.moveTo(0, -8); c.lineTo(8, 0); c.lineTo(0, 8); c.lineTo(-8, 0); c.closePath(); c.fill()
        if (pt.next) { c.strokeStyle = '#fff3dc'; c.lineWidth = 2; c.stroke() }
      } else if (pt.kind === 'roam') {
        c.fillStyle = pt.done ? '#5fe3cb55' : '#5fe3cb'
        c.beginPath(); c.arc(0, 0, 5, 0, Math.PI * 2); c.fill()
      } else if (pt.kind === 'npc') {
        c.fillStyle = '#ffedcf'; c.beginPath(); c.arc(0, 0, 3, 0, Math.PI * 2); c.fill()
      } else if (pt.kind === 'wp') {
        c.fillStyle = '#fff'; c.strokeStyle = '#ff5367'; c.lineWidth = 2
        c.beginPath(); c.arc(0, 0, 5, 0, Math.PI * 2); c.fill(); c.stroke()
      }
      c.restore()
    }
    // Player arrow
    const px = ox + p.x * s, pz = oz + p.z * s
    c.save(); c.translate(px, pz); c.rotate(-(game.motor.yaw || 0))
    c.fillStyle = '#ffbd75'; c.strokeStyle = '#161328'; c.lineWidth = 2
    c.beginPath(); c.moveTo(0, -11); c.lineTo(8, 8); c.lineTo(0, 3); c.lineTo(-8, 8); c.closePath(); c.fill(); c.stroke()
    c.restore()
    // Pin labels for nearest next story mission
    c.font = 'italic 800 13px "Barlow Condensed", sans-serif'
    for (const pt of mapPoints()) {
      if (pt.kind !== 'story' || !pt.next) continue
      const lx = Math.min(W - 130, Math.max(8, ox + pt.at[0] * s + 10)), ly = Math.min(H - 10, Math.max(16, oz + pt.at[2] * s - 6))
      const text = pt.label.toUpperCase()
      const tw = c.measureText(text).width + 12
      c.fillStyle = '#161328e0'; c.fillRect(lx, ly - 12, tw, 18)
      c.fillStyle = '#ffedcf'; c.fillText(text, lx + 6, ly + 1)
    }
  }
  function filterMap() {
    mapCanvas.style.display = 'block'
  }
  function paintMapList() {
    const list = mapModal.querySelector('.mission-list')
    list.innerHTML = ''
    const rows = []
    if (modeState.mode === 'hunt') {
      for (const t of thieves.points) rows.push({ title: '▲ Thief', sub: 'Fight for Aura' })
    } else if (modeState.mode === 'story' && missions.active) {
      rows.push({ title: '◆ ' + (missions.def?.title || 'Story objective'), sub: missions.label || 'Follow the beacon' })
    }
    for (const c of circles.points) rows.push({ title: '◇ Blue circle', sub: 'Collect to open web colours' })
    for (const n of NPCS) rows.push({ title: '◆ ' + n.name, sub: 'Talk to them' })
    if (!rows.length) rows.push({ title: 'The city is quiet', sub: 'Roam freely' })
    for (const it of rows) {
      const b = el('button', '', `<b>${it.title}</b>${it.sub}`)
      b.type = 'button'; b.disabled = true
      list.append(b)
    }
  }
  function openMap() {
    if (titleOpen || !mapModal.hidden) return
    mapReturnToPause = !!state.paused
    if (mapReturnToPause) actions.togglePause?.()
    if (!titleOpen) {
      if (saveState().story.last === 'story' && !modeState.mode) modeState.mode = 'story'
      mapModal.hidden = false
      buildMapBlocks()
      const p = game.motor.position
      mapView.x = p.x; mapView.z = p.z
      paintMapList()
      requestAnimationFrame(() => { paintMap(); mapCanvas.focus?.() })
      audio.gesture()
    }
  }
  function closeMap() {
    mapModal.hidden = true
    if (mapReturnToPause && !titleOpen) actions.togglePause?.()
    mapReturnToPause = false
    if (state.paused) document.querySelector('.ink-controls [data-do="resume"]')?.focus()
    else mapModal.querySelector('.mapwrap').focus?.()
  }
  {
    const wrap = mapWrap
    wrap.addEventListener('pointerdown', e => {
      mapView.drag = { x: e.clientX, y: e.clientY, vx: mapView.x, vz: mapView.z, moved: false }
      wrap.setPointerCapture?.(e.pointerId)
    })
    wrap.addEventListener('pointermove', e => {
      const d = mapView.drag
      if (!d) return
      const dx = e.clientX - d.x, dy = e.clientY - d.y
      if (Math.hypot(dx, dy) > 4) d.moved = true
      mapView.x = d.vx - dx / mapView.scale
      mapView.z = d.vz - dy / mapView.scale
      paintMap()
    })
    wrap.addEventListener('pointerup', e => {
      const d = mapView.drag; mapView.drag = null
      if (d && !d.moved) {
        const r = wrap.getBoundingClientRect()
        const W = r.width, H = r.height
        const wx = (e.clientX - r.left - W / 2) / mapView.scale + mapView.x
        const wz = (e.clientY - r.top - H / 2) / mapView.scale + mapView.z
        customWp = [wx, wz]
        toast('Waypoint set')
        paintMap()
      }
    })
    wrap.addEventListener('wheel', e => {
      e.preventDefault()
      const k = Math.exp(-e.deltaY * 0.0012)
      mapView.scale = Math.max(0.12, Math.min(1.6, mapView.scale * k))
      paintMap()
    }, { passive: false })
    mapModal.addEventListener('click', e => {
      const t = e.target.closest('[data-map]')
      if (e.target === mapModal) return closeMap()
      if (!t) return
      if (t.dataset.map === 'close') closeMap()
      else if (t.dataset.map === 'here') { const p = game.motor.position; mapView.x = p.x; mapView.z = p.z; paintMap() }
      else if (t.dataset.map === 'clear') { customWp = null; toast('Waypoint cleared'); paintMap() }
    })
  }

  // -------------------------------------------------------------------------
  // NPCs, enemies and collectibles in the 3D scene
  // -------------------------------------------------------------------------
  function makeFigure(look, scale = 1) {
    const g = new THREE.Group()
    const mat = c => new THREE.MeshBasicMaterial({ color: c })
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.62, 3, 8), mat(look.body))
    body.position.y = 1.05
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mat(look.head))
    head.position.y = 1.72
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.14, 10), mat(look.hat ?? look.body))
    hat.position.y = 1.9
    const legMat = mat(0x2a2540)
    const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.72, 7), legMat); l1.position.set(0.13, 0.36, 0)
    const l2 = l1.clone(); l2.position.x = -0.13
    const a1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.44, 3, 6), mat(look.body)); a1.position.set(0.36, 1.12, 0); a1.rotation.z = 0.22
    const a2 = a1.clone(); a2.position.x = -0.36; a2.rotation.z = -0.22
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 6, 12), mat(look.scarf ?? 0xff8f7c))
    scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.5
    g.add(body, head, hat, l1, l2, a1, a2, scarf)
    g.scale.setScalar(scale)
    return { group: g, head, body }
  }
  const npcs = placedNPCs.map(data => {
    const fig = makeFigure(data.look)
    // Keep every NPC on open ground, never inside a wall or a prop.
    const probe = { x: data.at[0], y: data.at[1], z: data.at[2] }
    const [nx, nz] = pushOut(probe)
    fig.group.position.set(nx, data.at[1], nz)
    fig.group.rotation.y = data.yaw || 0
    ctx.scene.add(fig.group)
    // A soft ground ring so the NPC reads as interactive in the world.
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 20), new THREE.MeshBasicMaterial({ color: 0xffbd75, transparent: true, opacity: 0.75, side: THREE.DoubleSide }))
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06
    fig.group.add(ring)
    return { ...data, at: [nx, data.at[1], nz], fig, ring }
  })

  // -----------------------------------------------------------------------
  // Landmarks: a Nepal flag in each city and one small stage with billboards
  // and a crowd. Kept simple and unlit so they stay cheap to draw.
  // -----------------------------------------------------------------------
  function nepalFlag(x, y, z, scale = 1) {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 5.6, 8),
      new THREE.MeshBasicMaterial({ color: 0xcabfa6 }))
    pole.position.y = 2.8
    const red = new THREE.MeshBasicMaterial({ color: 0xdc143c })
    const blue = new THREE.MeshBasicMaterial({ color: 0x003893 })
    const white = new THREE.MeshBasicMaterial({ color: 0xf7f2e8 })
    const pennant = (top, h, inset = 0) => {
      const shape = new THREE.Shape()
      shape.moveTo(0, top)
      shape.lineTo(1.55 - inset, top)
      shape.lineTo(0, top - h)
      shape.closePath()
      return new THREE.Mesh(new THREE.ShapeGeometry(shape), blue)
    }
    const shapeRed = (top, h) => {
      const shape = new THREE.Shape()
      shape.moveTo(0, top)
      shape.lineTo(1.4, top)
      shape.lineTo(0, top - h)
      shape.closePath()
      return new THREE.Mesh(new THREE.ShapeGeometry(shape), red)
    }
    const a1 = pennant(5.2, 2.4), a2 = pennant(2.8, 2.6)
    const r1 = shapeRed(5.08, 2.1), r2 = shapeRed(2.68, 2.3)
    for (const m of [a1, a2]) m.position.z = 0
    for (const m of [r1, r2]) m.position.z = .012
    const moon = new THREE.Mesh(new THREE.CircleGeometry(.22, 18), white)
    moon.position.set(.62, 4.35, .02)
    const sun = new THREE.Mesh(new THREE.CircleGeometry(.15, 14), white)
    sun.position.set(.55, 2.05, .02)
    g.add(pole, a1, a2, r1, r2, moon, sun)
    g.scale.setScalar(scale)
    ctx.scene.add(g)
    return g
  }
  // Poly Haven street benches (CC0) in both cities.
  loadBenchModel(model => {
    for (const at of [[128, -2, 398, .4], [225, 1, -114, -1.2], [90, 1, -260, 2.1], [-180, -2, 250, .9], [-268, 1, 190, -2.4], [292, 1, 60, 1.5]]) {
      const bench = model.clone(true)
      bench.position.set(at[0], at[1], at[2])
      bench.rotation.y = at[3]
      ctx.scene.add(bench)
    }
  })
  // The Sketchfab flag (CC BY) replaces the painted one once it has loaded.
  loadFlagModel(model => {
    for (const at of [[251, -4, -203], [-279, 1, 183]]) {
      const flag = model.clone(true)
      flag.position.set(at[0], at[1], at[2])
      flag.scale.setScalar(1.25)
      ctx.scene.add(flag)
    }
  })

  function makeLandmark(at) {
    const [x, y, z] = at
    const g = new THREE.Group()
    g.position.set(x, y, z)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(14, 1, 8),
      new THREE.MeshBasicMaterial({ color: 0x2a2348 }))
    deck.position.y = .5
    const back = new THREE.Mesh(new THREE.BoxGeometry(14, 7, .7),
      new THREE.MeshBasicMaterial({ color: 0x1b1733 }))
    back.position.set(0, 3.5, -3.6)
    // A painted billboard, drawn once into a canvas.
    const c = document.createElement('canvas')
    c.width = 1024; c.height = 512
    const q = c.getContext('2d')
    q.fillStyle = '#1b1733'; q.fillRect(0, 0, 1024, 512)
    q.fillStyle = '#ffbd75'; q.font = 'italic 900 132px "Barlow Condensed", sans-serif'
    q.fillText('DASHSWING', 38, 210)
    q.fillStyle = '#5fe3cb'; q.font = 'italic 800 58px "Barlow Condensed", sans-serif'
    q.fillText('LH GAMES — LIVE AT DUSK', 42, 296)
    q.fillStyle = '#ff8f7c'; q.fillRect(38, 330, 820, 12)
    q.fillStyle = '#ffedcf'; q.font = '500 36px Barlow, sans-serif'
    q.fillText('ROAM · HUNT · SWING', 42, 404)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    const board = new THREE.Mesh(new THREE.PlaneGeometry(12, 6),
      new THREE.MeshBasicMaterial({ map: tex }))
    board.position.set(0, 4.4, -3.2)
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffbd75 })
    const l1 = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 6, 8), lightMat)
    l1.position.set(-5.4, 3, 1.8); l1.rotation.z = .45
    const l2 = l1.clone(); l2.position.x = 5.4; l2.rotation.z = -.45
    g.add(deck, back, board, l1, l2)
    ctx.scene.add(g)
    // The crowd: simple figures in bright cloth, facing the stage.
    for (let i = 0; i < 8; i++) {
      const fig = makeFigure({ body: [0x3c5a78, 0x7a3c5a, 0x3c7a5f, 0x7a6a3c][i % 4], head: 0xc48b62, hat: 0x16121f }, .96)
      fig.group.position.set(x - 5 + (i % 4) * 3.2, y, z + 5.6 + Math.floor(i / 4) * 2.2)
      fig.group.rotation.y = Math.PI
      ctx.scene.add(fig.group)
    }
    return g
  }
  makeLandmark([360, 1, -40])
  makeLandmark([-420, 1, 260])

  // Safety net for collision: if a figure stands inside a solid, move it
  // out along the shortest face. The motor already resolves walls; this only
  // catches a missed shape (a thin prop, a door recess) and keeps the player
  // from popping through. Returns the corrected [x, z].
  function pushOut(pos, radius = 0.38) {
    try {
      const geo = game.motor?.geo
      if (!geo) return [pos.x, pos.z]
      const near = []
      for (const sh of geo.query(pos.x - 3, pos.z - 3, pos.x + 3, pos.z + 3, near, pos.y - 0.2, pos.y + 1.8)) {
        if (!sh.player || sh.dynamic || sh.stairs || sh.slope || sh.tag === 'trim') continue
        if (sh.maxY < pos.y + 0.35 || sh.minY > pos.y + 1.4) continue
        const dx = pos.x - sh.x, dz = pos.z - sh.z
        const u = dx * sh.cos - dz * sh.sin, v = dx * sh.sin + dz * sh.cos
        const hw = sh.w * 0.5 + radius, hd = sh.d * 0.5 + radius
        if (Math.abs(u) >= hw || Math.abs(v) >= hd) continue
        const pu = hw - Math.abs(u), pv = hd - Math.abs(v)
        let u2 = u, v2 = v
        if (pu < pv) u2 = (u < 0 ? -1 : 1) * hw
        else v2 = (v < 0 ? -1 : 1) * hd
        pos.x = sh.x + u2 * sh.cos + v2 * sh.sin
        pos.z = sh.z - u2 * sh.sin + v2 * sh.cos
      }
      return [pos.x, pos.z]
    } catch { return [pos.x, pos.z] }
  }

  // Random thieves, far from the player, with Aura as the reward.
  const thieves = createThieves({ ctx, game, makeFigure, toast, save: saveState(), onDamage: combatDamage })
  loadThiefModel(model => thieves.setModel(model))
  const circles = createCircles({ ctx, game, save: saveState(), write: saveWrite, toast })
  function paintAura() {
    auraNum.textContent = String(thieves.aura)
    // Aura belongs to the thief hunt. Roam has no score and no objectives.
    auraEl.hidden = modeState.mode !== 'hunt'
  }
  function paintBlue() {
  }

  let enemyGroup = null, enemyRing = null
  function disposeObjects(root) {
    const geometries = new Set(), materials = new Set()
    root?.traverse(o => {
      if (o.geometry) geometries.add(o.geometry)
      for (const m of o.material ? [o.material].flat() : []) materials.add(m)
    })
    for (const g of geometries) g.dispose()
    for (const m of materials) m.dispose()
  }
  function spawnEnemyMeshes(at, count = 3) {
    clearEnemyMeshes()
    enemyGroup = new THREE.Group()
    const looks = [
      { body: 0x3a2a4d, head: 0xa8765a, hat: 0x201b34, scarf: 0xff5367 },
      { body: 0x4d2340, head: 0xb98262, hat: 0x2b1e3c, scarf: 0xff8f7c },
      { body: 0x2f3340, head: 0x9c6b50, hat: 0x161328, scarf: 0xef6161 }
    ]
    const n = Math.min(4, Math.max(1, count))
    for (let i = 0; i < n; i++) {
      const fig = makeFigure(looks[i % looks.length], 1.08)
      const ang = (i / n) * Math.PI * 2
      fig.group.position.set(at[0] + Math.cos(ang) * (n === 1 ? 0 : 2.6), at[1] - 1.2, at[2] + Math.sin(ang) * (n === 1 ? 0 : 2.6))
      fig.group.rotation.y = -ang + Math.PI / 2
      enemyGroup.add(fig.group)
    }
    enemyRing = new THREE.Mesh(
      new THREE.RingGeometry(.82, 1, 48),
      new THREE.MeshBasicMaterial({ color: 0xff5367, transparent: true, opacity: .15, side: THREE.DoubleSide, depthWrite: false })
    )
    enemyRing.rotation.x = -Math.PI / 2
    enemyRing.position.set(at[0], at[1] - .92, at[2])
    enemyRing.visible = false
    enemyGroup.add(enemyRing)
    ctx.scene.add(enemyGroup)
  }
  function clearEnemyMeshes() {
    if (enemyGroup) { ctx.scene.remove(enemyGroup); disposeObjects(enemyGroup); enemyGroup = null; enemyRing = null }
  }

  let collectMesh = null
  function showCollectible(at) {
    clearCollectible()
    const g = new THREE.Group()
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.74, 0.36), new THREE.MeshBasicMaterial({ color: 0xffbd75 }))
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.2, 0.4), new THREE.MeshBasicMaterial({ color: 0xff5367 }))
    flap.position.y = 0.3
    const glow = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.05, 22), new THREE.MeshBasicMaterial({ color: 0xffe998, transparent: true, opacity: 0.85, side: THREE.DoubleSide }))
    glow.rotation.x = -Math.PI / 2; glow.position.y = -0.9
    g.add(bag, flap, glow)
    g.position.set(at[0], at[1], at[2])
    ctx.scene.add(g)
    collectMesh = g
  }
  function clearCollectible() { if (collectMesh) { ctx.scene.remove(collectMesh); disposeObjects(collectMesh); collectMesh = null } }

  // -------------------------------------------------------------------------
  // Gameplay flow: Story Mode / Roam, missions and cutscenes
  // -------------------------------------------------------------------------
  let storyPending = null
  let npcNear = null
  let lastPos = new THREE.Vector3()
  let interactCooldown = 0

  const missions = createMissions({
    onCutscene: (id, done) => { cinema.play(id, done) },
    onToast: text => toast(text),
    onDamage: combatDamage,
    onObjective: () => updateQuest(),
    onComplete: (kind, def) => {
      hitFlash()
      toast('✓ ' + def.title + ' complete', 2200)
      if (kind === 'story') {
        saveState().story.last = 'story'
        saveWrite()
        if (def.hook) setTimeout(() => { if (!cinema.active) toast('Next: ' + def.hook, 2800) }, 2600)
      } else {
        saveState().roam.last = true
        saveState().story.last = 'roam'
        saveWrite()
        toast('Roam: ' + def.title + ' ✓')
      }
    },
    onFail: reason => {
      if (reason === 'stunned') toast('Stunned · try the encounter again', 1800)
      else toast('Step reset · try that again', 1600)
    },
    onFinish: (kind, def) => {
      if (kind !== 'story') { clearEnemyMeshes(); clearCollectible(); updateQuest(); return }
      clearEnemyMeshes(); clearCollectible()
      if (def.ending) {
        saveState().story.complete = true
        saveState().story.last = 'roam'
        saveWrite()
        cinema.play(def.ending, () => {
          modeState.mode = 'roam'
          state.__dashRoam = true
          toast('Story complete · Roam is open', 3200)
          updateQuest()
        })
        return
      }
      const next = nextStory()
      if (next) setTimeout(() => { if (modeState.mode === 'story' || titleOpen === false) startStoryMission(next, true) }, 400)
      else updateQuest()
    }
  })

  function armMeshesForStep() {
    clearEnemyMeshes(); clearCollectible()
    const s = missions.step
    if (!s) return
    const pt = missions.point
    if (!pt) return
    if (['takedown', 'boss', 'defend'].includes(s.type) || s.runner) spawnEnemyMeshes(pt.at, s.count || 3)
    if (s.type === 'collect') showCollectible(pt.at)
  }

  function startStoryMission(def, fromFlow = false) {
    if (!def) return
    modeState.mode = 'story'
    saveState().story.last = 'story'
    saveWrite()
    try { game.race.roam() } catch {}
    const begin = () => {
      missions.start(def, 'story', { afterCutscene: false })
      armMeshesForStep()
      updateQuest()
      hint('Follow the beacon', 2400)
    }
    if (def.intro && !storyDone(def.id)) cinema.play(def.intro, begin)
    else begin()
    void fromFlow
  }

  function startStoryCampaign() {
    const saved = saveState()
    if (storyComplete()) {
      saved.story.missions = {}
      saved.story.act = 0
      saved.story.complete = false
      saveWrite()
    }
    const mission = nextStory()
    if (!mission) {
      toast('Story complete · choose Replay Story to begin again', 2600)
      return
    }
    const resume = saved.story.last === 'story'
    closeTitle()
    newGameMovementAudio = false
    modeState.mode = 'story'
    saved.story.last = 'story'
    saveWrite()
    try { game.race.roam() } catch {}
    missions.stop()
    clearEnemyMeshes(); clearCollectible()
    thieves.clear()
    circles.clear()
    if (resume) {
      try {
        const cp = JSON.parse(setting('storyCheckpoint', 'null'))
        if (cp?.position?.length === 3) {
          game.reset({ position: cp.position, heading: cp.yaw || 0 })
          game.lens.yaw = cp.lensYaw ?? cp.yaw ?? 0
          game.lens.pitch = cp.lensPitch ?? .08
        } else game.summit()
      } catch { game.summit() }
    } else {
      game.summit()
      game.lens.reset({ yaw: baseYaw, pitch: .5, zoom: 6.4 })
    }
    startStoryMission(mission)
  }

  function startRoamMission(def, byUser = false) {
    if (!def) return
    modeState.mode = 'roam'
    saveState().story.last = 'roam'
    writeSafe()
    try { game.race.roam() } catch {}
    missions.start(def, 'roam', { afterCutscene: true })
    armMeshesForStep()
    updateQuest()
    void byUser
  }
  function writeSafe() { try { saveWrite() } catch {} }

  // New Game clears progress but keeps the player's settings.
  function resetProgress() {
    const sv = saveState()
    sv.story = { missions: {}, act: 0, last: 'hunt', complete: false }
    sv.roam = { done: {}, last: false }
    sv.aura = 0
    sv.explore = { circles: [] }
    saveWrite()
  }

  // New Game / Continue: simple thief combat. No story, no courses, no
  // roaming objectives. Only blue circles and thieves are in the city.
  function startHunt(fresh = false) {
    const runCount = Number(setting('runs', 0)) + 1
    setSetting('runs', runCount)
    if (runCount >= 2) setTimeout(() => toast('Next-run recommendation #10 · Accessibility presets and save recovery', 4200), 1800)
    closeTitle()
    if (fresh) {
      resetProgress()
      thieves.reset(0)
      circles.reset()
      // A new game always starts in third person. Keep the saved choice in
      // sync so a reload does not put the next run back in first person.
      setSetting('camFirst', false)
      try { game.lens.first = false; game.lens.blend = 0 } catch {}
    }
    modeState.mode = 'hunt'
    saveState().story.last = 'hunt'
    writeSafe()
    try { game.race.roam() } catch {}
    missions.stop()
    clearEnemyMeshes(); clearCollectible()
    thieves.spawn(4)
    circles.build()
    paintAura(); paintBlue()
    updateQuest()
    const begin = () => {
      toast(fresh ? 'New game · Hunt thieves, gain Aura, find blue circles' : 'Hunt · Thieves and blue circles (N for map)', 3200)
      hint('WASD move · Space jump · E web swing · C first person', 5200)
    }
    // New Game only: sky, a slow move to Rose, then control. Continue and
    // Roam go straight to play.
    if (fresh) {
      newGameMovementAudio = true
      try { game.summit() } catch {}
      game.lens.reset({ yaw: baseYaw, pitch: .5, zoom: 6.4 })
      if (!cinema.play('opening', begin)) begin()
    } else {
      newGameMovementAudio = false
      try {
        const cp = JSON.parse(setting('checkpoint', 'null'))
        if (cp?.position?.length === 3) {
          game.reset({ position: cp.position, heading: cp.yaw || 0 })
          try { game.lens.yaw = cp.lensYaw ?? cp.yaw ?? 0; game.lens.pitch = cp.lensPitch ?? .08 } catch {}
        }
      } catch {}
      begin()
    }
  }

  // Roam: the city only. No Aura, no thieves, no missions. Blue circles stay
  // as a quiet collectible and open web colours.
  function startRoam() {
    closeTitle()
    modeState.mode = 'roam'
    saveState().story.last = 'roam'
    writeSafe()
    try { game.race.roam() } catch {}
    missions.stop()
    clearEnemyMeshes(); clearCollectible()
    thieves.clear()
    circles.build()
    paintAura(); paintBlue()
    toast('Roam · The city is yours. Blue circles open web colours.', 3200)
    updateQuest()
  }

  // Optional models degrade to the existing painted figures, but never
  // report an absent asset as a successful load.
  addEventListener('dashswing:optional-model-error', () => toast('Optional model unavailable · painted figure kept'))

  // Title buttons
  title.addEventListener('click', e => {
    const btn = e.target.closest('[data-title]')
    if (!btn) return
    btn.classList.remove('fired'); void btn.offsetWidth; btn.classList.add('fired')
    const what = btn.dataset.title
    if (what === 'story') startStoryCampaign()
    else if (what === 'continue') {
      if (saveState().story.last === 'story' && !storyComplete()) startStoryCampaign()
      else startHunt(false)
    }
    else if (what === 'new') startHunt(true)
    else if (what === 'settings') openSettings(true)
    else if (what === 'tutorial') { closeTitle(); setTimeout(() => tut.start(), 320); toast('Tutorial · follow each step', 2200) }
    else if (what === 'credits') openCredits()
  })
  // Parallax on the menu brand (pointer only, transform only).
  title.addEventListener('pointermove', e => {
    if (reduced) return
    const brand = title.querySelector('.brand')
    const nx = (e.clientX / innerWidth - .5), ny = (e.clientY / innerHeight - .5)
    brand.style.transform = `translate(${(-nx * 10).toFixed(1)}px,${(-ny * 6).toFixed(1)}px)`
  })

  // The pause card already carries one Map button and one Settings button
  // (game/input/menu.js). Nothing is added here: two of each read as a bug.

  // -------------------------------------------------------------------------
  // Debug / culling overlay (proves GTA-style visibility culling)
  // -------------------------------------------------------------------------
  const debugEl = el('div')
  debugEl.id = 'dash-debug'
  debugEl.hidden = !setting('debug', false)
  document.body.append(debugEl)
  const frustum = new THREE.Frustum(), projScreen = new THREE.Matrix4(), tmpSphere = new THREE.Sphere()
  let debugFrames = 0, debugFps = 0, debugCulled = { meshes: 0, drawn: 0, culled: 0, calls: 0, tris: 0 }
  let fpsSmooth = 60, frameMsSmooth = 16.7, debugTimer = 0

  function measureCulling() {
    let meshes = 0, drawn = 0
    ctx.camera.updateMatrixWorld()
    projScreen.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(projScreen)
    ctx.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return
      meshes++
      if (!o.geometry.boundingSphere) { try { o.geometry.computeBoundingSphere() } catch { return } }
      tmpSphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld)
      if (frustum.intersectsSphere(tmpSphere)) drawn++
    })
    debugCulled = { meshes, drawn, culled: meshes - drawn, calls: ctx.renderer.info.render.calls, tris: ctx.renderer.info.render.triangles }
  }
  function paintDebug(dt) {
    if (debugEl.hidden) return
    fpsSmooth += (1 / Math.max(dt, 0.001) - fpsSmooth) * 0.08
    frameMsSmooth += (dt * 1000 - frameMsSmooth) * 0.08
    debugTimer += dt
    if (debugTimer >= 0.5) { debugTimer = 0; measureCulling() }
    debugFrames++
    const p = game.motor.position
    const q = gfx.quality
    debugEl.textContent =
      `FPS ${fpsSmooth.toFixed(0)}  frame ${frameMsSmooth.toFixed(1)}ms\n` +
      `draw calls ${debugCulled.calls}  tris ${(debugCulled.tris / 1000).toFixed(0)}k\n` +
      `meshes ${debugCulled.meshes}  in view ${debugCulled.drawn}  culled ${debugCulled.culled}\n` +
      `tier ${(q.mode === 'auto' ? tierName() : tierOfMode(q.mode, q.tier)).toUpperCase()} (${q.mode})  level ${q.level}/${q.name}  scale ${q.scale.toFixed(2)}\n` +
      `pos ${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)}  speed ${(game.motor.velocity?.length?.() ?? game.listen().speed).toFixed(1)}`
  }

  // -------------------------------------------------------------------------
  // Interactions and HUD updates
  // -------------------------------------------------------------------------
  function interact(pos = game.motor.position) {
    if (interactCooldown > 0 || titleOpen || modalOpen() || cinema.active) return
    interactCooldown = 0.35
    // A thief in reach is a fight.
    if (thieves.nearest) {
      const r = thieves.hit()
      if (r?.hit) {
        hitFlash()
        writeSafe()
        paintAura()
      }
      return
    }
    // NPC next
    if (npcNear) {
      const n = npcNear
      audio.gesture()
      cinema.playDialogue(n.lines, () => {})
      return
    }
    if (missions.active) {
      const before = missions.progress
      if (missions.interact(pos) && missions.progress !== before) {
        hitFlash()
        hint('Strike! ' + (missions.label || ''), 900)
      }
    }
  }

  const promptAction = () => {
    const s = missions.step
    if (thieves.nearest) return { text: 'Fight the thief', act: () => interact(game.motor.position) }
    if (npcNear) return { text: 'Talk to ' + npcNear.name, act: () => interact(game.motor.position) }
    if (s && ['takedown', 'boss', 'photo'].includes(s.type)) {
      const pt = missions.point
      const d = pt ? Math.hypot(game.motor.position.x - pt.at[0], game.motor.position.y - pt.at[1], game.motor.position.z - pt.at[2]) : 999
      if (s.type === 'photo' && d <= (pt?.r || 20) + 6) return { text: 'Take photo', act: () => interact(game.motor.position) }
      if (s.type !== 'photo' && d <= 6.5 && Math.abs(game.motor.position.y - pt.at[1]) <= 5) {
        const text = s.type === 'boss' ? (missions.vulnerable > 0 ? 'Counter the weak point' : 'Counter after the strike') : 'Web them up'
        return { text, act: () => interact(game.motor.position) }
      }
    }
    return null
  }
  promptEl.addEventListener('click', () => { const a = promptAction(); if (a) { audio.gesture(); a.act() } })

  const CAM_BEATS = {
    wide: t => ({ yaw: baseYaw + 0.25 + Math.sin(t * 0.25) * 0.22, pitch: 0.62, zoom: 9.2 }),
    hero: t => ({ yaw: baseYaw + 0.5 + Math.sin(t * 0.3) * 0.08, pitch: 0.26, zoom: 4.4 }),
    push: t => ({ yaw: baseYaw + 0.2, pitch: 0.36, zoom: 7.6 - Math.sin(Math.min(1, (t % 3.4) / 3.4) * Math.PI) * 1.3 })
  }
  let baseYaw = 0

  // New Game opening. Begin over the live city, reveal Rose in motion,
  // and ease into control without a sky-only beat.
  const smoothstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
  function openingCamera(t, p) {
    const k = Math.min(1, Math.max(0, t / 8.4))
    const e = k*k*(3-2*k)
    const camera = ctx.camera
    camera.up.set(0, 1, 0)
    // Clean, stable cinematic: wide city approach, close zoom to Rose,
    // hold on her dialogue, then settle behind her for control.
    const reveal = smoothstep(0,.18,k)
    const close = smoothstep(.18,.72,k)
    camera.position.set(
      p.x + 11*(1-close) + 3*close,
      p.y + 7*(1-reveal) + 3.2*reveal,
      p.z + 14*(1-close) + 5.8*close
    )
    camera.lookAt(p.x, p.y+1.35*close, p.z)
  }

  function ambient(dt, t) {
    // Called while the title, a modal or a cutscene holds the game: the city
    // stays alive behind the UI with a slow camera drift.
    const shot = cinema.shot
    if (cinema.id === 'opening') {
      openingCamera(cinema.elapsed, game.motor.position)
      game.render(dt, true)
      return
    }

    const beat = cinema.active ? (CAM_BEATS[shot?.cam] || CAM_BEATS.wide)(cinema.elapsed) : {
      yaw: baseYaw + Math.sin(t * 0.06) * 0.26, pitch: 0.56, zoom: 8.6
    }
    game.lens.reset({ yaw: beat.yaw, pitch: beat.pitch, zoom: beat.zoom })
    game.render(dt, true)
  }

  let objectiveDirty = true
  function updateQuest() { objectiveDirty = true }

  const dots = new Map()
  function dotEl(key, cls) {
    if (!dots.has(key)) {
      const d = el('i', cls)
      dotsLayer.append(d)
      dots.set(key, d)
    }
    return dots.get(key)
  }
  function paintDots() {
    const cb = false
    for (const n of NPCS) {
      const d = dotEl('npc:' + n.id, 'npc'); d.style.background = cb ? '#ffedcf' : ''
    }
    for (const r of ROAM) {
      const d = dotEl('roam:' + r.id, 'roam'); d.style.background = cb ? '#ffb000' : ''
    }
  }
  paintDots()

  function projectWaypoint(at) {
    wayVec.set(at[0], at[1], at[2]).project(ctx.camera)
    const W = innerWidth, H = innerHeight
    let x = (wayVec.x * .5 + .5) * W, y = (-wayVec.y * .5 + .5) * H
    const on = wayVec.z < 1 && x > 30 && x < W - 30 && y > 24 && y < H - 24
    if (!on) {
      // Clamp to the screen edge along the direction from the screen centre.
      const dx = x - W / 2, dy = y - H / 2
      const a = Math.atan2(dy, dx)
      const kx = (W / 2 - 46) / Math.max(1e-3, Math.abs(Math.cos(a)))
      const ky = (H / 2 - 60) / Math.max(1e-3, Math.abs(Math.sin(a)))
      const k = Math.min(kx, ky)
      x = W / 2 + Math.cos(a) * k
      y = H / 2 + Math.sin(a) * k
      wayArrow.style.transform = `rotate(${(a * 180 / Math.PI + 90).toFixed(1)}deg)`
    }
    return { x, y, on, behind: wayVec.z >= 1 }
  }

  function nearestRoam(pos) {
    let best = null, bd = Infinity
    for (const r of ROAM) {
      if (roamDone(r.id) && false) continue
      const p = r.steps[0].type === 'chase' ? r.steps[0].at[0] : r.steps[0].at
      const d = Math.hypot(pos.x - p[0], pos.z - p[2])
      if (d < bd) { bd = d; best = r }
    }
    return { def: best, d: bd }
  }

  // The dot that points at something only shows when the player looks its
  // way: a pin behind the camera would be noise.
  function facing(at, pos) {
    const dx = at[0] - pos.x, dz = at[2] - pos.z
    const d = Math.hypot(dx, dz) || 1
    const yaw = game.lens.yaw
    return (dx * -Math.sin(yaw) + dz * -Math.cos(yaw)) / d
  }

  function paintHud(dt) {
    const pos = game.motor.position
    const mode = modeState.mode
    const health = modeState.mode === 'hunt' ? thieves.health : missions.health
    combatEl.hidden = !Number.isFinite(health)
    if (Number.isFinite(health)) {
      combatHearts.textContent = '♥'.repeat(health) + '♡'.repeat(Math.max(0, 3 - health))
      combatHearts.setAttribute('aria-valuenow', String(health))
      combatNote.textContent = missions.vulnerable > 0 ? 'COUNTER · strike now' : missions.threat > 0 ? 'INCOMING · evade' : missions.protected ? 'Shielded · read the strike' : ''
      combatCharge.style.width = `${Math.round((missions.vulnerable > 0 ? missions.vulnerable / 4 : modeState.mode === 'hunt' ? thieves.threat : missions.threat) * 100)}%`
      combatCharge.style.background = missions.vulnerable > 0 ? 'var(--dash-teal)' : 'var(--dash-red)'
      combatHint.textContent = missions.protected && !missions.vulnerable ? 'Jump or swing clear · counter next' : 'Jump or swing clear · X strike'
    }
    qBox.hidden = true
    wayEl.classList.remove('show'); wayEl.hidden = true
    blueWay.hidden = true

    if (mode === 'story' && missions.active) {
      const def = missions.def
      const target = missions.point
      qBox.hidden = false
      qTag.textContent = `${ACTS[def?.act] || 'Story'} · ${def?.district || 'City'}`
      qName.textContent = def?.title || 'Story objective'
      qGoal.textContent = missions.label || 'Follow the beacon'
      if (target) {
        const distance = Math.hypot(pos.x - target.at[0], pos.y - target.at[1], pos.z - target.at[2])
        qDist.textContent = Math.round(distance) + ' m'
        const projected = projectWaypoint(target.at)
        wayEl.hidden = false
        wayEl.classList.add('show')
        wayEl.classList.toggle('off', !projected.on)
        wayEl.style.transform = `translate(${projected.x.toFixed(0)}px,${projected.y.toFixed(0)}px) translate(-50%,-50%)`
        wayFar.textContent = Math.round(distance) + ' m'
      }
    }

    // The nearest blue circle inside 100 m, and only while the player faces it.
    const circle = circles.nearest
    if (circle && facing(circle.at, pos) > .15) {
      const d = circles.nearestDistance
      const pr = projectWaypoint(circle.at)
      blueWay.hidden = false
      blueWay.style.transform = `translate(${pr.x.toFixed(0)}px,${pr.y.toFixed(0)}px) translate(-50%,-50%)`
      blueWayTxt.textContent = Math.round(d) + ' m'
    }

    // In the hunt, the nearest thief also gets a pin, 100 m and in front.
    if (mode === 'hunt') {
      let near = null, nd = Infinity
      for (const t of thieves.list) {
        if (!t.alive) continue
        const d = Math.hypot(pos.x - t.at[0], pos.z - t.at[2])
        if (d < nd) { nd = d; near = t }
      }
      if (near && nd <= 100 && facing(near.at, pos) > .15) {
        const pr = projectWaypoint(near.at)
        wayEl.hidden = false; wayEl.classList.add('show')
        wayEl.classList.toggle('off', !pr.on)
        wayEl.style.transform = `translate(${pr.x.toFixed(0)}px,${pr.y.toFixed(0)}px) translate(-50%,-50%)`
        wayFar.textContent = Math.round(nd) + ' m'
      }
    }

    // Prompt
    const action = promptAction()
    if (action && !cinema.active && !titleOpen && !modalOpen() && !state.__dashHolding) {
      promptEl.hidden = false
      promptEl.querySelector('kbd').textContent = ui.device === 'gamepad' ? 'X' : ui.device === 'touch' ? 'Tap' : 'X'
      promptTxt.textContent = action.text
      promptEl.classList.add('show')
    } else { promptEl.classList.remove('show'); promptEl.hidden = true }

    // Minimap dots: project onto the minimap circle by relative bearing.
    const mapEl = document.querySelector('.ink-route .map')
    const mapVis = mapEl && mapEl.getClientRects().length > 0
    const R = mapEl ? mapEl.getBoundingClientRect() : null
    const cx = R ? R.left + R.width / 2 : 0, cy = R ? R.top + R.height / 2 : 0, rad = R ? R.width * 0.42 : 0
    const yaw = game.lens.yaw
    dotsLayer.style.display = mapVis ? 'block' : 'none'
    if (mapVis) {
      const place = (key, cls, at) => {
        const d = dotEl(key, cls)
        const dx = at[0] - pos.x, dz = at[2] - pos.z
        const dist = Math.hypot(dx, dz)
        // camera forward is -z at yaw 0; minimap up is camera forward
        let rel = Math.atan2(dx, -dz) - yaw
        const rr = Math.min(rad, dist * 0.09 + (dist < 30 ? 4 : 10))
        const out = dist > 420
        d.classList.toggle('off', out)
        d.style.transform = `translate(${(cx + Math.sin(rel) * rr).toFixed(1)}px,${(cy - Math.cos(rel) * rr).toFixed(1)}px)`
        d.style.left = '0px'; d.style.top = '0px'
      }
      if (modeState.mode === 'hunt') for (const t of thieves.points) {
        if (!dots.has('thief:' + t.id)) dotEl('thief:' + t.id, 'thief')
        place('thief:' + t.id, 'thief', t.at)
      }
      if (modeState.mode === 'story' && missions.active && missions.point) {
        const target = missions.point
        if (!dots.has('story:active')) dotEl('story:active', 'story')
        place('story:active', 'story', target.at)
      }
      for (const c of circles.points) {
        if (!dots.has('circle:' + c.id)) dotEl('circle:' + c.id, 'circle')
        place('circle:' + c.id, 'circle', c.at)
      }
      for (const n of NPCS) {
        if (!dots.has('npc:' + n.id)) dotEl('npc:' + n.id, 'npc')
        place('npc:' + n.id, 'npc', n.at)
      }
      if (customWp) {
        if (!dots.has('wp')) dotEl('wp', 'wp')
        place('wp', 'wp', [customWp[0], 0, customWp[1]])
      }
      // Hide markers that do not belong to the current activity.
      for (const [key, d] of dots) {
        if (key.startsWith('story:')) d.style.opacity = modeState.mode === 'story' && key === 'story:active' ? '1' : '0'
        if (key.startsWith('thief:') && modeState.mode !== 'hunt') d.style.opacity = '0'
      }
    }

    // NPC proximity
    let near = null, nd = Infinity
    for (const n of npcs) {
      const d = Math.hypot(pos.x - n.at[0], pos.y - (n.at[1] + 1), pos.z - n.at[2])
      if (d < 9 && d < nd) { near = n; nd = d }
    }
    npcNear = near
    void dt
  }

  // -------------------------------------------------------------------------
  // Frame update
  // -------------------------------------------------------------------------
  function combatDamage(health) {
    hitFlash()
    ui.rumble?.(.35, .55, 110)
    toast(health > 0 ? `Hit · ${health} chances left` : 'Stunned · breathe, then try again', 1400)
  }

  let clock = 0
  let checkpointClock = 0
  function frame(dt) {
    clock += dt
    checkpointClock += dt
    if (checkpointClock >= .5 && (modeState.mode === 'hunt' || modeState.mode === 'story') && !cinema.active) {
      checkpointClock = 0
      const p = game.motor.position
      const key = modeState.mode === 'story' ? 'storyCheckpoint' : 'checkpoint'
      setSetting(key, JSON.stringify({position:[p.x,p.y,p.z], yaw:game.lens.yaw, lensYaw:game.lens.yaw, lensPitch:game.lens.pitch}))
    }
    tut.tick(dt)
    ads.update(dt)
    // Neon swing FX follow the real action, never a timer.
    try {
      const swinging = game.motor.action?.mode === 'swing'
      hud.classList.toggle('swinging', !!swinging)
    } catch {}
    hud.hidden = !!ui.hide
    audio.update(dt)
    if (interactCooldown > 0) interactCooldown -= dt
    if (cinema.active) { cinema.time(dt); paintHud(dt); paintDebug(dt); return }
    if (!titleOpen && !modalOpen() && !state.paused) {
      const pos = game.motor.position
      pushOut(pos)
      // People are solid too: do not walk through an NPC and out the far side.
      for (const n of npcs) {
        const dx = pos.x - n.at[0], dz = pos.z - n.at[2]
        const d = Math.hypot(dx, dz)
        if (d > 0.001 && d < 1.05) {
          pos.x = n.at[0] + (dx / d) * 1.05
          pos.z = n.at[2] + (dz / d) * 1.05
        }
      }
      lastPos.copy(pos)
      if (modeState.mode === 'hunt') thieves.update(dt, pos, { evade: game.motor.action?.mode === 'jump' || game.motor.action?.move === 'zip' || game.motor.action?.mode === 'wall' || (game.motor.action?.mode === 'air' && game.motor.velocity.y > 1.5) || (game.motor.action?.mode === 'swing' && game.motor.velocity.length() > 4) })
      circles.update(dt, pos)
      paintAura(); paintBlue()
      const beforeStep = missions.step
      const action = game.motor.action
      const evade = action?.mode === 'jump' || action?.move === 'zip' || action?.mode === 'wall' ||
        (action?.mode === 'air' && game.motor.velocity.y > 1.5) || (action?.mode === 'swing' && game.motor.velocity.length() > 4)
      missions.update(dt, pos, { evade })
      missions.tickFail(dt)
      if (missions.active && missions.step !== beforeStep) armMeshesForStep()
      // Relocate enemy / collectible meshes when the step changes point.
      if (missions.active) {
              const s = missions.step, pt = missions.point
      if (s && pt && ((s.type === 'takedown' || s.type === 'boss' || s.type === 'defend') && !enemyGroup || s.runner) && !enemyGroup) spawnEnemyMeshes(pt.at, s.count || 3)
        if (s && pt && s.type === 'collect' && !collectMesh) showCollectible(pt.at)
      } else { clearEnemyMeshes(); clearCollectible() }
      paintHud(dt)
    } else if (!titleOpen) { paintHud(dt) }
    // Idle animation for NPCs.
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i]
      n.fig.group.position.y = n.at[1] + Math.sin(clock * 1.6 + i * 1.7) * 0.035
      const d = Math.hypot(game.motor.position.x - n.at[0], game.motor.position.z - n.at[2])
      if (d < 12) {
        const want = Math.atan2(game.motor.position.x - n.at[0], game.motor.position.z - n.at[2])
        let diff = want - n.fig.group.rotation.y
        diff = Math.atan2(Math.sin(diff), Math.cos(diff))
        n.fig.group.rotation.y += diff * Math.min(1, dt * 3)
      }
    }
    if (enemyGroup) {
      if (missions.step?.runner && missions.point) {
        const at = missions.point.at
        enemyGroup.position.set(at[0], at[1] - 1.2, at[2])
      } else enemyGroup.position.y = Math.sin(clock * 2.4) * 0.09
    }
    if (enemyRing) {
      const threat = missions.threat, counter = missions.vulnerable > 0
      enemyRing.visible = threat > 0 || counter
      enemyRing.material.color.setHex(counter ? 0x5fe3cb : 0xff5367)
      enemyRing.material.opacity = counter ? .8 : .16 + threat * .64
      enemyRing.scale.setScalar(missions.combatRadius * (reduced ? 1 : .9 + .1 * Math.sin(clock * 9)))
    }
    if (collectMesh) { collectMesh.rotation.y += dt * 1.4; collectMesh.position.y = (missions.point?.at[1] || 0) + Math.sin(clock * 2) * 0.25 }
    paintDebug(dt)
  }

  // -------------------------------------------------------------------------
  // Input: interact X, map N, settings O. Blocks gameplay keys while UI holds.
  // -------------------------------------------------------------------------
  let holding = false
  function blocking() { return titleOpen || cinema.active || modalOpen() }
  function closeModal() {
    if (!settingsModal.hidden) closeSettings()
    else if (!creditsModal.hidden) closeCredits()
    else if (!mapModal.hidden) closeMap()
    else return false
    return true
  }
  addEventListener('keydown', e => {
    const ourUi = e.target && e.target.closest && e.target.closest('#dash-title,.dash-modal')
    if (modalOpen()) {
      if (e.code === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation()
        closeModal()


      }
      return
    }
    if (titleOpen) {
      if (!['Tab', 'Enter', 'Space'].includes(e.code)) {
        if (e.code === 'Escape') { e.preventDefault() }
        e.stopImmediatePropagation()
      }
      return
    }
    if (cinema.active) return // cinema.js owns skip keys
    if (e.repeat) return
    if (e.code === 'KeyX') {
      if (!state.paused) { e.preventDefault(); interact(game.motor.position) }
    } else if (e.code === 'KeyN') {
      e.preventDefault(); e.stopImmediatePropagation()
      if (!state.paused) openMap()
    } else if (e.code === 'KeyO') {
      e.preventDefault(); e.stopImmediatePropagation()
      if (!state.paused) openSettings(false)
    } else if (e.code === 'KeyR') {
      // Quick retry: mission restart plus the normal reset to the summit.
      if (missions.active && !state.paused) setTimeout(() => missions.retry(), 60)
    }
    void ourUi
  }, true)
  addEventListener('keydown', e => {
    if (e.code === 'KeyX' || e.code === 'KeyN' || e.code === 'KeyO') { /* handled above */ }
    if (!titleOpen && (e.code === 'KeyX')) { /* noop */ }
  })

  // A tap or a click on the corner minimap opens the full map, with the
  // same plan and markers drawn larger.
  addEventListener('click', e => {
    const hit = e.target?.closest?.('.ink-route .map')
    if (!hit || titleOpen || modalOpen()) return
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.()
    openMap()
  }, true)

  // Prompt is clickable (touch users tap it to interact).
  promptEl.style.pointerEvents = 'auto'

  // Pause-card buttons act through capture click on document.
  addEventListener('click', e => {
    const b = e.target.closest?.('[data-dash-do]')
    if (!b) return
    e.preventDefault(); e.stopPropagation()
    if (b.dataset.dashDo === 'settings') openSettings(false)
    else if (b.dataset.dashDo === 'map') openMap()
  }, true)

  // Tab focus trap for modals: keep focus inside.
  addEventListener('keydown', e => {
    if (e.code !== 'Tab' || !modalOpen()) return
    const sheet = (settingsModal.hidden ? (creditsModal.hidden ? mapModal : creditsModal) : settingsModal)
    const f = [...sheet.querySelectorAll('button, input, [tabindex="0"], a[href]')].filter(n => !n.disabled && n.getClientRects().length)
    if (!f.length) return
    const a = document.activeElement
    const i = f.indexOf(a)
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus() }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus() }
  })

  // The New Game soundtrack starts only after the player makes movement.
  // UI controls keep their own small synth feedback.
  const movementKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight'])
  addEventListener('keydown', e => {
    if (e.repeat || titleOpen || modalOpen() || cinema.active) return
    if (newGameMovementAudio && movementKeys.has(e.code)) {
      newGameMovementAudio = false
      audio.gesture()
    }
  }, { capture: true })
  addEventListener('pointerdown', e => {
    if (e.target.closest?.('#dash-title button,.dash-modal button,.dash-modal input')) audio.ui('tap')
  }, { capture: true })

  // One-time notice when a weak device started on a lighter tier.
  if (setting('autoNotice', false)) {
    setSetting('autoNotice', false)
    setTimeout(() => toast('Detected a mobile / low-power device: started on ' + TIERS[tierName()].name + '. Change it in Settings.', 4200), 900)
  }
  // Camera view, field of view, motion blur and minimap are saved in this browser.
  try { game.lens.userFov = setting('fov', 80) } catch {}
  try { game.lens.first = !!setting('camFirst', false) } catch {}
  try { ctx.setExposure?.(setting('brightness', 120) / 100) } catch {}
  try { ctx.setMotionBlur?.(setting('motionBlurStrength', setting('motionBlur', true) ? .55 : 0)) } catch {}
  paintBlue()

  addEventListener('pagehide', () => {
    if (modeState.mode !== 'hunt' && modeState.mode !== 'story') return
    const p = game.motor.position
    const key = modeState.mode === 'story' ? 'storyCheckpoint' : 'checkpoint'
    try { setSetting(key, JSON.stringify({position:[p.x,p.y,p.z], yaw:game.lens.yaw, lensYaw:game.lens.yaw, lensPitch:game.lens.pitch})) } catch {}
  })

  // Title shows after the loading screen hides. Later, pausing stays normal.
  title.hidden = false
  baseYaw = game.lens.yaw || 0

  // If the player gets too far from a timed/defend objective there is no
  // hard fail: only timers fail, and retry is one key away (R).
  return {
    get holding() { return blocking() },
    ambient, frame, toast, cinema, missions, audio, ads, interact,
    openMap, openSettings, closeModal, openTitle,
    startStoryMission, startRoamMission,
    get mode() { return modeState.mode },
    get interactionState() { return { cooldown: interactCooldown, cinema: cinema.active, modal: modalOpen(), paused: state.paused, title: titleOpen } },
    get graphicsQuality() { const q = gfx.quality; return { mode: q.mode, tier: q.tier, tierLabel: q.mode === 'auto' ? tierName() : tierOfMode(q.mode, q.tier), level: q.level, scale: q.scale } },
    get huntState() {
      const at = thieves.nearest?.at
      const p = game.motor.position
      return at ? { at: [...at], distance: Math.hypot(p.x - at[0], p.y - at[1], p.z - at[2]), health: thieves.health, hp: thieves.nearest.hp, alive: thieves.nearest.alive, aura: thieves.aura } : { at: null, distance: null, health: null, aura: thieves.aura }
    },
    get titleOpen() { return titleOpen },
    _game: game, _ctx: ctx
  }
}
