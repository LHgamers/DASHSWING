// Blue circle collectibles.
//
// They hang over pavements and roofs in both cities. Run, swing or wall-run
// through one to collect it. The count is saved in this browser and opens
// web colours (see game/fiber/webs.js). A small blue pin appears in the HUD
// only when the nearest circle is within 100 m and in front of the player.
import * as THREE from 'three'

// Street-level and roof points spread over both cities. They come from the
// same camps the thieves use, so every one is on real ground.
const SPOTS = [
  [135, -2, 405], [299, 51, 405], [53, 220, 240], [463, 31, 306],
  [-193, -2, 257], [-120, 30, -190], [253, -4, -207], [-275, 1, 183],
  [381, 1, -42], [-357, 1, 553], [217, 1, -120], [161, 1, 479],
  [29, 1, -349], [-29, 1, 627], [505, 1, 553], [-439, 1, 183],
  [84, 1, -266], [-62, 1, 126], [312, 1, 96], [-238, 1, -38]
]

const BLUE = 0x4bd6ff

export function createCircles({ ctx, game, save, write, toast }) {
  const group = new THREE.Group()
  group.name = 'Blue circles'
  ctx.scene.add(group)
  if (!save.explore) save.explore = { circles: [] }
  if (!Array.isArray(save.explore.circles)) save.explore.circles = []
  const taken = new Set(save.explore.circles)
  let items = []
  let nearest = null
  let nearestDistance = Infinity
  let clock = 0

  function makeOne(at, index) {
    const [x, y, z] = at
    const root = new THREE.Group()
    root.position.set(x, y + 2.35, z)
    const mat = new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: .92, depthWrite: false })
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, .13, 10, 34), mat)
    const core = new THREE.Mesh(new THREE.CircleGeometry(.82, 28),
      new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false }))
    const halo = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.75, 34),
      new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: .18, side: THREE.DoubleSide, depthWrite: false }))
    halo.rotation.x = -Math.PI / 2
    root.add(ring, core, halo)
    group.add(root)
    return { id: 'circle-' + index, at: [x, y + 2.35, z], root, ring, core, halo, alive: true }
  }

  function build() {
    clear()
    items = SPOTS.map((at, i) => taken.has('circle-' + i) ? null : makeOne(at, i)).filter(Boolean)
  }
  // A new game puts every blue circle back.
  function reset() {
    taken.clear()
    if (!save.explore) save.explore = { circles: [] }
    save.explore.circles.length = 0
    build()
  }
  function clear() {
    for (const it of items) group.remove(it.root)
    items = []
    nearest = null
  }

  function collect(it) {
    it.alive = false
    group.remove(it.root)
    taken.add(it.id)
    if (!save.explore.circles.includes(it.id)) save.explore.circles.push(it.id)
    try { write?.() } catch {}
    const n = taken.size
    toast?.('Blue circle ' + n + ' · web colours unlock as you collect', 2400)
  }

  // `pos` is the player's body centre. A circle counts from 2.6 m away.
  function update(dt, pos) {
    clock += dt
    nearest = null
    let best = Infinity
    for (const it of items) {
      if (!it.alive) continue
      it.ring.rotation.y += dt * 1.1
      it.ring.rotation.z = Math.sin(clock * 1.3 + it.at[0]) * .18
      it.halo.material.opacity = .12 + Math.sin(clock * 2.1 + it.at[2]) * .07
      it.core.material.opacity = .12 + Math.sin(clock * 2.6 + it.at[1]) * .07
      const dx = pos.x - it.at[0], dy = pos.y + 1 - it.at[1], dz = pos.z - it.at[2]
      const d = Math.hypot(dx, dy, dz)
      if (d < best) { best = d; nearest = it }
      if (d < 2.7) collect(it)
    }
    nearestDistance = best
    return nearest
  }

  return {
    group,
    build,
    reset,
    clear,
    update,
    get count() { return taken.size },
    get points() { return items.filter(it => it.alive).map(it => ({ id: it.id, at: it.at })) },
    // Only the circle in reach: the HUD pin shows for this one, inside 100 m.
    get nearest() { return nearest && nearest.alive && nearestDistance <= 100 ? nearest : null },
    get nearestDistance() { return nearestDistance },
    get list() { return items }
  }
}
