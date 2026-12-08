// Gol Senja — the loop: read input, step the match, draw it. Query params:
//   ?shot=start|play|goal|end&seed=N  — freeze one staged scene (screenshots)
//   ?bot=1&seed=N                     — play a whole match on autopilot and
//                                        report the result on window.__golSenja
//   ?seed=N                           — the live match's seed (default 7)
import { FIELD, STEP } from './config.js';
import { PHASE_END, PHASE_PLAY, PHASE_TITLE, createWorld, startMatch, stepWorld } from './world.js';
import { aiPlayer } from './ai.js';
import { createInput, readControl } from './input.js';
import { render, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { ensureAudio, playCheer, playGoal, playPass, playWhistle, setMuted } from './audio.js';
import { runBot, stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) >>> 0;
const shotName = params.get('shot');
const botMode = params.get('bot') === '1';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const world = createWorld(seed);
const input = createInput(canvas);

let screen = SCREEN_TITLE;
let lastGoals = 0;
let lastPhase = world.phase;
let lastOwner = null;

if (botMode) {
  const result = runBot(seed);
  window.__golSenja = { bot: result, errors: [] };
  document.title = `Gol Senja — bot ${result.score.home}-${result.score.away}`;
  render(ctx, world, SCREEN_TITLE, 0);
} else if (shotName) {
  const staged = stageShot(shotName, world);
  screen = staged.screen;
  window.__golSenja = { shot: shotName, score: world.score, phase: world.phase, clock: world.clock };
  document.title = `Gol Senja — shot ${shotName}`;
  // Re-draw every frame at a fixed time: a resize clears the canvas, and
  // this is a frozen scene (the world never steps here), so one draw is
  // not enough. The fixed t keeps the frame deterministic.
  (function draw() {
    render(ctx, world, screen, 0.6);
    requestAnimationFrame(draw);
  })();
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (input.restartQueued) {
      input.restartQueued = false;
      startMatch(world);
      screen = SCREEN_PLAY;
      lastGoals = 0;
      lastPhase = world.phase;
    }
    if (input.muteQueued) {
      input.muteQueued = false;
      input.muted = !input.muted;
      setMuted(input.muted);
    }
    if (input.anyGesture) ensureAudio();
    if (world.phase === PHASE_TITLE && (input.shootQueued || input.clickX !== null)) {
      input.shootQueued = false;
      input.clickX = null;
      input.clickY = null;
      startMatch(world);
      screen = SCREEN_PLAY;
      playWhistle(false);
    }
    if (!input.paused && world.phase !== PHASE_TITLE) {
      acc += dt;
      while (acc >= STEP) {
        const control = readControl(input, world);
        stepWorld(world, control, aiPlayer, STEP);
        acc -= STEP;
      }
    }
    // Sounds on match events.
    if (world.goals.length > lastGoals) {
      lastGoals = world.goals.length;
      playGoal();
      playCheer();
    }
    if (world.phase !== lastPhase) {
      if (world.phase === PHASE_END) playWhistle(true);
      if (world.phase === PHASE_PLAY && lastPhase === 'half') playWhistle(false);
      lastPhase = world.phase;
    }
    const owner = world.ball.owner;
    if (owner && owner !== lastOwner) {
      if (lastOwner) playPass();
      lastOwner = owner;
    }
    if (!owner) lastOwner = null;
    if (world.phase === PHASE_END) screen = SCREEN_OVER;
    else if (world.phase !== PHASE_TITLE) screen = SCREEN_PLAY;
    render(ctx, world, screen, now / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

window.__golSenja = window.__golSenja || { world, screen: () => screen };
