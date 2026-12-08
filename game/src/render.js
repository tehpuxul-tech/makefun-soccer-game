// Gol Senja — everything the eye sees: dusk sky, stands and crowd, the
// marked pitch, the teams, the ball and the scoreboard. No rules here.
import { FIELD, GOAL, PALETTE, PITCH, PITCH_CENTER_Y, PLAYER_R, BALL_R, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

function fmtClock(clock) {
  const total = Math.floor(clock);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCrowd(ctx, world, t) {
  const rows = [18, 38, 58];
  for (let r = 0; r < rows.length; r += 1) {
    for (let i = 0; i < 64; i += 1) {
      const x = 30 + i * 19.4 + (r % 2) * 9;
      const n = (i * 7 + r * 13) % 10;
      const base = n < 3 ? '#f2c94c' : n < 6 ? '#e8e4da' : n < 8 ? '#ff8c42' : '#4fc3f7';
      const jump = world.crowd * Math.abs(Math.sin(t * 9 + i * 0.7 + r)) * 10;
      ctx.fillStyle = base;
      ctx.beginPath();
      ctx.arc(x, rows[r] - jump, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPitch(ctx) {
  const { x, y, w, h } = PITCH;
  ctx.fillStyle = PALETTE.pitchA;
  ctx.fillRect(x, y, w, h);
  const stripes = 10;
  ctx.fillStyle = PALETTE.pitchB;
  for (let i = 0; i < stripes; i += 2) {
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes, h);
  }
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, PITCH_CENTER_Y, 80, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.line;
  ctx.beginPath();
  ctx.arc(x + w / 2, PITCH_CENTER_Y, 5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, goal areas and corner arcs, both ends.
  for (const s of [1, -1]) {
    const gx = s === 1 ? x : x + w;
    const dir = s === 1 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + dir * 150), PITCH_CENTER_Y - 150, 150, 300);
    ctx.strokeRect(Math.min(gx, gx + dir * 60), PITCH_CENTER_Y - 90, 60, 180);
    ctx.beginPath();
    ctx.arc(gx + dir * 110, PITCH_CENTER_Y, 70, s === 1 ? -Math.PI / 3 : Math.PI * 2 / 3, s === 1 ? Math.PI / 3 : Math.PI * 4 / 3);
    ctx.stroke();
    const cx = s === 1 ? x : x + w;
    const cyTop = y;
    const cyBot = y + h;
    ctx.beginPath();
    ctx.arc(cx, cyTop, 18, s === 1 ? 0 : Math.PI / 2, s === 1 ? Math.PI / 2 : Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cyBot, 18, s === 1 ? -Math.PI / 2 : Math.PI, s === 1 ? 0 : Math.PI * 3 / 2);
    ctx.stroke();
  }
  // Penalty spots.
  for (const s of [1, -1]) {
    const gx = s === 1 ? x + 110 : x + w - 110;
    ctx.beginPath();
    ctx.arc(gx, PITCH_CENTER_Y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGoal(ctx, side) {
  const { x, y, w, h } = PITCH;
  const gx = side === 'left' ? x : x + w;
  const dir = side === 'left' ? -1 : 1;
  const top = PITCH_CENTER_Y - GOAL.half;
  const bot = PITCH_CENTER_Y + GOAL.half;
  // Net.
  ctx.strokeStyle = 'rgba(244,246,240,0.55)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const ny = top + ((bot - top) / 4) * i;
    ctx.beginPath();
    ctx.moveTo(gx, ny);
    ctx.lineTo(gx + dir * GOAL.depth, ny);
    ctx.stroke();
  }
  for (let i = 0; i <= 3; i += 1) {
    const nx = gx + dir * ((GOAL.depth / 3) * i);
    ctx.beginPath();
    ctx.moveTo(nx, top);
    ctx.lineTo(nx, bot);
    ctx.stroke();
  }
  // Posts and bar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(gx, top);
  ctx.lineTo(gx + dir * GOAL.depth, top);
  ctx.lineTo(gx + dir * GOAL.depth, bot);
  ctx.lineTo(gx, bot);
  ctx.stroke();
}

function drawPlayer(ctx, p, isControlled, t) {
  const team = TEAMS[p.team];
  ctx.save();
  ctx.translate(p.x, p.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, PLAYER_R - 2, PLAYER_R, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled ring.
  if (isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER_R + 6 + Math.sin(t * 5) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Body: shirt circle, shorts arc, head.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f4c89a';
  ctx.beginPath();
  ctx.arc(p.face * 3, -3, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Number.
  ctx.fillStyle = '#14101f';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), 0, 4);
  // Facing tick.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.face * (PLAYER_R - 2), 0);
  ctx.lineTo(p.face * (PLAYER_R + 5), 0);
  ctx.stroke();
  // Stamina bar under the controlled player.
  if (isControlled) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-16, PLAYER_R + 8, 32, 5);
    ctx.fillStyle = p.stamina > 30 ? '#7ee081' : '#e5534b';
    ctx.fillRect(-16, PLAYER_R + 8, 32 * (p.stamina / 100), 5);
  }
  ctx.restore();
}

function drawBall(ctx, b, t) {
  const lift = b.z * 0.55;
  const scale = 1 + b.z / 220;
  // Shadow on the grass.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + BALL_R - 1, BALL_R * (1 - Math.min(0.5, b.z / 300)), 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(b.x, b.y - lift);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, BALL_R * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#14101f';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#14101f';
  ctx.beginPath();
  ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  void t;
}

function drawHud(ctx, world) {
  const mins = Math.floor(world.clock / 60);
  const secs = Math.floor(world.clock % 60);
  const clock = `${mins}:${String(secs).padStart(2, '0')}`;
  const half = world.half === 1 ? 'BABAK 1' : 'BABAK 2';
  ctx.fillStyle = 'rgba(20,16,31,0.85)';
  roundRect(ctx, FIELD.width / 2 - 190, 66, 380, 34, 8);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`GAR ${world.score.home}  -  ${world.score.away} ELA`, FIELD.width / 2, 83);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.gold;
  ctx.textAlign = 'right';
  ctx.fillText(`${clock}  ·  ${half}`, FIELD.width / 2 - 200, 83);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('WASD gerak · Shift lari · Spasi tendang · X umpan · klik umpan · R ulang', 14, 700);
  ctx.textAlign = 'right';
  ctx.fillText('P jeda · M suara', FIELD.width - 14, 700);
}

function drawBanner(ctx, world) {
  if (!world.message) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, world.messageT);
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(20,16,31,0.9)';
  ctx.strokeText(world.message, FIELD.width / 2, 330);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(world.message, FIELD.width / 2, 330);
  ctx.restore();
}

function drawTitle(ctx, world, t) {
  ctx.fillStyle = 'rgba(20,16,31,0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('GOL SENJA', FIELD.width / 2, 250);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('Garuda Senja  vs  Elang Malam', FIELD.width / 2, 320);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Sepak bola 5 lawan 5 di lapangan kampung saat senja', FIELD.width / 2, 360);
  ctx.fillStyle = Math.sin(t * 4) > 0 ? PALETTE.text : PALETTE.muted;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Tekan Spasi untuk mulai  ·  WASD gerak  ·  X umpan  ·  klik untuk umpan', FIELD.width / 2, 430);
  void world;
}

function drawEnd(ctx, world) {
  ctx.fillStyle = 'rgba(20,16,31,0.7)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('PERTANDINGAN SELESAI', FIELD.width / 2, 240);
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`GAR ${world.score.home}  -  ${world.score.away} ELA`, FIELD.width / 2, 330);
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(world.message, FIELD.width / 2, 400);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Tekan R untuk main lagi', FIELD.width / 2, 460);
}

export function render(ctx, world, screen, t) {
  // Dusk sky.
  const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  sky.addColorStop(0, PALETTE.duskTop);
  sky.addColorStop(0.45, PALETTE.duskMid);
  sky.addColorStop(0.75, PALETTE.duskLow);
  sky.addColorStop(1, '#3a2a1c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Floodlights.
  ctx.fillStyle = 'rgba(255,240,200,0.9)';
  for (const fx of [120, 1160]) {
    ctx.fillRect(fx - 3, 66, 6, 34);
    ctx.beginPath();
    ctx.arc(fx, 64, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stands.
  ctx.fillStyle = PALETTE.stand;
  ctx.fillRect(0, 0, FIELD.width, 64);
  drawCrowd(ctx, world, t);
  drawPitch(ctx);
  drawGoal(ctx, 'left');
  drawGoal(ctx, 'right');
  const controlled = world.players[world.controlled];
  for (const p of world.players) {
    drawPlayer(ctx, p, screen === SCREEN_PLAY && p === controlled, t);
  }
  drawBall(ctx, world.ball, t);
  drawHud(ctx, world);
  // The goal banner must not bleed through the full-time screen.
  if (screen !== SCREEN_OVER) drawBanner(ctx, world);
  if (screen === SCREEN_TITLE) drawTitle(ctx, world, t);
  if (screen === SCREEN_OVER) drawEnd(ctx, world);
}
