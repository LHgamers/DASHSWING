// A position along a piecewise three-dimensional route, clamped to its end.
export function pointOnPath(points, travel) {
  if (!points?.length) return null
  let left = Math.max(0, travel)
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    if (left <= length) {
      const t = length ? left / length : 0
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
    }
    left -= length
  }
  return [...points[points.length - 1]]
}
