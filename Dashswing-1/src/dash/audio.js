// DashSwing audio: the game's synthesized score or a lazily loaded theme song.
import { setting, setSetting } from './save.js'
import sunflowerUrl from '../../assets/audio-sunflower.mp3?url'
import invincibleUrl from '../../DEAF KEV - Invincible [NCS Release].mp3?url'

const FADE = 2.0
const songs = {
  sunflower: {url:sunflowerUrl,name:'Sunflower'},
  invincible: {url:invincibleUrl,name:'DEAF KEV - Invincible'}
}

export function createDashAudio(sound, onToast = () => {}) {
  const saved = setting('soundtrack', 'sunflower')
  let track = saved === 'invincible' || saved === 'sunflower' ? saved : 'default'
  const vol = {
    master: setting('volMaster', 0.9),
    music: setting('volMusic', 0.85),
    sfx: setting('volSfx', 0.9)
  }
  const elements = new Map(), failed = new Set(), fades = new Map()
  let wantPlay = false
  let ducked = false, lastOn = null
  let uiContext = null

  function build(name) {
    if (elements.has(name)) return elements.get(name)
    if (failed.has(name)) return null
    try {
      const element = new Audio()
      element.preload = 'none'
      element.loop = true
      element.src = songs[name].url
      element.volume = 0
      element.addEventListener('error', () => {
        failed.add(name)
        onToast(songs[name].name+' could not load. Default soundtrack kept.')
        if (track === name) setTrack('default')
      })
      elements.set(name, element)
      return element
    } catch {
      failed.add(name)
      onToast(songs[name].name+' could not load. Default soundtrack kept.')
      if (track === name) setTrack('default')
      return null
    }
  }

  function targetVolume() {
    if (ducked) return vol.master * vol.music * 0.22
    return vol.master * vol.music
  }

  function fadeTo(element, to, ms = FADE * 1000) {
    const fading = fades.get(element)
    if (fading) cancelAnimationFrame(fading.raf)
    const from = element.volume, start = performance.now()
    const motion = {raf:0}
    fades.set(element, motion)
    const step = now => {
      const k = Math.min(1, (now - start) / ms)
      const e = k * k * (3 - 2 * k)
      try { element.volume = Math.max(0, Math.min(1, from + (to - from) * e)) } catch {}
      if (k < 1) motion.raf = requestAnimationFrame(step)
      else {
        fades.delete(element)
        if (to <= 0.001) { try { element.pause() } catch {} }
      }
    }
    motion.raf = requestAnimationFrame(step)
  }

  // Keep the game's own score in step: off while Sunflower plays, on again
  // when returning to Default (unless the user's Music switch is off).
  function syncGameScore() {
    const on = sound.on
    if (lastOn === on) return
    lastOn = on
  }

  function activate(gesture = false) {
    if (track === 'default') {
      // Default soundtrack: make sure the game's score is on if sound is on.
      if (!sound.music && sound.on && !setting('musicOffByUser', false)) {
        // only restore when we turned it off ourselves
        if (keepScoreOff) { sound.toggleMusic(); keepScoreOff = false }
      }
      for (const element of elements.values()) {
        if (!element.paused || element.volume > 0) fadeTo(element, 0)
      }
      return
    }
    wantPlay = true
    const a = build(track)
    for (const [name, element] of elements) {
      if (name !== track && (!element.paused || element.volume > 0)) fadeTo(element, 0)
    }
    if (!a) return
    if (!sound.on) { if (!a.paused) fadeTo(a, 0); return }
    if (sound.music) { sound.toggleMusic(); keepScoreOff = true } // silence Default score
    if (gesture || a.paused) {
      const selected = track
      a.play().then(() => {
        if (!wantPlay || track !== selected) return
        fadeTo(a, targetVolume())
      }).catch(() => {
        onToast('Tap or press any key to start '+songs[selected].name+'.')
      })
      a.preload = 'auto'
    } else fadeTo(a, targetVolume())
  }
  let keepScoreOff = false

  function setTrack(next, gesture = false) {
    if (!Object.hasOwn(songs, next)) next = 'default'
    if (next === track) {
      if (gesture) activate(true)
      return track
    }
    track = next
    setSetting('soundtrack', track)
    if (track !== 'default') {
      onToast('Now playing: '+songs[track].name)
      activate(gesture)
    } else {
      wantPlay = false
      for (const element of elements.values()) {
        if (!element.paused || element.volume > 0) fadeTo(element, 0)
      }
      if (keepScoreOff && sound.on) { sound.toggleMusic(); keepScoreOff = false }
      onToast('Now playing: Default Soundtrack')
    }
    return track
  }

  function setVolumes(next) {
    Object.assign(vol, next)
    setSetting('volMaster', vol.master)
    setSetting('volMusic', vol.music)
    setSetting('volSfx', vol.sfx)
    sound.setLevels?.({ master: vol.master, music: vol.music, sfx: vol.sfx })
    const active = elements.get(track)
    if (active && !active.paused) fadeTo(active, targetVolume(), 180)
  }

  // Called each frame from the dash layer.
  function update(dt = 0) {
    syncGameScore()
    for (const [name, element] of elements) {
      if (name === track && wantPlay && sound.on) {
        if (element.paused && !fades.has(element)) activate(true)
        if (!fades.has(element)) { try { element.volume = targetVolume() } catch {} }
      } else if (!element.paused && !fades.has(element)) {
        fadeTo(element, 0, 400)
      }
    }
  }

  function duck(on) {
    ducked = !!on
    const active = elements.get(track)
    if (active && !active.paused) fadeTo(active, targetVolume(), 350)
  }

  // Sound switch changes the game's audio; keep Sunflower in step.
  function soundChanged() {
    if (track !== 'default') {
      if (sound.on && wantPlay) activate(true)
      else for (const element of elements.values()) {
        if (!element.paused || element.volume > 0) fadeTo(element, 0)
      }
    }
  }

  // First user gesture in the page unlocks audio.
  function gesture() {
    sound.start()
    if (track !== 'default') activate(true)
  }

  // Apply the persisted volumes once, when the game sound is ready.
  function ready() { sound.setLevels?.({ master: vol.master, music: vol.music, sfx: vol.sfx }) }

  function ui(kind = 'tap') {
    try {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Context) return
      uiContext ??= new Context({ latencyHint: 'interactive' })
      uiContext.resume().catch(() => {})
      const osc = uiContext.createOscillator()
      const gain = uiContext.createGain()
      const now = uiContext.currentTime
      osc.type = kind === 'confirm' ? 'triangle' : 'sine'
      osc.frequency.setValueAtTime(kind === 'confirm' ? 520 : 330, now)
      if (kind === 'confirm') osc.frequency.exponentialRampToValueAtTime(760, now + .075)
      gain.gain.setValueAtTime(.0001, now)
      gain.gain.exponentialRampToValueAtTime(.045 * vol.sfx * vol.master, now + .008)
      gain.gain.exponentialRampToValueAtTime(.0001, now + (kind === 'confirm' ? .12 : .065))
      osc.connect(gain).connect(uiContext.destination)
      osc.start(now)
      osc.stop(now + .14)
    } catch {}
  }

  return {
    get track() { return track }, get volumes() { return { ...vol } },
    setTrack, setVolumes, update, duck, soundChanged, gesture, ready, ui,
    get available() { return !failed.has(track) },
    get element() { return elements.get(track) ?? null },
    get playing() { const active=elements.get(track); return !!active && !active.paused && active.readyState > 2 },
    get currentTime() { return elements.get(track)?.currentTime || 0 },
    get volume() { return elements.get(track)?.volume || 0 }
  }
}
