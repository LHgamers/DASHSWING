// Voice recordings are mapped by dialogue line id in `CLIPS`.

const CLIPS = {}

export function createVoice() {
  let player = null
  let current = null

  function stop() {
    if (player) { player.pause(); player = null }
    current = null
  }

  function play(lineId) {
    stop()
    const url = CLIPS[lineId]
    if (!url) {
      // A test or a later voice pass can read what the scene asked for.
      const log = globalThis.__dashVoice || (globalThis.__dashVoice = [])
      log.push({ id: lineId || null, at: performance.now() })
      return false
    }
    player = new Audio(url)
    player.volume = .85
    current = lineId
    const active = player
    active.addEventListener('error', () => {
      if (player !== active) return
      console.warn(`Voice clip failed to load for "${lineId}"`, active.error)
      player = null
      current = null
    }, { once: true })
    active.play().catch(error => {
      if (player !== active) return
      console.warn(`Voice clip failed to play for "${lineId}"`, error)
      player = null
      current = null
    })
    return true
  }

  return {
    play, stop,
    get id() { return current },
    set(lineId, url) { if (url) CLIPS[lineId] = url; else delete CLIPS[lineId] },
    clips: CLIPS
  }
}
