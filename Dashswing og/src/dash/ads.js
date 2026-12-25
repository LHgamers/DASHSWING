// Interstitial ads for DashSwing.
//
// AdMob is a native Android/iOS SDK, so the web build uses one of three
// adapters, in this order:
//   1. `globalThis.DashAdMob`  (our wrapper, see ads-native.js)
//   2. `globalThis.DashAdNetwork` (any page bridge with showInterstitial)
//   3. Capacitor's community AdMob plugin (`AdMob.showInterstitial`)
// If none exists, a house ad card is shown instead. It never blocks play
// forever and it uses the same 5-minute cadence.
//
// The game only asks for an ad after 300 seconds of active play, and never
// while the title, a cutscene, a settings sheet or the pause card is open.
import { AD_CONFIG } from './ads-config.js'

const HOUSE_SECONDS = 5

export function createAds({ toast, isBlocked, pause, resume }) {
  const cfg = AD_CONFIG
  let activeSeconds = 0
  let sinceAd = 0
  let dialog = null
  let timer = 0
  let watching = false
  let pausedByAd = false
  let shown = 0

  const bridge = () => {
    const w = globalThis
    return w.DashAdMob || w.DashAdNetwork || null
  }
  const capacitor = () => globalThis.Capacitor?.Plugins?.AdMob || null

  function buildHouse() {
    const d = document.createElement('dialog')
    d.id = 'dash-ad'
    d.innerHTML = `
      <div class="ad-card">
        <div class="ad-tag"><span>AD</span> DashSwing partner
          <div class="ad-bar"><b></b></div>
        </div>
        <div class="ad-brand">Make the city <b>yours</b></div>
        <p class="ad-copy">Your support keeps DashSwing free, uncapped and offline-friendly. The city will be right here when you return.</p>
        <div class="ad-actions">
          <button class="dash-btn primary" type="button" data-ad="close" disabled>Continue in 5s</button>
        </div>
      </div>`
    return d
  }

  function closeHouse() {
    if (!dialog) return
    const d = dialog
    dialog = null
    clearInterval(timer)
    d.close?.()
    d.remove()
    watching = false
    if (pausedByAd) { pausedByAd = false; try { resume?.() } catch {} }
  }

  function houseAd() {
    if (dialog) return
    pausedByAd = false
    try { if (!isBlocked?.()) { pause?.(); pausedByAd = true } } catch {}
    dialog = buildHouse()
    document.body.append(dialog)
    dialog.showModal?.()
    watching = true
    const button = dialog.querySelector('[data-ad="close"]')
    const bar = dialog.querySelector('.ad-bar b')
    let left = HOUSE_SECONDS
    const paint = () => {
      button.textContent = left > 0 ? `Continue in ${left}s` : 'Continue'
      button.disabled = left > 0
    }
    paint()
    timer = setInterval(() => {
      left -= 1
      if (bar) bar.style.transform = `scaleX(${(HOUSE_SECONDS - left) / HOUSE_SECONDS})`
      paint()
      if (left <= 0) clearInterval(timer)
    }, 1000)
    button.addEventListener('click', closeHouse)
    dialog.addEventListener('cancel', e => { e.preventDefault(); if (left <= 0) closeHouse() })
  }

  async function show() {
    if (watching || dialog) return
    shown += 1
    const b = bridge()
    try {
      if (b?.showInterstitial) {
        watching = true
        await b.showInterstitial({ placement: 'dashswing-interstitial', adUnitId: cfg.admob.interstitialId })
        watching = false
        return
      }
      const cap = capacitor()
      if (cap?.showInterstitial) {
        watching = true
        if (cap.prepareInterstitial) await cap.prepareInterstitial({ adId: cfg.admob.interstitialId })
        await cap.showInterstitial()
        watching = false
        return
      }
    } catch {
      watching = false
      toast?.('Ad unavailable right now', 1400)
    }
    // No third-party or native bridge: do not display the temporary house-ad
    // placeholder. Real ad networks are optional and must provide their own UI.
    return
  }

  function update(dt) {
    if (watching || dialog) return
    if (isBlocked?.()) return
    activeSeconds += dt
    sinceAd += dt
    if (sinceAd >= cfg.interstitialEverySeconds) {
      sinceAd = 0
      if (activeSeconds > 20) show()
    }
  }

  return {
    update,
    showOnce: show,
    close: closeHouse,
    get active() { return !!dialog || watching },
    get shown() { return shown },
    get nextIn() { return Math.max(0, cfg.interstitialEverySeconds - sinceAd) }
  }
}
