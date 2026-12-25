// A small encounter model shared by missions and by focused regression tests.
// Enemy wind-ups give the player time to use the existing movement defenses:
// a jump, zip, wall clearance, or a swing away. No extra button or stat tree.
const STEP = 1 / 60, HEALTH = 3

export function createEncounter({ onDamage = () => {}, onNotice = () => {} } = {}) {
  let boss = false, health = HEALTH, timer = 0, windup = 0, total = 1, vulnerable = 0, openings = 0, recovery = 0

  function reset(step) {
    boss = step?.type === 'boss'
    health = HEALTH
    timer = boss ? 2 : 1.6
    windup = vulnerable = recovery = 0
    openings = 0
    total = boss ? .9 : 1.05
  }

  function strike(pos, evade) {
    // A boss gives a long, explicit counter window, broken into two groups
    // of three. Other groups keep their ordinary X-tap interaction rhythm.
    vulnerable = boss ? 4 : 0
    openings = boss ? 3 : 0
    timer = boss ? 0 : 3.2
    const dx = pos.x - (strike.at?.[0] ?? pos.x), dz = pos.z - (strike.at?.[2] ?? pos.z), dy = (pos.y ?? 0) - (strike.at?.[1] ?? pos.y)
    const near = Math.hypot(dx, dz) <= (boss ? 8 : 4.8) && Math.abs(dy) <= 5
    if (near && !evade && recovery <= 0) {
      health = Math.max(0, health - 1)
      recovery = 1.2
      onDamage(health)
    }
  }

  function update(dt, pos, at, { evade = false } = {}) {
    if (dt <= 0) return health > 0 ? null : 'stunned'
    let left = dt
    while (left > 0) {
      const step = Math.min(STEP, left)
      left -= step
      recovery = Math.max(0, recovery - step)
      vulnerable = Math.max(0, vulnerable - step)
      if (health <= 0) {
        reset({ type: boss ? 'boss' : 'takedown' })
        return 'stunned'
      }
      if (windup > 0) {
        windup -= step
        if (windup <= 0) { strike.at = at; strike(pos, evade); strike.at = null; windup = 0 }
        continue
      }
      if (vulnerable > 0) continue
      const dx = pos.x - at[0], dz = pos.z - at[2], dy = (pos.y ?? 0) - at[1]
      const inside = Math.hypot(dx, dz) <= (boss ? 15 : 9) && Math.abs(dy) <= 7
      if (!inside) continue
      timer -= step
      if (timer <= 0) { windup = total; onNotice?.(boss ? 'boss' : 'gang') }
    }
    return null
  }

  function interact() {
    if (boss && vulnerable <= 0) return false
    if (boss) {
      openings--
      if (openings <= 0) vulnerable = 0
    }
    return true
  }

  return {
    reset, update, interact,
    get health() { return health },
    get threat() { return windup > 0 ? Math.min(1, Math.max(0, 1 - windup / total)) : 0 },
    get vulnerable() { return vulnerable },
    get vulnerableOpenings() { return openings },
    get protected() { return boss && vulnerable <= 0 },
    get radius() { return boss ? 8 : 4.8 }
  }
}
