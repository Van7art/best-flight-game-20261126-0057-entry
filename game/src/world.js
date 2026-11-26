// The canyon itself: a meandering river canyon with mesa walls, a flat
// strip at each end, eight rings down its length, and scattered rocks
// and cacti for depth. Everything is a pure function of the seed.

import { Noise2D, clamp, lerp, makeRng, range } from './random.js';
import { WORLD } from './config.js';

/** The canyon's centre line wanders like a river: x as a function of z. */
export function canyonCentre(z) {
  return (
    90 * Math.sin(z * 0.0016) +
    46 * Math.sin(z * 0.0037 + 1.7) +
    18 * Math.sin(z * 0.0091 + 0.4)
  );
}

/** Direction of the canyon centre line, in radians from +z. */
export function canyonDirection(z) {
  const d = (canyonCentre(z + 8) - canyonCentre(z - 8)) / 16;
  return Math.atan(d);
}

export class CanyonWorld {
  constructor(seed = WORLD.seed) {
    this.seed = seed;
    this.noise = new Noise2D(seed);
    this.rng = makeRng(seed ^ 0x9e3779b9);
    // Two strips: takeoff at the canyon head, landing at the far end.
    this.strips = [
      { name: 'takeoff', x: 0, z: WORLD.takeoffZ, length: WORLD.stripLength, width: WORLD.stripWidth, elevation: WORLD.stripElevation, label: '36' },
      { name: 'landing', x: 0, z: WORLD.landingZ, length: WORLD.stripLength, width: WORLD.stripWidth, elevation: WORLD.stripElevation, label: '18' },
    ];
    this.runway = this.strips[1];
    this.rings = this.buildRings();
    this.props = this.buildProps();
    this.buildHeightGrid();
  }

  /** Terrain height in metres at world (x, z). */
  heightAt(x, z) {
    const centre = canyonCentre(z);
    const across = Math.abs(x - centre);
    // Rolling desert floor far from the canyon.
    const desert = this.noise.fbm(x * 0.004 + 13.7, z * 0.004 + 4.2, 3);
    let h = 4 + desert * 26;
    // Mesas: ridged noise that rises into flat-topped walls.
    const ridge = 1 - Math.abs(2 * this.noise.fbm(x * 0.002 + 71.3, z * 0.002 + 9.9, 3) - 1);
    const mesa = Math.pow(Math.max(0, ridge - 0.42) / 0.58, 2.2);
    // Canyon walls rise with distance from the centre line.
    const wall = clamp((across - 55) / 190, 0, 1);
    const wallShape = wall * wall * (3 - 2 * wall);
    h += mesa * 58 * wallShape + wallShape * 34;
    // The river carves the floor down near the centre line.
    const floor = clamp((across - 8) / 46, 0, 1);
    const floorShape = floor * floor * (3 - 2 * floor);
    h = lerp(-3.5, h, floorShape);
    // A gentle downhill along the canyon so the river reads as flowing.
    h -= z * 0.004;
    // Flatten a pad for each strip: a flat core over the strip itself,
    // easing back to the desert over a short apron.
    for (const strip of this.strips) {
      const dx = x - strip.x;
      const dz = z - strip.z;
      const px = Math.abs(dx) / (strip.width / 2 + 55);
      const pz = Math.abs(dz) / (strip.length / 2 + 55);
      const pad = Math.max(px, pz);
      if (pad < 1) {
        const edge = pad < 0.7 ? 0 : (pad - 0.7) / 0.3;
        const t = edge * edge * (3 - 2 * edge);
        h = lerp(strip.elevation, h, t);
      }
    }
    return h;
  }

  /** True when (x, z) is river water: low floor near the centre line. */
  isRiver(x, z) {
    const across = Math.abs(x - canyonCentre(z));
    return across < 14 && this.heightAt(x, z) < 1.5;
  }

  buildRings() {
    const rng = makeRng(this.seed ^ 0x51ab);
    const rings = [];
    for (let i = 0; i < WORLD.ringCount; i++) {
      // Gates in the order the pilot meets them, flying down the canyon.
      const z = WORLD.ringFirstZ - i * WORLD.ringSpacing;
      const centre = canyonCentre(z);
      const side = range(rng, -38, 38);
      const ground = this.heightAt(centre + side, z);
      rings.push({
        index: i,
        x: centre + side,
        z,
        y: ground + range(rng, 28, 52),
        radius: WORLD.ringRadius,
        passed: false,
        missed: false,
        perfect: false,
      });
    }
    return rings;
  }

  buildProps() {
    const rng = makeRng(this.seed ^ 0x77d1);
    const props = [];
    // Cacti and boulders scattered on the canyon floor and benches.
    for (let i = 0; i < 240; i++) {
      const z = range(rng, -40, 2700);
      const centre = canyonCentre(z);
      const x = centre + range(rng, -260, 260);
      const h = this.heightAt(x, z);
      if (this.isRiver(x, z)) continue;
      const kind = rng() < 0.45 ? 'cactus' : rng() < 0.6 ? 'rock' : 'shrub';
      props.push({ kind, x, z, y: h, size: range(rng, 0.7, 1.6), lean: range(rng, -0.12, 0.12) });
    }
    // A windsock and two hangars beside the landing strip.
    props.push({ kind: 'windsock', x: this.runway.x + 34, z: this.runway.z - 120, y: this.runway.elevation, size: 1, lean: 0 });
    props.push({ kind: 'hangar', x: this.runway.x - 52, z: this.runway.z + 40, y: this.runway.elevation, size: 1, lean: 0 });
    props.push({ kind: 'hangar', x: this.runway.x - 52, z: this.runway.z + 92, y: this.runway.elevation, size: 1, lean: 0 });
    // And a windsock at the takeoff strip too.
    const takeoff = this.strips[0];
    props.push({ kind: 'windsock', x: takeoff.x + 34, z: takeoff.z - 120, y: takeoff.elevation, size: 1, lean: 0 });
    return props;
  }

  /** Bake heightAt onto a 5 m grid so the voxel renderer can sample it
   *  with a few array reads instead of a full noise evaluation per pixel. */
  buildHeightGrid() {
    this.gridStep = 5;
    this.gridX0 = -700;
    this.gridZ0 = -100;
    this.gridW = 281; // x: -700 .. 700
    this.gridH = 621; // z: -100 .. 3000
    this.grid = new Float32Array(this.gridW * this.gridH);
    for (let j = 0; j < this.gridH; j++) {
      const z = this.gridZ0 + j * this.gridStep;
      for (let i = 0; i < this.gridW; i++) {
        const x = this.gridX0 + i * this.gridStep;
        this.grid[j * this.gridW + i] = this.heightAt(x, z);
      }
    }
  }

  /** Fast bilinear sample of the baked height grid. */
  sampleHeight(x, z) {
    const gx = (x - this.gridX0) / this.gridStep;
    const gz = (z - this.gridZ0) / this.gridStep;
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    if (ix < 0 || iz < 0 || ix >= this.gridW - 1 || iz >= this.gridH - 1) {
      return this.heightAt(x, z);
    }
    const fx = gx - ix;
    const fz = gz - iz;
    const row = iz * this.gridW + ix;
    const a = this.grid[row];
    const b = this.grid[row + 1];
    const c = this.grid[row + this.gridW];
    const d = this.grid[row + this.gridW + 1];
    const ab = a + (b - a) * fx;
    const cd = c + (d - c) * fx;
    return ab + (cd - ab) * fz;
  }

  /** Slope magnitude from the grid, for shading. */
  sampleSlope(x, z) {
    const s = this.gridStep;
    const hx = this.sampleHeight(x + s, z) - this.sampleHeight(x - s, z);
    const hz = this.sampleHeight(x, z + s) - this.sampleHeight(x, z - s);
    return Math.hypot(hx, hz) / (2 * s);
  }

  /** The next ring the pilot has to fly through, or null. */
  nextRing() {
    return this.rings.find((r) => !r.passed) ?? null;
  }

  ringsPassed() {
    return this.rings.filter((r) => r.passed).length;
  }

  /** True when the point is over either strip, counting a dirt overrun
   *  past each end: a landing a little long still counts. */
  overRunway(x, z) {
    return this.strips.some((s) => {
      const dx = Math.abs(x - s.x);
      const dz = Math.abs(z - s.z);
      return dx <= s.width / 2 + 10 && dz <= s.length / 2 + 80;
    });
  }

  reset() {
    for (const r of this.rings) {
      r.passed = false;
      r.missed = false;
      r.perfect = false;
    }
  }
}
