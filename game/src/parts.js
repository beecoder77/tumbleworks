// Part factories: every thing the player can place, as matter.js bodies with
// the metadata the game needs (kind, material, cost, break strain). All bodies
// are created here, so world.js only ever asks for a part by kind.
import { COLLISION, PARTS, POD } from './config.js';

let nextId = 1;

/** A beam/plank/steel bar between two points, as a rotated rectangle. */
export function spawnBeam(kind, x0, y0, x1, y1, Matter) {
  const def = PARTS[kind];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const body = Matter.Bodies.rectangle(
    (x0 + x1) / 2, (y0 + y1) / 2, len, def.thick,
    {
      angle,
      density: kind === 'steel' ? 0.0022 : 0.0011,
      friction: 0.6,
      frictionStatic: 0.8,
      restitution: 0.05,
      chamfer: { radius: 2 },
      collisionFilter: { category: COLLISION.BAR, mask: COLLISION.GROUND | COLLISION.POD },
    },
  );
  body.plugin = body.plugin || {};
  body.plugin.part = {
    id: nextId++, kind, len, thick: def.thick,
    cost: def.cost + def.perLength * Math.ceil(len / 40),
    breakStrain: def.breakStrain, broken: false,
  };
  return body;
}

/** A wheel: a circle that rolls. */
export function spawnWheel(x, y, Matter) {
  const body = Matter.Bodies.circle(x, y, 22, {
    density: 0.0016, friction: 0.9, frictionStatic: 1.0, restitution: 0.2,
    collisionFilter: { category: COLLISION.BAR, mask: COLLISION.GROUND | COLLISION.POD },
  });
  body.plugin = body.plugin || {};
  body.plugin.part = {
    id: nextId++, kind: 'wheel', len: 44, thick: 0,
    cost: PARTS.wheel.cost, breakStrain: 0, broken: false,
  };
  return body;
}

/** A heavy ball: a counterweight for catapults, or a wrecking ball. */
export function spawnBall(x, y, Matter) {
  const body = Matter.Bodies.circle(x, y, 26, {
    density: 0.004, friction: 0.4, frictionStatic: 0.5, restitution: 0.25,
    collisionFilter: { category: COLLISION.BAR, mask: COLLISION.GROUND | COLLISION.POD },
  });
  body.plugin = body.plugin || {};
  body.plugin.part = {
    id: nextId++, kind: 'ball', len: 52, thick: 0,
    cost: PARTS.ball.cost, breakStrain: 0, broken: false,
  };
  return body;
}

/**
 * The cargo pod: a rover chassis with two driven wheels, joined by stiff
 * axles. Returns { chassis, wheels, bodies } — the wheels are what drive it.
 */
export function spawnPod(x, y, Matter) {
  const chassis = Matter.Bodies.rectangle(x, y, POD.width, POD.height, {
    density: POD.chassisDensity, friction: 0.4, frictionStatic: 0.6, restitution: 0.1,
    chamfer: { radius: 6 },
    collisionFilter: { category: COLLISION.POD, mask: COLLISION.BAR | COLLISION.GROUND },
  });
  chassis.plugin = chassis.plugin || {};
  chassis.plugin.part = {
    id: nextId++, kind: 'pod', len: POD.width, thick: POD.height,
    cost: 0, breakStrain: 0, broken: false,
  };
  const wheels = [];
  for (const side of [-1, 1]) {
    const wheel = Matter.Bodies.circle(
      x + side * POD.wheelGap, y + POD.height / 2 + POD.wheelR - 4, POD.wheelR,
      {
        density: POD.wheelDensity, friction: 1.0, frictionStatic: 1.0, restitution: 0.1,
        collisionFilter: { category: COLLISION.POD, mask: COLLISION.BAR | COLLISION.GROUND },
      },
    );
    wheel.plugin = wheel.plugin || {};
    wheel.plugin.part = {
      id: nextId++, kind: 'podwheel', len: POD.wheelR * 2, thick: 0,
      cost: 0, breakStrain: 0, broken: false,
    };
    wheels.push(wheel);
  }
  const axles = wheels.map((wheel) => Matter.Constraint.create({
    bodyA: chassis,
    pointA: { x: wheel.position.x - chassis.position.x, y: wheel.position.y - chassis.position.y },
    bodyB: wheel, pointB: { x: 0, y: 0 },
    stiffness: 1, length: 0,
  }));
  return { chassis, wheels, axles, bodies: [chassis, ...wheels] };
}

/** A rope: a soft constraint between two points, with no body of its own. */
export function spawnRope(x0, y0, x1, y1, Matter) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  return {
    constraint: Matter.Constraint.create({
      pointA: { x: x0, y: y0 },
      pointB: { x: x1, y: y1 },
      stiffness: 0.06, damping: 0.1, length: len,
    }),
    len,
    cost: PARTS.rope.cost + PARTS.rope.perLength * Math.ceil(len / 40),
  };
}

/** Cost of a bar of `kind` and length `len` (same rule as spawnBeam). */
export function partCost(kind, len) {
  const def = PARTS[kind];
  return def.cost + def.perLength * Math.ceil(len / 40);
}
