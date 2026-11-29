// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, build, test, done and failed.
//
// ?seed=N fixes the dust and debris. ?shot=collapse|build|flight|result
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MISSION, ACTION_REBUILD, ACTION_TEST, createInput } from './input.js';
import { createRenderer, SCREEN_BUILD, SCREEN_DONE, SCREEN_FAILED, SCREEN_TEST, SCREEN_TITLE } from './render.js';
import { createToolbar } from './toolbar.js';
import { breakJoints, spawnDebris, spawnDust, stepParticles } from './collapse.js';
import { checkGoal, scoreWin } from './goals.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const Matter = window.Matter;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(Matter, 1);
const toolbar = createToolbar();
const renderer = createRenderer(canvas);
const particles = [];

// Debug handle for the play-test harness: the world and the current screen.
window.__tumbleworks = { world, get screen() { return screen; } };
let screen = SCREEN_TITLE;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, toolbar, particles, random, Matter);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, particles, toolbar, scene.mouse);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, world, toolbar, () => screen);
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let paused = false;

  function announce(message) {
    status.textContent = message;
  }

  function startBuild() {
    screen = SCREEN_BUILD;
    announce(`${world.mission.name}. Build, then press Space to test.`);
  }

  function startTest() {
    if (world.startTest()) {
      screen = SCREEN_TEST;
      announce('Testing. Watch it hold — or break.');
    }
  }

  function endTest(result) {
    if (result === 'win') {
      world.state.score = scoreWin(world);
      if (world.state.score > best) {
        best = world.state.score;
        saveBest(best);
      }
      world.state.banner = 'BRIDGE HELD';
      screen = SCREEN_DONE;
      announce(`Mission complete. Score ${world.state.score}.`);
    } else {
      screen = SCREEN_FAILED;
      announce('It broke. Press B to rebuild.');
    }
  }

  function rebuild() {
    world.stopTest();
    screen = SCREEN_BUILD;
    announce('Rebuild it stronger.');
  }

  function cycleMission() {
    const next = (world.state.missionId + 1) % 4;
    world.setMission(next);
    announce(`${world.mission.name}. ${world.mission.blurb}`);
  }

  // On the title screen, keys 0-3 pick a mission before play starts.
  window.addEventListener('keydown', (event) => {
    if (screen !== SCREEN_TITLE || event.repeat) return;
    const n = Number.parseInt(event.key, 10);
    if (Number.isInteger(n) && n >= 0 && n <= 3) {
      world.setMission(n);
      announce(`${world.mission.name}. ${world.mission.blurb}`);
    }
  });

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MISSION) {
      if (screen === SCREEN_BUILD || screen === SCREEN_TITLE) cycleMission();
      return;
    }
    if (actions & ACTION_REBUILD) {
      if (screen === SCREEN_TEST || screen === SCREEN_DONE || screen === SCREEN_FAILED) rebuild();
      return;
    }
    if (actions & (ACTION_CONFIRM | ACTION_TEST)) {
      if (screen === SCREEN_TITLE) startBuild();
      else if (screen === SCREEN_BUILD) startTest();
      else if (screen === SCREEN_DONE || screen === SCREEN_FAILED) rebuild();
    }
  }

  function stepTest() {
    world.step(STEP);
    breakJoints(world, Matter, (joint) => spawnDebris(particles, joint, random));
    stepParticles(particles, STEP);
    // Dust where the pod's wheels meet the ground.
    if (world.pod && world.state.testTime > 0.2 && Math.random() < 0.25) {
      const wheel = world.pod.wheels[0];
      spawnDust(particles, wheel.position.x, wheel.position.y + 14, random);
    }
    const result = checkGoal(world, STEP);
    if (result) endTest(result);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (paused) {
      accumulator = 0;
    } else if (screen === SCREEN_TEST) {
      while (accumulator >= STEP && screen === SCREEN_TEST) {
        stepTest();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, particles, toolbar, input.mouse);
  }

  // Leaving the tab pauses a running test rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
  });

  announce('Tumbleworks. Press Space or click to build.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
