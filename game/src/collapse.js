// Collapse: joints that stay over their break strain snap, with a puff of
// debris; the module also owns the particle list the renderer draws.
import { BREAK_GRACE_SECONDS, BREAK_STEPS } from './config.js';

/** Snap every joint that has been over its break strain long enough. */
export function breakJoints(world, Matter, onBreak) {
  if (world.state.testTime < BREAK_GRACE_SECONDS) return [];
  const broken = [];
  for (const joint of world.joints) {
    if (joint.broken || joint.kind === 'axle') continue;
    if (joint.overSteps >= BREAK_STEPS) {
      joint.broken = true;
      Matter.Composite.remove(world.world, joint.constraint);
      world.state.brokenJoints += 1;
      broken.push(joint);
      if (onBreak) onBreak(joint);
    }
  }
  return broken;
}

/** A burst of debris at a snapped joint: wood chips, steel sparks, rope fibres. */
export function spawnDebris(particles, joint, random) {
  const a = joint.constraint.pointA;
  const bodyA = joint.constraint.bodyA;
  const x = bodyA ? bodyA.position.x + (a ? a.x : 0) : a.x;
  const y = bodyA ? bodyA.position.y + (a ? a.y : 0) : a.y;
  const colors = joint.kind === 'steel'
    ? ['#ffd76a', '#ffb347', '#c8d2e0']
    : joint.kind === 'rope'
      ? ['#d8c690', '#b8a86e']
      : ['#b07a3e', '#c9a15e', '#7d5527'];
  const count = 10 + Math.floor(random.next() * 8);
  for (let i = 0; i < count; i++) {
    particles.push({
      x, y,
      vx: random.range(-160, 160),
      vy: random.range(-220, -20),
      size: random.range(2, 6),
      color: random.pick(colors),
      life: random.range(0.5, 1.1),
      age: 0,
      gravity: 900,
    });
  }
}

/** Dust kicked up where the pod's wheels touch the ground. */
export function spawnDust(particles, x, y, random) {
  for (let i = 0; i < 3; i++) {
    particles.push({
      x: x + random.range(-8, 8), y,
      vx: random.range(-40, 40),
      vy: random.range(-70, -10),
      size: random.range(2, 5),
      color: '#8a7a5c',
      life: random.range(0.4, 0.8),
      age: 0,
      gravity: 120,
    });
  }
}

/** Advance all particles one step; dead ones are dropped. */
export function stepParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) {
      particles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}
