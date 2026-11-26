// Canyon Run — tuning, palette and mission text in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it
// to the window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** Simulation fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Golden-hour canyon palette: warm sand, rust rock, teal river, amber sky. */
export const PALETTE = {
  skyTop: '#2e4a7a',
  skyMid: '#e8905a',
  skyLow: '#f7c489',
  sun: '#ffd9a0',
  sunCore: '#fff3d6',
  haze: '#e8a06a',
  sand: '#c98f4e',
  sandLight: '#e0aa6b',
  rock: '#8a5a3b',
  rockDark: '#5f3d29',
  scrub: '#7d8a4a',
  scrubDark: '#5c6b35',
  river: '#3f8ea6',
  riverDeep: '#2a6b80',
  mesaTop: '#b97a4e',
  runway: '#3c3f46',
  runwayLine: '#f2e9d8',
  ring: '#ff9d2e',
  ringGlow: '#ffd27a',
  panel: '#171a20',
  panelEdge: '#2c313c',
  gaugeFace: '#101318',
  gaugeLit: '#ffd27a',
  gaugeGreen: '#7ddc8a',
  gaugeRed: '#ff6b5e',
  hud: '#ffe9c4',
  hudDim: '#c9a882',
  text: '#f4ead8',
  muted: '#b9a586',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Flight model numbers: a bush plane that feels heavy but honest. */
export const PLANE = {
  /** Knots. */
  minSpeed: 0,
  cruiseSpeed: 110,
  maxSpeed: 185,
  stallSpeed: 52,
  takeoffSpeed: 68,
  /** Knots per second of throttle authority. */
  accel: 26,
  drag: 0.055,
  /** Turn rate per degree of bank, degrees per second. */
  turnPerBank: 0.22,
  /** Fuel in seconds of full-throttle flight. */
  fuelSeconds: 420,
  /** Feet. */
  gearHeight: 2.2,
};

export const WORLD = {
  /** World seed: the same seed always builds the same canyon. */
  seed: 20261126,
  /** Takeoff strip at the head of the canyon; landing strip at the far end. */
  takeoffZ: 2450,
  landingZ: 120,
  stripLength: 280,
  stripWidth: 26,
  stripElevation: 6,
  /** Rings: 8 gates down the canyon, in the order the pilot meets them. */
  ringCount: 8,
  ringSpacing: 230,
  ringFirstZ: 2030,
  ringRadius: 20,
  /** How far the eye can see, in metres. */
  viewDistance: 620,
};

export const MISSION = {
  title: 'CANYON RUN',
  subtitle: 'Golden Hour — Red Rock Canyon',
  brief:
    'Take off from Strip 36 at the head of the canyon, thread all 8 gates ' +
    'down the river at golden hour, and put her down on Strip 18 at the far ' +
    'end before the fuel gauge hits empty. Mind the walls — the canyon ' +
    'does not forgive a slow turn.',
  planeName: 'Kestrel STOL',
  callsign: 'KESTREL 7',
};

export const SCORING = {
  ring: 100,
  ringPerfect: 50,
  landing: 500,
  landingSmooth: 250,
  timeBonusPerSecond: 2,
};

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'canyon-run.best';
