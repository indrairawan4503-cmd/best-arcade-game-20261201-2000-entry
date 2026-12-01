// EMBER RUN — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size. The spark races left-to-right through a neon conduit with three
// lanes; gates and wall teeth scroll in from the right.

export const FIELD = { width: 1280, height: 720 };

/** The conduit the spark runs through: walls top and bottom, three lanes between them. */
export const CONDUIT = { top: 112, bottom: 648, lanes: 3 };
export const LANE_HEIGHT = (CONDUIT.bottom - CONDUIT.top) / CONDUIT.lanes;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The spark sits at a fixed x; the world scrolls past it. */
export const SPARK = {
  x: 250,
  radius: 16,
  /** How fast the spark slides between lanes (px/s): a switch lands in ~0.08 s. */
  laneSpeed: 2600,
  invulnerable: 2,
};

export const LIVES = 3;

/** Scroll speed of the conduit, in px/s, rising one step per wave. */
export const SPEED = { base: 330, perWave: 26, max: 620 };

/** A gate is a wall across the conduit with one open lane; a tooth is a spike rack in one lane. */
export const GATE = { width: 26, passPoints: 50 };
export const TEETH = { width: 74, grazePoints: 25 };

/** Ember pickups: chains of glowing orbs, worth more hugging the walls (edge lanes).
 * The risk economy, in one place: an edge-lane ember pays double, a chained ember pays
 * its chain position (up to x5), a gate cleared pays 50, a graze pays 25 — so the
 * richest line is always the most dangerous one. */
export const EMBER = {
  radius: 11,
  points: 10,
  edgeMultiplier: 2,
  /** Chain multiplier caps at this many chained embers. */
  chainCap: 5,
  /** An ember that scrolls past uncollected breaks the chain. */
  chainBreak: true,
};

/** How often the spawner deals a new pattern, in seconds, shrinking per wave. */
export const SPAWN = { interval: 0.95, intervalScale: 0.94, minInterval: 0.5 };

/** Seconds of play per wave; wave 2 adds double teeth, wave 3 adds twin gates. */
export const WAVE = { seconds: 15, max: 12, doubleTeethFrom: 2, twinGateFrom: 3 };

/** Distance trickle: points per pixel scrolled, so faster waves score faster. */
export const DISTANCE_POINTS_PER_PX = 0.02;

/** How many obstacles and embers can exist at once; the pools are allocated once, at boot. */
export const POOL_SIZE = 96;

export const PALETTE = {
  backdrop: '#0a0614',
  conduit: '#150a26',
  wall: '#2b1150',
  wallGlow: '#7b2ff7',
  laneLine: '#3d1a6e',
  spark: '#ffb020',
  sparkCore: '#fff3c4',
  ember: '#ff5e3a',
  emberEdge: '#ff2e88',
  gate: '#e83e8c',
  teeth: '#ff3b30',
  text: '#f5f0ff',
  muted: '#a78bfa',
  danger: '#ff3b30',
  good: '#37e08b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'ember-run.best';
