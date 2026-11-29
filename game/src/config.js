// Tumbleworks — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Collision categories: bars never collide with each other (their ends
 *  overlap at joints by design), but everything collides with the ground
 *  and the pod; the pod's own parts never collide with each other. */
export const COLLISION = { BAR: 0x0002, GROUND: 0x0004, POD: 0x0008 };

/** Toolbar strip at the top of the canvas. */
export const TOOLBAR = { height: 72, button: 56, gap: 8, x0: 12 };

/** Snap grid spacing for beam endpoints, in pixels. */
export const GRID = 20;

/** Radius within which a beam endpoint joints to a nearby part or anchor. */
export const JOINT_RADIUS = 44;

/** Starting material budget per mission (credits). */
export const START_BUDGET = 120;

/** Part catalogue: cost is per piece (beams/planks also pay per 40 px of length).
 *  jointStiffness is how rigid the joint is (1 = perfectly rigid): softer
 *  joints sag visibly under the pod, so strain reads the load and weak
 *  joints snap; a perfectly rigid joint never stretches, so a weak bridge
 *  would read as unbreakable. jointDamping settles the sag without bounce. */
export const PARTS = {
  beam:   { name: 'Beam',   cost: 3, perLength: 2, maxLen: 320, minLen: 30, thick: 12, breakStrain: 0.45, breakAngle: 0.20, jointStiffness: 0.9,  jointDamping: 0.1, color: '#b07a3e' },
  plank:  { name: 'Plank',  cost: 2, perLength: 1, maxLen: 240, minLen: 30, thick: 8,  breakStrain: 0.32, breakAngle: 0.25, jointStiffness: 0.8,  jointDamping: 0.1, color: '#c9a15e' },
  steel:  { name: 'Steel',  cost: 6, perLength: 3, maxLen: 320, minLen: 30, thick: 10, breakStrain: 0.62, breakAngle: 0.30, jointStiffness: 0.95, jointDamping: 0.1, color: '#7d8aa0' },
  wheel:  { name: 'Wheel',  cost: 5, perLength: 0, maxLen: 0,   minLen: 0,  thick: 0,  breakStrain: 0,    jointStiffness: 1,    jointDamping: 0,   color: '#3a3f4a' },
  rope:   { name: 'Rope',   cost: 2, perLength: 1, maxLen: 420, minLen: 30, thick: 0,  breakStrain: 0.85, jointStiffness: 0.06, jointDamping: 0.1, color: '#d8c690' },
  ball:   { name: 'Ball',   cost: 4, perLength: 0, maxLen: 0,   minLen: 0,  thick: 0,  breakStrain: 0,    jointStiffness: 1,    jointDamping: 0,   color: '#5b6472' },
  pod:    { name: 'Pod',    cost: 0, perLength: 0, maxLen: 0,   minLen: 0,  thick: 0,  breakStrain: 0,    jointStiffness: 1,    jointDamping: 0,   color: '#f2c94c' },
  erase:  { name: 'Erase',  cost: 0, perLength: 0, maxLen: 0,   minLen: 0,  thick: 0,  breakStrain: 0,    jointStiffness: 1,    jointDamping: 0,   color: '#e5534b' },
};

/** Toolbar order (keys 1..8). */
export const TOOL_ORDER = ['beam', 'plank', 'steel', 'wheel', 'rope', 'ball', 'pod', 'erase'];

/** The three missions, plus the free yard (id 0). */
export const MISSIONS = [
  {
    id: 0, name: 'Free Yard', short: 'FREE',
    blurb: 'No goal. Build anything, break everything.',
    goal: null,
  },
  {
    id: 1, name: 'Gap Crossing', short: 'GAP',
    blurb: 'Bridge the gap and drive the cargo pod to the flag.',
    goal: { type: 'reach', x: 1010, y: 664 },
    gap: { x0: 420, x1: 740 },
    podStart: { x: 200, y: 620 },
  },
  {
    id: 2, name: 'Sky Tower', short: 'TOWER',
    blurb: 'Build a tower past the red line and keep it standing 5 s.',
    goal: { type: 'tower', lineY: 264, holdSeconds: 5 },
    podStart: null,
  },
  {
    id: 3, name: 'High Flyer', short: 'FLY',
    blurb: 'Launch the pod over the wall into the marked landing zone.',
    goal: { type: 'land', x0: 980, x1: 1180, y: 664 },
    wall: { x: 800, w: 26, h: 190 },
    podStart: { x: 150, y: 620 },
  },
];

/** Pod (cargo rover) tuning. Heavy on purpose: the pod is the load that
 *  tests a bridge — a weak span must sag and snap under it. */
export const POD = {
  width: 64, height: 26, wheelR: 14, wheelGap: 22,
  driveSpeed: 0.42, // wheel angular velocity while testing
  chassisDensity: 0.0024,
  wheelDensity: 0.004,
};

/** How long a joint must stay over its break strain before it snaps. */
export const BREAK_STEPS = 5;

/** No joint may snap during the first half-second of a test: the solver
 *  settles the freshly built structure, and that jolt is not a failure. */
/** No joint may snap during the first second of a test: the solver is
 *  still settling, and a weak span needs the pod on it before it is
 *  judged. */
export const BREAK_GRACE_SECONDS = 1.0;

export const PALETTE = {
  backdrop: '#141a26',
  skyTop: '#1d2739',
  skyBottom: '#2c3a52',
  ground: '#3a2f22',
  groundTop: '#57452e',
  grid: 'rgba(255,255,255,0.07)',
  panel: '#202839',
  panelEdge: '#39445c',
  text: '#eef1f5',
  muted: '#9aa5b8',
  accent: '#f2c94c',
  ok: '#58c98a',
  warn: '#f2c94c',
  bad: '#e5534b',
  wood: '#b07a3e',
  woodDark: '#7d5527',
  plank: '#c9a15e',
  steel: '#7d8aa0',
  steelDark: '#4d5a6e',
  rope: '#d8c690',
  joint: '#d7dee8',
  flag: '#58c98a',
  zone: 'rgba(88,201,138,0.18)',
  wall: '#6b5a8a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'tumbleworks.best';
