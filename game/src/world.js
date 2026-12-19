// The waking archipelago: islands, sea, villages, clouds and the mail course.
// Coordinates are metres. x grows east, z grows north, y is altitude.
// The mail run flies roughly north (towards +z) from the home cove to Runway 09.

export function mulberry(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry(20261219);
const pick = (lo, hi) => lo + rand() * (hi - lo);

// Hand-placed islands so the course always reads as a journey: home cove,
// farm isle, twin peaks, lighthouse rock, the long green island, harbour town
// and finally the flat airfield island. Filler islets scatter the horizon.
export const ISLANDS = [
  { x: -350, z: -500, r: 900, h: 120, name: 'Home Cove', hue: 96 },
  { x: 950, z: 650, r: 620, h: 90, name: 'Farm Isle', hue: 84, farm: true },
  { x: -1150, z: 1500, r: 780, h: 330, name: 'Twin Peaks', hue: 130, peaks: 2 },
  { x: 1250, z: 2450, r: 520, h: 210, name: 'Lighthouse Rock', hue: 110, lighthouse: true },
  { x: -650, z: 3600, r: 1050, h: 170, name: 'Long Green Isle', hue: 92, farm: true },
  { x: 1100, z: 4700, r: 700, h: 130, name: 'Harbour Town', hue: 100, town: true },
  { x: -1350, z: 5750, r: 820, h: 390, name: 'Old Volcano', hue: 122, volcano: true },
  { x: 700, z: 6650, r: 560, h: 110, name: 'Palm Cay', hue: 78 },
  { x: 0, z: 8150, r: 1150, h: 46, name: 'Airfield Isle', hue: 88, airfield: true },
  { x: -1900, z: 800, r: 700, h: 200, name: 'West Sister', hue: 118 },
  { x: 2100, z: 3900, r: 900, h: 260, name: 'East Sister', hue: 126 },
  { x: -2200, z: 5200, r: 760, h: 180, name: 'Far West', hue: 104 },
  { x: 1950, z: 7200, r: 680, h: 150, name: 'Far East', hue: 94 },
  { x: -900, z: 9600, r: 1000, h: 300, name: 'North Cape', hue: 132, peaks: 2 },
  { x: 1600, z: 9800, r: 850, h: 220, name: 'North East Cape', hue: 116 },
];
for (let i = 0; i < 26; i++) {
  ISLANDS.push({
    x: pick(-5200, 5200), z: pick(-2600, 12500),
    r: pick(260, 720), h: pick(40, 240),
    name: 'Islet', hue: pick(80, 135), filler: true,
  });
}

// Smooth island height: a cosine dome, so slopes feel like real hills.
export function terrainHeight(x, z) {
  let best = 0;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > isle.r * isle.r) continue;
    const t = Math.sqrt(d2) / isle.r;
    const dome = isle.h * (0.5 + 0.5 * Math.cos(t * Math.PI));
    if (dome > best) best = dome;
  }
  return best;
}

// The eight post-rings. Each one is a gate the mail plane must thread;
// the last one lines the pilot up with the runway.
export const RINGS = [
  { x: 120, z: 900, y: 300, r: 78 },
  { x: 620, z: 1900, y: 380, r: 74 },
  { x: -180, z: 2900, y: 300, r: 74 },
  { x: -760, z: 3950, y: 430, r: 72 },
  { x: 60, z: 4950, y: 340, r: 72 },
  { x: 760, z: 5900, y: 450, r: 70 },
  { x: 180, z: 6850, y: 330, r: 70 },
  { x: 0, z: 7520, y: 210, r: 76 },
];

// Runway 09 on Airfield Isle, pointing north. Threshold at z = 7820.
export const RUNWAY = { x: 0, z0: 7820, z1: 8720, width: 96, y: 46 };

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 && z >= RUNWAY.z0 - 30 && z <= RUNWAY.z1 + 30;
}

// Trees: seeded cones sprinkled over the green slopes, kept off the runway.
export const TREES = [];
for (const isle of ISLANDS) {
  const count = Math.round(isle.r / 16);
  for (let i = 0; i < count; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * isle.r * 0.88;
    const x = isle.x + Math.cos(ang) * dist;
    const z = isle.z + Math.sin(ang) * dist;
    if (onRunway(x, z) || Math.abs(x) < 190 && z > 7300 && z < 9000) continue;
    const y = terrainHeight(x, z);
    if (y < 8) continue;
    TREES.push({ x, z, y, s: pick(13, 30), tone: rand() });
  }
}

// Little houses with warm windows for the harbour town and farm isles.
export const HOUSES = [];
for (const isle of ISLANDS) {
  if (!isle.town && !isle.farm) continue;
  const count = isle.town ? 34 : 10;
  for (let i = 0; i < count; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * isle.r * 0.62;
    const x = isle.x + Math.cos(ang) * dist;
    const z = isle.z + Math.sin(ang) * dist;
    const y = terrainHeight(x, z);
    if (y < 6) continue;
    HOUSES.push({
      x, z, y, w: pick(26, 46), h: pick(20, 42),
      roof: ['#b5523c', '#8f4a63', '#c97b3f', '#7a5a8c'][Math.floor(rand() * 4)],
      wall: ['#f3e2c2', '#e8d3ae', '#f7ecd4', '#dfc9a8'][Math.floor(rand() * 4)],
    });
  }
}

// Patchwork fields on the farm islands: rotated quads in harvest colours.
export const FIELDS = [];
const FIELD_COLOURS = ['#d9b84a', '#a8c256', '#7fb069', '#e3cf7a', '#94b447', '#c9a44a'];
for (const isle of ISLANDS) {
  if (!isle.farm) continue;
  for (let i = 0; i < 14; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * isle.r * 0.66;
    const x = isle.x + Math.cos(ang) * dist;
    const z = isle.z + Math.sin(ang) * dist;
    FIELDS.push({
      x, z, y: terrainHeight(x, z) + 2,
      w: pick(150, 320), d: pick(120, 260), rot: rand() * Math.PI,
      colour: FIELD_COLOURS[Math.floor(rand() * FIELD_COLOURS.length)],
    });
  }
}

// Dawn clouds drifting slowly east, drawn as soft billboards.
export const CLOUDS = [];
for (let i = 0; i < 70; i++) {
  CLOUDS.push({
    x: pick(-6000, 6000), z: pick(-3000, 13000), y: pick(620, 1150),
    s: pick(180, 520), puffs: 4 + Math.floor(rand() * 4), seed: rand() * 100,
  });
}

// Moored sailboats with white sails, bobbing in the bays.
export const BOATS = [];
for (let i = 0; i < 16; i++) {
  const isle = ISLANDS[Math.floor(rand() * 9)];
  const ang = rand() * Math.PI * 2;
  BOATS.push({
    x: isle.x + Math.cos(ang) * isle.r * pick(1.15, 1.5),
    z: isle.z + Math.sin(ang) * isle.r * pick(1.15, 1.5),
    rot: rand() * Math.PI * 2, bob: rand() * 10,
  });
}
