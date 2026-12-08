// Gol Senja — how every player who is not under the human's control moves:
// chase, support, press, shoot and the keeper's line. The same brain drives
// both teams, so the bot and the staged screenshots play real games.
import { GOAL, PITCH, PITCH_CENTER_Y, SPEED } from './config.js';
import { nearestTeammate, nearestToBall, passBall, shootBall } from './world.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function toward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  const s = speed * (p.pace ?? 1);
  if (d < 4) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    return;
  }
  p.vx = (dx / d) * s;
  p.vy = (dy / d) * s;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.face = dx === 0 ? p.face : (dx > 0 ? 1 : -1);
  p.x = clamp(p.x, PITCH.x - GOAL.depth + 15, PITCH.x + PITCH.w + GOAL.depth - 15);
  p.y = clamp(p.y, PITCH.y + 15, PITCH.y + PITCH.h - 15);
}

function goalX(team) {
  return team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
}

function ownGoalX(team) {
  return team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
}

function distToGoal(p, team) {
  return Math.hypot(goalX(team) - p.x, PITCH_CENTER_Y - p.y);
}

// Where a player without the ball stands, relative to the ball: attackers
// push upfield of it so a pass goes forward, defenders fall back between
// the ball and their own goal. The same shape mirrors for both teams.
function supportSpot(world, p) {
  const b = world.ball;
  const dir = p.team === 'home' ? 1 : -1;
  const attacking = b.owner && b.owner.team === p.team;
  // The two defenders of a team stand on opposite sides of the pitch.
  const side = p.home.y < PITCH_CENTER_Y ? -1 : 1;
  let x;
  let y;
  if (attacking) {
    if (p.role === 'fw') {
      x = b.x + dir * 160;
      y = b.y + side * 120;
    } else if (p.role === 'mf') {
      x = b.x - dir * 60;
      y = b.y + side * 170;
    } else {
      // df: cover behind the ball, spread across the pitch.
      x = b.x - dir * 260;
      y = PITCH_CENTER_Y + side * 150;
    }
  } else {
    // Defending: hold a zone around our home spot, shifted toward the
    // ball — not camped on the attackers' passing lanes.
    const shift = (b.x - (PITCH.x + PITCH.w / 2)) * 0.3;
    const vshift = (b.y - PITCH_CENTER_Y) * 0.3;
    x = p.home.x + shift;
    y = p.home.y + vshift;
  }
  return {
    x: clamp(x, PITCH.x + 30, PITCH.x + PITCH.w - 30),
    y: clamp(y, PITCH.y + 30, PITCH.y + PITCH.h - 30),
  };
}

export function aiPlayer(world, p, dt) {
  const b = world.ball;
  const speed = p.role === 'gk' ? SPEED.gk : SPEED.run;

  if (p.role === 'gk') {
    const gx = ownGoalX(p.team) + (p.team === 'home' ? 26 : -26);
    // A save is only useful if the keeper distributes: hold the ball a
    // beat, then pass to the most open teammate upfield.
    if (b.owner === p) {
      if (world.clock - (world.ownerSince || 0) > 0.5) {
        const mate = nearestTeammate(world, p);
        if (mate !== p) {
          passBall(world, p, mate);
        }
      }
      return;
    }
    // The keeper is not perfect: it tracks the ball with a slowly drifting
    // error, and only reacts when the ball is on its side of the pitch.
    if (p.errT === undefined || (p.errT -= dt) <= 0) {
      p.err = (world.rng() - 0.5) * 140;
      p.errT = 2;
    }
    const nearSide = p.team === 'home' ? b.x < PITCH.x + 420 : b.x > PITCH.x + PITCH.w - 420;
    const gy = nearSide
      ? clamp(b.y + p.err, PITCH_CENTER_Y - GOAL.half - 20, PITCH_CENTER_Y + GOAL.half + 20)
      : PITCH_CENTER_Y;
    // Rush a slow loose ball near the box.
    if (!b.owner && Math.abs(b.x - gx) < 170 && Math.abs(b.y - gy) < 120 && b.z < 12) {
      toward(p, b.x, b.y, SPEED.gk, dt);
    } else if (!b.owner && Math.hypot(b.vx, b.vy) > 300 && Math.abs(b.x - gx) < 400 && ((p.team === 'home' && b.vx < 0) || (p.team === 'away' && b.vx > 0))) {
      // A shot is incoming: dive for where the ball will cross the line,
      // with an error — a perfect read every time would stop every shot.
      const t = Math.abs(b.x - gx) / Math.max(1, Math.abs(b.vx));
      const projY = clamp(b.y + b.vy * t + p.err, PITCH_CENTER_Y - GOAL.half - 30, PITCH_CENTER_Y + GOAL.half + 30);
      toward(p, gx, projY, 210, dt);
    } else {
      toward(p, gx, gy, 235, dt);
    }
    return;
  }

  const hasBall = b.owner === p;
  if (hasBall) {
    // A pass just received needs a touch first: hold the ball briefly
    // before passing again, or the ball ping-pongs between teammates.
    const canPass = world.clock - (world.ownerSince || 0) > 0.8;
    // A kickoff is usually laid off, not dribbled straight at goal.
    if (canPass && world.clock - world.kickoffAt < 2.5 && world.rng() < 0.6) {
      const mate = nearestTeammate(world, p);
      if (mate !== p) {
        passBall(world, p, mate);
        return;
      }
    }
    // Dribble at the goal, veering away from the nearest defender.
    let tx = goalX(p.team);
    let ty = PITCH_CENTER_Y;
    let nearest = null;
    let nearestD = Infinity;
    for (const q of world.players) {
      if (q.team === p.team) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < nearestD) {
        nearestD = d;
        nearest = q;
      }
    }
    if (nearest && nearestD < 70) {
      ty += (p.y < nearest.y ? -1 : 1) * 90;
    }
    toward(p, tx, ty, SPEED.dribble, dt);
    // Shoot in range, pass when pressed and a teammate is open.
    if (distToGoal(p, p.team) < 320 && Math.abs(p.y - PITCH_CENTER_Y) < 220) {
      shootBall(world, p);
      return;
    }
    if (canPass && nearest && nearestD < 90) {
      const mate = nearestTeammate(world, p);
      if (mate !== p && Math.hypot(mate.x - p.x, mate.y - p.y) > 60) {
        passBall(world, p, mate);
        return;
      }
    }
    return;
  }

  const teamHasBall = b.owner && b.owner.team === p.team;
  if (teamHasBall) {
    const spot = supportSpot(world, p);
    toward(p, spot.x, spot.y, speed, dt);
    return;
  }

  // Defending: the nearest outfield player chases, the rest hold a zone.
  const chaser = nearestToBall(world, p.team);
  if (chaser === p) {
    toward(p, b.x, b.y, speed * 0.92, dt);
    return;
  }
  const spot = supportSpot(world, p);
  toward(p, spot.x, spot.y, speed * 0.85, dt);
}

// The autopilot for staged screenshots and the bot: the human side is also
// AI-driven, so a whole match plays itself from a seed.
export function autopilot(world, dt) {
  for (const p of world.players) {
    if (p.role === 'gk') {
      aiPlayer(world, p, dt);
      continue;
    }
    aiPlayer(world, p, dt);
  }
}
