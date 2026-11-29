// The renderer: one canvas, everything drawn in code — yard backdrop,
// material textures, stress-coloured joints, particles, toolbar and HUD.
// No image assets: wood grain, steel rivets and rope are canvas paths.
import { FIELD, FONT, GRID, MISSIONS, PALETTE, PARTS, TOOLBAR, TOOL_ORDER } from './config.js';
import { buttonRect, toolCostLabel } from './toolbar.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_BUILD = 'build';
export const SCREEN_TEST = 'test';
export const SCREEN_DONE = 'done';
export const SCREEN_FAILED = 'failed';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function strainColor(strain, breakStrain) {
  const ratio = breakStrain > 0 ? strain / breakStrain : 0;
  if (ratio < 0.45) return '#58c98a';
  if (ratio < 0.8) return '#f2c94c';
  return '#e5534b';
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  function drawBackdrop() {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Distant skyline: low, muted buildings along the horizon, so the
    // yard reads as a place without the backdrop shouting over the game.
    ctx.fillStyle = 'rgba(24,32,54,0.45)';
    const skyline = [[0, 52], [90, 78], [210, 44], [300, 66], [420, 38], [520, 84], [640, 56], [760, 40], [860, 72], [980, 48], [1090, 64], [1200, 42]];
    for (const [x, h] of skyline) {
      ctx.fillRect(x, FIELD.groundY - h, 76, h);
    }
    // A few lit windows, sparse so they read as distance, not clutter.
    ctx.fillStyle = 'rgba(242,201,76,0.35)';
    for (const [x, y] of [[104, 600], [228, 596], [336, 606], [544, 592], [668, 604], [888, 598], [1010, 610], [1120, 602]]) {
      ctx.fillRect(x, y, 4, 6);
    }
    // Soft clouds, low alpha.
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (const [x, y, w] of [[180, 110, 150], [700, 80, 190], [1020, 150, 130]]) {
      ctx.beginPath();
      ctx.ellipse(x, y, w / 2, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sun / yard lamp glow.
    const glow = ctx.createRadialGradient(1120, 120, 10, 1120, 120, 180);
    glow.addColorStop(0, 'rgba(242,201,76,0.20)');
    glow.addColorStop(1, 'rgba(242,201,76,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(900, 0, 380, 320);
  }

  function drawGround(world) {
    // The pit: a dark chasm between the platforms, so the gap reads as a
    // drop, not as empty sky. Drawn first; the platforms and pegs sit on
    // top of it.
    if (world.mission && world.mission.gap) {
      const { x0, x1 } = world.mission.gap;
      const pit = ctx.createLinearGradient(0, FIELD.groundY, 0, FIELD.height);
      pit.addColorStop(0, '#0d1322');
      pit.addColorStop(1, '#04060c');
      ctx.fillStyle = pit;
      ctx.fillRect(x0, FIELD.groundY, x1 - x0, FIELD.height - FIELD.groundY);
      // Hazard chevrons along the pit's top edges.
      for (const edge of [x0, x1]) {
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#f2c94c' : '#1a1d24';
          ctx.fillRect(edge - 16 + i * 8, FIELD.groundY - 5, 8, 5);
        }
      }
    }
    for (const body of world.statics) {
      if (body.label === 'peg') {
        ctx.fillStyle = PALETTE.joint;
        ctx.beginPath();
        ctx.arc(body.position.x, body.position.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#39445c';
        ctx.beginPath();
        ctx.arc(body.position.x, body.position.y, 3, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      const w = body.bounds.max.x - body.bounds.min.x;
      const h = body.bounds.max.y - body.bounds.min.y;
      const x = body.bounds.min.x;
      const y = body.bounds.min.y;
      if (body.label === 'wall') {
        ctx.fillStyle = PALETTE.wall;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        for (let row = 0; row < h; row += 24) {
          for (let col = (row / 24) % 2 === 0 ? 0 : 13; col < w; col += 26) {
            ctx.fillRect(x + col, y + row, 24, 2);
          }
        }
        ctx.fillStyle = '#e5534b';
        ctx.font = `bold 13px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('WALL', x + w / 2, y - 8);
        continue;
      }
      // Dirt block with a grassy top edge.
      ctx.fillStyle = PALETTE.ground;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = PALETTE.groundTop;
      ctx.fillRect(x, y, w, 10);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let i = 0; i < w; i += 46) {
        ctx.fillRect(x + i + 8, y + 22 + ((i * 7) % 20), 14, 5);
      }
    }
  }

  function drawGrid() {
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= FIELD.width; x += GRID) {
      ctx.moveTo(x + 0.5, TOOLBAR.height);
      ctx.lineTo(x + 0.5, FIELD.groundY);
    }
    for (let y = TOOLBAR.height; y <= FIELD.groundY; y += GRID) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(FIELD.width, y + 0.5);
    }
    ctx.stroke();
  }

  function drawGoalMarkers(world) {
    const mission = world.mission;
    const goal = mission.goal;
    if (!goal) return;
    ctx.textAlign = 'center';
    if (goal.type === 'reach') {
      // Flag at the goal.
      ctx.strokeStyle = '#d7dee8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(goal.x, FIELD.groundY);
      ctx.lineTo(goal.x, FIELD.groundY - 64);
      ctx.stroke();
      ctx.fillStyle = PALETTE.flag;
      ctx.beginPath();
      ctx.moveTo(goal.x, FIELD.groundY - 64);
      ctx.lineTo(goal.x + 34, FIELD.groundY - 52);
      ctx.lineTo(goal.x, FIELD.groundY - 40);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.flag;
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText('GOAL', goal.x + 2, FIELD.groundY - 72);
      // Hazard stripes at the pit edges.
      ctx.fillStyle = '#e5534b';
      for (const x of [mission.gap.x0, mission.gap.x1]) {
        ctx.fillRect(x - 3, FIELD.groundY - 6, 6, 6);
      }
    } else if (goal.type === 'tower') {
      ctx.strokeStyle = '#e5534b';
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, goal.lineY);
      ctx.lineTo(FIELD.width, goal.lineY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#e5534b';
      ctx.font = `bold 14px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('TOWER LINE — build past this and hold 5 s', 16, goal.lineY - 8);
    } else if (goal.type === 'land') {
      ctx.fillStyle = PALETTE.zone;
      ctx.fillRect(goal.x0, FIELD.groundY - 4, goal.x1 - goal.x0, 4);
      ctx.strokeStyle = PALETTE.flag;
      ctx.lineWidth = 2;
      ctx.strokeRect(goal.x0, FIELD.groundY - 40, goal.x1 - goal.x0, 40);
      ctx.fillStyle = PALETTE.flag;
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('LAND HERE', (goal.x0 + goal.x1) / 2, FIELD.groundY - 48);
    }
  }

  function drawBar(body) {
    const part = body.plugin.part;
    const len = part.len;
    const thick = part.thick;
    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);
    const x = -len / 2;
    const y = -thick / 2;
    if (part.kind === 'steel') {
      const grad = ctx.createLinearGradient(0, y, 0, y + thick);
      grad.addColorStop(0, '#9aa7ba');
      grad.addColorStop(0.5, '#7d8aa0');
      grad.addColorStop(1, '#4d5a6e');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, len, thick);
      ctx.fillStyle = '#2c3542';
      for (const rx of [8, len - 8]) {
        ctx.beginPath();
        ctx.arc(x + rx, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = part.kind === 'plank' ? PALETTE.plank : PALETTE.wood;
      ctx.fillRect(x, y, len, thick);
      // Wood grain along the bar.
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + thick * 0.3);
      ctx.lineTo(x + len - 4, y + thick * 0.3);
      ctx.moveTo(x + 4, y + thick * 0.7);
      ctx.lineTo(x + len - 4, y + thick * 0.7);
      ctx.stroke();
      ctx.fillStyle = PALETTE.woodDark;
      ctx.fillRect(x, y, 3, thick);
      ctx.fillRect(x + len - 3, y, 3, thick);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, len, thick);
    ctx.restore();
  }

  function drawWheel(body) {
    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);
    ctx.fillStyle = '#2e3440';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#565e6e';
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c8d2e0';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
      ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
      ctx.stroke();
    }
    ctx.fillStyle = '#f2c94c';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBall(body) {
    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    const grad = ctx.createRadialGradient(-8, -8, 4, 0, 0, 26);
    grad.addColorStop(0, '#8a94a6');
    grad.addColorStop(1, '#3a4152');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawPod(world) {
    const pod = world.pod;
    if (!pod) return;
    for (const wheel of pod.wheels) {
      ctx.save();
      ctx.translate(wheel.position.x, wheel.position.y);
      ctx.rotate(wheel.angle);
      ctx.fillStyle = '#2e3440';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c8d2e0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(8, 0);
      ctx.moveTo(0, -8);
      ctx.lineTo(0, 8);
      ctx.stroke();
      ctx.restore();
    }
    const c = pod.chassis;
    ctx.save();
    ctx.translate(c.position.x, c.position.y);
    ctx.rotate(c.angle);
    ctx.fillStyle = '#f2c94c';
    roundRect(ctx, -32, -13, 64, 26, 6);
    ctx.fill();
    ctx.fillStyle = '#202839';
    ctx.fillRect(-32, -13, 64, 7);
    ctx.fillStyle = '#e5534b';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('POD', 0, 9);
    ctx.restore();
  }

  function drawJoints(world) {
    for (const joint of world.joints) {
      if (joint.broken || joint.kind === 'axle') continue;
      const a = world.anchorWorld(joint.constraint, 'A');
      const b = world.anchorWorld(joint.constraint, 'B');
      if (joint.kind === 'rope') {
        ctx.strokeStyle = PALETTE.rope;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2 + Math.hypot(b.x - a.x, b.y - a.y) * 0.06;
        ctx.quadraticCurveTo(midX, midY, b.x, b.y);
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = strainColor(joint.strain, joint.breakStrain);
      ctx.beginPath();
      ctx.arc(a.x, a.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawParticles(particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawGhost(world, toolbar, mouse) {
    if (world.state.mode !== 'build' || !mouse) return;
    const tool = toolbar.state.selected;
    const drag = toolbar.state.drag;
    ctx.save();
    ctx.globalAlpha = 0.65;
    if (drag && (tool === 'beam' || tool === 'plank' || tool === 'steel' || tool === 'rope')) {
      const def = PARTS[tool];
      ctx.strokeStyle = tool === 'rope' ? PALETTE.rope : def.color;
      ctx.lineWidth = tool === 'rope' ? 2.5 : def.thick;
      ctx.beginPath();
      ctx.moveTo(drag.x0, drag.y0);
      ctx.lineTo(mouse.x, mouse.y);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'left';
      const len = Math.hypot(mouse.x - drag.x0, mouse.y - drag.y0);
      ctx.fillText(`${Math.round(len)}px`, mouse.x + 10, mouse.y - 10);
    } else if (tool === 'wheel' || tool === 'ball') {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, tool === 'wheel' ? 22 : 26, 0, Math.PI * 2);
      ctx.stroke();
    } else if (tool === 'pod') {
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(mouse.x - 32, mouse.y - 13, 64, 26);
    }
    ctx.restore();
  }

  function drawToolIcon(ctx2, kind, x, y, s) {
    ctx2.save();
    ctx2.translate(x, y);
    ctx2.strokeStyle = '#eef1f5';
    ctx2.fillStyle = '#eef1f5';
    ctx2.lineWidth = 2;
    if (kind === 'beam' || kind === 'plank' || kind === 'steel') {
      ctx2.rotate(-0.5);
      ctx2.fillStyle = kind === 'steel' ? '#9aa7ba' : kind === 'plank' ? '#c9a15e' : '#b07a3e';
      ctx2.fillRect(-s / 2, -4, s, kind === 'plank' ? 6 : 9);
    } else if (kind === 'wheel') {
      ctx2.beginPath();
      ctx2.arc(0, 0, s / 2 - 4, 0, Math.PI * 2);
      ctx2.stroke();
      ctx2.beginPath();
      ctx2.arc(0, 0, 4, 0, Math.PI * 2);
      ctx2.fill();
    } else if (kind === 'rope') {
      ctx2.beginPath();
      ctx2.moveTo(-s / 2, -6);
      ctx2.quadraticCurveTo(-s / 4, 8, 0, -4);
      ctx2.quadraticCurveTo(s / 4, -12, s / 2, 2);
      ctx2.stroke();
    } else if (kind === 'ball') {
      ctx2.beginPath();
      ctx2.arc(0, 0, s / 2 - 5, 0, Math.PI * 2);
      ctx2.fill();
    } else if (kind === 'pod') {
      ctx2.fillStyle = '#f2c94c';
      ctx2.fillRect(-s / 2, -8, s, 14);
      ctx2.fillStyle = '#2e3440';
      ctx2.beginPath();
      ctx2.arc(-s / 4, 9, 6, 0, Math.PI * 2);
      ctx2.arc(s / 4, 9, 6, 0, Math.PI * 2);
      ctx2.fill();
    } else if (kind === 'erase') {
      ctx2.beginPath();
      ctx2.moveTo(-8, -8);
      ctx2.lineTo(8, 8);
      ctx2.moveTo(8, -8);
      ctx2.lineTo(-8, 8);
      ctx2.stroke();
    }
    ctx2.restore();
  }

  function drawToolbar(world, toolbar) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, FIELD.width, TOOLBAR.height);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, TOOLBAR.height - 2, FIELD.width, 2);
    // Title.
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'left';
    // Tool buttons start after the title block.
    const titleW = 0;
    void titleW;
    for (const kind of TOOL_ORDER) {
      const r = buttonRect(kind);
      const selected = toolbar.state.selected === kind;
      ctx.fillStyle = selected ? '#39445c' : '#2a3247';
      roundRect(ctx, r.x, r.y, r.w, r.h, 8);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = PALETTE.accent;
        ctx.lineWidth = 2.5;
        roundRect(ctx, r.x, r.y, r.w, r.h, 8);
        ctx.stroke();
      }
      drawToolIcon(ctx, kind, r.x + r.w / 2, r.y + r.h / 2 - 6, 34);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(toolCostLabel(kind), r.x + r.w / 2, r.y + r.h - 6);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 10px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(String(TOOL_ORDER.indexOf(kind) + 1), r.x + 5, r.y + 12);
    }
    // Right side: title + budget + score.
    const rightX = FIELD.width - 320;
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('TUMBLEWORKS', rightX, 30);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(`Budget ${world.state.budget}c`, rightX, 54);
    const bw = 120;
    ctx.fillStyle = '#39445c';
    ctx.fillRect(rightX + 130, 42, bw, 12);
    ctx.fillStyle = world.state.budget > 25 ? PALETTE.ok : PALETTE.bad;
    ctx.fillRect(rightX + 130, 42, (bw * world.state.budget) / 100, 12);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText(`Score ${world.state.score}`, rightX + 260, 54);
  }

  function drawHud(world, screen) {
    const mission = world.mission;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText(`${mission.id}. ${mission.name}`, 16, TOOLBAR.height + 24);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText(mission.blurb, 16, TOOLBAR.height + 44);
    // Mode + keys hint, bottom left.
    ctx.fillStyle = 'rgba(20,26,38,0.75)';
    ctx.fillRect(0, FIELD.height - 30, FIELD.width, 30);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    const mode = world.state.mode === 'test' ? 'TESTING' : 'BUILD';
    ctx.fillText(
      `${mode}  ·  drag to place  ·  SPACE test  ·  B rebuild  ·  1–8 tools  ·  M mission  ·  ${mission.short}`,
      12, FIELD.height - 10,
    );
    if (world.state.mode === 'test') {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 14px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(`Integrity ${world.state.integrity}%  ·  Joints broken ${world.state.brokenJoints}`, FIELD.width - 12, TOOLBAR.height + 24);
      ctx.textAlign = 'left';
    }
    if (world.state.message) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `bold 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(world.state.message, FIELD.width / 2, TOOLBAR.height + 66);
      ctx.textAlign = 'left';
    }
  }

  function drawBanner(title, lines, color) {
    ctx.fillStyle = 'rgba(10,14,22,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 340, 230, 600, 260, 16);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    roundRect(ctx, 340, 230, 600, 260, 16);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = `bold 44px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(title, 640, 310);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `18px ${FONT}`;
    lines.forEach((line, i) => ctx.fillText(line, 640, 356 + i * 30));
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `14px ${FONT}`;
    ctx.fillText('Press SPACE to play again · B to rebuild', 640, 460);
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(10,14,22,0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 84px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('TUMBLEWORKS', 640, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `24px ${FONT}`;
    ctx.fillText('Build it. Break it. Get the pod across.', 640, 300);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('A construction-yard physics sandbox — beams, wheels, ropes and gravity.', 640, 340);
    ctx.fillText('Drag beams from the toolbar, then press SPACE to test your build.', 640, 368);
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 470, 410, 340, 56, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 2;
    roundRect(ctx, 470, 410, 340, 56, 12);
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('CLICK OR PRESS SPACE TO BUILD', 640, 446);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `14px ${FONT}`;
    ctx.fillText('1 Gap Crossing  ·  2 Sky Tower  ·  3 High Flyer  ·  0 Free Yard', 640, 510);
  }

  function draw(world, screen, particles, toolbar, mouse) {
    drawBackdrop();
    drawGround(world);
    drawGoalMarkers(world);
    if (screen === SCREEN_BUILD) drawGrid();
    for (const body of world.bodies) {
      const part = body.plugin && body.plugin.part;
      if (!part) continue;
      if (part.kind === 'beam' || part.kind === 'plank' || part.kind === 'steel') drawBar(body);
      else if (part.kind === 'wheel') drawWheel(body);
      else if (part.kind === 'ball') drawBall(body);
    }
    drawJoints(world);
    drawPod(world);
    drawParticles(particles);
    drawGhost(world, toolbar, mouse);
    drawToolbar(world, toolbar);
    drawHud(world, screen);
    if (screen === SCREEN_TITLE) drawTitle(world);
    if (screen === SCREEN_DONE) {
      drawBanner('MISSION COMPLETE', [
        `${world.mission.name} — the pod made it.`,
        `Score ${world.state.score}  ·  Budget left ${world.state.budget}c  ·  Integrity ${world.state.integrity}%`,
      ], PALETTE.ok);
    }
    if (screen === SCREEN_FAILED) {
      drawBanner('IT BROKE', [
        `${world.mission.name} — the build gave way.`,
        'Press B to rebuild it stronger.',
      ], PALETTE.bad);
    }
  }

  return { draw, SCREEN_TITLE, SCREEN_BUILD, SCREEN_TEST, SCREEN_DONE, SCREEN_FAILED };
}
