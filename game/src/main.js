// Canyon Run — the game loop, the screens, and the wiring between the
// flight model, the renderer, the input and the sound. One fixed-step
// simulation, one canvas, no network, no build step.

import { STEP, VIEW, MISSION, BEST_KEY, PALETTE } from './config.js';
import { CanyonWorld } from './world.js';
import { makeFlightState, stepFlight } from './flight.js';
import { renderWorld } from './render.js';
import { drawAircraft, drawCockpitFrame, drawPanel, drawHud, fmtTime } from './aircraft.js';
import { makeInput, attachInput, pollInput } from './input.js';
import { makeAudio, startAudio, updateAudio, playChime, toggleMute } from './audio.js';
import { parseShot, applyShot, autopilot, settleShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const world = new CanyonWorld();
let state = makeFlightState(world);
const input = makeInput();
const audio = makeAudio();

let screen = 'title'; // title | fly | paused | landed | crashed
let view = 'chase'; // chase | cockpit
let paused = false;
let best = Number(localStorage.getItem(BEST_KEY) || '0');
let time = 0;
let shot = parseShot();

function resize() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = Math.round(VIEW.width * scale * window.devicePixelRatio);
  canvas.height = Math.round(VIEW.height * scale * window.devicePixelRatio);
  canvas.style.width = `${Math.round(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.round(VIEW.height * scale)}px`;
  ctx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function reset() {
  world.reset();
  state = makeFlightState(world);
  screen = 'title';
  paused = false;
}

function startFlying() {
  screen = 'fly';
  startAudio(audio);
  statusEl.textContent = 'Flying. Thread the gates, then land on Strip 18.';
}

attachInput(input, canvas, {
  onCamera: () => {
    view = view === 'chase' ? 'cockpit' : 'chase';
  },
  onMute: () => toggleMute(audio),
  onPause: () => {
    if (screen === 'fly') {
      paused = !paused;
      screen = paused ? 'paused' : 'fly';
    }
  },
  onRestart: reset,
  onConfirm: () => {
    if (screen === 'title') startFlying();
    else if (screen === 'landed' || screen === 'crashed') reset();
  },
});

// Shot mode: a fixed pose for screenshots, flown by the autopilot.
if (shot) {
  screen = applyShot(state, world, shot);
  if (screen === 'fly') settleShot(state, world, 1.2);
  startAudio(audio);
}

let accumulator = 0;
let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  time += dt;

  if (screen === 'fly' && !paused) {
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const control = shot ? autopilot(state, world, STEP) : pollInput(input);
      const event = stepFlight(state, world, control, STEP);
      if (event === 'ring') playChime(audio, 'ring');
      if (event === 'landed') {
        const smooth = Math.abs(state.verticalSpeed) < 2;
        state.score += 500 + (smooth ? 250 : 0);
        const timeBonus = Math.max(0, Math.round((300 - state.time) * 2));
        state.score += timeBonus;
        if (state.score > best) {
          best = state.score;
          localStorage.setItem(BEST_KEY, String(best));
        }
        playChime(audio, 'landed');
        screen = 'landed';
        statusEl.textContent = `Landed. Score ${state.score}. Press R to fly again.`;
      }
      if (event === 'crashed') {
        playChime(audio, 'crash');
        screen = 'crashed';
        statusEl.textContent = `Crashed: ${state.crashReason} Press R to fly again.`;
      }
    }
    updateAudio(audio, state);
  } else if (screen === 'title') {
    // The title screen idles on the strip, prop turning, sun low.
    state.throttle = 0.12;
    state.rpm = 0.12;
  }

  draw();
}

function draw() {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  renderWorld(ctx, state, world, view, time);
  if (view === 'chase') drawAircraft(ctx, state, time);
  else drawCockpitFrame(ctx, state);
  drawPanel(ctx, state);
  drawHud(ctx, state, world, time, screen !== 'title');

  if (screen === 'title') drawTitle();
  if (screen === 'paused') drawOverlay('PAUSED', 'P — resume · R — restart');
  if (screen === 'landed') drawEnd(true);
  if (screen === 'crashed') drawEnd(false);
}

function drawTitle() {
  ctx.fillStyle = 'rgba(8, 10, 16, 0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `800 64px ${'system-ui, sans-serif'}`;
  ctx.fillText(MISSION.title, VIEW.width / 2, 168);
  ctx.fillStyle = PALETTE.gaugeLit;
  ctx.font = `600 21px ${'system-ui, sans-serif'}`;
  ctx.fillText(MISSION.subtitle, VIEW.width / 2, 204);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `400 17px ${'system-ui, sans-serif'}`;
  wrapText(MISSION.brief, VIEW.width / 2, 248, 640, 26);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 19px ${'system-ui, sans-serif'}`;
  ctx.fillText('ENTER — TAKE OFF', VIEW.width / 2, 386);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 15px ${'system-ui, sans-serif'}`;
  ctx.fillText('↑ ↓ pitch · ← → bank · SHIFT throttle · CTRL slow · F flaps · C camera · M mute', VIEW.width / 2, 424);
  ctx.fillText('Mouse steers too. Fly all 8 gates, then land on Strip 18.', VIEW.width / 2, 448);
  if (best > 0) {
    ctx.fillStyle = PALETTE.gaugeLit;
    ctx.font = `700 16px ${'system-ui, sans-serif'}`;
    ctx.fillText(`BEST SCORE ${best}`, VIEW.width / 2, 486);
  }
}

function drawOverlay(title, sub) {
  ctx.fillStyle = 'rgba(8, 10, 16, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `800 52px ${'system-ui, sans-serif'}`;
  ctx.fillText(title, VIEW.width / 2, 320);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 18px ${'system-ui, sans-serif'}`;
  ctx.fillText(sub, VIEW.width / 2, 360);
}

function drawEnd(landed) {
  ctx.fillStyle = 'rgba(8, 10, 16, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = landed ? PALETTE.gaugeGreen : PALETTE.gaugeRed;
  ctx.font = `800 54px ${'system-ui, sans-serif'}`;
  ctx.fillText(landed ? 'WHEELS DOWN — HOME' : 'CRASHED', VIEW.width / 2, 250);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `400 18px ${'system-ui, sans-serif'}`;
  if (landed) {
    const lines = [
      `Gates ${state.ringsHit} of ${world.rings.length} · Perfect gates ${state.perfectRings}`,
      `Time ${fmtTime(state.time)} · Fuel left ${Math.round(state.fuel * 100)}%`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 296 + i * 30));
  } else {
    wrapText(state.crashReason, VIEW.width / 2, 296, 640, 28);
  }
  ctx.fillStyle = PALETTE.hud;
  ctx.font = `700 24px ${'system-ui, sans-serif'}`;
  ctx.fillText(`SCORE ${state.score}   ·   BEST ${Math.max(best, state.score)}`, VIEW.width / 2, 392);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 16px ${'system-ui, sans-serif'}`;
  ctx.fillText('R — fly again', VIEW.width / 2, 432);
}

function wrapText(text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, yy);
}

requestAnimationFrame(frame);
