// How this browser's character looks: who they are, the outfit, the rope
// color, and the outfits its races have earned. Kept in one key, read before the first
// frame. None of it leaves the browser: what is earned comes from the
// race's own records here.
import { outfits, outfit, dusk } from '../player/wardrobe.js'
import { webs, web, plain, webOpen } from './fiber/webs.js'
import { people, person, rook } from '../player/people/index.js'

export const closetKey = 'swing-character'
// Hundredths of a second, as the race keeps time: 1:30.00.
export const goldTime = 9000
// What a locked set asks for, in words.
export const asks = {finish:'Find 10 blue circles', gold:'Finish under 1:30'}

// What a best time earns. `best` is in hundredths, or null without a finish.
export function earned(best) {
  const won = new Set()
  if (Number.isFinite(best) && best > 0) {
    won.add('finish')
    if (best < goldTime) won.add('gold')
  }
  return won
}
const adKey = id => 'ad:'+id
export const open = (set,won) => !set.unlock || won.has(set.unlock) || won.has(adKey(set.id))

// The stored record, made safe: known ids or none, and known unlocks.
export function parse(text) {
  let value
  try { value = JSON.parse(text) } catch { value = null }
  if (!value || typeof value !== 'object') value = {}
  const id = typeof value.outfit === 'string' && outfit(value.outfit) ? value.outfit : null
  // The rope color is kept as `rope`, written only once picked. A record from
  // before kept it as `web`, written whether picked or not, as `silver` when
  // the rope was white: any other color there was a pick, and stays.
  const rope = [value.rope, value.web !== 'silver' && value.web].find(id => typeof id === 'string' && web(id))
  const line = rope ?? null
  const won = Array.isArray(value.won) ? value.won.filter(w => (w in asks) || (typeof w === 'string' && w.startsWith('ad:') && outfit(w.slice(3)))) : []
  const who = typeof value.person === 'string' && person(value.person) ? value.person : null
  return {outfit:id,rope:line,won:[...new Set(won)],person:who}
}

const browser = {
  get(key) { try { return localStorage.getItem(key) } catch { return null } },
  set(key,value) { try { localStorage.setItem(key,value) } catch { /* This page only. */ } }
}

// `best()` gives the fastest finish this browser knows of, in hundredths, or
// null. A stored outfit that is not, or no longer, open falls back to the
// person's own.
export function closet({store = browser, best = ()=>null, circles = ()=>0} = {}) {
  let text = null
  try { text = store.get(closetKey) } catch { /* Storage blocked: the defaults. */ }
  const saved = parse(text)
  const won = new Set(saved.won)
  let fastest = null
  try { fastest = best() } catch { /* No record to read. */ }
  for (const w of earned(fastest)) won.add(w)
  const found = () => { try { return Math.max(0, +circles() || 0) } catch { return 0 } }
  const learn = () => {
    // Ember's visible requirement is ten blue circles. Learn it at read
    // time and again while this closet is open, so collecting the tenth in
    // this session opens the reward without a race or rewarded ad.
    if (found() >= 10 && !won.has('finish')) { won.add('finish'); keep() }
  }
  if (found() >= 10) won.add('finish')
  let line = web(saved.rope) || plain, dyed = !!saved.rope
  // A colour opened by blue circles stays open. One that is not yet open
  // falls back to Blue, and the panel says what it asks for.
  if (!webOpen(line, found())) { line = plain; dyed = false }
  let who = person(saved.person) || rook
  // Each person has an outfit of their own, worn until the player picks one;
  // a picked outfit then stays on whoever plays.
  const own = p => { const set = outfit(p.outfit); return set && open(set,won) ? set : dusk }
  let worn = outfit(saved.outfit)
  let picked = !!worn && open(worn,won)
  if (!picked) worn = own(who)
  // Rose is not written down, so a record from before people stays the same;
  // nor is an outfit or a rope color nobody picked.
  const keep = () => {
    const record = {won:[...won]}
    if (picked) record.outfit = worn.id
    if (dyed) record.rope = line.id
    if (who !== rook) record.person = who.id
    try { store.set(closetKey,JSON.stringify(record)) } catch { /* This page only. */ }
  }
  // Write back only what this browser has learnt since: no key for a player
  // who never changes or earns anything.
  if (won.size > saved.won.length || (saved.outfit && saved.outfit !== worn.id)) keep()

  return {
    get worn() { return worn },
    people,
    get person() { return who },
    // Choose who plays; every person is open.
    cast(id) {
      learn()
      const next = person(id)
      if (next && next !== who) {
        who = next
        if (!picked) worn = own(who)
        keep()
      }
      return who
    },
    get web() { return line },
    // Every colour with whether blue circles have opened it yet.
    get webs() { return webs.map(r => ({ ...r, open: webOpen(r, found()), need: r.need || 0 })) },
    // Choose a web colour. A locked one changes nothing and says what it asks.
    dye(id) {
      const next = web(id)
      if (!next) return line
      if (!webOpen(next, found())) return line
      if (next !== line || !dyed) {
        line = next
        dyed = true
        keep()
      }
      return line
    },
    // Kept for code that listed the colours before.
    get webList() { return this.webs },
    get circles() { return found() },
    get won() { return new Set(won) },
    // Unlock a set by watching a rewarded ad. Saved with the other unlocks.
    unlockAd(id) {
      const set = outfit(id)
      if (!set) return null
      const key = adKey(set.id)
      if (!won.has(key)) { won.add(key); keep() }
      return set
    },
    // Every set, in order, with whether it is open and what it asks.
    get list() { learn(); return outfits.map(set=>({set,open:open(set,won),ask:set.unlock ? asks[set.unlock] : ''})) },
    // Choose a set. A locked one changes nothing and says what it asks.
    choose(id) {
      const set = outfit(id)
      if (!set) return {set:worn}
      learn()
      if (!open(set,won)) return {set:worn,locked:asks[set.unlock]}
      if (set !== worn || !picked) {
        worn = set
        picked = true
        keep()
      }
      return {set}
    },
    // A finished run, in hundredths. Returns the sets it opened, if any.
    finish(time) {
      const fresh = []
      for (const w of earned(time)) if (!won.has(w)) {
        won.add(w)
        fresh.push(...outfits.filter(set=>set.unlock === w))
      }
      if (fresh.length) keep()
      return fresh
    }
  }
}
