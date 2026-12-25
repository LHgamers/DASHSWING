// QA-only street routing through the city's own street graph. This chooses
// waypoints; it never moves the player or alters mission objectives.
import { readFileSync } from 'node:fs'
import { readPlan } from '../../src/island/plan.js'

const plan = readPlan(JSON.parse(readFileSync(new URL('../../data/island/plan.json', import.meta.url), 'utf8')))
const adjacent = plan.junctions.map(() => [])
for (const street of plan.streets) {
  const a = plan.junctions[street.a], b = plan.junctions[street.b]
  if (!a || !b) continue
  const cost = Math.hypot(a.x - b.x, a.z - b.z)
  adjacent[street.a].push({ to: street.b, cost })
  adjacent[street.b].push({ to: street.a, cost })
}
function nearest(point) {
  let id = -1, best = Infinity
  for (let i = 0; i < plan.junctions.length; i++) {
    const p = plan.junctions[i], d = (p.x - point[0]) ** 2 + (p.z - point[2]) ** 2
    if (d < best) { best = d; id = i }
  }
  return id
}
function heap() {
  const rows = []
  const up = i => { while (i) { const p = (i - 1) >> 1; if (rows[p][0] <= rows[i][0]) break; [rows[p], rows[i]] = [rows[i], rows[p]]; i = p } }
  return {
    get size() { return rows.length },
    push(row) { rows.push(row); up(rows.length - 1) },
    pop() {
      const root = rows[0], last = rows.pop()
      if (rows.length && last) {
        rows[0] = last
        let i = 0
        for (;;) {
          let small = i
          for (const k of [i * 2 + 1, i * 2 + 2]) if (k < rows.length && rows[k][0] < rows[small][0]) small = k
          if (small === i) break
          ;[rows[i], rows[small]] = [rows[small], rows[i]]
          i = small
        }
      }
      return root
    }
  }
}

export function streetRoute(from, to) {
  if (!Array.isArray(from) || !Array.isArray(to)) return null
  const start = nearest(from), finish = nearest(to)
  if (start < 0 || finish < 0) return null
  const ids = []
  if (start === finish) ids.push(start)
  else {
    const distance = new Float64Array(plan.junctions.length).fill(Infinity)
    const previous = new Int32Array(plan.junctions.length).fill(-1), visited = new Uint8Array(plan.junctions.length)
    const open = heap()
    const estimate = id => { const p = plan.junctions[id], end = plan.junctions[finish]; return Math.hypot(p.x - end.x, p.z - end.z) }
    distance[start] = 0
    open.push([estimate(start), start])
    let visitedCount = 0
    while (open.size && visitedCount++ < plan.junctions.length * 2) {
      const [, current] = open.pop()
      if (visited[current]) continue
      if (current === finish) break
      visited[current] = 1
      for (const edge of adjacent[current]) {
        if (visited[edge.to]) continue
        const candidate = distance[current] + edge.cost
        if (candidate >= distance[edge.to]) continue
        distance[edge.to] = candidate
        previous[edge.to] = current
        open.push([candidate + estimate(edge.to), edge.to])
      }
    }
    if (!Number.isFinite(distance[finish])) return null
    for (let at = finish; at >= 0; at = previous[at]) { ids.push(at); if (at === start) break }
    ids.reverse()
  }
  return ids.map(id => {
    const p = plan.junctions[id]
    return [p.x, -18.6, p.z]
  }).concat([to.slice()])
}
