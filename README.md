# Tumbleworks — Best Physics Sandbox Game

A construction-yard physics sandbox. Build a bridge, a tower, or a catapult from beams, planks, steel, wheels, rope, and balls — then test it under gravity with a driving cargo pod. Joints break under excess stress, structures collapse physically, and the pod either reaches the flag or falls into the pit.

Built for the make.fun competition **best-physics-sandbox-game-20261129-0300** (matter.js 2D, canvas, no network, no sound).

![Collapse — a weak plank bridge snaps under the cargo pod](ss/1-collapse.jpg)

## How to play

- **Build** — drag with the mouse to place parts from the toolbar (keys 1–8: beam, plank, steel, wheel, rope, ball, pod, erase). Parts snap to a 20 px grid and joint automatically where their ends meet. Every part costs budget.
- **Test** — press **Space**. Gravity runs, the cargo pod drives, joints strain (and turn red) under load, and over-stressed joints snap. **B** rebuilds.
- **Missions** — press **M** to cycle: **1. Gap Crossing** (bridge the pit and drive the pod to the flag), **2. Sky Tower** (build to the marked height), **3. High Flyer** (launch the pod over the wall), **0. Free Yard** (no goal, just build).
- **Score** — 500 + 10 per budget credit left + 5 per integrity percent on a win.

![Build — a half-built A-frame, toolbar, grid, and drag ghost](ss/2-build.jpg)

## What the physics does

- **Pin joints with a break angle** — a span sags into a V under the pod and its middle joint snaps past its break angle; a single steel beam pinned to both pegs holds.
- **Stress** — joints colour by strain, so you see the weak point before it breaks.
- **Debris and dust** — a snapped joint throws splinters and dust.
- **The pod** — a driven chassis with two wheels; it climbs small steps, follows a bridge down when it collapses, and falls into the pit when the span gives way.

![Flight — the cargo pod gliding over a held steel beam](ss/3-flight.jpg)

## Missions

| # | Mission | Goal |
|---|---------|------|
| 1 | Gap Crossing | Bridge the 320 px pit and drive the pod to the flag |
| 2 | Sky Tower | Build a structure reaching the marked height |
| 3 | High Flyer | Launch the pod over the wall |
| 0 | Free Yard | No goal — build anything |

![Result — mission complete, the pod made it](ss/4-result.jpg)

## Play-test evidence

- **Steel beam, one drag** — a single steel beam dragged across the gap (pinned to both pegs) carries the pod to the flag: *Mission complete. Score 1900.* (verified by the headless play-test in `tools/shoot.mjs`).
- **Weak plank bridge** — two planks end to end snap at the middle joint once the pod is on them; the pod falls into the pit (*failed*).
- **Screenshots** — all four are real renders of the game's own simulation, staged deterministically with `?shot=<name>&seed=1` (`game/src/shots.js`), 1280×720 JPEG, each under 256 KiB.

## Structure

```
game/
  index.html            — canvas + module entry
  vendor/matter.min.js  — matter.js 0.20.0 (vendored)
  src/
    config.js           — field, parts, costs, missions, palette
    random.js           — seeded RNG (mulberry32)
    parts.js            — spawnBeam / spawnWheel / spawnBall / spawnPod / spawnRope
    world.js            — createWorld, placeBar, joints, stepping, budget
    collapse.js         — breakJoints, spawnDebris, dust particles
    goals.js            — checkGoal, scoreWin
    toolbar.js          — tool buttons, costs, drag ghost
    render.js           — backdrop, ground, pit, bars, joints, HUD, banners
    input.js            — mouse placement, keyboard shortcuts
    shots.js            — staged screenshot scenes (real simulation)
    main.js             — boot, fixed-step loop, ?shot= handling
```

## Run it

```sh
node serve.ts --port 8911   # serves game/ on localhost
# open http://localhost:8911/ — click to build, Space to test
```

Screenshots are regenerated with `node ../tools/shoot.mjs` (puppeteer + the repo's own Chromium; it also runs the play-test above).

## License

MIT — see [LICENSE](LICENSE). matter.js is MIT (liabru/matter-js).
