// Gol Senja — the match itself: teams, ball physics, goals, kickoffs and the
// clock. No drawing here; render.js reads this state.
import { BALL, BALL_R, GOAL, MATCH, PITCH, PITCH_CENTER_Y, PLAYER_R, SPEED, STAMINA, STEP, TEAMS } from './config.js';
import { makeRng, pickRng } from './random.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALF = 'half';
export const PHASE_END = 'end';

const FORMATION = [
  { role: 'gk', dx: 36, dy: 0 },
  { role: 'df', dx: 300, dy: -130 },
  { role: 'df', dx: 300, dy: 130 },
  { role: 'mf', dx: 540, dy: -90 },
  { role: 'fw', dx: 540, dy: 90 },
];

function makePlayer(team, slot, index) {
  return {
    id: `${team}${index}`,
    team,
    role: slot.role,
    home: { x: 0, y: 0 },
    x: 0, y: 0, vx: 0, vy: 0,
    face: team === 'home' ? 1 : -1,
    stamina: STAMINA.max,
    contact: 0,
    number: index + 1,
  };
}

function placeTeam(players, team, kickoffTeam) {
  const left = team === 'home';
  for (let i = 0; i < players.length; i += 1) {
    const p = players[i];
    const slot = FORMATION[i];
    const x = left ? PITCH.x + slot.dx : PITCH.x + PITCH.w - slot.dx;
    const y = PITCH_CENTER_Y + slot.dy;
    p.home = { x, y };
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.stamina = STAMINA.max;
    p.contact = 0;
  }
  // The kickoff taker stands beside the ball.
  const fw = players.find((p) => p.role === 'fw');
  if (team === kickoffTeam) {
    fw.x = PITCH.x + PITCH.w / 2 + (left ? -16 : 16);
    fw.y = PITCH_CENTER_Y + 8;
    fw.home = { x: fw.x, y: fw.y };
  }
}

export function createWorld(seed) {
  const rng = makeRng(seed);
  const players = [];
  for (let i = 0; i < 5; i += 1) players.push(makePlayer('home', FORMATION[i], i));
  for (let i = 0; i < 5; i += 1) players.push(makePlayer('away', FORMATION[i], i));
  const world = {
    rng,
    seed,
    players,
    ball: { x: PITCH.x + PITCH.w / 2, y: PITCH_CENTER_Y, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: 'home', freeT: 0 },
    phase: PHASE_TITLE,
    phaseT: 0,
    half: 1,
    clock: 0,
    score: { home: 0, away: 0 },
    controlled: 4,
    message: '',
    messageT: 0,
    crowd: 0,
    goals: [],
    events: [],
    kickoffTeam: 'home',
    kickoffAt: 0,
    stealShield: 0,
    best: 0,
  };
  // A little seeded variety: no two matches play out the same.
  for (const p of players) p.pace = 0.94 + rng() * 0.12;
  placeTeam(players.slice(0, 5), 'home', 'home');
  placeTeam(players.slice(5), 'away', 'home');
  return world;
}

export function resetKickoff(world, team) {
  placeTeam(world.players.slice(0, 5), 'home', team);
  placeTeam(world.players.slice(5), 'away', team);
  world.ball.x = PITCH.x + PITCH.w / 2;
  world.ball.y = PITCH_CENTER_Y;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.vz = 0;
  world.ball.owner = null;
  world.ball.lastTouch = team;
  world.ball.freeT = 0;
  world.kickoffTeam = team;
  world.kickoffAt = world.clock;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clampPlayer(p) {
  const m = PLAYER_R + 2;
  p.x = Math.max(PITCH.x - GOAL.depth + m, Math.min(PITCH.x + PITCH.w + GOAL.depth - m, p.x));
  p.y = Math.max(PITCH.y + m, Math.min(PITCH.y + PITCH.h - m, p.y));
}

function movePlayer(p, mx, my, speed, dt) {
  const len = Math.hypot(mx, my);
  const s = speed * (p.pace ?? 1);
  if (len < 0.01) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  } else {
    p.vx = (mx / len) * s;
    p.vy = (my / len) * s;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.face = mx === 0 ? p.face : (mx > 0 ? 1 : -1);
  }
  clampPlayer(p);
}

export function nearestToBall(world, team) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== team || p.role === 'gk') continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function tryControl(world, p) {
  const b = world.ball;
  if (b.owner || b.z > BALL.controlZ || b.freeT > 0) return;
  if (dist(p.x, p.y, b.x, b.y) < PLAYER_R + BALL_R + 8) {
    b.owner = p;
    b.lastTouch = p.team;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.z = 0;
    world.ownerSince = world.clock;
  }
}

function goalkeeperCatch(world, gk) {
  const b = world.ball;
  if (b.owner || b.z > BALL.catchZ || b.freeT > 0) return;
  if (dist(gk.x, gk.y, b.x, b.y) < PLAYER_R + BALL_R + 8) {
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 240) {
      // A hard shot is parried, not held: deflect it away from goal.
      b.vx = -b.vx * 0.35 + (world.rng() - 0.5) * 120;
      b.vy = -b.vy * 0.35 + (world.rng() - 0.5) * 120;
      b.vz = 120;
      b.lastTouch = gk.team;
      world.events.push({ type: 'save', team: gk.team, at: world.clock });
      return;
    }
    b.owner = gk;
    b.lastTouch = gk.team;
    b.vx = 0;
    b.vy = 0;
    b.vz = 0;
    b.z = 0;
    world.ownerSince = world.clock;
  }
}

export function passBall(world, from, target) {
  const b = world.ball;
  if (!from || b.owner !== from) return false;
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const lead = 0.25;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const tdx = tx - from.x;
  const tdy = ty - from.y;
  const tlen = Math.hypot(tdx, tdy) || 1;
  b.owner = null;
  b.vx = (tdx / tlen) * BALL.pass;
  b.vy = (tdy / tlen) * BALL.pass;
  b.vz = 0;
  b.z = 0;
  b.freeT = 0.3;
  b.lastTouch = from.team;
  void dx; void dy; void len;
  return true;
}

export function shootBall(world, from) {
  const b = world.ball;
  if (!from || b.owner !== from) return false;
  const goalX = from.team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  const gy = PITCH_CENTER_Y + pickRng(world.rng, -GOAL.half * 0.85, GOAL.half * 0.85);
  const dx = goalX - from.x;
  const dy = gy - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const power = 0.62 + 0.38 * (from.stamina / STAMINA.max);
  b.owner = null;
  b.vx = (dx / len) * BALL.shoot * power;
  b.vy = (dy / len) * BALL.shoot * power;
  b.vz = BALL.shootUp * (0.5 + 0.5 * power);
  b.freeT = 0.3;
  b.lastTouch = from.team;
  from.stamina = Math.max(0, from.stamina - 18);
  return true;
}

function stepBall(world, dt) {
  const b = world.ball;
  b.freeT = Math.max(0, (b.freeT || 0) - dt);
  if (b.owner) {
    const o = b.owner;
    b.x = o.x + o.face * (PLAYER_R + 4);
    b.y = o.y;
    b.z = 0;
    // A dribbled ball crossing the line between the posts is a goal too.
    const inMouth = b.y > PITCH_CENTER_Y - GOAL.half && b.y < PITCH_CENTER_Y + GOAL.half;
    if (b.x < PITCH.x - GOAL.depth && inMouth) return 'away-goal';
    if (b.x > PITCH.x + PITCH.w + GOAL.depth && inMouth) return 'home-goal';
    return;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.z > 0 || b.vz !== 0) {
    b.vz -= BALL.gravity * dt;
    b.z += b.vz * dt;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = 0;
    }
  }
  const damp = Math.max(0, 1 - BALL.friction * dt);
  b.vx *= damp;
  b.vy *= damp;
  if (Math.hypot(b.vx, b.vy) < 4) {
    b.vx = 0;
    b.vy = 0;
  }
  // Touchlines: street rules, the ball bounces and stays in play.
  if (b.y < PITCH.y + BALL_R) {
    b.y = PITCH.y + BALL_R;
    b.vy = Math.abs(b.vy) * 0.7;
  }
  if (b.y > PITCH.y + PITCH.h - BALL_R) {
    b.y = PITCH.y + PITCH.h - BALL_R;
    b.vy = -Math.abs(b.vy) * 0.7;
  }
  // Goal lines: inside the mouth and under the bar is a goal; otherwise the
  // wall (or the post) sends it back.
  const inMouth = b.y > PITCH_CENTER_Y - GOAL.half && b.y < PITCH_CENTER_Y + GOAL.half;
  if (b.x < PITCH.x - GOAL.depth) {
    if (inMouth && b.z < GOAL.bar) return 'away-goal';
    b.x = PITCH.x - GOAL.depth;
    b.vx = Math.abs(b.vx) * 0.7;
  }
  if (b.x > PITCH.x + PITCH.w + GOAL.depth) {
    if (inMouth && b.z < GOAL.bar) return 'home-goal';
    b.x = PITCH.x + PITCH.w + GOAL.depth;
    b.vx = -Math.abs(b.vx) * 0.7;
  }
  if (b.x < PITCH.x + BALL_R && !inMouth) {
    b.x = PITCH.x + BALL_R;
    b.vx = Math.abs(b.vx) * 0.7;
  }
  if (b.x > PITCH.x + PITCH.w - BALL_R && !inMouth) {
    b.x = PITCH.x + PITCH.w - BALL_R;
    b.vx = -Math.abs(b.vx) * 0.7;
  }
  return null;
}

function onGoal(world, side) {
  const scoring = side === 'home-goal' ? 'home' : 'away';
  world.score[scoring] += 1;
  world.goals.push({ team: scoring, clock: world.clock, half: world.half });
  world.events.push({ type: 'goal', team: scoring, at: world.clock });
  world.phase = PHASE_GOAL;
  world.phaseT = 0;
  world.crowd = 1;
  const name = TEAMS[scoring].name;
  world.message = `GOOOL! ${name} mencetak gol!`;
  world.messageT = 2.5;
}

function endHalf(world) {
  if (world.half === 1) {
    world.half = 2;
    world.phase = PHASE_HALF;
    world.phaseT = 0;
    world.message = 'Babak kedua dimulai!';
    world.messageT = 3;
    resetKickoff(world, 'away');
  } else {
    world.phase = PHASE_END;
    world.phaseT = 0;
    const h = world.score.home;
    const a = world.score.away;
    world.message = h === a ? 'Pertandingan berakhir seri!' : h > a ? 'Garuda Senja menang!' : 'Elang Malam menang!';
    world.messageT = 999;
  }
}

// One fixed step of the match. `control` drives the home player in
// world.controlled: { mx, my, sprint, shoot, pass, passTo, clickX, clickY }.
// `ai` is a function (world, player, dt) that moves every other player.
export function stepWorld(world, control, ai, dt) {
  world.phaseT += dt;
  if (world.messageT > 0) world.messageT -= dt;
  if (world.messageT <= 0) world.message = '';
  world.crowd = Math.max(0, world.crowd - dt * 0.35);

  if (world.phase === PHASE_GOAL && world.phaseT >= 2.5) {
    const conceding = world.goals.length > 0 && world.goals[world.goals.length - 1].team === 'home' ? 'away' : 'home';
    resetKickoff(world, conceding);
    world.phase = PHASE_PLAY;
    world.phaseT = 0;
  }
  if (world.phase === PHASE_HALF && world.phaseT >= 3) {
    world.phase = PHASE_PLAY;
    world.phaseT = 0;
  }
  if (world.phase !== PHASE_PLAY) return;

  world.clock += dt;
  if (world.clock >= MATCH.halfSeconds * world.half) {
    endHalf(world);
    return;
  }

  const home = world.players.slice(0, 5);
  const away = world.players.slice(5);
  const controlled = home[world.controlled] || home[4];

  // Switch control to the home outfield player nearest the ball when the
  // other team has it, or when the ball is loose.
  const ballTeam = world.ball.owner ? world.ball.owner.team : null;
  if (ballTeam !== 'home') {
    const near = nearestToBall(world, 'home');
    if (near && near !== controlled) world.controlled = home.indexOf(near);
  }

  // Controlled player (skipped when the autopilot drives the whole match).
  const c = home[world.controlled] || home[4];
  if (!control.autopilot) {
    const sprinting = control.sprint && c.stamina > 1;
    const speed = c.role === 'gk' ? SPEED.gk : sprinting ? SPEED.sprint : (world.ball.owner === c ? SPEED.dribble : SPEED.run);
    let mx = control.mx || 0;
    let my = control.my || 0;
    if (control.clickX !== null && control.clickX !== undefined) {
      const dx = control.clickX - c.x;
      const dy = control.clickY - c.y;
      const d = Math.hypot(dx, dy);
      if (d > 12) {
        mx = dx / d;
        my = dy / d;
      } else {
        control.clickX = null;
        control.clickY = null;
      }
    }
    movePlayer(c, mx, my, speed, dt);
    if (sprinting && (mx !== 0 || my !== 0)) c.stamina = Math.max(0, c.stamina - STAMINA.drain * dt);
    else c.stamina = Math.min(STAMINA.max, c.stamina + STAMINA.regen * dt);
    if (control.shoot) shootBall(world, c);
    if (control.pass) {
      const target = control.passTo || nearestTeammate(world, c);
      passBall(world, c, target);
    }
  }

  // Everyone else plays by AI (everyone, when the autopilot drives).
  for (const p of world.players) {
    if (p === c && !control.autopilot) continue;
    ai(world, p, dt);
  }

  // Possession, tackles and keeper catches.
  for (const p of world.players) {
    if (p.role === 'gk') goalkeeperCatch(world, p);
    else tryControl(world, p);
  }
  const owner = world.ball.owner;
  if (owner) {
    world.stealShield = Math.max(0, (world.stealShield || 0) - dt);
    if (world.stealShield <= 0) {
      for (const p of world.players) {
        if (p.team === owner.team || p.role === 'gk') continue;
        if (dist(p.x, p.y, owner.x, owner.y) < PLAYER_R * 2 + 2) {
          p.contact += dt;
          if (p.contact > 1.1) {
            p.contact = 0;
            // A tackle wins the ball outright: the tackler takes
            // possession, so the ball does not pop loose beside the
            // player who just lost it.
            world.ball.owner = p;
            world.ownerSince = world.clock;
            world.ball.vx = 0;
            world.ball.vy = 0;
            world.ball.vz = 0;
            world.ball.z = 0;
            world.ball.lastTouch = p.team;
            world.stealShield = 1.0;
            world.events.push({ type: 'steal', team: p.team, at: world.clock });
            break;
          }
        } else {
          p.contact = 0;
        }
      }
    }
  }

  const result = stepBall(world, dt);
  if (result === 'home-goal' || result === 'away-goal') onGoal(world, result);
}

export function nearestTeammate(world, from) {
  let best = null;
  let bestScore = -Infinity;
  for (const p of world.players) {
    if (p.team !== from.team || p === from) continue;
    const d = dist(p.x, p.y, from.x, from.y);
    const forward = from.team === 'home' ? p.x - from.x : from.x - p.x;
    const score = forward * 1.5 - d;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best || from;
}

export function startMatch(world) {
  world.phase = PHASE_PLAY;
  world.phaseT = 0;
  world.clock = 0;
  world.half = 1;
  world.score = { home: 0, away: 0 };
  world.goals = [];
  world.events = [];
  resetKickoff(world, 'home');
}
