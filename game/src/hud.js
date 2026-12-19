// Flight instruments: HUD readouts, compass tape, lit cockpit gauges,
// minimap of the archipelago and the next-gate guide arrow.
import { ISLANDS, RINGS, RUNWAY } from './world.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(12,28,46,.68)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,.5)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function readout(ctx, x, y, label, value, unit, colour = '#fff3d6') {
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = '700 11px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(255,220,170,.75)';
  ctx.fillText(label, x, y);
  ctx.font = '800 27px Verdana, sans-serif';
  ctx.fillStyle = colour;
  ctx.fillText(value, x, y + 28);
  const w = ctx.measureText(value).width;
  ctx.font = '700 12px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(255,243,214,.65)';
  ctx.fillText(unit, x + w + 5, y + 28);
}

export function headingDeg(plane) {
  return ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
}

function compassTape(ctx, W, plane) {
  const w = 380, x = W / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, 44, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, 38, 10); ctx.clip();
  const hdg = headingDeg(plane);
  const pxPerDeg = 3.1;
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const tx = W / 2 + (deg - hdg + (deg - hdg > 180 ? -360 : deg - hdg < -180 ? 360 : 0)) * pxPerDeg;
    if (tx < x + 8 || tx > x + w - 8) continue;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? '#ffd98a' : 'rgba(255,243,214,.45)';
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(tx, y + 34);
    ctx.lineTo(tx, y + (major ? 22 : 28));
    ctx.stroke();
    if (major) {
      const names = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15', 180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' };
      ctx.font = '800 15px Verdana, sans-serif';
      ctx.fillStyle = deg === 0 ? '#ff9d7a' : '#fff3d6';
      ctx.fillText(names[deg], tx, y + 19);
    }
  }
  ctx.restore();
  // Lubber line.
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, y + 2); ctx.lineTo(W / 2 + 8, y + 2); ctx.lineTo(W / 2, y + 13);
  ctx.closePath(); ctx.fillStyle = '#ffb84d'; ctx.fill();
}

function gauge(ctx, cx, cy, r, label, frac, valueText, dangerFrom = 2) {
  // Amber-lit dial.
  const glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.5);
  glow.addColorStop(0, 'rgba(255,190,90,.34)');
  glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, r * 1.5, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU);
  const face = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r);
  face.addColorStop(0, '#33455c');
  face.addColorStop(1, '#101c2c');
  ctx.fillStyle = face; ctx.fill();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 3; ctx.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (i / 10) * (a1 - a0);
    const major = i % 5 === 0;
    ctx.strokeStyle = i / 10 >= dangerFrom ? '#ff7a59' : '#ffe9bd';
    ctx.lineWidth = major ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
    ctx.lineTo(cx + Math.cos(a) * r * (major ? 0.62 : 0.68), cy + Math.sin(a) * r * (major ? 0.62 : 0.68));
    ctx.stroke();
  }
  const na = a0 + clamp(frac, 0, 1) * (a1 - a0);
  ctx.strokeStyle = '#ffb84d'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18);
  ctx.lineTo(cx + Math.cos(na) * r * 0.72, cy + Math.sin(na) * r * 0.72);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.13, 0, TAU);
  ctx.fillStyle = '#e8d3ac'; ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = '700 10px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(255,220,170,.85)';
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.font = '800 12.5px Verdana, sans-serif';
  ctx.fillStyle = '#fff3d6';
  ctx.fillText(valueText, cx, cy + r * 0.52 + 15);
  // Glass highlight.
  ctx.beginPath(); ctx.ellipse(cx - r * 0.36, cy - r * 0.46, r * 0.4, r * 0.2, -0.6, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.fill();
}

function instrumentPanel(ctx, W, H, state) {
  const plane = state.plane;
  const pw = state.cockpit ? 640 : 560;
  const ph = state.cockpit ? 128 : 112;
  const x = W / 2 - pw / 2, y = H - ph - 10;
  // Wood-and-leather dashboard.
  ctx.beginPath(); ctx.roundRect(x, y, pw, ph, 20);
  const wood = ctx.createLinearGradient(0, y, 0, y + ph);
  wood.addColorStop(0, '#5d3d28');
  wood.addColorStop(0.5, '#4a2f1f');
  wood.addColorStop(1, '#38231a');
  ctx.fillStyle = wood; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,170,.16)'; ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 14, y + (ph / 5) * i);
    ctx.bezierCurveTo(x + pw * 0.3, y + (ph / 5) * i + 4, x + pw * 0.7, y + (ph / 5) * i - 4, x + pw - 14, y + (ph / 5) * i);
    ctx.stroke();
  }
  const cy = y + ph / 2 - 6;
  const r = state.cockpit ? 46 : 40;
  const step = pw / 5.4;
  const startX = x + step * 0.72;
  const knots = plane.speed * 1.944;
  const feet = plane.y * 3.281;
  gauge(ctx, startX, cy, r, 'AIRSPEED', knots / 160, `${Math.round(knots)} kt`, 0.82);
  gauge(ctx, startX + step, cy, r, 'ALTITUDE', (feet % 1000) / 1000, `${Math.round(feet).toLocaleString('en-US')} ft`);
  gauge(ctx, startX + step * 2, cy, r, 'CLIMB', 0.5 + plane.vy / 36, `${plane.vy >= 0 ? '+' : ''}${Math.round(plane.vy * 197)} fpm`);
  gauge(ctx, startX + step * 3, cy, r, 'RPM', 0.18 + plane.throttle * 0.78, `${Math.round(650 + plane.throttle * 1750)}`, 0.92);
  gauge(ctx, startX + step * 4, cy, r, 'MAIL', state.nextRing / RINGS.length,
    `${state.nextRing}/${RINGS.length} rings`);
  // Throttle quadrant on the right edge of the panel.
  const tx = x + pw - 34, ty = y + 16, th = ph - 32;
  ctx.beginPath(); ctx.roundRect(tx, ty, 12, th, 6);
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(tx, ty + th * (1 - plane.throttle), 12, th * plane.throttle, 6);
  ctx.fillStyle = '#ffb84d'; ctx.fill();
  ctx.beginPath(); ctx.arc(tx + 6, ty + th * (1 - plane.throttle), 10, 0, TAU);
  ctx.fillStyle = '#c94f38'; ctx.fill();
  ctx.strokeStyle = '#ffe9bd'; ctx.lineWidth = 2; ctx.stroke();
}

function minimap(ctx, W, H, state) {
  const w = 196, h = 252;
  const x = W - w - 18, y = H - h - 18;
  panel(ctx, x, y, w, h, 16);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 13); ctx.clip();
  const sea = ctx.createLinearGradient(0, y, 0, y + h);
  sea.addColorStop(0, '#1c5d78'); sea.addColorStop(1, '#123f5c');
  ctx.fillStyle = sea; ctx.fillRect(x, y, w, h);
  // World x in [-2600, 2600], z in [-900, 9600] mapped onto the card.
  const mx = (wx) => x + ((wx + 2600) / 5200) * w;
  const mz = (wz) => y + h - ((wz + 900) / 10500) * h;
  for (const isle of ISLANDS) {
    if (isle.filler) continue;
    ctx.beginPath();
    ctx.ellipse(mx(isle.x), mz(isle.z), Math.max(3, isle.r / 5200 * w * 0.82),
      Math.max(2.4, isle.r / 10500 * h * 0.82), 0, 0, TAU);
    ctx.fillStyle = isle.airfield ? '#a8c256' : `hsl(${isle.hue} 40% 46%)`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,207,154,.8)'; ctx.lineWidth = 1; ctx.stroke();
  }
  // Course line through the gates to the runway.
  ctx.strokeStyle = 'rgba(255,220,160,.55)';
  ctx.setLineDash([4, 4]); ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(mx(0), mz(-200));
  for (const ring of RINGS) ctx.lineTo(mx(ring.x), mz(ring.z));
  ctx.lineTo(mx(RUNWAY.x), mz((RUNWAY.z0 + RUNWAY.z1) / 2));
  ctx.stroke();
  ctx.setLineDash([]);
  RINGS.forEach((ring, i) => {
    ctx.beginPath(); ctx.arc(mx(ring.x), mz(ring.z), i === state.nextRing ? 6 : 4.4, 0, TAU);
    ctx.fillStyle = i < state.nextRing ? '#5ee6a0' : i === state.nextRing ? '#ffc456' : '#37e0c8';
    ctx.fill();
    ctx.strokeStyle = '#0d2c42'; ctx.lineWidth = 1.2; ctx.stroke();
  });
  // Runway strip.
  ctx.save();
  ctx.translate(mx(RUNWAY.x), mz((RUNWAY.z0 + RUNWAY.z1) / 2));
  ctx.fillStyle = '#e8e2d2';
  ctx.fillRect(-2.4, -((RUNWAY.z1 - RUNWAY.z0) / 10500 * h) / 2, 4.8, (RUNWAY.z1 - RUNWAY.z0) / 10500 * h);
  ctx.restore();
  // The plane.
  const px = mx(state.plane.x), py = mz(state.plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.plane.heading);
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fillStyle = '#ffb84d'; ctx.fill();
  ctx.strokeStyle = '#40230a'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.font = '800 13px Verdana, sans-serif';
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffe9bd';
  ctx.fillText('N ↑', x + 12, y + 22);
  ctx.font = '700 10.5px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(255,243,214,.7)';
  ctx.fillText('ARCHIPELAGO', x + 12, y + h - 12);
}

function nextGateArrow(ctx, W, H, state, cam) {
  const target = state.nextRing < RINGS.length
    ? RINGS[state.nextRing]
    : { x: RUNWAY.x, y: RUNWAY.y + 60, z: RUNWAY.z0 + 200 };
  const p = cam.project(target.x, target.y, target.z);
  const margin = 74;
  const onScreen = p && p.x > margin && p.x < W - margin && p.y > 90 && p.y < H - 150;
  if (onScreen) return;
  // Bearing of the target relative to the nose.
  const dx = target.x - state.plane.x, dz = target.z - state.plane.z;
  let rel = Math.atan2(dx, dz) - state.plane.heading;
  while (rel > Math.PI) rel -= TAU;
  while (rel < -Math.PI) rel += TAU;
  const dist = Math.hypot(dx, dz);
  const ax = W / 2 + Math.sin(rel) * (W * 0.36);
  const ay = H * 0.34 - Math.cos(rel) * 0 + (Math.abs(rel) > 2.4 ? 130 : 0);
  ctx.save();
  ctx.translate(clamp(ax, 80, W - 80), ay);
  ctx.rotate(rel);
  ctx.beginPath();
  ctx.moveTo(0, -26); ctx.lineTo(17, 12); ctx.lineTo(0, 4); ctx.lineTo(-17, 12);
  ctx.closePath();
  ctx.fillStyle = '#ffc456'; ctx.fill();
  ctx.strokeStyle = '#40230a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  ctx.font = '800 14px Verdana, sans-serif';
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9bd';
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 6;
  const label = state.nextRing < RINGS.length
    ? `RING ${state.nextRing + 1} · ${Math.round(dist)} m`
    : `RUNWAY 09 · ${Math.round(dist)} m`;
  ctx.fillText(label, clamp(ax, 80, W - 80), ay + 44);
  ctx.shadowBlur = 0;
}

export function drawHud(ctx, W, H, state, cam, time) {
  const plane = state.plane;
  // Top-left flight data.
  panel(ctx, 18, 16, 356, 92);
  readout(ctx, 36, 44, 'ALTITUDE', `${Math.round(plane.y * 3.281).toLocaleString('en-US')}`, 'ft');
  readout(ctx, 168, 44, 'SPEED', `${Math.round(plane.speed * 1.944)}`, 'kt');
  readout(ctx, 272, 44, 'HEADING', `${String(Math.round(headingDeg(plane))).padStart(3, '0')}°`, '');
  ctx.font = '700 12px Verdana, sans-serif';
  ctx.fillStyle = 'rgba(255,243,214,.75)';
  ctx.textAlign = 'left';
  const vs = Math.round(plane.vy * 197);
  ctx.fillText(`VERTICAL ${vs >= 0 ? '+' : ''}${vs} fpm`, 36, 96);
  const windTxt = state.wind > 0.4 ? `WIND → ${state.wind.toFixed(0)} kt`
    : state.wind < -0.4 ? `WIND ← ${Math.abs(state.wind).toFixed(0)} kt` : 'WIND CALM';
  ctx.fillText(windTxt, 196, 96);

  // Top-right mission data.
  panel(ctx, W - 374, 16, 356, 92);
  readout(ctx, W - 356, 44, 'POST RINGS', `${state.nextRing}/${RINGS.length}`, '',
    state.nextRing >= RINGS.length ? '#5ee6a0' : '#fff3d6');
  const t = Math.max(0, state.timeLeft);
  const mm = Math.floor(t / 60), ss = Math.floor(t % 60);
  readout(ctx, W - 238, 44, 'KETTLE TIME', `${mm}:${String(ss).padStart(2, '0')}`, '',
    t < 30 ? '#ff9d7a' : '#fff3d6');
  readout(ctx, W - 118, 44, 'SCORE', `${state.score}`, '');
  // Ring pips.
  for (let i = 0; i < RINGS.length; i++) {
    const px = W - 344 + i * 40, py = 88;
    ctx.beginPath(); ctx.arc(px, py, 11, 0, TAU);
    ctx.strokeStyle = i < state.nextRing ? '#5ee6a0' : i === state.nextRing ? '#ffc456' : 'rgba(55,224,200,.55)';
    ctx.lineWidth = i === state.nextRing ? 3.4 : 2.2;
    ctx.stroke();
    if (i < state.nextRing) {
      ctx.font = '800 12px Verdana, sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = '#5ee6a0';
      ctx.fillText('✓', px, py + 4);
    } else {
      ctx.font = '800 11px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = i === state.nextRing ? '#ffc456' : 'rgba(220,255,250,.7)';
      ctx.fillText(String(i + 1), px, py + 4);
    }
  }

  compassTape(ctx, W, plane);

  // Flight-path marker at screen centre.
  ctx.strokeStyle = 'rgba(255,243,214,.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.46, 13, 0, TAU); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 34, H * 0.46); ctx.lineTo(W / 2 - 15, H * 0.46);
  ctx.moveTo(W / 2 + 15, H * 0.46); ctx.lineTo(W / 2 + 34, H * 0.46);
  ctx.moveTo(W / 2, H * 0.46 - 4); ctx.lineTo(W / 2, H * 0.46 + 4);
  ctx.stroke();

  if (state.mode === 'flying' || state.mode === 'title') nextGateArrow(ctx, W, H, state, cam);

  // Stall warning, flashing amber.
  if (state.mode === 'flying' && plane.speed < 26 && plane.y > 90) {
    if (Math.sin(time * 9) > -0.25) {
      ctx.font = '800 26px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb84d';
      ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 8;
      ctx.fillText('⚠ STALL — NOSE DOWN, THROTTLE UP', W / 2, H * 0.3);
      ctx.shadowBlur = 0;
    }
  }
  if (state.mode === 'flying' && state.nextRing >= RINGS.length) {
    ctx.font = '800 21px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#a8f0c8';
    ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 8;
    ctx.fillText('ALL POST ABOARD — LAND ON RUNWAY 09', W / 2, 92);
    ctx.shadowBlur = 0;
  }

  instrumentPanel(ctx, W, H, state);
  minimap(ctx, W, H, state);

  if (state.muted) {
    ctx.font = '700 13px Verdana, sans-serif';
    ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,243,214,.8)';
    ctx.fillText('🔇 muted (M)', W - 24, H - 282);
  }
}
