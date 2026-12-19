// Dawn Post — Archipelago Run.
// Thread eight glowing post-rings over a waking archipelago, then land the
// little mail plane on Runway 09 before the kettle boils.
import { RINGS, RUNWAY, terrainHeight, onRunway } from './world.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import { PostAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const titleCard = document.getElementById('titleCard');
const endCard = document.getElementById('endCard');
const pauseCard = document.getElementById('pauseCard');
const toast = document.getElementById('toast');
const audio = new PostAudio();

const DIFFICULTY = {
  calm: { label: 'Calm dawn', wind: 0.6, time: 300, bonus: 0 },
  breezy: { label: 'Breezy', wind: 2.6, time: 260, bonus: 600 },
  gale: { label: 'Gale run', wind: 5.2, time: 225, bonus: 1400 },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

const state = {
  mode: 'title', // title | flying | paused | won | crashed
  difficulty: 'breezy',
  plane: null,
  nextRing: 0,
  score: 0,
  timeLeft: 260,
  elapsed: 0,
  wind: 0,
  cockpit: false,
  muted: false,
  particles: [],
  prevRingSide: 1,
  toastUntil: 0,
  landingNote: '',
};

function freshPlane() {
  return {
    x: 0, y: 300, z: -350,
    heading: 0.06, pitch: 0.02, roll: 0,
    speed: 52, throttle: 0.62, vy: 0,
  };
}

function reset(mode = 'title') {
  state.plane = freshPlane();
  state.nextRing = 0;
  state.score = 0;
  state.elapsed = 0;
  state.timeLeft = DIFFICULTY[state.difficulty].time;
  state.particles = [];
  state.mode = mode;
  state.prevRingSide = ringSide(RINGS[0]);
  endCard.classList.add('hidden');
  pauseCard.classList.add('hidden');
  titleCard.classList.toggle('hidden', mode !== 'title');
}

function showToast(text, seconds = 2.2) {
  toast.textContent = text;
  toast.classList.add('show');
  state.toastUntil = performance.now() / 1000 + seconds;
}

// Signed distance of the plane from a ring's plane, along the course axis.
function ringSide(ring) {
  const i = RINGS.indexOf(ring);
  const prev = i === 0 ? { x: 0, z: -350 } : RINGS[i - 1];
  const next = i === RINGS.length - 1 ? { x: RUNWAY.x, z: RUNWAY.z0 } : RINGS[i + 1];
  let nx = next.x - prev.x, nz = next.z - prev.z;
  const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
  return (state.plane.x - ring.x) * nx + (state.plane.z - ring.z) * nz;
}

function burst(x, y, z, colour, count = 42, spread = 26, sizeScale = 1) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * spread;
    state.particles.push({
      x, y, z,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 + 6, vz: (Math.random() - 0.5) * v,
      life: 1, decay: 0.55 + Math.random() * 0.6,
      size: (3.5 + Math.random() * 5) * sizeScale, colour, alpha: 0.95, gravity: -9,
    });
  }
}

function exhaust(dt) {
  const p = state.plane;
  if (Math.random() < dt * 26 * (0.4 + p.throttle)) {
    state.particles.push({
      x: p.x - Math.sin(p.heading) * 16 + (Math.random() - 0.5) * 3,
      y: p.y - 3 + (Math.random() - 0.5) * 2,
      z: p.z - Math.cos(p.heading) * 16 + (Math.random() - 0.5) * 3,
      vx: (Math.random() - 0.5) * 3, vy: 1.6, vz: (Math.random() - 0.5) * 3,
      life: 1, decay: 1.5, size: 3.2, colour: '#f4ede0', alpha: 0.34, gravity: 1.2,
    });
  }
}

function updateParticles(dt) {
  for (const pt of state.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy += (pt.gravity || 0) * dt;
    pt.life -= pt.decay * dt;
  }
  state.particles = state.particles.filter(pt => pt.life > 0);
}

// ---- Input ---------------------------------------------------------------
const keys = new Set();
let mouseSteer = null;

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  if (k === 'm') { state.muted = audio.toggleMute(); }
  if (k === 'c' && (state.mode === 'flying' || state.mode === 'title')) {
    state.cockpit = !state.cockpit;
    showToast(state.cockpit ? '🛩 Cockpit view' : '🛩 Chase view', 1.2);
  }
  if (k === 'p' || k === 'escape') togglePause();
  if (k === 'r' && state.mode !== 'title') startRun();
  if ((k === 'enter' || k === ' ') && state.mode === 'title') startRun();
  if ((k === 'enter' || k === ' ') && (state.mode === 'won' || state.mode === 'crashed')) startRun();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  mouseSteer = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (mouseSteer) { mouseSteer.x = e.clientX; mouseSteer.y = e.clientY; }
});
canvas.addEventListener('pointerup', () => { mouseSteer = null; });
canvas.addEventListener('wheel', (e) => {
  if (state.mode !== 'flying') return;
  e.preventDefault();
  state.plane.throttle = clamp(state.plane.throttle - Math.sign(e.deltaY) * 0.06, 0, 1);
}, { passive: false });

document.querySelectorAll('.diff').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.diff').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    state.difficulty = btn.dataset.diff;
    audio.ensure(); audio.click();
    reset('title');
  });
});
document.getElementById('startBtn').addEventListener('click', () => { audio.ensure(); startRun(); });
document.getElementById('againBtn').addEventListener('click', () => { audio.ensure(); startRun(); });

function togglePause() {
  if (state.mode === 'flying') {
    state.mode = 'paused';
    pauseCard.classList.remove('hidden');
  } else if (state.mode === 'paused') {
    state.mode = 'flying';
    pauseCard.classList.add('hidden');
  }
}

function startRun() {
  audio.ensure();
  reset('flying');
  showToast('✉ The mail must fly — ring 1 ahead!', 2.6);
}

// ---- Flight model ----------------------------------------------------------
function stepFlight(dt, time) {
  const p = state.plane;
  const diff = DIFFICULTY[state.difficulty];

  let rollInput = 0, pitchInput = 0;
  if (keys.has('arrowleft') || keys.has('a')) rollInput -= 1;
  if (keys.has('arrowright') || keys.has('d')) rollInput += 1;
  if (keys.has('arrowup')) pitchInput += 1;
  if (keys.has('arrowdown')) pitchInput -= 1;
  if (mouseSteer) {
    const rect = canvas.getBoundingClientRect();
    rollInput += clamp((mouseSteer.x - (rect.left + rect.width / 2)) / (rect.width * 0.32), -1, 1);
    pitchInput += clamp(((rect.top + rect.height * 0.46) - mouseSteer.y) / (rect.height * 0.3), -1, 1);
  }
  if (keys.has('w') || keys.has('shift')) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (keys.has('s') || keys.has('control')) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
  if (keys.has('b')) p.throttle = clamp(p.throttle - dt * 1.4, 0, 1);

  // Bank and pitch ease towards the pilot's demand; the plane self-levels.
  const targetRoll = clamp(rollInput, -1, 1) * 0.92;
  p.roll = lerp(p.roll, targetRoll, 1 - Math.exp(-dt * 3.4));
  const targetPitch = clamp(pitchInput, -1, 1) * 0.42;
  p.pitch = lerp(p.pitch, targetPitch, 1 - Math.exp(-dt * 2.6));

  // Turning comes from banking, as it should.
  const turnRate = Math.tan(clamp(p.roll, -1, 1)) * 0.42 * clamp(52 / Math.max(p.speed, 24), 0.55, 1.5);
  p.heading += turnRate * dt;

  // Energy: throttle adds, drag and climbing take away. Stall below ~26 m/s.
  const thrust = p.throttle * 30;
  const drag = 0.0038 * p.speed * p.speed + 4.5;
  const gravityAlongPath = Math.sin(p.pitch) * 26;
  p.speed = clamp(p.speed + (thrust - drag - gravityAlongPath) * dt, 12, 96);
  const lift = clamp((p.speed - 20) / 26, 0, 1.15);
  p.vy = Math.sin(p.pitch) * p.speed * lift - (1 - lift) * 13;

  // Dawn breeze with gusts, pushing the little plane sideways.
  state.wind = diff.wind * (0.65 + 0.35 * Math.sin(time * 0.23) + 0.3 * Math.sin(time * 0.91 + 2));
  const windMs = state.wind * 0.514;

  p.x += (Math.sin(p.heading) * Math.cos(p.pitch) * p.speed + windMs) * dt;
  p.z += Math.cos(p.heading) * Math.cos(p.pitch) * p.speed * dt;
  p.y += p.vy * dt;
  p.y = Math.min(p.y, 1250);

  // Keep the mail run over the archipelago.
  p.x = clamp(p.x, -3400, 3400);
  p.z = clamp(p.z, -1400, 10800);

  exhaust(dt);
  checkRings();
  checkGround(time);
}

function checkRings() {
  if (state.nextRing >= RINGS.length) return;
  const ring = RINGS[state.nextRing];
  const side = ringSide(ring);
  const distToCentre = Math.hypot(state.plane.x - ring.x, state.plane.y - ring.y, state.plane.z - ring.z);
  if (state.prevRingSide < 0 && side >= 0) {
    const radial = Math.hypot(state.plane.x - ring.x, state.plane.y - ring.y);
    if (radial <= ring.r) {
      const centred = radial < ring.r * 0.38;
      const points = centred ? 1500 : 1000;
      state.score += points;
      state.nextRing += 1;
      audio.ringChime(state.nextRing);
      burst(ring.x, ring.y, ring.z, centred ? '#ffc456' : '#37e0c8', centred ? 70 : 46, 34);
      if (state.nextRing >= RINGS.length) {
        showToast('🎉 All eight rings! Now land on Runway 09', 3.2);
      } else {
        showToast(centred ? `🎯 Dead centre! +${points}` : `✉ Ring ${state.nextRing} threaded! +${points}`, 2.1);
      }
      if (state.nextRing < RINGS.length) state.prevRingSide = ringSide(RINGS[state.nextRing]);
      return;
    }
    showToast('💨 Missed the gate — circle back!', 2.2);
  }
  if (distToCentre < ring.r * 0.9 && side >= 0 && state.prevRingSide < 0) {
    // Safety net for very fast crossings between frames.
    state.prevRingSide = side;
    return;
  }
  state.prevRingSide = side;
}

function checkGround(time) {
  const p = state.plane;
  const ground = Math.max(0, terrainHeight(p.x, p.z));
  const overStrip = onRunway(p.x, p.z);
  const floorY = overStrip ? RUNWAY.y : ground;
  if (p.y > floorY + 7) return;

  const headingErr = Math.abs(((p.heading % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
  const aligned = headingErr < 0.32 || headingErr > Math.PI - 0.32;
  const gentle = p.vy > -9 && p.speed < 58 && Math.abs(p.roll) < 0.42;

  if (overStrip && aligned && gentle) {
    if (state.nextRing >= RINGS.length) {
      landSafely();
    } else {
      // A practice touchdown: roll along, then climb away for the post.
      p.y = RUNWAY.y + 8;
      p.pitch = Math.max(p.pitch, 0.1);
      p.speed = Math.max(p.speed, 44);
      showToast(`🛬 Smooth! But ${RINGS.length - state.nextRing} rings still wait`, 2.6);
      audio.click();
    }
    return;
  }
  if (ground <= 1 && p.y <= 8 && p.speed < 40 && p.vy > -7 && Math.abs(p.roll) < 0.4) {
    crash('ditch', 'A gentle ditching in the dawn sea. The mail is soggy, but you are fine — the fishing boats are already coming.');
    return;
  }
  if (overStrip && !aligned) {
    crash('sideways', 'Across the strip and into the windsock. Runway 09 asks to be approached along its length, into the north.');
  } else if (overStrip && !gentle) {
    crash('heavy', 'Too fast and too steep — the little undercarriage folds like a deckchair. Slower, flatter, kinder next time.');
  } else if (ground <= 1) {
    crash('sea', 'Straight into the glittering sea. The letters float, at least. Ease her down gently if you must ditch.');
  } else {
    crash('hill', 'Into the green hillside with a crunch of canvas and spruce. The islands are prettier from a little higher up.');
  }
  void time;
}

function landSafely() {
  const p = state.plane;
  p.y = RUNWAY.y + 7;
  const smoothness = clamp(1 - Math.abs(p.vy) / 9, 0, 1);
  const landingPoints = Math.round(600 + smoothness * 900);
  const timeBonus = Math.round(Math.max(0, state.timeLeft) * 6);
  const diffBonus = DIFFICULTY[state.difficulty].bonus;
  state.score += landingPoints + timeBonus + diffBonus;
  state.mode = 'won';
  state.landingNote = smoothness > 0.8 ? 'A greaser — the tower applauds.'
    : smoothness > 0.5 ? 'A tidy arrival, barely a bounce.'
    : 'Firm, but the mail is dry and delivered.';
  audio.fanfare();
  for (let i = 0; i < 5; i++) {
    burst(p.x + (Math.random() - 0.5) * 160, p.y + 40 + Math.random() * 50,
      p.z + 60 + i * 70, ['#ffc456', '#37e0c8', '#ff7a59', '#fff3d6'][i % 4], 46, 30);
  }
  showEnd(true, landingPoints, timeBonus, diffBonus);
}

function crash(kind, text) {
  state.mode = 'crashed';
  if (kind === 'sea' || kind === 'ditch') audio.splash(); else audio.thud();
  const p = state.plane;
  burst(p.x, Math.max(p.y, 12), p.z, kind === 'sea' || kind === 'ditch' ? '#bfe6f2' : '#e8d3ac', 60, 30);
  showEnd(false, 0, 0, 0, text);
}

function showEnd(won, landingPoints, timeBonus, diffBonus, crashText = '') {
  const kicker = document.getElementById('endKicker');
  const title = document.getElementById('endTitle');
  const text = document.getElementById('endText');
  const table = document.getElementById('scoreTable');
  if (won) {
    kicker.textContent = 'DELIVERY COMPLETE · ' + DIFFICULTY[state.difficulty].label.toUpperCase();
    title.textContent = '✉ Mail delivered!';
    text.textContent = `${state.landingNote} Eight rings threaded and the kettle has only just boiled. The archipelago reads its letters over breakfast.`;
    table.innerHTML = `
      <div class="row"><span>Post rings</span><b>${state.score - landingPoints - timeBonus - diffBonus}</b></div>
      <div class="row"><span>Landing</span><b>${landingPoints}</b></div>
      <div class="row"><span>Time to spare</span><b>${timeBonus}</b></div>
      <div class="row"><span>${DIFFICULTY[state.difficulty].label} bonus</span><b>${diffBonus}</b></div>
      <div class="row total"><span>Total</span><b>${state.score}</b></div>`;
  } else {
    kicker.textContent = 'THE MAIL RUN ENDS EARLY';
    title.textContent = '💌 Down, but not out';
    text.textContent = crashText;
    table.innerHTML = `
      <div class="row"><span>Rings threaded</span><b>${state.nextRing} / ${RINGS.length}</b></div>
      <div class="row total"><span>Score</span><b>${state.score}</b></div>`;
  }
  endCard.classList.remove('hidden');
}

// Title-screen attract mode: a gentle autopilot tour of the course.
function attract(dt, time) {
  const p = state.plane;
  const target = state.nextRing < RINGS.length
    ? RINGS[state.nextRing]
    : { x: RUNWAY.x, y: RUNWAY.y + 90, z: RUNWAY.z0 + 300 };
  const wantHeading = Math.atan2(target.x - p.x, target.z - p.z);
  let dh = wantHeading - p.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  p.roll = lerp(p.roll, clamp(dh * 1.5, -0.62, 0.62), 1 - Math.exp(-dt * 1.8));
  p.heading += Math.tan(p.roll) * 0.34 * dt;
  const wantPitch = clamp((target.y - p.y) / 420, -0.24, 0.24);
  p.pitch = lerp(p.pitch, wantPitch, 1 - Math.exp(-dt * 1.6));
  p.speed = lerp(p.speed, 56, dt * 0.5);
  p.throttle = 0.66;
  p.vy = Math.sin(p.pitch) * p.speed;
  p.x += Math.sin(p.heading) * p.speed * dt;
  p.z += Math.cos(p.heading) * p.speed * dt;
  p.y += p.vy * dt;
  const dist = Math.hypot(target.x - p.x, target.z - p.z);
  if (dist < 130 && state.nextRing < RINGS.length) state.nextRing += 1;
  if (p.z > 8600 || state.nextRing >= RINGS.length && dist < 200) {
    state.plane = freshPlane();
    state.nextRing = 0;
  }
  exhaust(dt);
  void time;
}

// ---- Screenshot staging (?shot=title|ring|runway|win) ---------------------
function stageShot(name) {
  reset('flying');
  const p = state.plane;
  if (name === 'title') {
    reset('title');
    Object.assign(p, { x: -60, y: 330, z: 250, heading: 0.16, pitch: 0.01, roll: -0.14, speed: 56 });
    state.nextRing = 0;
  } else if (name === 'ring') {
    Object.assign(p, { x: 470, y: 372, z: 1560, heading: 0.38, pitch: 0.03, roll: 0.34, speed: 61, throttle: 0.72 });
    state.nextRing = 1; state.score = 1500; state.timeLeft = 214;
  } else if (name === 'runway') {
    Object.assign(p, { x: -30, y: 158, z: 7560, heading: 0.02, pitch: -0.06, roll: -0.07, speed: 42, throttle: 0.32 });
    state.nextRing = RINGS.length; state.score = 9200; state.timeLeft = 96;
  } else if (name === 'win') {
    Object.assign(p, { x: 0, y: RUNWAY.y + 9, z: RUNWAY.z0 + 300, heading: 0, pitch: 0.01, roll: 0, speed: 21, throttle: 0.08, vy: -1.2 });
    state.nextRing = RINGS.length; state.score = 9200; state.timeLeft = 88;
    state.mode = 'won';
    state.landingNote = 'A greaser — the tower applauds.';
    const landingPoints = 1420, timeBonus = 528, diffBonus = 600;
    state.score += landingPoints + timeBonus + diffBonus;
    showEnd(true, landingPoints, timeBonus, diffBonus);
    for (let i = 0; i < 5; i++) {
      burst((Math.random() - 0.5) * 260, RUNWAY.y + 80 + Math.random() * 70,
        RUNWAY.z0 + 620 + i * 90, ['#ffc456', '#37e0c8', '#ff7a59', '#fff3d6'][i % 4], 24, 42, 0.42);
    }
  }
  state.prevRingSide = state.nextRing < RINGS.length ? ringSide(RINGS[state.nextRing]) : 1;
  return name;
}

const shotParam = new URLSearchParams(location.search).get('shot');
let staged = null;
if (shotParam) staged = stageShot(shotParam);
else reset('title');

// ---- Main loop ---------------------------------------------------------------
let last = performance.now();
function frame(nowMs) {
  const now = nowMs / 1000;
  let dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (staged) dt = 0; // frozen, deterministic screenshot staging

  if (state.mode === 'title' && !staged) attract(dt, now);
  else if (state.mode === 'flying' && !staged) {
    state.elapsed += dt;
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      crash('late', 'The kettle boiled dry and the harbour master sent the letters by boat. The rings were lovely, though.');
    } else {
      stepFlight(dt, now);
    }
  }
  updateParticles(staged ? 0.016 : dt);
  if (now > state.toastUntil) toast.classList.remove('show');

  const cam = drawScene(ctx, W, H, state, staged ? 12.4 : now);
  drawHud(ctx, W, H, state, cam, staged ? 12.4 : now);
  audio.update(state.plane.throttle, state.plane.speed,
    state.mode === 'flying' || state.mode === 'title');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
