// The world: the matter.js engine, the static yard (ground, platforms, wall,
// anchor pegs), the player's blueprint (what was built), and the live bodies
// and joints built from it. Build mode edits the blueprint; test mode runs
// the physics on bodies built from it; rebuild restores the blueprint.
import { COLLISION, FIELD, GRID, JOINT_RADIUS, MISSIONS, PARTS, POD, START_BUDGET } from './config.js';
import { spawnBeam, spawnWheel, spawnBall, spawnPod, spawnRope, partCost } from './parts.js';

function snap(v) {
  return Math.round(v / GRID) * GRID;
}

function rotate(point, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: point.x * c - point.y * s, y: point.x * s + point.y * c };
}

/** World-space position of a constraint anchor on a body. matter.js keeps
 *  constraint.pointA/pointB as world-oriented offsets (it rotates them
 *  itself as the body turns), so the anchor is just position + point —
 *  rotating again here would double-count and read the wrong point. */
function anchorWorld(constraint, side, Matter) {
  const body = side === 'A' ? constraint.bodyA : constraint.bodyB;
  const point = side === 'A' ? constraint.pointA : constraint.pointB;
  if (!body) return { x: point.x, y: point.y };
  return { x: body.position.x + point.x, y: body.position.y + point.y };
}

export function createWorld(Matter, missionId) {
  const engine = Matter.Engine.create({ enableSleeping: false });
  // The constraint solver is what holds a jointed truss together: its
  // iteration count defaults to 2, and a chain of 11 joints sags 10+ px
  // under its own weight at that count, which then reads as joint strain
  // and snaps the bridge at spawn. Crank it up; the body count is small.
  engine.positionIterations = 12;
  engine.velocityIterations = 8;
  engine.constraintIterations = 12;
  const world = engine.world;

  const state = {
    missionId,
    mode: 'build', // build | test | done | failed
    budget: START_BUDGET,
    spent: 0,
    score: 0,
    integrity: 100,
    brokenJoints: 0,
    testTime: 0,
    holdTime: 0,
    message: '',
    banner: '',
    podGone: false,
  };

  let blueprint = []; // placements: { kind, x0, y0, x1, y1 } | { kind:'pod', x, y }
  let bodies = []; // live matter bodies from the blueprint
  let joints = []; // { constraint, kind, breakStrain, strain, overSteps, broken }
  let statics = []; // ground / platforms / wall / pegs
  let pod = null; // { chassis, wheels, axles, bodies }
  let mission = MISSIONS[missionId] || MISSIONS[0];

  function addStatic(x, y, w, h, label) {
    const body = Matter.Bodies.rectangle(x, y, w, h, {
      isStatic: true, friction: 0.9, restitution: 0.05,
      collisionFilter: { category: COLLISION.GROUND, mask: COLLISION.BAR | COLLISION.POD },
    });
    body.label = label;
    Matter.Composite.add(world, body);
    statics.push(body);
    return body;
  }

  function buildStatics() {
    statics = [];
    if (mission.id === 1) {
      addStatic(210, FIELD.groundY + 28, 420, 56, 'ground-left');
      addStatic(1010, FIELD.groundY + 28, 540, 56, 'ground-right');
      // Anchor pegs at the gap edges, for the first beams to joint to.
      for (const x of [420, 740]) {
        // Pegs are anchor points only, not obstacles: they must not collide
        // with the bars whose ends overlap them, or the solver explodes.
        const peg = Matter.Bodies.circle(x, FIELD.groundY, 7, {
          isStatic: true,
          collisionFilter: { category: COLLISION.GROUND, mask: 0 },
        });
        peg.label = 'peg';
        Matter.Composite.add(world, peg);
        statics.push(peg);
      }
    } else {
      addStatic(FIELD.width / 2, FIELD.groundY + 28, FIELD.width, 56, 'ground');
    }
    if (mission.id === 3 && mission.wall) {
      addStatic(
        mission.wall.x, FIELD.groundY - mission.wall.h / 2,
        mission.wall.w, mission.wall.h, 'wall',
      );
    }
  }

  /** All points a new endpoint can joint to, nearest first, one per body.
   *  A bar end joints to the closest point on another bar's centreline —
   *  an end (the usual case) or a T-joint in the middle of a bar, so a
   *  diagonal can brace a deck at an inboard point instead of only at
   *  its ends. A node where three bars meet needs all three pairs
   *  jointed, or one bar hangs off a single pin and the truss folds. */
  function findAnchors(x, y, excludeBody) {
    const candidates = [];
    for (const body of bodies) {
      if (body === excludeBody) continue;
      const part = body.plugin && body.plugin.part;
      if (!part || part.kind === 'podwheel') continue;
      // Bars: closest point on the bar's centreline segment.
      if (part.kind === 'beam' || part.kind === 'plank' || part.kind === 'steel') {
        const half = part.len / 2;
        const dir = { x: Math.cos(body.angle), y: Math.sin(body.angle) };
        // Project the query onto the centreline, clamped to the segment.
        let s = (x - body.position.x) * dir.x + (y - body.position.y) * dir.y;
        s = Math.max(-half, Math.min(half, s));
        const px = body.position.x + dir.x * s;
        const py = body.position.y + dir.y * s;
        const d = Math.hypot(px - x, py - y);
        if (d < JOINT_RADIUS) candidates.push({ d, body, point: { x: px, y: py } });
      } else {
        const d = Math.hypot(body.position.x - x, body.position.y - y);
        if (d < JOINT_RADIUS) candidates.push({ d, body, point: { x: body.position.x, y: body.position.y } });
      }
    }
    // Anchor pegs at the gap edges pin a bar end to the ground — a single
    // bar pinned at both ends is rigid and holds, which is how a steel
    // beam spans the gap. A two-bar span still folds at its middle pin
    // under the pod (the bars rotate around the pegs), so a weak bridge
    // still breaks; only a single rigid bar is saved by the pins.
    for (const body of statics) {
      if (body.label !== 'peg') continue;
      const d = Math.hypot(body.position.x - x, body.position.y - y);
      if (d < JOINT_RADIUS) candidates.push({ d, body, point: { x: body.position.x, y: body.position.y } });
    }
    candidates.sort((a, b) => a.d - b.d);
    const seen = new Set();
    return candidates.filter((c) => {
      if (seen.has(c.body)) return false;
      seen.add(c.body);
      return true;
    });
  }

  /** Offset of a world point from a body, as matter.js wants it: the raw
   *  world offset, NOT rotated into the body's local frame — the solver
   *  rotates pointA/pointB itself as the body turns (see Constraint.solve),
   *  so a pre-rotated offset makes the anchor orbit the wrong point and
   *  the joint tears the structure apart on the first step. */
  function toLocal(body, worldPoint) {
    if (!body) return { x: worldPoint.x, y: worldPoint.y };
    return { x: worldPoint.x - body.position.x, y: worldPoint.y - body.position.y };
  }

  function addJoint(anchorA, anchorB, kind, breakStrain, stiffness, length, damping) {
    const constraint = Matter.Constraint.create({
      bodyA: anchorA.body || undefined,
      pointA: anchorA.body ? toLocal(anchorA.body, anchorA.point) : anchorA.point,
      bodyB: anchorB.body || undefined,
      pointB: anchorB.body ? toLocal(anchorB.body, anchorB.point) : anchorB.point,
      stiffness: stiffness ?? 1,
      damping: damping ?? 0,
      length: length ?? 0,
    });
    Matter.Composite.add(world, constraint);
    // Angle breaking: a bar-to-bar joint also fails when the two bars bend
    // away from the angle they were jointed at (a span sagging into a V).
    // Stored as the angle difference at creation; the step loop compares.
    const bodyA = anchorA.body || null;
    const bodyB = anchorB.body || null;
    const joint = {
      constraint, kind, breakStrain,
      restLength: length ?? 0, strain: 0, overSteps: 0, broken: false,
      restAngleDiff: bodyA && bodyB ? bodyB.angle - bodyA.angle : 0,
      breakAngle: (PARTS[kind] && PARTS[kind].breakAngle) || 0,
      angleChange: 0,
    };
    joints.push(joint);
    return joint;
  }

  /** Joint one bar end to the nearest anchor near it. Bar joints use the
   *  part's own stiffness/damping so the bridge sags under load instead
   *  of reading as perfectly rigid. One joint per end: jointing to every
   *  nearby body at once over-constrains the node with soft springs and
   *  the frame sags under its own weight. */
  function jointEnd(x, y, barBody, kind, breakStrain) {
    const anchors = findAnchors(x, y, barBody);
    if (anchors.length === 0) return null;
    const anchor = anchors[0];
    const barPoint = { x, y };
    const def = PARTS[kind] || {};
    return addJoint(
      { body: barBody, point: barPoint }, anchor, kind, breakStrain,
      def.jointStiffness ?? 1, 0, def.jointDamping ?? 0,
    );
  }

  /** Lift a body that spawns buried deep in the ground (a wheel/ball placed
   *  on the ground line sits a full radius deep) so it rests on top instead.
   *  Bars are deliberately NOT lifted: their centreline sits on the ground
   *  line, so the deck's top is only 5 px above the ground and the pod can
   *  roll onto it — lifting a deck beam makes a 10 px wall the pod cannot
   *  climb. A few px of bar burial settles gently. */
  function liftClearOfGround(body) {
    const lowest = body.bounds.max.y;
    if (lowest - FIELD.groundY > 10) {
      Matter.Body.setPosition(body, {
        x: body.position.x,
        y: body.position.y - (lowest - FIELD.groundY),
      });
    }
  }

  function placeBodiesFromBlueprint() {
    bodies = [];
    joints = [];
    pod = null;
    for (const place of blueprint) {
      if (place.kind === 'pod') {
        pod = spawnPod(place.x, place.y, Matter);
        for (const b of pod.bodies) liftClearOfGround(b);
        Matter.Composite.add(world, pod.bodies);
        for (const axle of pod.axles) {
          Matter.Composite.add(world, axle);
          joints.push({ constraint: axle, kind: 'axle', breakStrain: 0, strain: 0, overSteps: 0, broken: false });
        }
        bodies.push(...pod.bodies);
        continue;
      }
      if (place.kind === 'wheel') {
        const body = spawnWheel(place.x, place.y, Matter);
        liftClearOfGround(body);
        Matter.Composite.add(world, body);
        bodies.push(body);
        continue;
      }
      if (place.kind === 'ball') {
        const body = spawnBall(place.x, place.y, Matter);
        liftClearOfGround(body);
        Matter.Composite.add(world, body);
        bodies.push(body);
        continue;
      }
      if (place.kind === 'rope') {
        const rope = spawnRope(place.x0, place.y0, place.x1, place.y1, Matter);
        const a = findAnchors(place.x0, place.y0)[0] || null;
        const b = findAnchors(place.x1, place.y1)[0] || null;
        if (a && b) {
          const len = Math.hypot(a.point.x - b.point.x, a.point.y - b.point.y);
          addJoint(a, b, 'rope', PARTS.rope.breakStrain, 0.06, len);
        }
        continue;
      }
      // Bars: beam / plank / steel.
      const body = spawnBeam(place.kind, place.x0, place.y0, place.x1, place.y1, Matter);
      liftClearOfGround(body);
      Matter.Composite.add(world, body);
      bodies.push(body);
      const half = body.plugin.part.len / 2;
      for (const s of [-1, 1]) {
        const local = rotate({ x: s * half, y: 0 }, body.angle);
        jointEnd(
          body.position.x + local.x, body.position.y + local.y,
          body, place.kind, PARTS[place.kind].breakStrain,
        );
      }
    }
  }

  function rebuild() {
    Matter.Composite.clear(world, false, true);
    state.podGone = false;
    buildStatics();
    placeBodiesFromBlueprint();
  }

  function spent() {
    let total = 0;
    for (const place of blueprint) {
      if (place.kind === 'pod') continue;
      if (place.kind === 'wheel' || place.kind === 'ball') total += PARTS[place.kind].cost;
      else if (place.kind === 'rope') total += PARTS.rope.cost + PARTS.rope.perLength * Math.ceil(Math.hypot(place.x1 - place.x0, place.y1 - place.y0) / 40);
      else total += partCost(place.kind, Math.hypot(place.x1 - place.x0, place.y1 - place.y0));
    }
    return total;
  }

  function refreshBudget() {
    state.spent = spent();
    state.budget = Math.max(0, START_BUDGET - state.spent);
  }

  /** Place a bar. Returns { ok, cost } or { ok:false, reason }.
   *  opts.snap === false skips the grid snap (staged shots place a beam
   *  flush with the platform top, which is not on the grid). */
  function placeBar(kind, x0, y0, x1, y1, opts) {
    const def = PARTS[kind];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < def.minLen) return { ok: false, reason: 'Too short — drag further.' };
    if (len > def.maxLen) return { ok: false, reason: `Too long — ${def.name} max ${def.maxLen}px.` };
    const cost = partCost(kind, len);
    if (cost > state.budget) return { ok: false, reason: 'Not enough budget.' };
    const s = opts && opts.snap === false ? (v) => v : snap;
    blueprint.push({ kind, x0: s(x0), y0: s(y0), x1: s(x1), y1: s(y1) });
    rebuild();
    refreshBudget();
    return { ok: true, cost };
  }

  function placePoint(kind, x, y) {
    if (kind === 'pod') {
      if (blueprint.some((p) => p.kind === 'pod')) return { ok: false, reason: 'One pod only — erase it first.' };
      blueprint.push({ kind: 'pod', x: snap(x), y: snap(y) });
      rebuild();
      return { ok: true, cost: 0 };
    }
    const def = PARTS[kind];
    if (def.cost > state.budget) return { ok: false, reason: 'Not enough budget.' };
    blueprint.push({ kind, x: snap(x), y: snap(y) });
    rebuild();
    refreshBudget();
    return { ok: true, cost: def.cost };
  }

  function placeRope(x0, y0, x1, y1) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < PARTS.rope.minLen) return { ok: false, reason: 'Too short — drag further.' };
    if (len > PARTS.rope.maxLen) return { ok: false, reason: 'Too long — rope max 420px.' };
    const cost = PARTS.rope.cost + PARTS.rope.perLength * Math.ceil(len / 40);
    if (cost > state.budget) return { ok: false, reason: 'Not enough budget.' };
    blueprint.push({ kind: 'rope', x0: snap(x0), y0: snap(y0), x1: snap(x1), y1: snap(y1) });
    rebuild();
    refreshBudget();
    return { ok: true, cost };
  }

  /** Remove the topmost player part under (x, y); refunds half its cost. */
  function eraseAt(x, y) {
    let best = -1;
    let bestD = 30;
    for (let i = 0; i < blueprint.length; i++) {
      const p = blueprint[i];
      let d = Infinity;
      if (p.kind === 'pod' || p.kind === 'wheel' || p.kind === 'ball') d = Math.hypot(p.x - x, p.y - y);
      else d = distanceToSegment(x, y, p.x0, p.y0, p.x1, p.y1);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) return { ok: false };
    const removed = blueprint.splice(best, 1)[0];
    rebuild();
    refreshBudget();
    return { ok: true, removed };
  }

  function distanceToSegment(px, py, x0, y0, x1, y1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((px - x0) * dx + (py - y0) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
  }

  function startTest() {
    if (state.mode !== 'build') return false;
    state.mode = 'test';
    state.testTime = 0;
    state.holdTime = 0;
    state.brokenJoints = 0;
    state.message = 'TESTING — watch it hold… or break.';
    return true;
  }

  function stopTest() {
    state.mode = 'build';
    state.message = '';
    state.banner = '';
    rebuild();
  }

  function setMission(id) {
    mission = MISSIONS[id] || MISSIONS[0];
    state.missionId = mission.id;
    blueprint = [];
    state.score = 0;
    state.banner = '';
    state.message = mission.blurb;
    rebuild();
    refreshBudget();
  }

  /** One fixed step of test physics (build mode does not simulate). */
  function step(dt) {
    if (state.mode !== 'test') return;
    state.testTime += dt;
    // Drive the pod's wheels while testing.
    if (pod) {
      for (const wheel of pod.wheels) {
        Matter.Body.setAngularVelocity(wheel, POD.driveSpeed);
      }
    }
    Matter.Engine.update(engine, dt * 1000);
    // Clean up anything that fell out of the yard.
    for (const body of [...bodies]) {
      if (body.position.y > 900 || body.position.x < -200 || body.position.x > 1500) {
        Matter.Composite.remove(world, body);
        bodies.splice(bodies.indexOf(body), 1);
        if (pod && pod.bodies.includes(body)) state.podGone = true;
      }
    }
    // Joint strain, for the collapse module and the stress display.
    // A stiff matter.js constraint stretches a few pixels under its own
    // weight, so strain is anchor separation over 40 px: a joint only
    // reads as stressed when its anchors are pulled well apart.
    // Angle change is the second failure signal: a span sagging into a V
    // bends its middle joint, and the joint snaps past its break angle.
    for (const joint of joints) {
      if (joint.broken || joint.kind === 'axle') continue;
      const a = anchorWorld(joint.constraint, 'A', Matter);
      const b = anchorWorld(joint.constraint, 'B', Matter);
      const current = Math.hypot(b.x - a.x, b.y - a.y);
      const rest = joint.restLength || 0;
      joint.strain = rest > 1 ? Math.abs(current - rest) / rest : Math.abs(current - rest) / 40;
      joint.angleChange = 0;
      if (joint.breakAngle > 0 && joint.constraint.bodyA && joint.constraint.bodyB) {
        const diff = joint.constraint.bodyB.angle - joint.constraint.bodyA.angle;
        const change = Math.atan2(Math.sin(diff - joint.restAngleDiff), Math.cos(diff - joint.restAngleDiff));
        joint.angleChange = Math.abs(change);
      }
      if (joint.strain > joint.breakStrain || joint.angleChange > joint.breakAngle) joint.overSteps += 1;
      else joint.overSteps = 0;
    }
    // Integrity: share of joints still whole.
    const live = joints.filter((j) => j.kind !== 'axle');
    const whole = live.filter((j) => !j.broken).length;
    state.integrity = live.length === 0 ? 100 : Math.round((whole / live.length) * 100);
  }

  buildStatics();
  state.message = mission.blurb;

  return {
    engine, world, state, mission,
    get blueprint() { return blueprint; },
    get bodies() { return bodies; },
    get joints() { return joints; },
    get pod() { return pod; },
    get statics() { return statics; },
    placeBar, placePoint, placeRope, eraseAt,
    startTest, stopTest, setMission, step, rebuild, refreshBudget,
    anchorWorld: (c, s) => anchorWorld(c, s, Matter),
  };
}
