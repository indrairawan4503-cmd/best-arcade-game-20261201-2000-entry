// Keyboard and pointer input for a three-lane runner. Up/Down (or W/S) switch lanes,
// clicking a lane steers the spark straight into it; one-shot presses (start, restart,
// pause) are queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice.

import { CONDUIT } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

export function createInput(target, toLaneY) {
  let lane = 1;
  let actions = 0;

  function switchLane(next) {
    lane = Math.max(0, Math.min(CONDUIT.lanes - 1, next));
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) {
      if (!event.repeat) switchLane(lane - 1);
    } else if (DOWN.has(event.code)) {
      if (!event.repeat) switchLane(lane + 1);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  // A key released while the tab is hidden never sends keyup: nothing held here needs one.
  target.addEventListener('pointerdown', (event) => {
    const lane = toLaneY(event.clientY);
    if (lane === null) {
      actions |= ACTION_CONFIRM;
      return;
    }
    switchLane(lane);
  });

  return {
    /** The lane the spark is steering to (0, 1 or 2). */
    targetLane() {
      return lane;
    },
    /** Snap the steering back to the middle lane (a fresh run starts there). */
    resetLane() {
      lane = 1;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
