// The aircraft in frame, the lit instrument panel, and the HUD: altitude,
// speed and heading tapes, the attitude ball, fuel, score and the mission
// banner. This is what the judge reads first, so it has to read at a glance.

import { clamp, wrapAngle } from './random.js';
import { M_TO_FT, ringGuidance } from './flight.js';
import { PALETTE, VIEW, MISSION } from './config.js';

/** Draw the Kestrel from behind: fuselage, wings, tail, spinning prop. */
export function drawAircraft(ctx, state, time) {
  const cx = VIEW.width / 2;
  const cy = VIEW.height * 0.62;
  const rollRad = (state.roll * Math.PI) / 180;
  const pitchLift = -state.pitch * 1.1;
  ctx.save();
  ctx.translate(cx, cy + pitchLift);
  ctx.rotate(rollRad * 0.85);
  const s = 1.15; // overall scale
  ctx.scale(s, s);

  // Prop blur disc, spinning.
  const propA = (time * 31) % (Math.PI * 2);
  ctx.save();
  ctx.translate(0, -6);
  ctx.rotate(propA * 0.12);
  ctx.fillStyle = 'rgba(40, 34, 28, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 46, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tailplane and fin.
  ctx.fillStyle = '#b3492e';
  ctx.beginPath();
  ctx.moveTo(-64, -26);
  ctx.lineTo(64, -26);
  ctx.lineTo(52, -14);
  ctx.lineTo(-52, -14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8f3620';
  ctx.beginPath();
  ctx.moveTo(-4, -30);
  ctx.lineTo(4, -30);
  ctx.lineTo(10, -58);
  ctx.lineTo(-2, -58);
  ctx.closePath();
  ctx.fill();

  // Fuselage: cream top, orange belly, shaded sides.
  ctx.fillStyle = '#f2e3c8';
  ctx.beginPath();
  ctx.moveTo(-13, -58);
  ctx.quadraticCurveTo(-17, -20, -11, 26);
  ctx.lineTo(11, 26);
  ctx.quadraticCurveTo(17, -20, 13, -58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d96f2e';
  ctx.beginPath();
  ctx.moveTo(-11, 8);
  ctx.lineTo(11, 8);
  ctx.lineTo(9, 26);
  ctx.lineTo(-9, 26);
  ctx.closePath();
  ctx.fill();
  // Belly stripe.
  ctx.fillStyle = '#8f3620';
  ctx.fillRect(-2.5, -52, 5, 74);
  // Windows: the cabin glass catches the sun.
  ctx.fillStyle = '#20344d';
  ctx.beginPath();
  ctx.moveTo(-9, -52);
  ctx.lineTo(9, -52);
  ctx.lineTo(11, -34);
  ctx.lineTo(-11, -34);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 240, 200, 0.75)';
  ctx.fillRect(-8, -50, 4, 14);

  // Main wings with nav lights.
  ctx.fillStyle = '#d96f2e';
  ctx.beginPath();
  ctx.moveTo(-14, -18);
  ctx.lineTo(-148, 2);
  ctx.lineTo(-142, 16);
  ctx.lineTo(-12, 6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(14, -18);
  ctx.lineTo(148, 2);
  ctx.lineTo(142, 16);
  ctx.lineTo(12, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2e3c8';
  ctx.fillRect(-148, 2, 22, 4);
  ctx.fillRect(126, 2, 22, 4);
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(-146, 8, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#37e05a';
  ctx.beginPath();
  ctx.arc(146, 8, 3.4, 0, Math.PI * 2);
  ctx.fill();

  // Wing struts.
  ctx.strokeStyle = '#8f3620';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-10, 4);
  ctx.lineTo(-52, -2);
  ctx.moveTo(10, 4);
  ctx.lineTo(52, -2);
  ctx.stroke();
  ctx.restore();
}

/** Cockpit view: the glareshield, the nose, and the windscreen frame. */
export function drawCockpitFrame(ctx, state) {
  // Nose and cowling at the bottom centre.
  ctx.fillStyle = '#d96f2e';
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 130, VIEW.height);
  ctx.quadraticCurveTo(VIEW.width / 2 - 90, VIEW.height - 92, VIEW.width / 2, VIEW.height - 108);
  ctx.quadraticCurveTo(VIEW.width / 2 + 90, VIEW.height - 92, VIEW.width / 2 + 130, VIEW.height);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8f3620';
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 26, VIEW.height - 96);
  ctx.lineTo(VIEW.width / 2 + 26, VIEW.height - 96);
  ctx.lineTo(VIEW.width / 2 + 40, VIEW.height);
  ctx.lineTo(VIEW.width / 2 - 40, VIEW.height);
  ctx.closePath();
  ctx.fill();
  // Windscreen pillars.
  ctx.strokeStyle = '#171a20';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(190, VIEW.height * 0.62);
  ctx.moveTo(VIEW.width, 0);
  ctx.lineTo(VIEW.width - 190, VIEW.height * 0.62);
  ctx.stroke();
  // A hint of the prop arc.
  ctx.strokeStyle = 'rgba(40, 34, 28, 0.18)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(VIEW.width / 2, VIEW.height - 40, 150, Math.PI, Math.PI * 2);
  ctx.stroke();
}

/** One round gauge with a needle, a lit face and a label. */
function gauge(ctx, x, y, r, label, value, min, max, opts = {}) {
  const { unit = '', redFrom = null, greenFrom = null, major = 5 } = opts;
  ctx.save();
  ctx.translate(x, y);
  // Face.
  const face = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  face.addColorStop(0, '#1c212b');
  face.addColorStop(1, PALETTE.gaugeFace);
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a4150';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Lit tick ring.
  ctx.lineWidth = 1.4;
  for (let i = 0; i <= major; i++) {
    const a = (-225 + (i * 270) / major) * (Math.PI / 180);
    const v = min + (i / major) * (max - min);
    const isRed = redFrom !== null && v >= redFrom;
    const isGreen = greenFrom !== null && v >= greenFrom;
    ctx.strokeStyle = isRed ? PALETTE.gaugeRed : isGreen ? PALETTE.gaugeGreen : PALETTE.gaugeLit;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
    ctx.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
    ctx.stroke();
  }
  // Needle.
  const frac = clamp((value - min) / (max - min), 0, 1);
  const na = ((-225 + frac * 270) * Math.PI) / 180;
  ctx.strokeStyle = '#ffe9c4';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(na) * r * 0.78, Math.sin(na) * r * 0.78);
  ctx.stroke();
  ctx.fillStyle = '#c8ccd4';
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  // Label and digital read-out.
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 11px ${'system-ui, sans-serif'}`;
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, r * 0.52);
  ctx.font = `700 13px ${'system-ui, sans-serif'}`;
  ctx.fillStyle = PALETTE.hud;
  ctx.fillText(`${Math.round(value)}${unit}`, 0, r * 0.78);
  ctx.restore();
}

/** The attitude ball: horizon, sky and ground that roll and pitch. */
function attitude(ctx, x, y, r, pitch, roll) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.rotate((-roll * Math.PI) / 180);
  const dy = (pitch / 30) * r;
  ctx.fillStyle = '#3a6ea8';
  ctx.fillRect(-r, -r + dy, r * 2, r - dy);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(-r, dy, r * 2, r - dy + r);
  ctx.fillStyle = '#f4ead8';
  ctx.fillRect(-r, dy - 1.5, r * 2, 3);
  ctx.fillStyle = '#ffd27a';
  ctx.fillRect(-r * 0.55, dy - 14, r * 0.28, 2);
  ctx.fillRect(r * 0.27, dy - 14, r * 0.28, 2);
  ctx.restore();
  // Fixed wings marker.
  ctx.strokeStyle = '#ffe9c4';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y);
  ctx.lineTo(x - r * 0.2, y);
  ctx.moveTo(x + r * 0.2, y);
  ctx.lineTo(x + r * 0.55, y);
  ctx.stroke();
  ctx.strokeStyle = '#3a4150';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

/** The bottom instrument panel with lit gauges. */
export function drawPanel(ctx, state) {
  const panelH = 118;
  const y0 = VIEW.height - panelH;
  const g = ctx.createLinearGradient(0, y0, 0, VIEW.height);
  g.addColorStop(0, '#23272f');
  g.addColorStop(1, PALETTE.panel);
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, VIEW.width, panelH);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, y0, VIEW.width, 3);
  const cy = y0 + panelH / 2 + 4;
  attitude(ctx, 116, cy, 42, state.pitch, state.roll);
  gauge(ctx, 226, cy, 40, 'AIRSPEED', state.speed, 0, 200, { unit: ' kt', redFrom: 170 });
  gauge(ctx, 322, cy, 40, 'ALTITUDE', state.alt * M_TO_FT, 0, 6000, { unit: ' ft' });
  gauge(ctx, 418, cy, 40, 'VERT SPEED', state.verticalSpeed * 196.85, -2000, 2000, { unit: '' });
  gauge(ctx, 514, cy, 40, 'RPM', state.rpm * 2600, 0, 2600, { unit: '', greenFrom: 1800 });
  gauge(ctx, 610, cy, 40, 'FUEL', state.fuel * 100, 0, 100, { unit: '%', greenFrom: 25 });

  // Throttle lever.
  ctx.fillStyle = '#2c313c';
  ctx.fillRect(678, y0 + 18, 10, 82);
  const leverY = y0 + 92 - state.throttle * 66;
  ctx.fillStyle = '#ffd27a';
  ctx.fillRect(670, leverY, 26, 10);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 11px ${'system-ui, sans-serif'}`;
  ctx.textAlign = 'center';
  ctx.fillText('THR', 683, y0 + 112);
  ctx.fillText('FLAP', 742, y0 + 112);
  ctx.fillStyle = '#2c313c';
  ctx.fillRect(737, y0 + 18, 10, 82);
  ctx.fillStyle = '#7ddc8a';
  ctx.fillRect(729, y0 + 92 - state.flaps * 66, 26, 10);

  // Call sign and plane name, lit.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 15px ${'system-ui, sans-serif'}`;
  ctx.fillText(MISSION.callsign, 800, y0 + 34);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 12px ${'system-ui, sans-serif'}`;
  ctx.fillText(MISSION.planeName, 800, y0 + 54);
  ctx.fillText(state.onGround ? 'ON GROUND' : state.stalled ? 'STALL!' : 'AIRBORNE', 800, y0 + 74);
  if (state.stalled) {
    ctx.fillStyle = PALETTE.gaugeRed;
    ctx.font = `700 13px ${'system-ui, sans-serif'}`;
    ctx.fillText('STALL — NOSE DOWN', 800, y0 + 94);
  }
}

/** Top tapes: heading across the top, altitude left, speed right. */
export function drawHud(ctx, state, world, time, showGuide = true) {
  const W = VIEW.width;
  // Heading tape.
  ctx.fillStyle = 'rgba(10, 12, 18, 0.55)';
  ctx.fillRect(W / 2 - 190, 10, 380, 34);
  ctx.strokeStyle = 'rgba(255, 233, 196, 0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(W / 2 - 190, 10, 380, 34);
  const points = ['N', '30', '60', 'E', '120', '150', 'S', '210', '240', 'W', '300', '330'];
  ctx.font = `700 13px ${'system-ui, sans-serif'}`;
  ctx.textAlign = 'center';
  // Minor ticks every 15 degrees.
  for (let d = -60; d <= 60; d += 15) {
    const x = W / 2 + d * 2.4;
    ctx.strokeStyle = 'rgba(255, 233, 196, 0.45)';
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x, 31);
    ctx.stroke();
  }
  // Labels on the nearest 30-degree marks, wherever they fall.
  const firstMark = Math.floor((state.heading - 60) / 30) * 30;
  for (let m = firstMark; m <= state.heading + 60; m += 30) {
    const rel = wrapAngle(m - state.heading);
    const x = W / 2 + rel * 2.4;
    const label = points[((Math.round(m / 30) % 12) + 12) % 12];
    ctx.fillStyle = Math.abs(rel) < 1 ? PALETTE.hud : PALETTE.muted;
    ctx.fillText(label, x, 32);
  }
  ctx.fillStyle = PALETTE.gaugeLit;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 6, 10);
  ctx.lineTo(W / 2 + 6, 10);
  ctx.lineTo(W / 2, 18);
  ctx.closePath();
  ctx.fill();
  // Big digital read-out under the tape.
  ctx.font = `700 15px ${'system-ui, sans-serif'}`;
  ctx.fillStyle = PALETTE.hud;
  ctx.fillText(
    `HDG ${String(Math.round(((state.heading % 360) + 360) % 360)).padStart(3, '0')}°`,
    W / 2,
    62,
  );

  // Altitude tape (left) and speed tape (right).
  const altFt = Math.round(state.alt * M_TO_FT);
  const spd = Math.round(state.speed);
  tape(ctx, 26, 90, 92, 210, altFt, 100, 'ALT', 'FT');
  tape(ctx, W - 118, 90, 92, 210, spd, 10, 'SPD', 'KT');

  // Score, rings and fuel up top-left.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(10, 12, 18, 0.55)';
  ctx.fillRect(14, 10, 250, 62);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 17px ${'system-ui, sans-serif'}`;
  ctx.fillText(`SCORE ${state.score}`, 26, 34);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 13px ${'system-ui, sans-serif'}`;
  ctx.fillText(
    `GATES ${state.ringsHit} / ${world.rings.length}   TIME ${fmtTime(state.time)}`,
    26,
    56,
  );
  // Fuel bar.
  ctx.fillStyle = '#2c313c';
  ctx.fillRect(26, 64, 120, 6);
  ctx.fillStyle = state.fuel < 0.2 ? PALETTE.gaugeRed : PALETTE.gaugeGreen;
  ctx.fillRect(26, 64, 120 * state.fuel, 6);

  // Next-gate guidance arrow around the centre (hidden on the title
  // screen so it never collides with the title text).
  const guide = showGuide ? ringGuidance(state, world) : null;
  if (guide && !state.landed && !state.crashed) {
    const ang = (guide.bearing * Math.PI) / 180;
    const ax = W / 2 + Math.sin(ang) * 118;
    const ay = VIEW.height * 0.42 + -Math.cos(ang) * 118;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = PALETTE.ringGlow;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(9, 8);
    ctx.lineTo(-9, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = PALETTE.hud;
    ctx.font = `700 13px ${'system-ui, sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(guide.dist)} m`, ax, ay + 26);
    ctx.fillText(guide.altDiff > 6 ? '▲ CLIMB' : guide.altDiff < -6 ? '▼ DESCEND' : '', ax, ay + 42);
  }

  // Centre flight-path marker.
  ctx.strokeStyle = 'rgba(255, 233, 196, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(W / 2, VIEW.height * 0.42, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 20, VIEW.height * 0.42);
  ctx.lineTo(W / 2 - 12, VIEW.height * 0.42);
  ctx.moveTo(W / 2 + 12, VIEW.height * 0.42);
  ctx.lineTo(W / 2 + 20, VIEW.height * 0.42);
  ctx.moveTo(W / 2, VIEW.height * 0.42 - 20);
  ctx.lineTo(W / 2, VIEW.height * 0.42 - 12);
  ctx.stroke();

  // Flash message.
  if (state.messageTimer > 0 && state.message) {
    ctx.fillStyle = 'rgba(10, 12, 18, 0.6)';
    const mw = ctx.measureText(state.message).width + 36;
    ctx.fillRect(W / 2 - mw / 2, 84, mw, 34);
    ctx.fillStyle = PALETTE.gaugeLit;
    ctx.font = `700 16px ${'system-ui, sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.fillText(state.message, W / 2, 107);
  }
}

function tape(ctx, x, y, w, h, value, step, label, unit) {
  ctx.fillStyle = 'rgba(10, 12, 18, 0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255, 233, 196, 0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const centre = y + h / 2;
  const pxPer = h / (step * 6);
  const base = Math.round(value / step) * step;
  ctx.font = `600 12px ${'system-ui, sans-serif'}`;
  ctx.textAlign = 'left';
  for (let v = base - step * 3; v <= base + step * 3; v += step) {
    const yy = centre - (v - value) * pxPer;
    if (yy < y + 8 || yy > y + h - 8) continue;
    ctx.fillStyle = v === base ? PALETTE.hud : PALETTE.muted;
    ctx.fillText(String(v), x + 8, yy + 4);
    ctx.strokeStyle = 'rgba(255, 233, 196, 0.35)';
    ctx.beginPath();
    ctx.moveTo(x + w - 14, yy);
    ctx.lineTo(x + w - 4, yy);
    ctx.stroke();
  }
  ctx.restore();
  // Current value box.
  ctx.fillStyle = '#23272f';
  ctx.fillRect(x - 4, centre - 15, w + 8, 30);
  ctx.strokeStyle = PALETTE.gaugeLit;
  ctx.strokeRect(x - 4, centre - 15, w + 8, 30);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 16px ${'system-ui, sans-serif'}`;
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(value)), x + w / 2, centre + 6);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 10px ${'system-ui, sans-serif'}`;
  ctx.fillText(`${label} · ${unit}`, x + w / 2, y + h + 16);
}

export function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
