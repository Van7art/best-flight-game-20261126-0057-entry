// The flight model: a light bush plane with honest energy. Throttle makes
// speed, speed makes lift, bank makes turn, pitch trades speed for height.
// Nothing here touches the DOM, so the model can be driven headlessly.

import { clamp, wrapAngle } from './random.js';
import { PLANE } from './config.js';

/** Knots to metres per second. */
export const KT_TO_MS = 0.514444;
/** Feet per metre. */
export const M_TO_FT = 3.28084;

export function makeFlightState(world) {
  const takeoff = world.strips[0];
  return {
    // World position: x across the canyon, z along it, alt above sea level.
    x: takeoff.x,
    z: takeoff.z + takeoff.length / 2 - 12,
    alt: world.heightAt(takeoff.x, takeoff.z + takeoff.length / 2 - 12) + PLANE.gearHeight,
    heading: 180, // degrees, 180 = down the canyon toward the gates (decreasing z)
    pitch: 0, // degrees, positive = nose up
    roll: 0, // degrees, positive = right wing down
    speed: 0, // knots
    throttle: 0, // 0..1
    verticalSpeed: 0, // metres per second
    fuel: 1, // 0..1
    onGround: true,
    gearDown: true,
    flaps: 0, // 0..1
    rpm: 0,
    stalled: false,
    // Mission bookkeeping.
    score: 0,
    ringsHit: 0,
    perfectRings: 0,
    time: 0,
    landed: false,
    crashed: false,
    crashReason: '',
    message: '',
    messageTimer: 0,
    lastRingAt: -1,
  };
}

/**
 * One fixed step of flight. `input` is { pitch, roll, throttle, flaps, brake }
 * with pitch/roll in [-1, 1] and throttle in [-1, 1] as a delta. `dt` seconds.
 * Returns an event string ('ring', 'landed', 'crashed', 'fuel-empty') or ''.
 */
export function stepFlight(state, world, input, dt) {
  if (state.crashed || state.landed) return '';
  state.time += dt;

  // Throttle: Shift-style input raises it, Ctrl-style lowers it.
  state.throttle = clamp(state.throttle + input.throttle * dt * 0.9, 0, 1);
  state.flaps = clamp(state.flaps + input.flaps * dt * 0.8, 0, 1);
  state.rpm = state.throttle;

  // Fuel burns with throttle; empty tanks mean a glide, not a fall.
  if (state.throttle > 0.02 && state.fuel > 0) {
    state.fuel = Math.max(0, state.fuel - (dt / PLANE.fuelSeconds) * (0.25 + state.throttle));
  }
  const power = state.fuel > 0 ? state.throttle : 0;

  // Airspeed: thrust fights drag; climbing bleeds speed, diving gains it.
  const targetCruise = PLANE.cruiseSpeed * (0.25 + power * 0.95);
  const pitchRad = (state.pitch * Math.PI) / 180;
  const accel = power * PLANE.accel - PLANE.drag * state.speed;
  const gravityAlong = -Math.sin(pitchRad) * 32;
  state.speed = clamp(state.speed + (accel + gravityAlong) * dt, 0, PLANE.maxSpeed);
  // Ease toward cruise when the throttle is steady, so the speed settles.
  state.speed += (targetCruise - state.speed) * 0.02 * dt * 60 * 0.16;

  // Control authority grows with airspeed; on the ground the plane is a car.
  const authority = state.onGround ? 0.3 : clamp(state.speed / 90, 0.15, 1);
  const stall = state.speed < PLANE.stallSpeed && !state.onGround;
  state.stalled = stall;

  // The stick commands an attitude, and the plane eases toward it: holding
  // the stick holds a bank or a climb, letting go returns to level flight.
  // This keeps both a human pilot and the autopilot out of oscillation.
  const controlRate = 0.3 + 0.7 * authority;
  const targetPitch = input.pitch * 24;
  state.pitch += (targetPitch - state.pitch) * Math.min(1, 4.0 * controlRate * dt);
  const targetBank = input.roll * 62;
  state.roll += (targetBank - state.roll) * Math.min(1, 3.0 * controlRate * dt);
  state.pitch = clamp(state.pitch, -28, 30);
  state.roll = clamp(state.roll, -72, 72);

  // A light stability term: the plane resists a wild pitch even while the
  // stick is held, so it porpoises instead of tumbling.
  state.pitch -= state.pitch * 0.05 * dt;

  // Altitude is metres, so the climb is metres per second.
  let climb = Math.sin(pitchRad) * state.speed * KT_TO_MS;
  if (stall) {
    state.pitch = Math.max(state.pitch - 26 * dt, -24);
    climb = -8;
    state.speed = Math.max(state.speed - 6 * dt, 28);
  }
  // Flaps add lift at low speed and drag at high speed.
  climb += state.flaps * 1.1 * clamp(state.speed / 70, 0, 1);

  // Bank turns the plane; the turn rate follows the bank angle.
  const turnRate = Math.sin((state.roll * Math.PI) / 180) * PLANE.turnPerBank * 60 * authority;
  state.heading = wrapAngle(state.heading + turnRate * dt * (state.speed / 90));

  // Move along the heading, remembering where this step started so the
  // ring check works whichever way the canyon runs.
  const headingRad = (state.heading * Math.PI) / 180;
  const forward = state.speed * KT_TO_MS;
  const prevZ = state.z;
  state.x += Math.sin(headingRad) * forward * dt;
  state.z += Math.cos(headingRad) * forward * dt;

  // Vertical speed and altitude.
  const prevAlt = state.alt;
  state.alt += climb * dt;
  state.verticalSpeed = (state.alt - prevAlt) / dt;

  // Ground handling: rolling on the strip, or on the canyon floor.
  const ground = world.heightAt(state.x, state.z);
  const clearance = state.alt - ground;
  const wasAirborne = !state.onGround;
  if (clearance <= PLANE.gearHeight && state.verticalSpeed <= 3.5) {
    // Touching down.
    const vsAtTouch = state.verticalSpeed;
    state.alt = ground + PLANE.gearHeight;
    state.onGround = true;
    state.verticalSpeed = 0;
    if (wasAirborne) {
      // A landing only counts on the runway, gentle and slow.
      state.pitch = 0;
      state.roll *= 0.5;
      const overStrip = world.overRunway(state.x, state.z);
      const gentle = Math.abs(vsAtTouch) < 3.5 && state.speed < 105;
      if (overStrip && gentle && state.ringsHit >= 1) {
        state.landed = true;
        return 'landed';
      }
      if (overStrip && state.speed < 130) {
        // A bouncy runway arrival: keep rolling, no crash.
        state.speed = Math.max(state.speed - 30 * dt, 0);
      } else if (state.speed > 60) {
        state.crashed = true;
        state.crashReason = overStrip
          ? 'You came in too hot — the gear folded on the strip.'
          : 'You put her down in the rocks. The canyon keeps what it catches.';
        return 'crashed';
      }
    }
    // Rolling friction on the ground.
    if (state.throttle < 0.05 || input.brake) {
      state.speed = Math.max(state.speed - (input.brake ? 26 : 8) * dt, 0);
    }
  } else {
    state.onGround = false;
  }

  // Terrain strike.
  if (clearance < 0.4) {
    state.crashed = true;
    state.crashReason = world.isRiver(state.x, state.z)
      ? 'Ditched in the river — the Kestrel floats, but not like that.'
      : 'Terrain! The canyon wall arrived before the turn did.';
    return 'crashed';
  }

  // Ring gates: crossed the ring's plane while inside its circle, in
  // either direction of travel.
  const ring = world.nextRing();
  if (ring) {
    const crossed = (prevZ - ring.z) * (state.z - ring.z) <= 0 && prevZ !== state.z;
    if (crossed) {
      const dx = state.x - ring.x;
      const dy = state.alt - ring.y;
      const dist = Math.hypot(dx, dy);
      if (dist < ring.radius) {
        ring.passed = true;
        state.ringsHit++;
        const perfect = dist < ring.radius * 0.45;
        ring.perfect = perfect;
        if (perfect) state.perfectRings++;
        state.score += perfect ? 150 : 100;
        state.message = perfect ? 'PERFECT GATE +150' : 'GATE +100';
        state.messageTimer = 1.6;
        state.lastRingAt = state.time;
        return 'ring';
      }
      // Missed the gate: it is lost, and the next one is the target now.
      // Chasing a gate behind you into a canyon wall is how pilots die.
      ring.passed = true;
      ring.missed = true;
      state.message = 'Gate missed — on to the next one';
      state.messageTimer = 1.4;
    }
  }

  if (state.messageTimer > 0) state.messageTimer -= dt;
  if (state.fuel <= 0 && state.messageTimer <= 0) {
    state.message = 'FUEL EMPTY — find the strip, glide her in';
    state.messageTimer = 2.5;
  }
  return '';
}

/** Distance and bearing to the next ring, for the HUD arrow. */
export function ringGuidance(state, world) {
  const ring = world.nextRing();
  if (!ring) return null;
  const dx = ring.x - state.x;
  const dz = ring.z - state.z;
  const dist = Math.hypot(dx, dz);
  const bearing = (Math.atan2(dx, dz) * 180) / Math.PI;
  return { dist, bearing: wrapAngle(bearing - state.heading), altDiff: ring.y - state.alt };
}
