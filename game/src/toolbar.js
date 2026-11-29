// The toolbar: which tool is picked, what each button costs, and where the
// buttons sit on the canvas. Drawing lives in render.js; this module owns
// the selection state and the hit-testing the input module uses.
import { PARTS, TOOLBAR, TOOL_ORDER } from './config.js';

/** Geometry of one toolbar button, by tool kind. */
export function buttonRect(kind) {
  const i = TOOL_ORDER.indexOf(kind);
  return {
    x: TOOLBAR.x0 + i * (TOOLBAR.button + TOOLBAR.gap),
    y: 8,
    w: TOOLBAR.button,
    h: TOOLBAR.button,
  };
}

/** Which tool (if any) sits under a canvas point, else null. */
export function toolAt(x, y) {
  if (y < 8 || y > 8 + TOOLBAR.button) return null;
  for (const kind of TOOL_ORDER) {
    const r = buttonRect(kind);
    if (x >= r.x && x <= r.x + r.w) return kind;
  }
  return null;
}

/** One-line cost label for a tool button. */
export function toolCostLabel(kind) {
  const def = PARTS[kind];
  if (kind === 'erase' || kind === 'pod') return 'FREE';
  if (def.perLength > 0) return `${def.cost}+/${40}px`;
  return `${def.cost}c`;
}

export function createToolbar() {
  const state = {
    selected: 'beam',
    drag: null, // { x0, y0, x1, y1 } while the player drags a bar/rope
    hover: null, // { x, y } last mouse position, for the ghost preview
    message: '',
    messageUntil: 0,
  };

  function select(kind) {
    state.selected = kind;
    state.drag = null;
  }

  function flash(message, now) {
    state.message = message;
    state.messageUntil = now + 2.2;
  }

  return { state, select, flash };
}
