// World rendering: golden-hour sky, sun and clouds, a voxel-space canyon
// (real 3D terrain marched column by column), the runway, the rings and
// the props. No images, no network: every pixel is drawn from the world.

import { clamp } from './random.js';
import { PALETTE, VIEW, WORLD } from './config.js';
import { canyonCentre } from './world.js';

/** Horizontal field of view, in radians. */
const FOV = (92 * Math.PI) / 180;

/** Terrain colour bands, by height (metres) and slope. */
function terrainBand(h, slope, x, z) {
  const across = Math.abs(x - canyonCentre(z));
  if (h < 1.2 && across < 15) return 0; // river
  if (h > 52 && slope < 0.55) return 5; // mesa top
  if (slope > 0.62) return 6; // steep rock face
  if (h > 34) return 4; // high rock
  if (h > 16) return 3; // scrub bench
  if (h > 6) return 2; // sand
  return 1; // low sand
}

/** Pre-baked terrain colours: [band][haze 0..7][shade 0..2]. */
const BAND_BASE = [
  [63, 142, 166], // river
  [224, 170, 107], // low sand
  [201, 143, 78], // sand
  [125, 138, 74], // scrub
  [138, 90, 59], // high rock
  [185, 122, 78], // mesa top
  [95, 61, 41], // steep rock
];

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

const HAZE_RGB = [232, 160, 106];
const TERRAIN_COLORS = BAND_BASE.map((base) => {
  const shades = [];
  for (let haze = 0; haze < 8; haze++) {
    const hazed = mix(base, HAZE_RGB, haze / 7);
    shades.push([
      `rgb(${Math.min(255, hazed[0] + 22)},${Math.min(255, hazed[1] + 16)},${Math.min(255, hazed[2] + 8)})`,
      `rgb(${hazed[0]},${hazed[1]},${hazed[2]})`,
      `rgb(${Math.round(hazed[0] * 0.68)},${Math.round(hazed[1] * 0.68)},${Math.round(hazed[2] * 0.72)})`,
    ]);
  }
  return shades;
});

function terrainColor(h, slope, x, z, dist) {
  const band = terrainBand(h, slope, x, z);
  const haze = clamp(Math.floor((dist / WORLD.viewDistance) * 7.5), 0, 7);
  const shade = slope > 0.5 ? 2 : slope > 0.22 ? 1 : 0;
  return TERRAIN_COLORS[band][haze][shade];
}

/** Project a world point into screen space. Returns {x, y, depth} or null
 *  when behind the camera. `cam` is {x, y, z, heading, pitch, focal, cx, cy}. */
export function project(x, y, z, cam) {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const dz = z - cam.z;
  const sinH = Math.sin(cam.heading);
  const cosH = Math.cos(cam.heading);
  const fwd = dx * sinH + dz * cosH;
  const side = dx * cosH - dz * sinH;
  const cosP = Math.cos(cam.pitch);
  const sinP = Math.sin(cam.pitch);
  const fwd2 = fwd * cosP + dy * sinP;
  const dy2 = dy * cosP - fwd * sinP;
  if (fwd2 < 0.5) return null;
  return {
    x: cam.cx + (side / fwd2) * cam.focal,
    y: cam.cy - (dy2 / fwd2) * cam.focal,
    depth: fwd2,
  };
}

function drawSky(ctx, cam, time) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.42, PALETTE.skyMid);
  g.addColorStop(0.62, PALETTE.skyLow);
  g.addColorStop(1, PALETTE.haze);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Low sun, west of the canyon: it sits where the heading points near it.
  const sunBearing = (-115 * Math.PI) / 180; // world direction of the sun
  const rel = sunBearing - cam.heading;
  const sunX = cam.cx + Math.tan(rel) * cam.focal * 0.9;
  const sunY = cam.cy - 0.16 * cam.focal;
  if (sunX > -120 && sunX < VIEW.width + 120) {
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
    glow.addColorStop(0, 'rgba(255, 243, 214, 0.95)');
    glow.addColorStop(0.25, 'rgba(255, 217, 160, 0.55)');
    glow.addColorStop(1, 'rgba(255, 217, 160, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  // A few long golden clouds, placed by bearing so they stay put in the world.
  ctx.fillStyle = 'rgba(255, 232, 205, 0.30)';
  for (let i = 0; i < 7; i++) {
    const bearing = -2.4 + i * 0.75 + Math.sin(i * 12.9898) * 0.2;
    const relB = bearing - cam.heading;
    if (Math.abs(relB) > 1.2) continue;
    const cx = cam.cx + Math.tan(relB) * cam.focal;
    const cy = 96 + ((i * 53) % 130) + Math.sin(time * 0.05 + i) * 4;
    const w = 190 + ((i * 97) % 160);
    ctx.beginPath();
    ctx.ellipse(cx, cy, w, 8 + (i % 3) * 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Voxel-space terrain: march a ray per screen column, draw the visible
 *  height slices, nearest first, clipping against what is already drawn. */
function drawTerrain(ctx, cam, world) {
  const W = VIEW.width;
  const H = VIEW.height;
  const colStep = 3;
  const top = new Float32Array(Math.ceil(W / colStep) + 1).fill(H);
  const focal = cam.focal;
  const sinH = Math.sin(cam.heading);
  const cosH = Math.cos(cam.heading);
  const cosP = Math.cos(cam.pitch);
  const sinP = Math.sin(cam.pitch);

  for (let col = 0, ci = 0; col < W; col += colStep, ci++) {
    const sx = col + colStep / 2;
    const s = (sx - cam.cx) / focal; // side / forward ratio of this ray
    // Ray direction in world space (unit-ish, y = 0).
    const dirX = sinH + s * cosH;
    const dirZ = cosH - s * sinH;
    const dirLen = Math.hypot(dirX, dirZ);
    const rx = dirX / dirLen;
    const rz = dirZ / dirLen;

    let depth = 7;
    let prevY = H;
    while (depth < WORLD.viewDistance) {
      const wx = cam.x + rx * depth;
      const wz = cam.z + rz * depth;
      const h = world.sampleHeight(wx, wz);
      // Project with camera pitch.
      const dy = h - cam.y;
      const fwd2 = depth * cosP + dy * sinP;
      if (fwd2 > 0.5) {
        const dy2 = dy * cosP - depth * sinP;
        const screenY = cam.cy - (dy2 / fwd2) * focal;
        if (screenY < top[ci] && screenY < prevY + 1) {
          const y0 = Math.max(0, Math.floor(screenY));
          const y1 = Math.min(H, Math.ceil(Math.min(prevY, top[ci])));
          if (y1 > y0) {
            const slope = world.sampleSlope(wx, wz);
            ctx.fillStyle = terrainColor(h, slope, wx, wz, depth);
            ctx.fillRect(col, y0, colStep, y1 - y0);
            top[ci] = y0;
          }
        }
        prevY = Math.min(prevY, screenY);
      }
      // Step grows with depth: near ground is detailed, far ground is cheap.
      depth += 1.1 + depth * 0.045;
    }
  }
}

/** The strips as projected quads with centreline dashes and numbers. */
function drawRunway(ctx, cam, world) {
  for (const r of world.strips) drawStrip(ctx, cam, r);
}

function drawStrip(ctx, cam, r) {
  const halfL = r.length / 2;
  const halfW = r.width / 2;
  const corners = [
    project(r.x - halfW, r.elevation + 0.3, r.z - halfL, cam),
    project(r.x + halfW, r.elevation + 0.3, r.z - halfL, cam),
    project(r.x + halfW, r.elevation + 0.3, r.z + halfL, cam),
    project(r.x - halfW, r.elevation + 0.3, r.z + halfL, cam),
  ];
  if (corners.some((c) => !c)) return;
  if (corners.every((c) => c.x < -80 || c.x > VIEW.width + 80)) return;
  const dist = Math.hypot(r.x - cam.x, r.z - cam.z);
  ctx.fillStyle = dist > 420 ? '#4a4640' : PALETTE.runway;
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath();
  ctx.fill();
  // Centreline dashes and the strip number.
  ctx.strokeStyle = PALETTE.runwayLine;
  ctx.lineWidth = 2;
  const dashes = 9;
  for (let i = 0; i < dashes; i++) {
    const t0 = i / dashes;
    const t1 = (i + 0.55) / dashes;
    const a = project(r.x, r.elevation + 0.5, r.z - halfL + t0 * r.length, cam);
    const b = project(r.x, r.elevation + 0.5, r.z - halfL + t1 * r.length, cam);
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  const num = project(r.x, r.elevation + 0.5, r.z - halfL + 22, cam);
  if (num && num.depth < 500) {
    ctx.fillStyle = PALETTE.runwayLine;
    ctx.font = `bold ${Math.max(10, 900 / num.depth)}px ${'system-ui, sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.fillText(r.label, num.x, num.y);
  }
}

/** A ring gate: a glowing torus seen from the front, with a soft halo. */
function drawRing(ctx, cam, ring, time, isNext) {
  const p = project(ring.x, ring.y, ring.z, cam);
  if (!p) return;
  const radiusPx = (ring.radius / p.depth) * cam.focal;
  if (radiusPx < 2 || radiusPx > 900) return;
  const pulse = isNext ? 1 + 0.1 * Math.sin(time * 4) : 1;
  const r = radiusPx * pulse;
  ctx.save();
  ctx.globalAlpha = isNext ? 0.95 : 0.55;
  ctx.strokeStyle = PALETTE.ringGlow;
  ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.shadowColor = PALETTE.ring;
  ctx.shadowBlur = isNext ? 18 : 6;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = isNext ? PALETTE.ring : '#b97a4e';
  ctx.lineWidth = Math.max(1.5, r * 0.07);
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  if (isNext) {
    // A small chevron above the next gate so it reads at a glance.
    ctx.fillStyle = PALETTE.ringGlow;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r - 26);
    ctx.lineTo(p.x - 9, p.y - r - 12);
    ctx.lineTo(p.x + 9, p.y - r - 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Props as simple billboards: cacti, boulders, shrubs, hangars, windsock. */
function drawProps(ctx, cam, world) {
  const items = [];
  for (const p of world.props) {
    const s = project(p.x, p.y, p.z, cam);
    if (!s || s.depth < 6 || s.depth > 560) continue;
    if (s.x < -60 || s.x > VIEW.width + 60) continue;
    items.push({ p, s });
  }
  // Far to near so near props overlap far ones.
  items.sort((a, b) => b.s.depth - a.s.depth);
  for (const { p, s } of items) {
    const scale = (cam.focal / s.depth) * p.size;
    if (scale < 2) continue;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(p.lean);
    if (p.kind === 'cactus') {
      ctx.fillStyle = '#4d7a3a';
      const w = Math.max(2, scale * 0.16);
      const h = scale * 1.1;
      ctx.fillRect(-w / 2, -h, w, h);
      ctx.fillRect(-w * 1.6, -h * 0.72, w * 0.9, w * 0.7);
      ctx.fillRect(w * 0.7, -h * 0.6, w * 0.9, w * 0.7);
      ctx.fillStyle = '#5d8f47';
      ctx.fillRect(-w / 2, -h, w * 0.4, h);
    } else if (p.kind === 'rock') {
      ctx.fillStyle = '#6e4a33';
      ctx.beginPath();
      ctx.moveTo(-scale * 0.5, 0);
      ctx.lineTo(-scale * 0.3, -scale * 0.55);
      ctx.lineTo(scale * 0.25, -scale * 0.7);
      ctx.lineTo(scale * 0.55, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8a5a3b';
      ctx.beginPath();
      ctx.moveTo(-scale * 0.3, -scale * 0.55);
      ctx.lineTo(scale * 0.25, -scale * 0.7);
      ctx.lineTo(scale * 0.1, -scale * 0.25);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'shrub') {
      ctx.fillStyle = '#5c6b35';
      ctx.beginPath();
      ctx.arc(0, -scale * 0.25, scale * 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'hangar') {
      const w = scale * 2.4;
      const h = scale * 1.1;
      ctx.fillStyle = '#7a7568';
      ctx.beginPath();
      ctx.moveTo(-w / 2, 0);
      ctx.lineTo(-w / 2, -h * 0.6);
      ctx.quadraticCurveTo(0, -h * 1.25, w / 2, -h * 0.6);
      ctx.lineTo(w / 2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4a4640';
      ctx.fillRect(-w * 0.3, -h * 0.55, w * 0.6, h * 0.55);
    } else if (p.kind === 'windsock') {
      const h = scale * 2.2;
      ctx.strokeStyle = '#8a8f96';
      ctx.lineWidth = Math.max(1, scale * 0.08);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -h);
      ctx.stroke();
      ctx.fillStyle = '#ff7a3c';
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.lineTo(scale * 0.9, -h + scale * 0.22);
      ctx.lineTo(0, -h + scale * 0.42);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Build the camera for a chase or cockpit view of the plane. */
export function makeCamera(state, view) {
  const headingRad = (state.heading * Math.PI) / 180;
  const pitchRad = (state.pitch * Math.PI) / 180;
  const focal = (VIEW.width / 2) / Math.tan(FOV / 2);
  const cx = VIEW.width / 2;
  // The horizon sits where the camera looks: pitch lifts or drops it.
  const cy = VIEW.height * 0.46 + Math.tan(pitchRad * 0.55) * focal * 0.9;
  if (view === 'cockpit') {
    return {
      x: state.x,
      y: state.alt + 1.2,
      z: state.z,
      heading: headingRad,
      pitch: pitchRad * 0.8,
      focal,
      cx,
      cy,
    };
  }
  // Chase: behind and above the plane, looking slightly down its nose.
  const back = 13;
  const up = 4.2;
  return {
    x: state.x - Math.sin(headingRad) * back,
    y: state.alt + up,
    z: state.z - Math.cos(headingRad) * back,
    heading: headingRad,
    pitch: pitchRad * 0.6 - 0.045,
    focal,
    cx,
    cy,
  };
}

/** Draw the whole world: sky, terrain, runway, rings, props. */
export function renderWorld(ctx, state, world, view, time) {
  const cam = makeCamera(state, view);
  drawSky(ctx, cam, time);
  drawTerrain(ctx, cam, world);
  drawRunway(ctx, cam, world);
  const next = world.nextRing();
  for (const ring of world.rings) {
    if (ring.passed) continue;
    drawRing(ctx, cam, ring, time, ring === next);
  }
  drawProps(ctx, cam, world);
  return cam;
}
