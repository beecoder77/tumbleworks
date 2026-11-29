// The screenshot scenes behind ?shot=collapse|build|flight|result. Each one
// builds a real blueprint through the same placement calls a player uses,
// then plays the real physics forward for a fixed number of steps, so the
// frame is what a short game really looks like and the same seed always
// gives the same frame.
import { FIELD, STEP } from './config.js';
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
    world.setMission(1);
    sturdyBridge(world);
    world.placePoint('pod', 200, 620);
    world.startTest();
    // 1.5 s puts the pod mid-bridge, gliding over the held span.
    runTest(world, particles, random, 1.5, Matter);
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

  // Default: collapse — a weak plank bridge under a driving pod. 1.3 s
  // catches it just after the middle joint snaps: the span sagging into
  // a V, the pod tilted on the left plank, debris in the air — before
  // the pieces drop into the dark pit and vanish.
  world.setMission(1);
  weakBridge(world);
  world.placePoint('pod', 200, 620);
  world.startTest();
  runTest(world, particles, random, 1.3, Matter);
  return { screen: SCREEN_TEST, mouse: null };
}

export { FIELD };
