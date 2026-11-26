// Deterministic randomness: one seeded generator per world, so the same
// seed always builds the same canyon, rings and weather.

/** Mulberry32: small, fast, and good enough for terrain and placement. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A 2D value-noise field built on a permutation table: cheap enough to
 *  sample tens of thousands of times per frame for the voxel renderer. */
export class Noise2D {
  constructor(seed) {
    const rng = makeRng(seed);
    this.perm = new Uint8Array(512);
    const base = new Uint8Array(256);
    for (let i = 0; i < 256; i++) base[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = base[i];
      base[i] = base[j];
      base[j] = t;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = base[i & 255];
    // Pre-baked lattice values so a sample is a few table reads.
    this.lattice = new Float32Array(256);
    for (let i = 0; i < 256; i++) this.lattice[i] = rng();
  }

  hash(ix, iz) {
    return this.lattice[this.perm[(this.perm[ix & 255] + iz) & 255]];
  }

  /** Smooth value noise in [0, 1). */
  noise(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const sx = fx * fx * (3 - 2 * fx);
    const sz = fz * fz * (3 - 2 * fz);
    const a = this.hash(ix, iz);
    const b = this.hash(ix + 1, iz);
    const c = this.hash(ix, iz + 1);
    const d = this.hash(ix + 1, iz + 1);
    const ab = a + (b - a) * sx;
    const cd = c + (d - c) * sx;
    return ab + (cd - ab) * sz;
  }

  /** Fractal Brownian motion, roughly in [0, 1). */
  fbm(x, z, octaves) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.noise(x * freq, z * freq);
      norm += amp;
      amp *= 0.5;
      freq *= 2.03;
    }
    return sum / norm;
  }
}

/** Pick a value in [min, max) from a rng function. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** Clamp a number into [min, max]. */
export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/** Linear interpolation. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Wrap an angle in degrees into [-180, 180). */
export function wrapAngle(a) {
  let v = ((a + 180) % 360 + 360) % 360 - 180;
  return v === -180 ? 180 : v;
}
