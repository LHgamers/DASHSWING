// DashSwing story and roam data. All dialogue is by id (LINES). No XP,
// levels, currency, streaks or daily/weekly challenges anywhere.

export const SPEAKERS = {
  rook:     { name: 'ROSE',     color: '#ffbd75', filter: 'hero' },
  mara:     { name: 'MARA',     color: '#5fe3cb', filter: 'ally' },
  lowlight: { name: 'LOWLIGHT', color: '#ff8f7c', filter: 'villain' },
  radio:    { name: 'RADIO',    color: '#ffd98a', filter: 'radio' },
  npc:      { name: 'CITIZEN',  color: '#ffe3b8', filter: 'npc' },
  toma:     { name: 'TOMA',     color: '#ffe3b8', filter: 'npc' },
  bell:     { name: 'BELL',     color: '#b9c8ff', filter: 'npc' },
  enemy:    { name: 'GANG',     color: '#ff9a9a', filter: 'villain' },
  system:   { name: 'DASHSWING', color: '#ffedcf', filter: 'system' }
}

export const LINES = {
  'start.1': { who: 'system', text: 'Sunflower. The last light of day.' },
  'open.1': { who: 'rook', text: 'Last light on the rooftops. The city is already moving.' },
  'open.2': { who: 'rook', text: 'One line, one rooftop, one chance to make the night count.' },
  'open.3': { who: 'rook', text: 'The summit. I can see the whole city from here.' },
  'open.4': { who: 'rook', text: 'Alright. Let us see what is worth swinging for.' },
  'start.2': { who: 'rook', text: 'Another sunset. Another city that needs saving.' },
  'start.3': { who: 'mara', text: 'Rose? You there? The lamp towers just went dark.' },
  'start.4': { who: 'rook', text: 'I see it. Give me a line and I am on it.' },
  'spawn.1': { who: 'rook', text: 'Alright. Let us see what is worth swinging for.' },
  'p1.intro': { who: 'mara', text: 'Rose, follow the beacon. Let us see if those webs still work.' },
  'p1.outro': { who: 'mara', text: 'Nice swing. Meet me at the lamp towers.' },
  's1.intro': { who: 'mara', text: 'Three lamp towers are dark. Touch each one and wake it up.' },
  's1.outro': { who: 'rook', text: 'Lamps are on. That was, what, twenty seconds?' },
  's2.intro': { who: 'enemy', text: 'Keep the carts moving! The Collector pays by the battery.' },
  's2.outro': { who: 'rook', text: 'Batteries. Somebody is stealing the city light.' },
  's3.intro': { who: 'lowlight', text: 'Ah. The courier. You are late for the dusk.' },
  's3.outro': { who: 'mara', text: 'A Dusk Engine... and I know whose work that is.' },
  's4.intro': { who: 'mara', text: 'My brother built the first relay. Please tell me this is not his.' },
  's4.outro': { who: 'rook', text: 'Relay is up. We can hear Lowlight loud and clear.' },
  's5.intro': { who: 'mara', text: 'Couriers are running the switch plans across the bridge. Catch them.' },
  's5.outro': { who: 'rook', text: 'They talk fast. I swing faster.' },
  's6.intro': { who: 'mara', text: 'The old power station. Hold the switch while I clear the lines.' },
  's6.outro': { who: 'lowlight', text: 'Let it rest. Let the night people keep their dark.' },
  's7.intro': { who: 'lowlight', text: 'You cannot web a shadow, courier.' },
  's7.outro': { who: 'rook', text: 'Shadow is just a light that has not had its coffee.' },
  's8.intro': { who: 'mara', text: 'The Dusk Engine is on the far bank. End this.' },
  's8.outro': { who: 'rook', text: 'Last light. Hold the line, city.' },
  'ending.1': { who: 'system', text: 'The lamps come back, one street at a time.' },
  'ending.2': { who: 'mara', text: 'You did it, Rose. And my brother... I will find him.' },
  'ending.3': { who: 'rook', text: 'Take your time. I will keep the lights warm.' },
  'ending.4': { who: 'rook', text: 'Unless the city needs me. Then I am already swinging.' },

  // Roam and NPC lines
  'roam.crime.1': { who: 'npc', text: 'Help! They are smashing the shop front!' },
  'roam.crime.out': { who: 'rook', text: 'Stick around. I will handle the paperwork.' },
  'roam.hideout.1': { who: 'mara', text: 'A hideout on the block. Pack it up, quietly.' },
  'roam.hideout.out': { who: 'rook', text: 'Quiet enough, I think.' },
  'roam.rescue.1': { who: 'npc', text: 'My kid is stranded on the next roof over!' },
  'roam.rescue.out': { who: 'npc', text: 'Thank you! You are the best thing on this skyline.' },
  'roam.chase.1': { who: 'mara', text: 'Runner heading up the avenue. Do not lose them.' },
  'roam.chase.out': { who: 'rook', text: 'You ran. I swung. Case closed.' },
  'roam.race.1': { who: 'mara', text: 'Web-ring race, courier rules. Beat the clock.' },
  'roam.race.out': { who: 'rook', text: 'New personal best? I will take it.' },
  'roam.photo.1': { who: 'mara', text: 'The postcard wants that skyline. Get a clean angle.' },
  'roam.photo.out': { who: 'rook', text: 'Frame it. The light is doing half the work.' },
  'roam.collect.1': { who: 'mara', text: 'Somebody dropped a courier pack on the route.' },
  'roam.collect.out': { who: 'rook', text: 'Found it. There is a sandwich in here. It is mine now.' },
  'roam.deliver.1': { who: 'radio', text: 'Courier, parcel due across town. The clock starts now.' },
  'roam.deliver.out': { who: 'rook', text: 'Signed, sealed, swung.' },
  'roam.defend.1': { who: 'mara', text: 'They are sending waves at the relay. Hold it.' },
  'roam.defend.out': { who: 'rook', text: 'Still standing. Still swinging.' },
  'npc.toma.1': { who: 'toma', text: 'Hot noodles! Best view in the city.' },
  'npc.toma.2': { who: 'rook', text: 'Save me a bowl, Toma.' },
  'npc.bell.1': { who: 'bell', text: 'Another save, Rose. The precinct owes you a coffee.' },
  'npc.bell.2': { who: 'rook', text: 'Make it two.' },
  'npc.kid.1': { who: 'npc', text: 'Can you swing all the way to the bridge?' },
  'npc.kid.2': { who: 'rook', text: 'Faster than that. Watch me.' },
  'npc.ivy.1': { who: 'npc', text: 'Fresh rolls, Rose. I saved you the warm one.' },
  'npc.ivy.2': { who: 'rook', text: 'You are the best part of this patrol, Ivy.' },
  'npc.dax.1': { who: 'npc', text: 'I saw a crew hauling batteries toward the river.' },
  'npc.dax.2': { who: 'rook', text: 'That is a lead. Keep your head down, Dax.' },
  'npc.rosa.1': { who: 'npc', text: 'The avenue is quiet again. You did that.' },
  'npc.rosa.2': { who: 'rook', text: 'The city did. I just helped it breathe.' },
  'npc.otto.1': { who: 'npc', text: 'Careful on the west roofs. The old iron gets slick.' },
  'npc.otto.2': { who: 'rook', text: 'Noted. I will keep to the brick.' },
  'npc.mila.1': { who: 'npc', text: 'Harbour lights are back. Looks like home again.' },
  'npc.mila.2': { who: 'rook', text: 'That is what I was hoping for.' },
  'npc.sam.1': { who: 'npc', text: 'Courier route is clear. I can make the bridge now.' },
  'npc.sam.2': { who: 'rook', text: 'Then do not let the sunset beat you there.' },
  'npc.june.1': { who: 'npc', text: 'The relay is holding. You gave us our signal back.' },
  'npc.june.2': { who: 'rook', text: 'Keep it humming. I will check the next block.' },
  'boss.hit': { who: 'rook', text: 'One more thing to fix.' }
}

// Timeline cutscenes: ordered line ids with duration and an optional camera
// beat. `title` shows the big DashSwing card.
export const CUTSCENES = {
  // The full recorded monologue runs across all four subtitle beats.
  opening: { shots: [
    { line: 'open.1', dur: 4.6, cam: 'hero' },
    { line: 'open.2', dur: 5.7, cam: 'hero' },
    { line: 'open.3', dur: 4.25, cam: 'arrive' },
    { line: 'open.4', dur: 4.5, cam: 'arrive' }
  ], next: 'spawn' },
  start: { title: 'DASHSWING', sub: 'A painted city at dusk', shots: [
    { line: 'start.1', dur: 3.2, cam: 'wide' },
    { line: 'start.2', dur: 3.0, cam: 'hero' },
    { line: 'start.3', dur: 3.0, cam: 'hero' },
    { line: 'start.4', dur: 2.4, cam: 'push' }
  ], next: 'spawn' },
  spawn: { title: 'THE SUMMIT', sub: 'Sunflower', shots: [
    { line: 'spawn.1', dur: 2.8, cam: 'push' }
  ] },
  'p1.intro': { shots: [{ line: 'p1.intro', dur: 3.2, cam: 'wide' }] },
  'p1.outro': { shots: [{ line: 'p1.outro', dur: 2.6, cam: 'push' }] },
  's1.intro': { shots: [{ line: 's1.intro', dur: 3.2, cam: 'wide' }] },
  's1.outro': { shots: [{ line: 's1.outro', dur: 2.6, cam: 'hero' }] },
  's2.intro': { shots: [{ line: 's2.intro', dur: 3.0, cam: 'wide' }] },
  's2.outro': { shots: [{ line: 's2.outro', dur: 2.8, cam: 'hero' }] },
  's3.intro': { title: 'THE COLLECTOR', sub: 'Boss', shots: [{ line: 's3.intro', dur: 3.4, cam: 'push' }] },
  's3.outro': { shots: [{ line: 's3.outro', dur: 3.0, cam: 'hero' }] },
  's4.intro': { shots: [{ line: 's4.intro', dur: 3.6, cam: 'wide' }] },
  's4.outro': { shots: [{ line: 's4.outro', dur: 2.8, cam: 'hero' }] },
  's5.intro': { shots: [{ line: 's5.intro', dur: 3.4, cam: 'wide' }] },
  's5.outro': { shots: [{ line: 's5.outro', dur: 2.6, cam: 'hero' }] },
  's6.intro': { shots: [{ line: 's6.intro', dur: 3.4, cam: 'wide' }] },
  's6.outro': { shots: [{ line: 's6.outro', dur: 3.2, cam: 'push' }] },
  's7.intro': { title: 'LOWLIGHT', sub: 'Boss', shots: [{ line: 's7.intro', dur: 3.4, cam: 'push' }] },
  's7.outro': { shots: [{ line: 's7.outro', dur: 3.0, cam: 'hero' }] },
  's8.intro': { shots: [{ line: 's8.intro', dur: 3.2, cam: 'wide' }] },
  's8.outro': { shots: [{ line: 's8.outro', dur: 2.8, cam: 'hero' }] },
  ending: { title: 'DASHSWING', sub: 'The last light', shots: [
    { line: 'ending.1', dur: 3.4, cam: 'wide' },
    { line: 'ending.2', dur: 3.4, cam: 'hero' },
    { line: 'ending.3', dur: 3.2, cam: 'hero' },
    { line: 'ending.4', dur: 3.2, cam: 'push' }
  ] }
}

// Story missions. Every step: type, point [x,y,z], radius r, label, and the
// data its type needs (count, hold seconds, time limit).
export const STORY = [
  {
    id: 'p1', act: 0, title: 'The Lines', district: 'Summit', type: 'Tutorial',
    intro: 'p1.intro', outro: 'p1.outro', hook: 'Head down the avenue to the lamp towers.',
    steps: [{ type: 'reach', at: [53, 220, 240], r: 26, label: 'Swing to the marked rooftop' }]
  },
  {
    id: 's1', act: 1, title: 'Lights Out', district: 'Avenue and Market', type: 'Reach',
    intro: 's1.intro', outro: 's1.outro', hook: 'Gang lookouts are draining a lamp on the next block.',
    steps: [
      { type: 'reach', at: [53, 1, -120], r: 22, label: 'Relight the lamp tower (1/3)' },
      { type: 'reach', at: [463, 31, 306], r: 22, label: 'Relight the lamp tower (2/3)' },
      { type: 'reach', at: [-29, 51, 331], r: 22, label: 'Relight the lamp tower (3/3)' }
    ]
  },
  {
    id: 's2', act: 1, title: 'Street Sweep', district: 'Downtown', type: 'Takedown',
    intro: 's2.intro', outro: 's2.outro', hook: 'The batteries lead to a rooftop rig.',
    steps: [{ type: 'takedown', at: [253, -4, -207], r: 20, count: 5, label: 'Web up the gang lookouts' }]
  },
  {
    id: 's3', act: 1, title: 'The Collector', district: 'Market Roof', type: 'Boss',
    boss: 'The Collector',
    intro: 's3.intro', outro: 's3.outro', hook: 'Mara knows whose design powers the rig.',
    steps: [{ type: 'boss', at: [299, 51, 405], r: 24, count: 6, label: 'Break the Collector rig' }]
  },
  {
    id: 's4', act: 2, title: 'The Listener', district: 'Radio Tower', type: 'Timed delivery',
    intro: 's4.intro', outro: 's4.outro', hook: 'Couriers are carrying switch plans over the bridge.',
    steps: [{ type: 'timed', at: [139, -7, -350], r: 22, time: 75, label: 'Deliver the relay to the radio tower' }]
  },
  {
    id: 's5', act: 2, title: 'Crosswind', district: 'Bridge Approach', type: 'Chase',
    intro: 's5.intro', outro: 's5.outro', hook: 'The switch station is under the old power plant.',
    steps: [{ type: 'chase', at: [[463, 31, 132], [-120, 30, -190], [43, -7, -329]], r: 22, time: 95, runner: true, speed: 10, label: 'Catch the fleeing couriers' }]
  },
  {
    id: 's6', act: 2, title: 'Blackout', district: 'Old Power Station', type: 'Defend',
    intro: 's6.intro', outro: 's6.outro', hook: 'Lowlight is at the core of the Dusk Engine.',
    steps: [{ type: 'defend', at: [-193, 31, -42], r: 22, hold: 30, label: 'Hold the switch' }]
  },
  {
    id: 's7', act: 3, title: 'Lowlight', district: 'Dusk Engine Core', type: 'Boss',
    boss: 'Lowlight',
    intro: 's7.intro', outro: 's7.outro', hook: 'The engine is on the bridge, draining the last lamp.',
    steps: [
      { type: 'boss', at: [-193, -2, 257], r: 24, count: 3, label: 'Break the first shield core' },
      { type: 'boss', at: [-193, 51, 109], r: 24, count: 1, label: 'Web Lowlight' }
    ]
  },
  {
    id: 's8', act: 3, title: 'Last Light', district: 'The Bridge', type: 'Finale',
    intro: 's8.intro', outro: 's8.outro', hook: 'Free roam stays open after the ending.',
    steps: [
      { type: 'boss', at: [219, 42, -464], r: 26, count: 3, label: 'Break the bridge shield' },
      { type: 'boss', at: [444, 15, -685], r: 26, count: 1, label: 'Web the Dusk Engine' }
    ],
    ending: 'ending'
  }
]

export const ACTS = {
  0: 'Prologue', 1: 'Act 1: Lights Out', 2: 'Act 2: The Listener', 3: 'Act 3: Last Light'
}

// Roam missions: at least 8 types, replayable, any time.
export const ROAM = [
  { id: 'r-crime', type: 'Street crime', title: 'Shop Front Trouble', intro: 'roam.crime.1', outro: 'roam.crime.out',
    steps: [{ type: 'takedown', at: [53, 2, 110], r: 22, count: 4, label: 'Stop the street crime', icon: 'crime' }] },
  { id: 'r-hideout', type: 'Gang hideout', title: 'Hideout Takedown', intro: 'roam.hideout.1', outro: 'roam.hideout.out',
    steps: [{ type: 'takedown', at: [-193, 31, -42], r: 22, count: 5, label: 'Clear the hideout', icon: 'hideout' }] },
  { id: 'r-rescue', type: 'Rescue', title: 'Rooftop Rescue', intro: 'roam.rescue.1', outro: 'roam.rescue.out',
    steps: [
      { type: 'reach', at: [-29, 51, 331], r: 22, label: 'Reach the stranded civilian', icon: 'rescue' },
      { type: 'reach', at: [135, -2, 405], r: 22, label: 'Escort them to the safe roof', icon: 'rescue' }
    ] },
  { id: 'r-chase', type: 'Chase', title: 'Runner on the Avenue', intro: 'roam.chase.1', outro: 'roam.chase.out',
    steps: [{ type: 'chase', at: [[135, -2, 405], [299, 51, 405]], r: 22, time: 70, label: 'Catch the fleeing runner', icon: 'chase' }] },
  { id: 'r-race', type: 'Web-ring race', title: 'Courier Ring Race', intro: 'roam.race.1', outro: 'roam.race.out',
    steps: [{ type: 'chase', at: [[53, 220, 240], [53, 1, -120], [253, -4, -207]], r: 26, time: 90, label: 'Through the web rings', icon: 'race' }] },
  { id: 'r-photo', type: 'Photo', title: 'Skyline Postcard', intro: 'roam.photo.1', outro: 'roam.photo.out',
    steps: [{ type: 'photo', at: [463, 31, 306], r: 22, label: 'Frame the skyline and press X', icon: 'photo' }] },
  { id: 'r-deliver', type: 'Timed delivery', title: 'Hot Parcel', intro: 'roam.deliver.1', outro: 'roam.deliver.out',
    steps: [{ type: 'timed', at: [-193, -2, 257], r: 22, time: 60, label: 'Deliver the parcel in time', icon: 'deliver' }] },
  { id: 'r-defend', type: 'Defend', title: 'Hold the Relay', intro: 'roam.defend.1', outro: 'roam.defend.out',
    steps: [{ type: 'defend', at: [-120, 30, -190], r: 22, hold: 20, label: 'Defend the relay', icon: 'defend' }] }
]

// Named NPCs placed at street level on the map. All original characters.
export const NPCS = [
  { id: 'toma', name: 'Toma', at: [62, 1.0, 100], yaw: 2.4, lines: ['npc.toma.1', 'npc.toma.2'], look: { body: 0xb7513d, head: 0xd9a07a, hat: 0xffbd75 } },
  { id: 'bell', name: 'Officer Bell', at: [-184, 1.0, 100], yaw: 0.7, lines: ['npc.bell.1', 'npc.bell.2'], look: { body: 0x36507a, head: 0xb98262, hat: 0x201b34 } },
  { id: 'kid', name: 'Neighbourhood Kid', at: [44, 1.0, -112], yaw: -0.4, lines: ['npc.kid.1', 'npc.kid.2'], look: { body: 0x47a89c, head: 0xc48b62, hat: 0xff8f7c } },
  { id: 'ivy', name: 'Baker Ivy', at: [135, -2, 405], yaw: 1.2, lines: ['npc.ivy.1', 'npc.ivy.2'], look: { body: 0xd9a07a, head: 0xe8b48f, hat: 0xfff3dc } },
  { id: 'dax', name: 'Dax', at: [299, 51, 405], yaw: -2.1, lines: ['npc.dax.1', 'npc.dax.2'], look: { body: 0x36507a, head: 0xb98262, hat: 0x201b34 } },
  { id: 'rosa', name: 'Rosa', at: [-193, -2, 257], yaw: 0.4, lines: ['npc.rosa.1', 'npc.rosa.2'], look: { body: 0x6a3f5e, head: 0xd9a07a, hat: 0xffbd75 } },
  { id: 'june', name: 'Engineer June', at: [53, 220, 240], yaw: 2.8, lines: ['npc.june.1', 'npc.june.2'], look: { body: 0x2f4a3c, head: 0xc48b62, hat: 0xff8f7c } },
  { id: 'otto', name: 'Otto', at: [-275, 1, 183], yaw: -0.9, lines: ['npc.otto.1', 'npc.otto.2'], look: { body: 0x4d3a2a, head: 0xb98262, hat: 0x161328 } },
  { id: 'mila', name: 'Mila', at: [381, 1, -42], yaw: 1.7, lines: ['npc.mila.1', 'npc.mila.2'], look: { body: 0x1f6478, head: 0xd9a07a, hat: 0xfff3dc } },
  { id: 'sam', name: 'Courier Sam', at: [217, 1, -120], yaw: -2.6, lines: ['npc.sam.1', 'npc.sam.2'], look: { body: 0xb7513d, head: 0xc48b62, hat: 0xffbd75 } },
  { id: 'dock', name: 'Harbour Dockhand', at: [505, 1, 553], yaw: -1.4, lines: ['npc.bell.1', 'npc.kid.1'], look: { body: 0x36507a, head: 0xb98262, hat: 0xffbd75 } },
  { id: 'marina', name: 'Marina Skipper', at: [-357, 1, 553], yaw: 1.2, lines: ['npc.mila.1', 'npc.sam.1'], look: { body: 0x1f6478, head: 0xd9a07a, hat: 0xfff3dc } }
]

export const TIPS = [
  'Hold E on the upswing to launch. Let go early to fly forward, later to fly up.',
  'Press Space in mid-air for a rope zip. Press it again on arrival for a point launch.',
  'Sprint into a wall to run up it. Meet a wall at a walk and you run along it.',
  'Photo targets wait near the story marks. Press X to interact.',
  'The map (N) shows story missions, roam activities and your custom waypoint.',
  'Press F in a race to face the next checkpoint. R restarts at the summit.'
]
