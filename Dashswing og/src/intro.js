import introUrl from '../lh-games-intro.mp4?url'

const root = document.getElementById('lh-intro')

if (root) {
  const video = root.querySelector('video')
  const sound = root.querySelector('[data-intro-sound]')
  const status = root.querySelector('.lh-intro-status')
  let closed = false

  function finish() {
    if (closed) return
    closed = true
    root.hidden = true
    video.pause()
    video.removeAttribute('src')
    video.load()
  }

  sound.addEventListener('click', async () => {
    if (video.paused) {
      try { await video.play() }
      catch (error) {
        status.textContent = 'The intro could not play.'
        console.error('LH Games intro playback failed', error)
        return
      }
    }
    video.muted = !video.muted
    sound.textContent = video.muted ? 'Enable intro sound' : 'Mute intro'
  })
  root.querySelector('[data-intro-skip]').addEventListener('click', finish)
  video.addEventListener('ended', finish, {once:true})
  video.addEventListener('error', () => {
    status.textContent = 'Intro video unavailable.'
    console.error('LH Games intro video failed to load', video.error)
  }, {once:true})

  root.hidden = false
  video.preload = 'auto'
  video.src = introUrl
  video.play().catch(error => {
    if (error?.name === 'NotAllowedError') status.textContent = 'Tap Enable intro sound to start the video.'
    else {
      status.textContent = 'The intro could not play.'
      console.error('LH Games intro playback failed', error)
    }
  })
}
