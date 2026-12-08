// Gol Senja — the screenshot scenes behind ?shot=start|play|goal|end. Each
// one plays the real rules forward from a fresh world for a fixed number of
// steps, both teams steered by the same AI, so the frame is what a real
// match looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { PHASE_END, PHASE_PLAY, createWorld, startMatch, stepWorld } from './world.js';
import { aiPlayer } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 0;
const PLAY_SECONDS = 26;
const GOAL_LIMIT_SECONDS = 600;
const BOT_LIMIT_SECONDS = 900;

function autoControl() {
  return { mx: 0, my: 0, sprint: false, shoot: false, pass: false, passTo: null, clickX: null, clickY: null, autopilot: true };
}

function runSteps(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, autoControl(), aiPlayer, STEP);
    if (world.phase === PHASE_END) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title over the lined-up teams. play: a mid-match frame.
 * goal: the frame just after a goal (banner up, crowd jumping). end: the
 * full-time screen after a whole match.
 */
export function stageShot(name, world) {
  const fresh = createWorld(world.seed);
  Object.assign(world, fresh);
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    runSteps(world, START_SECONDS);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  startMatch(world);
  if (name === 'end') {
    runSteps(world, BOT_LIMIT_SECONDS);
    return { screen: SCREEN_OVER, best: world.score.home };
  }
  if (name === 'goal') {
    const before = world.goals.length;
    const limit = Math.floor(GOAL_LIMIT_SECONDS / STEP);
    for (let i = 0; i < limit; i += 1) {
      stepWorld(world, autoControl(), aiPlayer, STEP);
      if (world.goals.length > before) break;
      if (world.phase === PHASE_END) break;
    }
    // A few steps into the celebration so the banner and crowd show.
    runSteps(world, 0.9);
    return { screen: SCREEN_PLAY, best: world.score.home };
  }
  runSteps(world, PLAY_SECONDS);
  return { screen: SCREEN_PLAY, best: world.score.home };
}

/** Play a whole match with both teams on autopilot; used by ?bot=1. */
export function runBot(seed) {
  const world = createWorld(seed);
  startMatch(world);
  const steps = Math.floor(BOT_LIMIT_SECONDS / STEP);
  let n = 0;
  for (; n < steps; n += 1) {
    stepWorld(world, autoControl(), aiPlayer, STEP);
    if (world.phase === PHASE_END) break;
  }
  return {
    seed,
    score: { home: world.score.home, away: world.score.away },
    goals: world.goals.map((g) => `${g.team}@${Math.floor(g.clock)}s-h${g.half}`),
    events: world.events.length,
    steps: n,
    phase: world.phase,
    clock: Math.round(world.clock * 10) / 10,
  };
}
