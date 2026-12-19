// Pseudo-3D renderer: a chase camera over a stylised dawn archipelago.
// Everything is drawn with Canvas 2D polygons, painter-sorted by depth.
import { ISLANDS, TREES, HOUSES, FIELDS, CLOUDS, BOATS, RINGS, RUNWAY, terrainHeight } from './world.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export class Camera {
  constructor(plane, W, H) {
    this.W = W; this.H = H;
    this.focal = H * 1.18;
    const h = plane.heading;
    const camPitch = plane.pitch * 0.5 - 0.055;
    this.fwd = [Math.sin(h) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(h) * Math.cos(camPitch)];
    this.right = [Math.cos(h), 0, -Math.sin(h)];
    // up = fwd x right (north-facing: fwd +z, right +x, up +y)
    this.up = [
      this.fwd[1] * this.right[2] - this.fwd[2] * this.right[1],
      this.fwd[2] * this.right[0] - this.fwd[0] * this.right[2],
      this.fwd[0] * this.right[1] - this.fwd[1] * this.right[0],
    ];
    const back = 46, lift = 15;
    this.pos = [
      plane.x - Math.sin(h) * back,
      plane.y + lift,
      plane.z - Math.cos(h) * back,
    ];
    this.heading = h;
    this.pitch = camPitch;
  }

  // World point -> camera space [right, up, forward].
  toCam(x, y, z) {
    const dx = x - this.pos[0], dy = y - this.pos[1], dz = z - this.pos[2];
    return [
      dx * this.right[0] + dy * this.right[1] + dz * this.right[2],
      dx * this.up[0] + dy * this.up[1] + dz * this.up[2],
      dx * this.fwd[0] + dy * this.fwd[1] + dz * this.fwd[2],
    ];
  }

  project(x, y, z) {
    const [cx, cy, cz] = this.toCam(x, y, z);
    if (cz < 4) return null;
    return {
      x: this.W / 2 + (cx / cz) * this.focal,
      y: this.H / 2 - (cy / cz) * this.focal,
      depth: cz,
      scale: this.focal / cz,
    };
  }

  // Fill a world-space polygon, clipped against the near plane.
  poly(ctx, pts, fill, stroke) {
    let cam = pts.map(p => this.toCam(p[0], p[1], p[2]));
    const clipped = [];
    for (let i = 0; i < cam.length; i++) {
      const a = cam[i], b = cam[(i + 1) % cam.length];
      const aIn = a[2] >= 6, bIn = b[2] >= 6;
      if (aIn) clipped.push(a);
      if (aIn !== bIn) {
        const t = (6 - a[2]) / (b[2] - a[2]);
        clipped.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), 6]);
      }
    }
    if (clipped.length < 3) return;
    ctx.beginPath();
    clipped.forEach((c, i) => {
      const sx = this.W / 2 + (c[0] / c[2]) * this.focal;
      const sy = this.H / 2 - (c[1] / c[2]) * this.focal;
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }

  depthOf(x, y, z) { return this.toCam(x, y, z)[2]; }
}

function ringPoints(cx, cy, cz, r, n = 26, wobble = 0, seed = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const rr = r * (1 + wobble * Math.sin(a * 3 + seed) + wobble * 0.6 * Math.sin(a * 5 + seed * 2));
    pts.push([cx + Math.cos(a) * rr, cy, cz + Math.sin(a) * rr]);
  }
  return pts;
}

function drawSky(ctx, W, H, cam, plane, time) {
  const horizon = H / 2 + Math.tan(-cam.pitch) * cam.focal * 0.92;
  const grad = ctx.createLinearGradient(0, -H * 0.2, 0, horizon + 4);
  grad.addColorStop(0, '#1d3560');
  grad.addColorStop(0.34, '#3d6396');
  grad.addColorStop(0.62, '#7fa8c9');
  grad.addColorStop(0.84, '#f2bd85');
  grad.addColorStop(1, '#ffd9a3');
  ctx.fillStyle = grad;
  ctx.fillRect(-W * 0.15, -H * 0.2, W * 1.3, horizon + H * 0.2 + 4);

  // Fading stars up high.
  ctx.fillStyle = 'rgba(255,250,230,.75)';
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 173.3) % W) - ((plane.heading * 900 + i * 37) % W);
    const x = ((sx % W) + W) % W;
    const y = (i * 61.7) % (H * 0.3);
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i));
    ctx.globalAlpha = tw * (1 - y / (H * 0.34)) * 0.8;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  // The sun, low in the east-north-east. It slides across the sky as you turn.
  const sunAz = 0.9; // radians east of north
  let rel = sunAz - plane.heading;
  while (rel > Math.PI) rel -= TAU;
  while (rel < -Math.PI) rel += TAU;
  const sunX = W / 2 + Math.tan(clamp(rel, -1.2, 1.2)) * cam.focal;
  const sunY = horizon - H * 0.135 - plane.pitch * 120;
  if (Math.abs(rel) < 1.25) {
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, H * 0.62);
    glow.addColorStop(0, 'rgba(255,236,190,.95)');
    glow.addColorStop(0.12, 'rgba(255,205,130,.55)');
    glow.addColorStop(0.45, 'rgba(255,170,100,.16)');
    glow.addColorStop(1, 'rgba(255,160,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - H * 0.62, sunY - H * 0.62, H * 1.24, H * 1.24);
    ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, TAU);
    ctx.fillStyle = '#fff3cf'; ctx.fill();
    ctx.beginPath(); ctx.arc(sunX, sunY, 27, 0, TAU);
    ctx.fillStyle = '#ffe9b0'; ctx.fill();
  }

  // Far headland silhouettes hugging the horizon, parallaxing with heading.
  for (const [amp, base, colour, speed] of [
    [26, 6, 'rgba(70,96,128,.55)', 260],
    [16, 2, 'rgba(52,80,104,.7)', 420],
  ]) {
    ctx.beginPath();
    ctx.moveTo(-W * 0.15, horizon + 3);
    for (let x = -W * 0.15; x <= W * 1.15; x += 26) {
      const u = (x + plane.heading * speed) / 190;
      const y = horizon - base - amp * (0.55 + 0.45 * Math.sin(u) * Math.sin(u * 0.37 + 2));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W * 1.15, horizon + 3);
    ctx.closePath();
    ctx.fillStyle = colour; ctx.fill();
  }
  return horizon;
}

function drawSeaBase(ctx, W, H, horizon) {
  const grad = ctx.createLinearGradient(0, horizon, 0, H * 1.15);
  grad.addColorStop(0, '#e8b98a');
  grad.addColorStop(0.06, '#7fae9e');
  grad.addColorStop(0.22, '#2e7d8c');
  grad.addColorStop(0.6, '#175d78');
  grad.addColorStop(1, '#0d4260');
  ctx.fillStyle = grad;
  ctx.fillRect(-W * 0.15, horizon, W * 1.3, H * 1.15 - horizon);
}

function seaQuads(ctx, cam, plane, time, drawables) {
  const step = 520;
  const gx = Math.round(plane.x / step), gz = Math.round(plane.z / step);
  for (let i = -8; i <= 8; i++) {
    for (let j = -3; j <= 11; j++) {
      const x0 = (gx + i) * step, z0 = (gz + j) * step;
      const cx = x0 + step / 2, cz = z0 + step / 2;
      const depth = cam.depthOf(cx, 0, cz);
      if (depth < 30 || depth > 6800) continue;
      const checker = ((gx + i + gz + j) & 1) === 0;
      const sparkle = Math.sin((gx + i) * 12.9 + (gz + j) * 78.2 + time * 0.9) > 0.86;
      drawables.push({
        depth: depth + 4000, // sea always behind land at the same spot
        draw: () => {
          cam.poly(ctx, [[x0, 0, z0], [x0 + step, 0, z0], [x0 + step, 0, z0 + step], [x0, 0, z0 + step]],
            checker ? 'rgba(23,102,124,.34)' : 'rgba(38,128,140,.30)');
          if (sparkle) {
            const p = cam.project(cx, 1, cz);
            if (p) {
              ctx.strokeStyle = 'rgba(255,220,160,.5)';
              ctx.lineWidth = Math.max(1, p.scale * 1.6);
              const w = 46 * p.scale;
              ctx.beginPath(); ctx.moveTo(p.x - w, p.y); ctx.lineTo(p.x + w, p.y); ctx.stroke();
            }
          }
        },
      });
    }
  }
}

function islandDrawables(ctx, cam, drawables) {
  for (const isle of ISLANDS) {
    const depth = cam.depthOf(isle.x, isle.h * 0.4, isle.z);
    if (depth < -isle.r || depth > 9000) continue;
    drawables.push({
      // A big flat island disc must paint before the runway, fields and
      // houses that sit on it, so sort it by its far edge, not its centre.
      depth: depth + isle.r,
      draw: () => {
        const seed = isle.x * 0.01 + isle.z * 0.013;
        // Sandy shore, then terraced green domes up to the summit.
        cam.poly(ctx, ringPoints(isle.x, 3, isle.z, isle.r, 30, 0.05, seed), '#e8cf9a');
        cam.poly(ctx, ringPoints(isle.x, 7, isle.z, isle.r * 0.93, 30, 0.05, seed), '#cfe0a8');
        const layers = isle.airfield
          ? [[0.9, 0.3, 60], [0.72, 0.52, 55]]
          : [[0.86, 0.26, 62], [0.68, 0.5, 56], [0.48, 0.72, 50], [0.28, 0.9, 44]];
        for (const [rf, hf, light] of layers) {
          cam.poly(ctx,
            ringPoints(isle.x, Math.max(9, isle.h * hf), isle.z, isle.r * rf, 26, 0.07, seed + rf * 9),
            `hsl(${isle.hue} 42% ${light}%)`);
        }
        if (isle.peaks || isle.volcano) drawPeak(ctx, cam, isle);
        if (isle.lighthouse) drawLighthouse(ctx, cam, isle);
      },
    });
  }
}

function drawPeak(ctx, cam, isle) {
  const apexY = isle.h * 1.55;
  const base = ringPoints(isle.x, isle.h * 0.42, isle.z, isle.r * 0.52, 14, 0.04, 3);
  for (let i = 0; i < base.length; i++) {
    const a = base[i], b = base[(i + 1) % base.length];
    const shade = 34 + 16 * Math.sin((i / base.length) * TAU + 0.8);
    cam.poly(ctx, [a, b, [isle.x, apexY, isle.z]], `hsl(${isle.hue + 40} 18% ${shade}%)`);
  }
  // Snow cap (or a warm crater glow for the old volcano).
  const capY = lerp(isle.h * 0.42, apexY, 0.68);
  const capR = isle.r * 0.52 * 0.32;
  const cap = ringPoints(isle.x, capY, isle.z, capR, 12, 0.03, 5);
  for (let i = 0; i < cap.length; i++) {
    const a = cap[i], b = cap[(i + 1) % cap.length];
    cam.poly(ctx, [a, b, [isle.x, apexY, isle.z]],
      isle.volcano ? 'hsl(24 62% 46%)' : 'rgba(248,250,255,.96)');
  }
}

function drawLighthouse(ctx, cam, isle) {
  const bx = isle.x, bz = isle.z, by = isle.h * 0.9;
  const top = cam.project(bx, by + 150, bz);
  const bot = cam.project(bx, by, bz);
  if (!top || !bot) return;
  const w = Math.max(3, 17 * bot.scale);
  const bands = ['#f6efe0', '#c94f3d', '#f6efe0', '#c94f3d', '#f6efe0'];
  bands.forEach((colour, i) => {
    const y0 = lerp(bot.y, top.y, i / bands.length);
    const y1 = lerp(bot.y, top.y, (i + 1) / bands.length);
    const w0 = w * (1 - i * 0.07), w1 = w * (1 - (i + 1) * 0.07);
    ctx.beginPath();
    ctx.moveTo(bot.x - w0, y0); ctx.lineTo(bot.x + w0, y0);
    ctx.lineTo(bot.x + w1, y1); ctx.lineTo(bot.x - w1, y1);
    ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
  });
  // Lamp room and its slow dawn beam.
  ctx.fillStyle = '#2c3444';
  ctx.fillRect(top.x - w * 0.75, top.y - w * 0.9, w * 1.5, w * 0.95);
  const lamp = ctx.createRadialGradient(top.x, top.y - w * 0.45, 1, top.x, top.y - w * 0.45, w * 2.6);
  lamp.addColorStop(0, 'rgba(255,240,180,.95)');
  lamp.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = lamp;
  ctx.beginPath(); ctx.arc(top.x, top.y - w * 0.45, w * 2.6, 0, TAU); ctx.fill();
}

function fieldDrawables(ctx, cam, drawables) {
  for (const f of FIELDS) {
    const depth = cam.depthOf(f.x, f.y, f.z);
    if (depth < 20 || depth > 6500) continue;
    drawables.push({
      depth,
      draw: () => {
        const c = Math.cos(f.rot), s = Math.sin(f.rot);
        const corner = (dx, dz) => [f.x + dx * c - dz * s, f.y, f.z + dx * s + dz * c];
        cam.poly(ctx, [
          corner(-f.w / 2, -f.d / 2), corner(f.w / 2, -f.d / 2),
          corner(f.w / 2, f.d / 2), corner(-f.w / 2, f.d / 2),
        ], f.colour);
        // Crop rows.
        ctx.strokeStyle = 'rgba(90,70,20,.25)';
        for (let i = -2; i <= 2; i++) {
          const a = cam.project(...corner(-f.w / 2, (i / 5) * f.d));
          const b = cam.project(...corner(f.w / 2, (i / 5) * f.d));
          if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
        }
      },
    });
  }
}

function treeDrawables(ctx, cam, drawables) {
  for (const t of TREES) {
    const depth = cam.depthOf(t.x, t.y, t.z);
    if (depth < 25 || depth > 4200) continue;
    drawables.push({
      depth,
      draw: () => {
        const base = cam.project(t.x, t.y, t.z);
        const tip = cam.project(t.x, t.y + t.s * 2.1, t.z);
        if (!base || !tip) return;
        const w = Math.max(1.2, t.s * 0.62 * base.scale);
        const light = 26 + t.tone * 18;
        ctx.beginPath();
        ctx.moveTo(base.x - w, base.y);
        ctx.lineTo(tip.x, tip.y);
        ctx.lineTo(base.x + w, base.y);
        ctx.closePath();
        ctx.fillStyle = `hsl(${118 + t.tone * 30} 46% ${light}%)`;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(base.x - w * 0.55, lerp(base.y, tip.y, 0.45));
        ctx.lineTo(tip.x, tip.y);
        ctx.lineTo(base.x + w * 0.55, lerp(base.y, tip.y, 0.45));
        ctx.closePath();
        ctx.fillStyle = `hsl(${110 + t.tone * 30} 50% ${light + 9}%)`;
        ctx.fill();
      },
    });
  }
}

function houseDrawables(ctx, cam, drawables) {
  for (const hs of HOUSES) {
    const depth = cam.depthOf(hs.x, hs.y, hs.z);
    if (depth < 25 || depth > 5200) continue;
    drawables.push({
      depth,
      draw: () => {
        const base = cam.project(hs.x, hs.y, hs.z);
        const top = cam.project(hs.x, hs.y + hs.h, hs.z);
        if (!base || !top) return;
        const w = Math.max(2, hs.w * 0.5 * base.scale);
        const roofH = (base.y - top.y) * 0.45;
        ctx.fillStyle = hs.wall;
        ctx.fillRect(base.x - w, top.y + roofH * 0.4, w * 2, base.y - top.y - roofH * 0.4);
        ctx.beginPath();
        ctx.moveTo(base.x - w * 1.18, top.y + roofH * 0.45);
        ctx.lineTo(base.x, top.y - roofH * 0.55);
        ctx.lineTo(base.x + w * 1.18, top.y + roofH * 0.45);
        ctx.closePath();
        ctx.fillStyle = hs.roof; ctx.fill();
        // Windows still lit at dawn.
        if (w > 5) {
          ctx.fillStyle = 'rgba(255,205,110,.95)';
          const wy = lerp(top.y, base.y, 0.62);
          ctx.fillRect(base.x - w * 0.55, wy, Math.max(2, w * 0.3), Math.max(2, w * 0.36));
          ctx.fillRect(base.x + w * 0.25, wy, Math.max(2, w * 0.3), Math.max(2, w * 0.36));
        }
      },
    });
  }
}

function boatDrawables(ctx, cam, time, drawables) {
  for (const b of BOATS) {
    const depth = cam.depthOf(b.x, 0, b.z);
    if (depth < 30 || depth > 6000) continue;
    drawables.push({
      depth,
      draw: () => {
        const bob = Math.sin(time * 1.3 + b.bob) * 2.2;
        const hull = cam.project(b.x, 4 + bob, b.z);
        const mast = cam.project(b.x, 52 + bob, b.z);
        if (!hull || !mast) return;
        const w = Math.max(2, 30 * hull.scale);
        ctx.beginPath();
        ctx.moveTo(hull.x - w, hull.y);
        ctx.lineTo(hull.x + w, hull.y);
        ctx.lineTo(hull.x + w * 0.6, hull.y + w * 0.34);
        ctx.lineTo(hull.x - w * 0.6, hull.y + w * 0.34);
        ctx.closePath(); ctx.fillStyle = '#7a4a34'; ctx.fill();
        ctx.strokeStyle = '#4a3428'; ctx.lineWidth = Math.max(1, w * 0.07);
        ctx.beginPath(); ctx.moveTo(hull.x, hull.y); ctx.lineTo(mast.x, mast.y); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(mast.x, mast.y);
        ctx.lineTo(hull.x + w * 0.85, hull.y - w * 0.1);
        ctx.lineTo(hull.x, hull.y - w * 0.1);
        ctx.closePath(); ctx.fillStyle = 'rgba(255,250,238,.96)'; ctx.fill();
        ctx.beginPath();
        ctx.moveTo(mast.x, mast.y + w * 0.2);
        ctx.lineTo(hull.x - w * 0.7, hull.y - w * 0.1);
        ctx.lineTo(hull.x, hull.y - w * 0.1);
        ctx.closePath(); ctx.fillStyle = 'rgba(255,214,170,.92)'; ctx.fill();
      },
    });
  }
}

function cloudDrawables(ctx, cam, time, drawables) {
  for (const c of CLOUDS) {
    const x = c.x + ((time * 14 + c.seed * 40) % 900) - 450;
    const depth = cam.depthOf(x, c.y, c.z);
    if (depth < 120 || depth > 9500) continue;
    drawables.push({
      depth: depth + 900, // clouds sit behind terrain at equal range
      draw: () => {
        const p = cam.project(x, c.y, c.z);
        if (!p) return;
        const w = c.s * p.scale;
        if (w < 6) return;
        for (let i = 0; i < c.puffs; i++) {
          const off = (i / (c.puffs - 1) - 0.5) * w * 1.5;
          const r = w * (0.34 - Math.abs(i / (c.puffs - 1) - 0.5) * 0.22);
          const y = p.y + Math.sin(c.seed + i * 1.7) * r * 0.22;
          const g = ctx.createRadialGradient(p.x + off, y - r * 0.3, r * 0.1, p.x + off, y, r);
          g.addColorStop(0, 'rgba(255,244,228,.92)');
          g.addColorStop(0.62, 'rgba(255,214,190,.62)');
          g.addColorStop(1, 'rgba(255,200,180,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.ellipse(p.x + off, y, r * 1.25, r * 0.72, 0, 0, TAU); ctx.fill();
        }
        // Rosy dawn underside.
        ctx.fillStyle = 'rgba(255,168,140,.20)';
        ctx.beginPath(); ctx.ellipse(p.x, p.y + w * 0.13, w * 0.95, w * 0.16, 0, 0, TAU); ctx.fill();
      },
    });
  }
}

function runwayDrawables(ctx, cam, time, drawables, finalApproach) {
  const { x, z0, z1, width, y } = RUNWAY;
  const depth = cam.depthOf(x, y, (z0 + z1) / 2);
  if (depth < -600 || depth > 9500) return;
  drawables.push({
    depth: depth - 60,
    draw: () => {
      const hw = width / 2;
      // Apron and grass shoulder, then the dark strip.
      cam.poly(ctx, [[x - hw - 70, y - 1, z0 - 90], [x + hw + 70, y - 1, z0 - 90],
        [x + hw + 70, y - 1, z1 + 90], [x - hw - 70, y - 1, z1 + 90]], '#8fae5e');
      cam.poly(ctx, [[x - hw, y, z0], [x + hw, y, z0], [x + hw, y, z1], [x - hw, y, z1]], '#39424f');
      cam.poly(ctx, [[x - hw, y + 0.4, z0], [x - hw + 5, y + 0.4, z0],
        [x - hw + 5, y + 0.4, z1], [x - hw, y + 0.4, z1]], '#f4ecd8');
      cam.poly(ctx, [[x + hw - 5, y + 0.4, z0], [x + hw, y + 0.4, z0],
        [x + hw, y + 0.4, z1], [x + hw - 5, y + 0.4, z1]], '#f4ecd8');
      // Threshold piano keys.
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        const kx = x + i * 12;
        cam.poly(ctx, [[kx - 3.4, y + 0.5, z0 + 26], [kx + 3.4, y + 0.5, z0 + 26],
          [kx + 3.4, y + 0.5, z0 + 96], [kx - 3.4, y + 0.5, z0 + 96]], '#f8f2e2');
      }
      // Centreline dashes.
      for (let z = z0 + 150; z < z1 - 90; z += 130) {
        cam.poly(ctx, [[x - 2.6, y + 0.5, z], [x + 2.6, y + 0.5, z],
          [x + 2.6, y + 0.5, z + 62], [x - 2.6, y + 0.5, z + 62]], '#f8f2e2');
      }
      // Touchdown zone marks.
      for (const zz of [z0 + 210, z0 + 330]) {
        for (const side of [-1, 1]) {
          cam.poly(ctx, [[x + side * 20 - 3, y + 0.5, zz], [x + side * 20 + 3, y + 0.5, zz],
            [x + side * 20 + 3, y + 0.5, zz + 70], [x + side * 20 - 3, y + 0.5, zz + 70]], '#f8f2e2');
        }
      }
      // Runway number.
      const num = cam.project(x, y + 1, z0 + 185);
      if (num && num.scale > 0.12) {
        ctx.save();
        ctx.translate(num.x, num.y);
        ctx.scale(1, 0.42);
        ctx.font = `800 ${Math.min(90, 64 * num.scale)}px Verdana, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(248,242,226,.92)';
        ctx.fillText('09', 0, 0);
        ctx.restore();
      }
      // Edge lights, approach strobes and PAPI boxes.
      for (let z = z0; z <= z1; z += 90) {
        for (const side of [-1, 1]) {
          const p = cam.project(x + side * (hw + 7), y + 2, z);
          if (!p) continue;
          const r = clamp(3.2 * p.scale, 1, 6);
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
          g.addColorStop(0, 'rgba(255,236,170,1)');
          g.addColorStop(1, 'rgba(255,210,110,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2, 0, TAU); ctx.fill();
        }
      }
      for (let i = 1; i <= 6; i++) {
        const p = cam.project(x, y + 2, z0 - i * 72);
        if (!p) continue;
        const flash = (time * 2.2 - i * 0.16) % 1;
        const bright = flash < 0.14 ? 1 : 0.25;
        ctx.fillStyle = `rgba(255,250,220,${bright})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(4 * p.scale, 1.2, 7), 0, TAU); ctx.fill();
      }
      // Hangar, tower and windsock beside the strip.
      drawAirfieldBuildings(ctx, cam, time);
      if (finalApproach) {
        // A soft golden gate of light over the threshold.
        const a = cam.project(x - hw, y, z0);
        const b = cam.project(x + hw, y, z0);
        const cTop = cam.project(x, y + 130, z0);
        if (a && b && cTop) {
          const g = ctx.createLinearGradient(0, cTop.y, 0, a.y);
          g.addColorStop(0, 'rgba(255,200,90,0)');
          g.addColorStop(1, 'rgba(255,200,90,.30)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
          ctx.lineTo(cTop.x + (b.x - a.x) * 0.32, cTop.y);
          ctx.lineTo(cTop.x - (b.x - a.x) * 0.32, cTop.y);
          ctx.closePath(); ctx.fill();
        }
      }
    },
  });
}

function drawAirfieldBuildings(ctx, cam, time) {
  const { z0, y } = RUNWAY;
  // Hangar with a curved roof.
  const hangar = cam.project(210, y, z0 + 420);
  const hangarTop = cam.project(210, y + 64, z0 + 420);
  if (hangar && hangarTop) {
    const w = 120 * hangar.scale, h = hangar.y - hangarTop.y;
    ctx.fillStyle = '#a8b6bd';
    ctx.fillRect(hangar.x - w / 2, hangarTop.y + h * 0.35, w, h * 0.65);
    ctx.beginPath();
    ctx.ellipse(hangar.x, hangarTop.y + h * 0.38, w / 2, h * 0.4, 0, Math.PI, TAU);
    ctx.fillStyle = '#c94f3d'; ctx.fill();
    ctx.fillStyle = 'rgba(40,50,66,.85)';
    ctx.fillRect(hangar.x - w * 0.34, hangarTop.y + h * 0.48, w * 0.68, h * 0.52);
    ctx.fillStyle = '#fff3d6';
    ctx.font = `700 ${Math.max(7, w * 0.11)}px Verdana, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('DAWN POST', hangar.x, hangarTop.y + h * 0.3);
  }
  // Control tower with lit cab.
  const tower = cam.project(-205, y, z0 + 300);
  const towerTop = cam.project(-205, y + 118, z0 + 300);
  if (tower && towerTop) {
    const w = 34 * tower.scale;
    ctx.fillStyle = '#e9dfc9';
    ctx.fillRect(tower.x - w / 2, towerTop.y + w * 0.7, w, tower.y - towerTop.y - w * 0.7);
    ctx.fillStyle = '#2c4a66';
    ctx.fillRect(tower.x - w * 0.85, towerTop.y, w * 1.7, w * 0.85);
    ctx.fillStyle = 'rgba(255,214,130,.95)';
    ctx.fillRect(tower.x - w * 0.7, towerTop.y + w * 0.16, w * 1.4, w * 0.42);
    ctx.fillStyle = '#c94f3d';
    ctx.beginPath();
    ctx.moveTo(tower.x - w, towerTop.y);
    ctx.lineTo(tower.x, towerTop.y - w * 0.55);
    ctx.lineTo(tower.x + w, towerTop.y);
    ctx.closePath(); ctx.fill();
  }
  // Windsock, streaming with the breeze.
  const sockBase = cam.project(150, y, z0 + 90);
  const sockTop = cam.project(150, y + 46, z0 + 90);
  if (sockBase && sockTop) {
    ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = Math.max(1, 2.4 * sockBase.scale);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const flutter = Math.sin(time * 6) * 0.14;
    const len = 44 * sockBase.scale;
    for (let i = 0; i < 4; i++) {
      const t0 = i / 4, t1 = (i + 1) / 4;
      const x0 = sockTop.x + len * t0, x1 = sockTop.x + len * t1;
      const y0 = sockTop.y + Math.sin(flutter + t0 * 2) * len * 0.08 + t0 * len * 0.1;
      const y1 = sockTop.y + Math.sin(flutter + t1 * 2) * len * 0.08 + t1 * len * 0.1;
      const h0 = len * 0.13 * (1 - t0 * 0.55), h1 = len * 0.13 * (1 - t1 * 0.55);
      ctx.beginPath();
      ctx.moveTo(x0, y0 - h0); ctx.lineTo(x1, y1 - h1);
      ctx.lineTo(x1, y1 + h1); ctx.lineTo(x0, y0 + h0);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? '#f6efe0' : '#e86a3c';
      ctx.fill();
    }
  }
}

function ringDrawables(ctx, cam, state, time, drawables) {
  RINGS.forEach((ring, i) => {
    const depth = cam.depthOf(ring.x, ring.y, ring.z);
    if (depth < 12 || depth > 9500) return;
    drawables.push({
      depth,
      draw: () => drawRing(ctx, cam, ring, i, state, time),
    });
  });
}

function drawRing(ctx, cam, ring, index, state, time) {
  const centre = cam.project(ring.x, ring.y, ring.z);
  if (!centre) return;
  // Ring plane faces the course: axis from the previous gate to the next.
  const prev = index === 0 ? { x: 0, z: -200 } : RINGS[index - 1];
  const next = index === RINGS.length - 1 ? { x: RUNWAY.x, z: RUNWAY.z0 } : RINGS[index + 1];
  let nx = next.x - prev.x, nz = next.z - prev.z;
  const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
  const rightX = nz, rightZ = -nx;
  const edgeR = cam.project(ring.x + rightX * ring.r, ring.y, ring.z + rightZ * ring.r);
  const edgeU = cam.project(ring.x, ring.y + ring.r, ring.z);
  if (!edgeR || !edgeU) return;
  const vx = edgeR.x - centre.x, vy = edgeR.y - centre.y;
  const ux = edgeU.x - centre.x, uy = edgeU.y - centre.y;
  const radiusPx = Math.hypot(vx, vy);
  if (radiusPx < 3) return;

  const isNext = index === state.nextRing;
  const passed = index < state.nextRing;
  const pulse = isNext ? 1 + Math.sin(time * 4.2) * 0.045 : 1;

  const trace = (scale) => {
    ctx.beginPath();
    for (let i = 0; i <= 44; i++) {
      const a = (i / 44) * TAU;
      const px = centre.x + (vx * Math.cos(a) + ux * Math.sin(a)) * scale * pulse;
      const py = centre.y + (vy * Math.cos(a) + uy * Math.sin(a)) * scale * pulse;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  if (isNext) {
    // Beacon pillar so the gate is findable from far away.
    const ground = cam.project(ring.x, 0, ring.z);
    if (ground) {
      const g = ctx.createLinearGradient(0, centre.y, 0, ground.y);
      g.addColorStop(0, 'rgba(255,196,86,.30)');
      g.addColorStop(1, 'rgba(255,196,86,0)');
      ctx.fillStyle = g;
      const bw = Math.max(3, radiusPx * 0.16);
      ctx.fillRect(centre.x - bw, centre.y, bw * 2, ground.y - centre.y);
    }
  }

  // Translucent membrane, then layered glowing rims.
  trace(1);
  ctx.fillStyle = passed ? 'rgba(90,230,160,.10)'
    : isNext ? 'rgba(255,196,86,.13)' : 'rgba(55,224,200,.08)';
  ctx.fill();
  const rim = passed ? '#5ee6a0' : isNext ? '#ffc456' : '#37e0c8';
  for (const [scale, width, alpha] of [[1.06, 0.16, 0.22], [1, 0.085, 0.95], [0.93, 0.04, 0.8]]) {
    trace(scale);
    ctx.strokeStyle = rim;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = Math.max(1.4, radiusPx * width);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Rotating dashed inner ring and pennant flags.
  ctx.save();
  ctx.setLineDash([radiusPx * 0.22, radiusPx * 0.16]);
  ctx.lineDashOffset = -time * radiusPx * 0.55;
  trace(0.84);
  ctx.strokeStyle = isNext ? '#fff0c8' : 'rgba(220,255,250,.75)';
  ctx.lineWidth = Math.max(1, radiusPx * 0.028);
  ctx.stroke();
  ctx.restore();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + time * 0.25;
    const px = centre.x + (vx * Math.cos(a) + ux * Math.sin(a)) * pulse;
    const py = centre.y + (vy * Math.cos(a) + uy * Math.sin(a)) * pulse;
    const s = clamp(radiusPx * 0.11, 2, 17);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + s, py + s * 0.42);
    ctx.lineTo(px, py + s * 0.84);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#ff7a59' : '#fff3d6';
    ctx.fill();
  }
  // Number badge at the top of the gate.
  const badgeY = centre.y + uy * pulse - clamp(radiusPx * 0.16, 4, 26);
  const br = clamp(radiusPx * 0.17, 7, 30);
  ctx.beginPath(); ctx.arc(centre.x + ux * pulse, badgeY, br, 0, TAU);
  ctx.fillStyle = isNext ? '#ffb84d' : 'rgba(16,40,60,.88)';
  ctx.fill();
  ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = Math.max(1, br * 0.12); ctx.stroke();
  ctx.fillStyle = isNext ? '#40230a' : '#dffcf6';
  ctx.font = `800 ${br * 1.15}px Verdana, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(passed ? '✓' : String(index + 1), centre.x + ux * pulse, badgeY + 1);
}

// The little mail plane, seen from behind and slightly above.
export function drawPlane(ctx, W, H, plane, time, mode) {
  const cx = W / 2;
  const cy = H * 0.615 + clamp(plane.pitch, -0.5, 0.5) * -46;
  const s = Math.min(W, H) / 720; // design units
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(clamp(plane.roll, -1.1, 1.1) * 0.82);
  // Foreshorten the fuselage: we see her from behind, nose far away.
  ctx.scale(s, s * 0.74);

  const bob = Math.sin(time * 2.1) * 2.2;
  ctx.translate(0, bob);

  // Propeller disc peeking around the nose, far ahead of us.
  ctx.save();
  ctx.translate(0, -34);
  ctx.beginPath(); ctx.ellipse(0, 0, 74, 66, 0, 0, TAU);
  ctx.fillStyle = 'rgba(240,240,235,.10)'; ctx.fill();
  ctx.strokeStyle = 'rgba(250,250,245,.28)'; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i < 2; i++) {
    const a = time * 46 + i * Math.PI;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 40, Math.sin(a) * 36, 34, 7, a, 0, TAU);
    ctx.fillStyle = 'rgba(60,48,40,.35)'; ctx.fill();
  }
  ctx.restore();

  // Main wing with dihedral, red tips and roundels.
  const wing = (side) => {
    const grad = ctx.createLinearGradient(side * 20, 0, side * 252, 0);
    grad.addColorStop(0, '#fdf3da');
    grad.addColorStop(0.72, '#f7e3ba');
    grad.addColorStop(0.73, '#d94f38');
    grad.addColorStop(1, '#b53a2a');
    ctx.beginPath();
    ctx.moveTo(side * 16, -14);
    ctx.lineTo(side * 252, -34);
    ctx.quadraticCurveTo(side * 268, -32, side * 264, -18);
    ctx.lineTo(side * 250, 6);
    ctx.lineTo(side * 20, 26);
    ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,40,.45)'; ctx.lineWidth = 2; ctx.stroke();
    // Aileron hinge line and rib stitching.
    ctx.strokeStyle = 'rgba(140,90,50,.4)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(side * 150, -8); ctx.lineTo(side * 248, -2); ctx.stroke();
    for (let i = 1; i <= 6; i++) {
      const x = side * (40 + i * 32);
      ctx.beginPath(); ctx.moveTo(x, -16 - i * 2.4); ctx.lineTo(x, 22 - i * 2.2); ctx.stroke();
    }
    // Roundel.
    const rx = side * 196, ry = -13;
    for (const [r, colour] of [[19, '#2e6f8e'], [13, '#fdf3da'], [7, '#d94f38']]) {
      ctx.beginPath(); ctx.ellipse(rx, ry, r, r * 0.52, 0, 0, TAU);
      ctx.fillStyle = colour; ctx.fill();
    }
    // Wing struts down to the fuselage.
    ctx.strokeStyle = '#8a5a3c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(side * 118, 2); ctx.lineTo(side * 22, 52); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 118, 14); ctx.lineTo(side * 24, 58); ctx.stroke();
    // Navigation light: red to port, green to starboard, gently blinking.
    const blink = 0.55 + 0.45 * Math.sin(time * 5 + (side < 0 ? 0 : 2));
    const lx = side * 262, ly = -16;
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 26);
    const rgb = side < 0 ? '255,70,60' : '60,255,150';
    g.addColorStop(0, `rgba(${rgb},${0.95 * blink})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(lx, ly, 26, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(${rgb},1)`;
    ctx.beginPath(); ctx.arc(lx, ly, 4.5, 0, TAU); ctx.fill();
  };
  wing(-1); wing(1);

  // Tailplane.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 8, 74);
    ctx.lineTo(side * 104, 60);
    ctx.quadraticCurveTo(side * 114, 62, side * 108, 74);
    ctx.lineTo(side * 92, 88);
    ctx.lineTo(side * 10, 92);
    ctx.closePath();
    ctx.fillStyle = side < 0 ? '#e8d3ac' : '#f3e2bc'; ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,40,.4)'; ctx.lineWidth = 1.6; ctx.stroke();
  }

  // Fuselage: cream spine, red belly, tapered tail.
  const body = ctx.createLinearGradient(0, -70, 0, 110);
  body.addColorStop(0, '#fff6e0');
  body.addColorStop(0.45, '#f7e3ba');
  body.addColorStop(0.78, '#e08a5a');
  body.addColorStop(1, '#c94f38');
  ctx.beginPath();
  ctx.moveTo(0, -78);
  ctx.bezierCurveTo(30, -70, 38, -30, 36, 6);
  ctx.bezierCurveTo(34, 44, 24, 82, 13, 104);
  ctx.quadraticCurveTo(0, 112, -13, 104);
  ctx.bezierCurveTo(-24, 82, -34, 44, -36, 6);
  ctx.bezierCurveTo(-38, -30, -30, -70, 0, -78);
  ctx.closePath();
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(120,60,35,.5)'; ctx.lineWidth = 2; ctx.stroke();
  // Cheatline stripe along the flank.
  ctx.beginPath();
  ctx.moveTo(-35, 22); ctx.quadraticCurveTo(0, 34, 35, 22);
  ctx.lineTo(33, 36); ctx.quadraticCurveTo(0, 48, -33, 36);
  ctx.closePath();
  ctx.fillStyle = '#2e6f8e'; ctx.fill();

  // Vertical fin with registration.
  ctx.beginPath();
  ctx.moveTo(0, 34);
  ctx.quadraticCurveTo(6, -6, 3, -34);
  ctx.quadraticCurveTo(20, -30, 22, -2);
  ctx.quadraticCurveTo(20, 44, 12, 84);
  ctx.lineTo(-4, 84);
  ctx.quadraticCurveTo(-6, 52, 0, 34);
  ctx.closePath();
  const fin = ctx.createLinearGradient(0, -34, 0, 84);
  fin.addColorStop(0, '#e86a3c'); fin.addColorStop(1, '#b53a2a');
  ctx.fillStyle = fin; ctx.fill();
  ctx.strokeStyle = 'rgba(110,40,25,.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  ctx.translate(9, 26); ctx.rotate(Math.PI / 2);
  ctx.font = '800 15px Verdana, sans-serif';
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff3d6';
  ctx.fillText('DP·1', 0, 5);
  ctx.restore();

  // Canopy glass with the pilot and a fluttering scarf.
  ctx.beginPath(); ctx.ellipse(0, -38, 24, 30, 0, 0, TAU);
  const glass = ctx.createLinearGradient(-20, -66, 22, -8);
  glass.addColorStop(0, '#bfe6f2');
  glass.addColorStop(0.45, '#5d94b8');
  glass.addColorStop(1, '#2c4a66');
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = '#7a4a34'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -34, 11, 0, TAU);
  ctx.fillStyle = '#5a3a2c'; ctx.fill(); // leather helmet
  ctx.beginPath(); ctx.ellipse(0, -26, 12, 6, 0, 0, TAU);
  ctx.fillStyle = '#e8b48c'; ctx.fill(); // shoulders
  const scarfWave = Math.sin(time * 9) * 7;
  ctx.beginPath();
  ctx.moveTo(6, -24);
  ctx.quadraticCurveTo(26, -16 + scarfWave, 38, 2 + scarfWave * 1.6);
  ctx.quadraticCurveTo(24, 4 + scarfWave, 8, -8);
  ctx.closePath();
  ctx.fillStyle = '#f2b544'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(-9, -50, 7, 15, -0.5, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();

  // Mail pod slung under the belly, stencilled POST.
  ctx.beginPath(); ctx.ellipse(0, 78, 27, 18, 0, 0, TAU);
  ctx.fillStyle = '#8a5a3c'; ctx.fill();
  ctx.strokeStyle = '#5f3d26'; ctx.lineWidth = 2; ctx.stroke();
  ctx.font = '800 14px Verdana, sans-serif';
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9bd';
  ctx.fillText('POST', 0, 84);

  // Fixed landing gear with spatted wheels.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#6b4a34'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(side * 20, 44); ctx.lineTo(side * 52, 92); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 8, 58); ctx.lineTo(side * 52, 92); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(side * 56, 100, 15, 21, side * 0.12, 0, TAU);
    ctx.fillStyle = '#33302e'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(side * 56, 100, 7.5, 11, side * 0.12, 0, TAU);
    ctx.fillStyle = '#d9c9a3'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(side * 56, 92, 16, 12, side * 0.12, Math.PI, TAU);
    ctx.fillStyle = '#c94f38'; ctx.fill();
  }
  ctx.restore();

  // Soft shadow on the ground far below.
  if (mode !== 'title') return;
}

export function drawShadow(ctx, cam, plane) {
  const groundY = Math.max(0, terrainHeight(plane.x, plane.z));
  const p = cam.project(plane.x, groundY + 1, plane.z);
  if (!p) return;
  const heightAbove = plane.y - groundY;
  const alpha = clamp(0.34 - heightAbove / 1400, 0, 0.34);
  if (alpha <= 0.01) return;
  const w = clamp(90 * p.scale, 8, 190);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(plane.roll * 0.4);
  ctx.fillStyle = `rgba(8,30,40,${alpha})`;
  ctx.beginPath(); ctx.ellipse(0, 0, w, w * 0.2, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.16, w * 0.42, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

export function drawParticles(ctx, cam, particles) {
  for (const pt of particles) {
    const p = cam.project(pt.x, pt.y, pt.z);
    if (!p) continue;
    const r = clamp(pt.size * p.scale, 0.8, 9) * (0.5 + pt.life * 0.5);
    ctx.globalAlpha = clamp(pt.life, 0, 1) * pt.alpha;
    ctx.fillStyle = pt.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawScene(ctx, W, H, state, time) {
  const plane = state.plane;
  const cam = new Camera(plane, W, H);
  ctx.save();
  // Banking the whole world a little sells the turn.
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-clamp(plane.roll, -1.1, 1.1) * 0.34);
  ctx.scale(1.1, 1.1);
  ctx.translate(-W / 2, -H / 2);

  const horizon = drawSky(ctx, W, H, cam, plane, time);
  drawSeaBase(ctx, W, H, horizon);

  const drawables = [];
  seaQuads(ctx, cam, plane, time, drawables);
  islandDrawables(ctx, cam, drawables);
  fieldDrawables(ctx, cam, drawables);
  treeDrawables(ctx, cam, drawables);
  houseDrawables(ctx, cam, drawables);
  boatDrawables(ctx, cam, time, drawables);
  cloudDrawables(ctx, cam, time, drawables);
  runwayDrawables(ctx, cam, time, drawables, state.nextRing >= RINGS.length);
  ringDrawables(ctx, cam, state, time, drawables);
  drawables.sort((a, b) => b.depth - a.depth);
  for (const d of drawables) d.draw();

  drawShadow(ctx, cam, plane);
  drawParticles(ctx, cam, state.particles);
  ctx.restore();

  if (!state.cockpit) drawPlane(ctx, W, H, plane, time, state.mode);
  else drawCockpitFrame(ctx, W, H, plane, time);

  // Warm dawn grade and a gentle vignette.
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(255,190,110,0)');
  vg.addColorStop(1, 'rgba(20,24,54,.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  return cam;
}

function drawCockpitFrame(ctx, W, H, plane, time) {
  ctx.save();
  ctx.translate(W / 2, H);
  ctx.rotate(clamp(plane.roll, -1.1, 1.1) * 0.5);
  // Canopy arch and pillars.
  ctx.strokeStyle = '#5a3a2c';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.ellipse(0, H * 0.16, W * 0.46, H * 0.78, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,170,.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, H * 0.16, W * 0.445, H * 0.765, 0, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  // Nose cowling ahead, with the spinning prop arc.
  const nose = ctx.createLinearGradient(0, -H * 0.34, 0, 0);
  nose.addColorStop(0, '#e86a3c');
  nose.addColorStop(1, '#8a3a2a');
  ctx.beginPath();
  ctx.moveTo(-W * 0.085, 0);
  ctx.quadraticCurveTo(-W * 0.07, -H * 0.3, 0, -H * 0.335);
  ctx.quadraticCurveTo(W * 0.07, -H * 0.3, W * 0.085, 0);
  ctx.closePath();
  ctx.fillStyle = nose; ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -H * 0.335, W * 0.16, H * 0.2, 0, 0, TAU);
  ctx.fillStyle = 'rgba(245,245,240,.08)'; ctx.fill();
  ctx.strokeStyle = 'rgba(250,250,245,.3)'; ctx.lineWidth = 3; ctx.stroke();
  const a = time * 46;
  ctx.beginPath();
  ctx.ellipse(Math.cos(a) * W * 0.09, -H * 0.335 + Math.sin(a) * H * 0.11, W * 0.075, 9, a, 0, TAU);
  ctx.fillStyle = 'rgba(60,48,40,.4)'; ctx.fill();
  ctx.restore();
}
