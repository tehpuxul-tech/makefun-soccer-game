// Gol Senja — keyboard and mouse, read by main.js every frame.
// WASD / arrows move, Shift sprints, Space shoots, X passes, mouse click
// passes to a teammate (or shoots when clicked near the goal) and otherwise
// sets a run-to point. P pauses, R restarts, M mutes.
import { GOAL, PITCH, PITCH_CENTER_Y } from './config.js';

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    clickX: null,
    clickY: null,
    passTo: null,
    shootQueued: false,
    passQueued: false,
    paused: false,
    restartQueued: false,
    muteQueued: false,
    muted: false,
    anyGesture: false,
  };

  function keyOf(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }

  window.addEventListener('keydown', (e) => {
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    const k = keyOf(e);
    if (!e.repeat) {
      if (k === ' ') input.shootQueued = true;
      if (k === 'x' || k === 'k') input.passQueued = true;
      if (k === 'p') input.paused = !input.paused;
      if (k === 'r') input.restartQueued = true;
      if (k === 'm') input.muteQueued = true;
    }
    keys.add(k);
    input.anyGesture = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(keyOf(e)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * sx;
    const y = (e.clientY - rect.top) * sy;
    input.anyGesture = true;
    input.clickX = x;
    input.clickY = y;
    // Clicking near the opponent goal shoots; clicking a teammate passes.
    input.clickedGoal = x > PITCH.x + PITCH.w - 130 && Math.abs(y - PITCH_CENTER_Y) < GOAL.half + 60;
  });

  return input;
}

// The per-frame control object for the world step.
export function readControl(input, world) {
  const k = input.keys;
  let mx = 0;
  let my = 0;
  if (k.has('a') || k.has('ArrowLeft')) mx -= 1;
  if (k.has('d') || k.has('ArrowRight')) mx += 1;
  if (k.has('w') || k.has('ArrowUp')) my -= 1;
  if (k.has('s') || k.has('ArrowDown')) my += 1;

  let passTo = null;
  if (input.clickX !== null) {
    // Find a teammate near the click to pass to.
    let best = null;
    let bestD = 48;
    for (const p of world.players) {
      if (p.team !== 'home') continue;
      const d = Math.hypot(p.x - input.clickX, p.y - input.clickY);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    passTo = best;
    if (input.clickedGoal) {
      input.shootQueued = true;
      input.clickX = null;
      input.clickY = null;
    } else if (passTo) {
      input.passQueued = true;
      input.clickX = null;
      input.clickY = null;
    }
  }

  const control = {
    mx, my,
    sprint: k.has('Shift'),
    shoot: input.shootQueued,
    pass: input.passQueued,
    passTo,
    clickX: input.clickX,
    clickY: input.clickY,
  };
  input.shootQueued = false;
  input.passQueued = false;
  // A click that is neither a pass nor a shot stays as a run-to point until
  // the player arrives; readControl leaves clickX/clickY on the input.
  return control;
}
