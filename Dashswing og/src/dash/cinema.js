// DashSwing cinematic and subtitle layer. One reusable timeline: letterbox
// bars, title card, timed subtitle lines, hold-to-skip ring, and a subtitle
// queue with priority for gameplay barks.
import { LINES, SPEAKERS, CUTSCENES } from './data.js'

const SUB_COLORS = who => SPEAKERS[who]?.color || '#ffedcf'

export function createCinema({ root, onStart = () => {}, onEnd = () => {}, onLine = () => {} }) {
  root.innerHTML = `
    <div class="bar top"></div><div class="bar bottom"></div>
    <div class="card"><h1></h1><p></p></div>
    <div class="wipe"></div>
    <button class="skip" type="button" aria-label="Hold to skip cutscene">
      <svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="11"/><circle class="ring" cx="13" cy="13" r="11"/></svg>
      Hold to skip
    </button>`
  const card = root.querySelector('.card'), h1 = root.querySelector('.card h1'), p = root.querySelector('.card p')
  const skip = root.querySelector('.skip'), wipe = root.querySelector('.wipe')

  // Subtitles live on the layer (not inside #dash-cinema) so gameplay lines
  // can show while no cutscene is running.
  const sub = document.createElement('div')
  sub.className = 'dash-sub'
  sub.setAttribute('role', 'status')
  sub.setAttribute('aria-live', 'polite')
  sub.innerHTML = '<span class="who"></span><p class="txt"></p>'
  document.body.append(sub)
  const whoEl = sub.querySelector('.who'), txtEl = sub.querySelector('.txt')

  let run = null // active cutscene state
  let bark = null // gameplay subtitle line
  let hold = null, holdRaf = 0, holdStart = 0
  let subSize = 'medium', subBg = true, subNames = true

  function options(opt = {}) {
    if (opt.size) subSize = opt.size
    if ('bg' in opt) subBg = !!opt.bg
    if ('names' in opt) subNames = !!opt.names
    sub.classList.toggle('large', subSize === 'large')
    sub.classList.toggle('small', subSize === 'small')
    sub.classList.toggle('nog', !subBg)
    sub.classList.toggle('noname', !subNames)
  }

  function showLine(lineId) {
    const line = typeof lineId === 'string' ? LINES[lineId] : lineId
    if (!line) return 0
    const sp = SPEAKERS[line.who] || { name: line.who || '', color: '#ffedcf', filter: '' }
    sub.style.setProperty('--sp', sp.color)
    whoEl.textContent = sp.name
    txtEl.textContent = line.text
    sub.classList.toggle('radio', sp.filter === 'radio')
    sub.classList.add('show')
    onLine(line, typeof lineId === 'string' ? lineId : null)
    return line
  }

  function hideSub() { sub.classList.remove('show') }

  // A short gameplay line (mission barks, quips, NPC chatter). Waits until a
  // cutscene ends so it never overlaps.
  function say(lineId, seconds = 3.2) {
    if (run) { bark = { lineId, seconds, at: run.elapsed }; return }
    const line = showLine(lineId)
    if (!line) return
    clearTimeout(bark && bark.timer)
    bark = { timer: setTimeout(() => { if (!run) hideSub(); bark = null }, seconds * 1000) }
  }

  function play(id, done) {
    let data = CUTSCENES[id]
    // A bare line id (roam mission intros/outros) plays as a short beat.
    if (!data && LINES[id]) data = { shots: [{ line: id, dur: 2.8, cam: 'hero' }] }
    if (!data) { done?.(); return false }
    return playData(data, done, id)
  }

  // A short conversation with an NPC: same pipeline as a cutscene, no title.
  function playDialogue(ids, done) {
    return playData({ shots: ids.map(line => ({ line, dur: 2.9, cam: 'hero' })) }, done, 'talk')
  }

  // A short conversation that does not hold the game: subtitles play over
  // live play, so the hero never freezes in mid-air.
  let talkRun = null
  function cancelTalk() {
    if (!talkRun) return
    clearTimeout(talkRun.timer)
    talkRun = null
    hideSub()
  }
  function talk(ids, done) {
    if (run) return false
    if (bark) { clearTimeout(bark.timer); bark = null }
    cancelTalk()
    const list = (ids || []).map(id => typeof id === 'string' ? LINES[id] : id).filter(Boolean)
    if (!list.length) { done?.(); return false }
    talkRun = { list, index: 0, done, timer: 0 }
    const next = () => {
      if (!talkRun) return
      if (talkRun.index >= talkRun.list.length) {
        const d = talkRun.done
        talkRun = null
        hideSub()
        d?.()
        return
      }
      const line = showLine(talkRun.list[talkRun.index])
      const ms = Math.max(1700, Math.min(4200, (line?.text?.length || 30) * 52))
      talkRun.timer = setTimeout(() => { if (talkRun) { talkRun.index++; next() } }, ms)
    }
    next()
    return true
  }

  function playData(data, done, id = 'cutscene') {
    if (talkRun) { clearTimeout(talkRun.timer); talkRun = null }
    if (bark) { clearTimeout(bark.timer); bark = null; hideSub() }
    run = { id, data, index: -1, elapsed: 0, shot: null, done, last: 0, dialogue: true }
    root.classList.add('on')
    root.classList.remove('skipping')
    card.classList.toggle('show', false)
    if (data.title) {
      h1.textContent = data.title
      p.textContent = data.sub || ''
      void card.offsetWidth
      setTimeout(() => { if (run && run.data === data && data.title) card.classList.add('show') }, 350)
      card._titleUntil = data.shots?.[0]?.dur ? 2.2 : 3.2
    } else card._titleUntil = 0
    onStart(id)
    return true
  }

  function skipNow() {
    if (!run) return
    stopHold()
    finish(true)
  }

  function finish(skipped = false) {
    const done = run?.done
    run = null
    root.classList.remove('on', 'skipping')
    card.classList.remove('show')
    hideSub()
    wipe.classList.add('on')
    setTimeout(() => wipe.classList.remove('on'), 360)
    onEnd(skipped)
    done?.()
  }

  function stopHold() {
    if (holdRaf) cancelAnimationFrame(holdRaf)
    holdRaf = 0
    hold = null
    root.classList.remove('skipping')
  }
  function beginHold() {
    if (!run || hold) return
    hold = true
    root.classList.add('skipping')
    holdStart = performance.now()
    const tick = now => {
      if (!hold) return
      if (now - holdStart >= 900) { skipNow(); return }
      holdRaf = requestAnimationFrame(tick)
    }
    holdRaf = requestAnimationFrame(tick)
  }

  // Keys: hold Space or Escape to skip (only while a cutscene runs).
  addEventListener('keydown', e => {
    if (!run || e.repeat) return
    if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
      if (document.activeElement && document.activeElement !== document.body && document.activeElement.closest?.('.dash-modal,#dash-title')) return
      e.preventDefault(); e.stopPropagation()
      beginHold()
    }
  }, true)
  addEventListener('keyup', e => {
    if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') { if (hold) { e.preventDefault(); stopHold() } }
  }, true)
  skip.addEventListener('pointerdown', e => { e.preventDefault(); beginHold() })
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) skip.addEventListener(type, stopHold)

  function time(dt) {
    if (!run) return
    const d = run.data
    run.elapsed += dt
    // Title card hides after its moment.
    if (card._titleUntil && run.elapsed >= card._titleUntil) card.classList.remove('show')
    const shots = d.shots || []
    // Find the shot for the current time (sequential durations).
    let t = 0, index = -1, shot = null
    for (let i = 0; i < shots.length; i++) {
      if (run.elapsed < t + shots[i].dur) { index = i; shot = shots[i]; break }
      t += shots[i].dur
    }
    if (index === -1) { finish(false); return }
    if (index !== run.index) {
      run.index = index
      showLine(shot.line)
    }
    run.shot = shot
  }

  return {
    say, play, playDialogue, talk, cancelTalk, skipNow, options, replaceStrip: onLine,
    get active() { return !!run }, get talking() { return !!talkRun }, get id() { return run?.id || null },
    get shot() { return run?.shot || null }, get elapsed() { return run?.elapsed || 0 },
    time,
    get subtitleVisible() { return sub.classList.contains('show') }
  }
}
