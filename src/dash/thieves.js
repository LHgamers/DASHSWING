// Random thieves for free roam.
//
// They appear far from the player, one per district, and carry a small red
// marker. Walking up and pressing X starts a short brawl; three hits win Aura
// (respect in the city). Aura is saved in this browser.
import * as THREE from 'three'
import { createEncounter } from './encounter.js'
import { placeCampPoints } from './targets.js'

// Street-level camps spread over both cities. Coordinates come from the mission
// data, so they stand on real pavement or roofs, never inside a building.
const CAMPS = [
  [135, -2, 405], [299, 51, 405], [53, 220, 240], [463, 31, 306],
  [-193, -2, 257], [-120, 30, -190], [253, -4, -207], [-275, 1, 183],
  [381, 1, -42], [-357, 1, 553], [217, 1, -120], [161, 1, 479],
  [29, 1, -349], [-29, 1, 627], [505, 1, 553], [-439, 1, 183]
]

const torso = [0x241f38, 0x3a2430, 0x1d2c3a, 0x2e2a1e]
const glowColour = 0xff5367

function shuffle(list) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

export function createThieves({ ctx, game, makeFigure, toast, save, onDamage }) {
  const group = new THREE.Group()
  group.name = 'Roam thieves'
  ctx.scene.add(group)
  let thieves = []
  let aura = Number(save.aura) || 0
  let nearest = null
  let flash = 0
  let template = null
  let lastOpponent = null
  const opponent = createEncounter({ onDamage: health => onDamage?.(health) })

  // Put the imported figure on a thief and hide the painted stand-in.
  function dress(t) {
    if (!template) return
    const model = template.clone(true)
    model.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = true } })
    t.fig.group.add(model)
    const keep = new Set([model, t.ring, t.tag])
    for (const child of t.fig.group.children) if (child.isMesh && !keep.has(child)) child.visible = false
    t.model = model
  }
  // Called once the GLB has arrived.
  function setModel(scene) {
    template = scene
    for (const t of thieves) if (t.alive) dress(t)
  }

  function makeOne(camp, index) {
    const [x, y, z] = camp
    const look = {
      body: torso[index % torso.length],
      head: 0xc48b62,
      hat: 0x16121f
    }
    const fig = makeFigure(look, 1.04)
    fig.group.position.set(x + (Math.random() - .5) * 8, y, z + (Math.random() - .5) * 8)
    const footing = game?.motor?.groundAt?.(fig.group.position.x, fig.group.position.z)
    if (Number.isFinite(footing)) fig.group.position.y = footing
    else if (typeof game?.motor?.groundAt === 'function') fig.group.position.set(x, y, z)
    fig.group.rotation.y = Math.random() * Math.PI * 2
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.55, 28),
      new THREE.MeshBasicMaterial({ color: glowColour, transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.06
    fig.group.add(ring)
    const tag = new THREE.Mesh(
      new THREE.OctahedronGeometry(.32, 0),
      new THREE.MeshBasicMaterial({ color: 0xff9a9a, transparent: true, opacity: .9 })
    )
    tag.position.y = 2.35
    fig.group.add(tag)
    group.add(fig.group)
    const entry = {
      id: 'thief-' + index + '-' + Math.floor(Math.random() * 1e6),
      at: [fig.group.position.x, fig.group.position.y, fig.group.position.z],
      fig, ring, tag,
      hp: 3,
      alive: true,
      value: 1 + Math.floor(Math.random() * 3),
      alerted: false
    }
    dress(entry)
    return entry
  }

  function clear() {
    for (const t of thieves) {
      try { group.remove(t.fig.group) } catch {}
    }
    thieves = []
    nearest = null
    
  }

  // Spawn close to the far edges of the map, never on top of the player.
  function spawn(count = 4, pos = game.motor.position) {
    clear()
    const campPoints = typeof game?.motor?.groundAt === 'function' ? placeCampPoints(game.motor, CAMPS) : CAMPS.map(point => [...point])
    if (campPoints.length < CAMPS.length) toast?.('Avoiding thief camps with no safe footing', 3600)
    if (!campPoints.length) throw new Error('No safe footing is available for thief camps')
    const spots = shuffle(campPoints)
      .map(c => ({ c, d: Math.hypot(c[0] - pos.x, c[2] - pos.z) }))
      .sort((a, b) => b.d - a.d)
    const chosen = spots.filter(s => s.d > 220).slice(0, count)
    const fallback = spots.filter(s => s.d > 80 && !chosen.includes(s))
    while (chosen.length < count && fallback.length) chosen.push(fallback.shift())
    thieves = chosen.map((s, i) => makeOne(s.c, i))
    toast?.(thieves.length + ' thieves spotted at the edges of the city', 3000)
    return thieves
  }

  function update(dt, pos, actions = {}) {
    nearest = null
    
    let best = Infinity
    for (const t of thieves) {
      if (!t.alive) continue
      t.tag.rotation.y += dt * 1.6
      t.tag.position.y = 2.35 + Math.sin(performance.now() * .0018 + t.value) * .12
      t.ring.material.opacity = .4 + Math.sin(performance.now() * .002 + t.value) * .15
      const dx = t.at[0] - pos.x
      const dz = t.at[2] - pos.z
      const d = Math.hypot(pos.x - t.at[0], pos.y - t.at[1], pos.z - t.at[2])
      if (d > 28) t.alerted = false
      if (d < 18 && d > 1) {
        const previous = typeof game?.motor?.groundAt === 'function' ? [...t.at] : null
        const inv = 1 / Math.max(1, d)
        const step = dt * (d < 9 ? 2.8 : 1.35)
        t.fig.group.position.x += dx * inv * step
        t.fig.group.position.z += dz * inv * step
        t.at[0] = t.fig.group.position.x
        t.at[2] = t.fig.group.position.z
        if (d < 6.5) {
          t.fig.group.rotation.y += Math.sin(performance.now() * .004) * dt * .8
        }
        t.fig.group.rotation.y = Math.atan2(dx, dz)
        t.ring.material.opacity = .9
        t.ring.scale.setScalar(1 + .12 * Math.sin(performance.now() * .012))
        // Alternate pursuit/feint so the fight reads as an opponent, not a
        // marker that simply slides toward the player.
        if (t.attackPhase == null) t.attackPhase = Math.random() * Math.PI * 2
        t.attackPhase += dt * (1.1 + t.value * .18)
        t.fig.group.position.x += Math.cos(t.attackPhase) * dt * .32
        t.fig.group.position.z += Math.sin(t.attackPhase) * dt * .32
        const support = game?.motor?.groundAt?.(t.at[0], t.at[2])
        if (Number.isFinite(support) && Math.abs(support - t.at[1]) <= 1.8) {
          t.at[1] = support
          t.fig.group.position.y = support
        } else if (previous) {
          // Do not slide off a roof or into a vehicle while pursuing. The
          // player can re-engage on the real surface instead of a floating Y.
          t.at[0] = previous[0]; t.at[1] = previous[1]; t.at[2] = previous[2]
          t.fig.group.position.set(previous[0], previous[1], previous[2])
        }
        if (!t.alerted) {
          t.alerted = true
          toast?.('Thief alerted · close the gap', 1200)
        }
      } else {
        t.ring.scale.setScalar(1)
      }
      if (d < 6.5 && d < best) { best = d; nearest = t }
    }
    if (nearest !== lastOpponent) {
      opponent.reset({ type: 'takedown' })
      lastOpponent = nearest
    }
    if (nearest) opponent.update(dt, pos, nearest.at, actions)
    if (flash > 0) flash = Math.max(0, flash - dt)
    return nearest
  }

  function hit() {
    const t = nearest
    if (!t || !t.alive || !opponent.interact()) return null
    t.hp -= 1
    flash = .18
    try { t.fig.group.scale.setScalar(1 + (3 - t.hp) * .04) } catch {}
    if (t.hp > 0) {
      toast?.('Thief hit · ' + t.hp + ' left', 900)
      return { hit: true, done: false }
    }
    t.alive = false
    try { group.remove(t.fig.group) } catch {}
    aura += t.value
    save.aura = aura
    toast?.('Aura +' + t.value + ' · respect in the city (' + aura + ')', 2600)
    if (thieves.every(x => !x.alive)) {
      setTimeout(() => { if (!thieves.some(x => x.alive)) toast?.('All thieves gone. New ones will appear in far places.', 3000) }, 1400)
    }
    return { hit: true, done: true, value: t.value }
  }

  // A new game starts with no Aura and no thieves on the map.
  function reset(value = 0) {
    clear()
    aura = Math.max(0, Number(value) || 0)
    save.aura = aura
  }

  return {
    group,
    spawn,
    clear,
    reset,
    setModel,
    update,
    hit,
    get nearest() { return nearest },
    get aura() { return aura },
    get list() { return thieves },
    get points() { return thieves.filter(t => t.alive).map(t => ({ at: t.at, id: t.id })) },
    get health() { return nearest ? opponent.health : null },
    get threat() { return nearest ? opponent.threat : 0 },
    get combatRadius() { return opponent.radius },
    get flash() { return flash }
  }
}
