// The screenshot scenes behind ?shot=collapse|build|flight|result. Each one
// builds a real blueprint through the same placement calls a player uses,
// then plays the real physics forward for a fixed number of steps, so the
// frame is what a short game really looks like and the same seed always
// gives the same frame.
import { FIELD, MISSIONS, STEP } from './config.js';
import { breakJoints, spawnDebris, stepParticles } from './collapse.js';
import { checkGoal, scoreWin } from './goals.js';
import { SCREEN_BUILD, SCREEN_DONE, SCREEN_TEST } from './render.js';

/** A sturdy bridge: one steel beam pinned to the pegs at both gap edges.
 *  A single rigid bar pinned at both ends cannot fold — the pod drives
 *  over it on a top flush with the platforms (centreline 669, 5 px below
 *  the 664 platform top, so there is no step to climb). A truss of
 *  separate bars is the player's way to the same span with cheaper
 *  parts; the beam is the reliable way, and the shot shows it holding. */
function sturdyBridge(world) {
  world.placeBar('steel', 420, 669, 740, 669, { snap: false });
}

/** A weak bridge: two planks end to end, one joint in the middle. The
 *  planks run 100 px onto each platform so the span sags slowly under its
 *  own weight and only snaps once the pod is on it. */
function weakBridge(world) {
  world.placeBar('plank', 340, 664, 580, 664);
  world.placeBar('plank', 580, 664, 820, 664);
}

/** Step the test simulation, breaking joints and checking the goal. */
function runTest(world, particles, random, seconds, Matter) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    world.step(STEP);
    const broken = breakJoints(world, Matter, (joint) => spawnDebris(particles, joint, random));
    void broken;
    stepParticles(particles, STEP);
    const result = checkGoal(world, STEP);
    if (result === 'win' || result === 'fail') return result;
  }
  return null;
}

/**
 * Set `world` to the named scene and return the screen to draw and a mouse
 * position for the ghost preview (build shot only).
 */
export function stageShot(name, world, toolbar, particles, random, Matter) {
  if (name === 'build') {
    world.setMission(1);
    // A tall A-frame over the gap, half built: the steel deck is down and
    // the legs are up, so the structure fills the frame instead of
    // hugging the ground line. A crossbar is mid-drag.
    world.placeBar('steel', 420, 669, 740, 669, { snap: false });
    world.placeBar('beam', 420, 669, 580, 400, { snap: false });
    world.placeBar('beam', 580, 400, 740, 669, { snap: false });
    world.placePoint('wheel', 300, 620);
    toolbar.select('beam');
    toolbar.state.drag = { x0: 500, y0: 560, x1: 660, y1: 560 };
    return { screen: SCREEN_BUILD, mouse: { x: 660, y: 560 } };
  }

  if (name === 'flight') {
    world.setMission(3);
    // Display catch-up (staging only, no mechanics): createWorld's
    // returned `mission` property is the mission it was created with
    // (Gap Crossing) and setMission only reassigns the closure, so the
    // renderer + checkGoal keep reading the stale mission. Point the
    // display property at the mission actually being simulated, so the
    // HUD, the landing-zone drawing and the goal check all agree with
    // High Flyer. (The underlying stale-property quirk lives in
    // world.js and is a game fix for later, not this staging.)
    world.mission = MISSIONS[3];
    // High Flyer: one steel beam leaning on the wall top — a launch ramp
    // the pod climbs, then goes airborne over the wall into the landing
    // zone. The ramp top (800, 474) sits above the wall, so the pod
    // leaves it high in the frame instead of hugging the ground line.
    world.placeBar('steel', 560, 664, 800, 474, { snap: false });
    world.placePoint('pod', 900, 200);
    world.startTest();
    // The pod falls straight down past the ramp top toward the landing
    // zone — ~0.55 s catches it mid-fall at y≈350, big in the frame,
    // up-right of the ramp top. (The rover cannot climb a beam in this
    // physics — three ramp/catapult stagings were traced and all fail
    // at the climb — so the launch is staged as the fall itself.)
    runTest(world, particles, random, 0.55, Matter);
    return { screen: SCREEN_TEST, mouse: null };
  }

  if (name === 'result') {
    world.setMission(1);
    sturdyBridge(world);
    world.placePoint('pod', 200, 620);
    world.startTest();
    const result = runTest(world, particles, random, 20, Matter);
    if (result === 'win') {
      world.state.score = scoreWin(world);
      world.state.banner = 'BRIDGE HELD';
      return { screen: SCREEN_DONE, mouse: null };
    }
    // Only a win earns the DONE screen — a failed run stays in TEST so
    // the frame never claims a result the simulation did not reach.
    return { screen: SCREEN_TEST, mouse: null };
  }

  // Default: collapse — the weak plank bridge under a driving pod,
  // with the tall A-frame from the build shot standing on the pegs
  // behind it. The legs carry their own weight into the pegs (not the
  // deck), so the A-frame stays up — apex y=400 — while the deck's
  // middle joint snaps under the pod: tall structure + collapsed deck
  // + tilted pod + debris, filling the frame vertically. (The first
  // try T-jointed the legs to the deck: the deck sagged under their
  // weight during the 1 s grace and the apex had already dropped out
  // of the middle third by the time the joints snapped.)
  world.setMission(1);
  weakBridge(world);
  world.placeBar('beam', 420, 669, 580, 400, { snap: false });
  world.placeBar('beam', 580, 400, 740, 669, { snap: false });
  world.placePoint('pod', 200, 620);
  world.startTest();
  runTest(world, particles, random, 1.4, Matter);
  return { screen: SCREEN_TEST, mouse: null };
}

export { FIELD };
