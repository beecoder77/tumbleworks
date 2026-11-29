// Missions and scoring: what counts as a win, and what it is worth.
// Each mission's goal is checked every test step; a win freezes the test
// with a banner and a score built from budget left and structure integrity.
import { FIELD, MISSIONS } from './config.js';

/** Score for a win: base + budget left + integrity bonus. */
export function scoreWin(world) {
  return 500 + world.state.budget * 10 + world.state.integrity * 5;
}

function podPosition(world) {
  const pod = world.pod;
  if (!pod) return null;
  return { x: pod.chassis.position.x, y: pod.chassis.position.y };
}

/**
 * Check the current mission's goal. Returns 'win' | 'fail' | null.
 * `world` is the createWorld object; `dt` is the fixed step.
 */
export function checkGoal(world, dt) {
  const mission = world.mission;
  const goal = mission.goal;
  if (!goal) return null;
  const state = world.state;

  if (goal.type === 'reach') {
    const pos = podPosition(world);
    if (!pos) return null;
    if (state.podGone || pos.y > FIELD.groundY + 120) return 'fail';
    if (pos.x >= goal.x && Math.abs(pos.y - FIELD.groundY) < 90) return 'win';
    return null;
  }

  if (goal.type === 'tower') {
    // Highest player part still standing, measured from the ground up.
    let top = FIELD.groundY;
    for (const body of world.bodies) {
      const part = body.plugin && body.plugin.part;
      if (!part || part.kind === 'pod' || part.kind === 'podwheel') continue;
      top = Math.min(top, body.bounds.min.y);
    }
    if (top <= goal.lineY) {
      state.holdTime += dt;
      if (state.holdTime >= goal.holdSeconds) return 'win';
    } else {
      state.holdTime = 0;
    }
    return null;
  }

  if (goal.type === 'land') {
    const pos = podPosition(world);
    if (!pos) return null;
    if (state.podGone) return 'fail';
    // Landed (slow, near the ground) inside the marked zone.
    const speed = Math.hypot(world.pod.chassis.velocity.x, world.pod.chassis.velocity.y);
    if (pos.x >= goal.x0 && pos.x <= goal.x1 && Math.abs(pos.y - FIELD.groundY) < 70 && speed < 3) {
      return 'win';
    }
    // Rolled past the zone, or fell in the pit before the wall.
    if (pos.x > goal.x1 + 60 || pos.y > FIELD.groundY + 120) return 'fail';
    return null;
  }

  return null;
}

/** Human-readable mission list for the HUD and the mission picker. */
export function missionList() {
  return MISSIONS.map((m) => ({ id: m.id, name: m.name, short: m.short, blurb: m.blurb }));
}
