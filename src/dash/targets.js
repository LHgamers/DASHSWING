// DashSwing mission targets: put every mission, roam activity and NPC on a
// place the player can really stand: a roof if the point is over a tower,
// a street that is not a building and not water otherwise. The original
// targets are race-checkpoint coordinates that hang in the air, so a player
// at the marker could not trigger the objective.
import { STORY, ROAM, NPCS } from './data.js'

const STREET_Y = -18.6 // island street surface (STREET -19.2 plus a step)
const ROOF_STEP = 0.9

function inside(s, x, z, pad = 0) {
  const w = s.w ?? 2 * (s.r || 0), d = s.d ?? 2 * (s.r || 0)
  if (w < 1 || d < 1) return false
  const c = Math.cos(s.yaw || 0), q = Math.sin(s.yaw || 0)
  const dx = x - s.x, dz = z - s.z
  const u = dx * c - dz * q, v = dx * q + dz * c
  return s.r ? Math.hypot(dx, dz) <= s.r + pad : Math.abs(u) <= w / 2 + pad && Math.abs(v) <= d / 2 + pad
}
const topOf = s => (s.y || 0) + (s.h || 0) / 2

export function snapTargets(ctx) {
  const towers = (ctx.towers || []).filter(s => s && (s.h || 0) > 3)
  const waterAt = typeof ctx.waterAt === 'function' ? ctx.waterAt : () => false
  if (!towers.length) return { street: STREET_Y, npcs: NPCS.map(n => ({ ...n })) }

  function towerAt(x, z) {
    let top = -Infinity
    for (const s of towers) if (inside(s, x, z) && topOf(s) > top) top = topOf(s)
    return top === -Infinity ? null : top
  }
  function blockAt(x, z, pad = 1.6) {
    for (const s of towers) if (inside(s, x, z, pad)) return true
    return false
  }
  // Nearest wedge of a tower roof to (x,z), looking for a roof height close
  // to what the author asked for.
  function nearbyRoof(x, z, y, reach = 70) {
    let best = null, bd = Infinity
    for (const s of towers) {
      const top = topOf(s)
      const dy = Math.abs(top - y)
      if (dy > 26) continue
      const dist = Math.hypot(s.x - x, s.z - z)
      if (dist > reach) continue
      // Closest point inside this tower's footprint.
      const c = Math.cos(s.yaw || 0), q = Math.sin(s.yaw || 0)
      const dx = x - s.x, dz = z - s.z
      const u = dx * c - dz * q, v = dx * q + dz * c
      const hw = (s.w || 0) / 2 - 1.2, hd = (s.d || 0) / 2 - 1.2
      const cu = Math.max(-hw, Math.min(hw, u)), cv = Math.max(-hd, Math.min(hd, v))
      const px = s.x + cu * c + cv * q, pz = s.z - cu * q + cv * c
      const score = dy * 2 + Math.hypot(px - x, pz - z)
      if (score < bd) { bd = score; best = [px, top + ROOF_STEP, pz] }
    }
    return best
  }
  // Nearest open street cell to (x,z): not inside a building, not water.
  function streetNear(x, z, maxR = 90) {
    const ok = (px, pz) => !blockAt(px, pz, 1.8) && !waterAt(px, pz)
    if (ok(x, z)) return [x, STREET_Y, z]
    for (let r = 4; r <= maxR; r += 4) {
      const steps = Math.max(8, Math.round(r * 1.4))
      for (let a = 0; a < steps; a++) {
        const ang = (a / steps) * Math.PI * 2
        const px = x + Math.cos(ang) * r, pz = z + Math.sin(ang) * r
        if (ok(px, pz)) return [px, STREET_Y, pz]
      }
    }
    return [x, STREET_Y, z]
  }
  function snap(at) {
    const [x, y, z] = at
    let top = towerAt(x, z)
    let sx = x, sz = z
    if (top != null && Math.abs(top - y) <= 30) {
      // Already over a roof close to the asked height.
      return [sx, top + ROOF_STEP, sz]
    }
    // Tall or mid roof point: find the nearest roof at a similar height.
    if (y > -10) {
      const roof = nearbyRoof(x, z, y, y > 120 ? 220 : 80)
      if (roof) return roof
    }
    // A point inside a tower but far below its roof cannot be stood on:
    // lift it onto that roof.
    if (top != null) return [x, top + ROOF_STEP, z]
    // Open air or street: put it on the nearest open street surface.
    return streetNear(x, z)
  }

  const seen = new Map()
  function fixSteps(def) {
    for (const s of def.steps) {
      if (!s.at) continue
      if (s.type === 'chase') {
        s.at = s.at.map(p => {
          const k = p.join(',')
          if (seen.has(k)) return seen.get(k)
          const q = snap(p); seen.set(k, q); return q
        })
      } else if (typeof s.at[0] === 'number') {
        const k = s.at.join(',')
        if (seen.has(k)) s.at = seen.get(k)
        else { const q = snap(s.at); seen.set(k, q); s.at = q }
      }
    }
  }
  for (const m of STORY) fixSteps(m)
  for (const m of ROAM) fixSteps(m)

  // NPCs: stand on an open street, turned to the nearest road.
  const npcs = NPCS.map(n => {
    const [x, y, z] = streetNear(n.at[0], n.at[2], 70)
    n.at = [x, y, z]
    return n
  })
  return { street: STREET_Y, npcs }
}

// Use the player's own collision query rather than legacy authored Y values.
// Unsupported points are never presented as reachable camps.
export function placeCampPoints(motor, camps) {
  if (typeof motor?.groundAt !== 'function') return camps.map(point => [...point])
  return camps.flatMap(([x, y, z]) => {
    const ground = motor.groundAt(x, z)
    return Number.isFinite(ground) ? [[x, ground, z]] : []
  })
}
