// Screenshot mode: ?shot=start|play|rings|landing&seed=N puts the game in
// a fixed, deterministic pose so a screenshot is a real render of the game
// at its best — title on the strip, mid-flight at a gate, a gate filling
// the windscreen, or short final over the numbers. An autopilot flies the
// plane toward the next gate while a shot is active, so the scene is alive
// but reproducible from the seed alone.

import { makeFlightState, stepFlight } from './flight.js';
import { canyonCentre } from './world.js';

export function parseShot() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number(params.get('seed') || '1');
  return { name: shot, seed: Number.isFinite(seed) ? seed : 1 };
}

/** Place the flight state for a named shot. Returns the screen to show. */
export function applyShot(state, world, shot) {
  if (!shot) return 'title';
  const ring = world.nextRing();
  if (shot.name === 'start') {
    state.throttle = 0.55;
    state.speed = 0;
    state.onGround = true;
    return 'title';
  }
  if (shot.name === 'play' && ring) {
    // Mid-flight, a gate ahead and the canyon walls closing in.
    state.x = ring.x - 40;
    state.z = ring.z + 260;
    state.alt = ring.y + 6;
    state.heading = 180;
    state.pitch = 1;
    state.roll = -6;
    state.speed = 118;
    state.throttle = 0.72;
    state.onGround = false;
    state.fuel = 0.82;
    state.time = 74;
    state.score = 200;
    state.ringsHit = 2;
    world.rings[0].passed = true;
    world.rings[1].passed = true;
    return 'fly';
  }
  if (shot.name === 'rings' && ring) {
    // Close on the next gate: it fills the windscreen.
    const target = world.rings[2] ?? ring;
    state.x = target.x - 8;
    state.z = target.z + 95;
    state.alt = target.y + 2;
    state.heading = 180;
    state.pitch = 0;
    state.roll = 4;
    state.speed = 126;
    state.throttle = 0.78;
    state.onGround = false;
    state.fuel = 0.71;
    state.time = 96;
    state.score = 300;
    state.ringsHit = 3;
    world.rings[0].passed = true;
    world.rings[1].passed = true;
    world.rings[2].passed = true;
    return 'fly';
  }
  if (shot.name === 'landing') {
    // Short final: the strip ahead, gear down, flaps out. Close enough
    // that the strip, its centreline and the 18 read clearly.
    state.x = world.runway.x + 6;
    state.z = world.runway.z + 380;
    state.alt = world.runway.elevation + 30;
    state.heading = 180;
    state.pitch = -2;
    state.roll = 0;
    state.speed = 78;
    state.throttle = 0.34;
    state.flaps = 1;
    state.onGround = false;
    state.fuel = 0.34;
    state.time = 214;
    state.score = 800;
    state.ringsHit = world.rings.length;
    for (const r of world.rings) r.passed = true;
    return 'fly';
  }
  return 'fly';
}

/** A simple autopilot for shot mode: steer toward the next gate, hold
 *  speed, and keep the wings level enough to look flown, not parked. */
export function autopilot(state, world, dt) {
  const input = { pitch: 0, roll: 0, throttle: 0, flaps: 0, brake: false };
  const ring = world.nextRing();
  if (!ring) {
    // All gates done: follow the canyon centre down, then a glide slope
    // onto the landing strip, slow and dirty.
    const strip = world.runway;
    const distToStrip = state.z - strip.z;
    // On the ground: cut the throttle and brake to a stop.
    if (state.onGround) {
      return { pitch: 0, roll: 0, throttle: -1, flaps: 1, brake: true };
    }
    let tx;
    let tz;
    if (state.z > 480) {
      tz = Math.max(state.z - 260, strip.z);
      tx = canyonCentre(tz);
    } else {
      // Aim at the far end of the strip so the heading stays down it.
      tz = strip.z - strip.length / 2;
      tx = strip.x;
    }
    const dx = tx - state.x;
    const dz = tz - state.z;
    const wantHeading = (Math.atan2(dx, dz) * 180) / Math.PI;
    let err = ((wantHeading - state.heading + 540) % 360) - 180;
    input.roll = Math.max(-0.55, Math.min(0.55, err / 45));
    // A steady glide slope all the way from the last gate, ending at the
    // strip itself so the wheels find it.
    const glideAlt = strip.elevation + Math.max(0.0, Math.min(60, distToStrip * 0.11));
    const wantAlt = glideAlt;
    input.pitch = Math.max(-0.7, Math.min(0.7, (wantAlt - state.alt) / 20 - state.verticalSpeed * 0.04));
    const wantSpeed = distToStrip > 400 ? 100 : 75;
    input.throttle = state.speed < wantSpeed - 3 ? 1 : state.speed > wantSpeed + 3 ? -1 : 0;
    input.flaps = distToStrip < 420 ? 1 : 0;
    return input;
  }
  const dx = ring.x - state.x;
  const dz = ring.z - state.z;
  const wantHeading = (Math.atan2(dx, dz) * 180) / Math.PI;
  const err = ((wantHeading - state.heading + 540) % 360) - 180;
  // Gentle bank: the autopilot flies like a careful pilot, not a fighter.
  input.roll = Math.max(-0.55, Math.min(0.55, err / 45));
  const altErr = ring.y - state.alt;
  // Aim at the gate with vertical-speed damping so it does not porpoise.
  input.pitch = Math.max(-0.7, Math.min(0.7, altErr / 25 - state.verticalSpeed * 0.08));
  if (state.speed < 108) input.throttle = 1;
  else if (state.speed > 128) input.throttle = -1;
  return input;
}

/** Run the autopilot for `seconds` of simulation, for a settled shot. */
export function settleShot(state, world, seconds) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    const input = autopilot(state, world, 1 / 60);
    stepFlight(state, world, input, 1 / 60);
    if (state.crashed || state.landed) break;
  }
}
