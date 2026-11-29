// Input: mouse placement and keyboard shortcuts, in canvas coordinates.
// The canvas is a fixed 1280x720 logical area scaled to the window, so
// pointer positions are mapped back through the canvas bounding box.
import { GRID } from './config.js';
import { toolAt } from './toolbar.js';

export const ACTION_CONFIRM = 1;
export const ACTION_TEST = 2;
export const ACTION_REBUILD = 4;
export const ACTION_MISSION = 8;

function toCanvas(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * 1280,
    y: ((clientY - rect.top) / rect.height) * 720,
  };
}

function snap(v) {
  return Math.round(v / GRID) * GRID;
}

export function createInput(canvas, world, toolbar, getScreen) {
  let actions = 0;
  let mouse = null;
  let downAt = null;

  function onMouseDown(event) {
    const p = toCanvas(canvas, event.clientX, event.clientY);
    mouse = p;
    // On the title / end screens a click is a confirm, not a placement.
    const screen = getScreen ? getScreen() : null;
    if (screen === 'title' || screen === 'done' || screen === 'failed') {
      actions |= ACTION_CONFIRM;
      return;
    }
    if (p.y < 72) {
      const tool = toolAt(p.x, p.y);
      if (tool) toolbar.select(tool);
      return;
    }
    if (world.state.mode !== 'build') return;
    const tool = toolbar.state.selected;
    if (tool === 'erase') {
      world.eraseAt(p.x, p.y);
      return;
    }
    if (tool === 'wheel' || tool === 'ball' || tool === 'pod') {
      const result = world.placePoint(tool, p.x, p.y);
      if (!result.ok) toolbar.flash(result.reason, performance.now() / 1000);
      return;
    }
    downAt = { x: snap(p.x), y: snap(p.y) };
    toolbar.state.drag = { x0: downAt.x, y0: downAt.y, x1: downAt.x, y1: downAt.y };
  }

  function onMouseMove(event) {
    mouse = toCanvas(canvas, event.clientX, event.clientY);
    if (downAt && toolbar.state.drag) {
      toolbar.state.drag.x1 = snap(mouse.x);
      toolbar.state.drag.y1 = snap(mouse.y);
    }
  }

  function onMouseUp(event) {
    const p = toCanvas(canvas, event.clientX, event.clientY);
    mouse = p;
    if (!downAt) return;
    const drag = toolbar.state.drag;
    const tool = toolbar.state.selected;
    let result = null;
    if (tool === 'rope') result = world.placeRope(drag.x0, drag.y0, snap(p.x), snap(p.y));
    else result = world.placeBar(tool, drag.x0, drag.y0, snap(p.x), snap(p.y));
    if (result && !result.ok) toolbar.flash(result.reason, performance.now() / 1000);
    downAt = null;
    toolbar.state.drag = null;
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (key === 't') {
      actions |= ACTION_TEST;
    } else if (key === 'b') {
      actions |= ACTION_REBUILD;
    } else if (key === 'm') {
      actions |= ACTION_MISSION;
    } else if (key >= '1' && key <= '8') {
      const order = ['beam', 'plank', 'steel', 'wheel', 'rope', 'ball', 'pod', 'erase'];
      toolbar.select(order[Number(key) - 1]);
    } else if (key === 'escape') {
      downAt = null;
      toolbar.state.drag = null;
    }
  }

  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('keydown', onKeyDown);

  return {
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    get mouse() {
      return mouse;
    },
  };
}
