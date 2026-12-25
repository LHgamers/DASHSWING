import { annex, mills } from '../../world/street/map.js'

// Keep directional input intact at the shoreline and district edges.
// Slow the outward component without turning the player.
export function winds({expanded,borough,crossing,edges:own}) {
  // The city limit is back where it was: the same rectangle the course
  // maker uses (game/courses/place.js), so both agree on where the city
  // ends. Beyond it the wind eases the player back in.
  // The outer city edge from before: the summit (z 294) and both cities stay
  // well inside it. The limit only stops a player who leaves the city.
  const east = 953
  const north = 1218
  // A world can set its own edges: [axis, limit, +1 for a lower bound or -1].
  const base = own ?? [
    ['x',24-east,1], ['x',east,-1],
    ['z',crossing ? -1272 : -134,1], ['z',north,-1]
  ]
  // The inland quarter is a rectangle joined to the far edge, as wide as
  // the city on the west and narrower on the east.
  // Together they form a T, so the edges that apply depend on where you are.
  const inland = borough && !own ? {
    west:mills.avenues[0]+1, east:annex.avenues.at(-1)-1, end:annex.crossings.at(-1)-1
  } : null
  const far = ['z',inland?.end,-1]
  const within = [['x',inland?.west,1], ['x',inland?.east,-1], base[2], far]
  const mouth = [base[0], base[1], base[2], far]
  let edges = base

  function locate(p) {
    if (!inland) return
    const beside = Math.max(inland.west-p.x,p.x-inland.east)
    if (beside < 0) edges = p.z > north ? within : mouth
    // Past both rectangles by a step: hold to whichever is nearer.
    else edges = p.z-north > beside ? within : base
  }

  function leaving(p,s) {
    locate(p)
    return edges.some(([axis,limit,sign]) => {
      const speed = axis === 'x' ? s.vx : s.vz
      return speed*sign < -1.5 && (p[axis]+speed*1.55-limit)*sign < 0
    })
  }

  // True when the player has passed the city's edge. The motor uses it to
  // stop a web catching outside the city and the HUD shows the one line
  // that asks the player to turn back.
  function boundary(p) {
    // The outer rectangle only. The inland quarter's short edges must not
    // count, or the summit itself reads as outside the city.
    return base.some(([axis,limit,sign]) => (p[axis]-limit)*sign < -1.5)
  }

  function wind(p,v,dt,air,heading) {
    locate(p)
    for (const [axis,limit,sign] of edges) {
      const distance = (p[axis]-limit)*sign
      const room = Math.max(0,distance)
      // A bow can push a swimmer beyond the current. Ease back in once
      // the hull has passed, preserving any faster inward stroke.
      if (distance < 0 && crossing && axis === 'x' && p.z < -135 && p.z > -662) {
        const speed = Math.min(5,-distance*3)
        v.x = sign*Math.max(v.x*sign,speed)
        continue
      }
      const out = -v[axis]*sign
      if (out <= 0) continue
      const speed = air ? Math.sqrt(2*54*room) : room/dt
      const target = Math.min(out,speed,room/dt)
      if (target < out && heading[axis]*sign < -.23) {
        const k = target/out
        v.x *= k
        v.z *= k
      } else v[axis] = -sign*target
    }
    if (p.y > 480 && v.y > 0) v.y -= dt*(p.y-480)*3
  }
  return {leaving,wind,boundary}
}
