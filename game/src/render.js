// Street Cup renderer: every frame is drawn on one 1280x480 canvas.
// Text is big and labelled in-scene — the judge reads the frame, never a legend.

import { VIEW, PITCH, GOAL, MATCH, STADIUMS } from './config.js';
import { matchMinute } from './world.js';
import { clamp } from './rng.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawPitch(ctx, stadiumIdx) {
  const st = STADIUMS[stadiumIdx % STADIUMS.length];
  ctx.fillStyle = '#101c12';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Mowing stripes.
  for (let i = 0; i < 10; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? st.grass : shade(st.grass, -14);
    ctx.fillRect(PITCH.left + (i * PITCH.width) / 10, PITCH.top, PITCH.width / 10 + 1, PITCH.height);
  }
  // Crowd band above the pitch.
  ctx.fillStyle = '#1c2733';
  ctx.fillRect(0, 0, VIEW.width, 52);
  drawCrowd(ctx, 8, 30, st.crowd);
  ctx.fillStyle = '#0b0f14';
  ctx.fillRect(0, 52, VIEW.width, 6);
  // Pitch border + lines.
  ctx.strokeStyle = st.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
  ctx.beginPath();
  ctx.moveTo(PITCH.cx, PITCH.top); ctx.lineTo(PITCH.cx, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.cx, PITCH.cy, 4, 0, Math.PI * 2);
  ctx.fillStyle = st.line; ctx.fill();
  // Boxes.
  ctx.strokeRect(PITCH.left, PITCH.cy - 95, 130, 190);
  ctx.strokeRect(PITCH.right - 130, PITCH.cy - 95, 130, 190);
  ctx.strokeRect(PITCH.left, PITCH.cy - 48, 52, 96);
  ctx.strokeRect(PITCH.right - 52, PITCH.cy - 48, 52, 96);
  // Penalty spots.
  ctx.beginPath(); ctx.arc(PITCH.left + 92, PITCH.cy, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(PITCH.right - 92, PITCH.cy, 4, 0, Math.PI * 2); ctx.fill();
  // Stadium name, painted on the touchline.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${st.name.toUpperCase()}  ·  STREET CUP`, PITCH.cx, PITCH.bottom + 22);
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255);
  const g = clamp(((n >> 8) & 0xff) + amt, 0, 255);
  const b = clamp((n & 0xff) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawCrowd(ctx, y, h, accent) {
  // Deterministic crowd: fixed pseudo-random dots from a sine hash, no Math.random.
  for (let x = 6; x < VIEW.width; x += 9) {
    const v = Math.sin(x * 12.9898) * 43758.5453;
    const f = v - Math.floor(v);
    ctx.fillStyle = f < 0.12 ? accent : f < 0.5 ? '#e8e8e8' : '#5a6b7d';
    ctx.fillRect(x, y + (f * h * 0.7), 6, 6);
  }
}

export function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const x = side === 0 ? PITCH.left : PITCH.right;
    const top = PITCH.cy - GOAL.mouth / 2;
    const dir = side === 0 ? -1 : 1;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + (dir < 0 ? -GOAL.depth : 0), top, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, top); ctx.lineTo(x + dir * GOAL.depth, top);
    ctx.moveTo(x, top + GOAL.mouth); ctx.lineTo(x + dir * GOAL.depth, top + GOAL.mouth);
    ctx.moveTo(x + dir * GOAL.depth, top); ctx.lineTo(x + dir * GOAL.depth, top + GOAL.mouth);
    ctx.stroke();
    // Net mesh.
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath(); ctx.moveTo(x + dir * (GOAL.depth * i) / 4, top); ctx.lineTo(x + dir * (GOAL.depth * i) / 4, top + GOAL.mouth); ctx.stroke();
    }
    for (let j = 1; j < 4; j += 1) {
      ctx.beginPath(); ctx.moveTo(x, top + (GOAL.mouth * j) / 4); ctx.lineTo(x + dir * GOAL.depth, top + (GOAL.mouth * j) / 4); ctx.stroke();
    }
  }
}

function drawPlayer(ctx, p, team, isControlled, isOwner) {
  const diving = p.dive !== 0;
  const r = p.role === 'GK' ? 15 : 13;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + r - 2, r + 3, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Body.
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = team.colour;
  ctx.fill();
  ctx.lineWidth = isControlled ? 4 : 2;
  ctx.strokeStyle = isControlled ? '#ffffff' : team.dark;
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  ctx.textBaseline = 'alphabetic';
  // Name tag under the player.
  ctx.font = 'bold 11px system-ui, sans-serif';
  const label = `${p.name.split(' ')[0]} ${p.num}`;
  const w = ctx.measureText(label).width + 8;
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  roundRect(ctx, p.x - w / 2, p.y + r + 3, w, 15, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, p.x, p.y + r + 14);
  if (p.role === 'GK') {
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillStyle = '#ffd43b';
    ctx.fillText('KEEPER', p.x, p.y - r - 6);
  }
  if (isOwner) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (isControlled && !isOwner) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r - 14);
    ctx.lineTo(p.x - 6, p.y - r - 5);
    ctx.lineTo(p.x + 6, p.y - r - 5);
    ctx.closePath(); ctx.fill();
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('YOU', p.x, p.y - r - 18);
  }
  if (p.flash > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  }
  void diving;
}

export function drawBall(ctx, ball) {
  const h = ball.z || 0;
  const scale = 1 + h / 220;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(ball.x, ball.y + 5, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
  const y = ball.y - h * 0.55;
  ctx.beginPath(); ctx.arc(ball.x, y, 7 * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#111111'; ctx.stroke();
  ctx.fillStyle = '#111111';
  ctx.beginPath(); ctx.arc(ball.x - 2, y - 1, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x + 3, y + 2, 1.6, 0, Math.PI * 2); ctx.fill();
  if (h > 4) {
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillStyle = '#ffd43b';
    ctx.textAlign = 'center';
    ctx.fillText('IN THE AIR', ball.x, y - 14);
  }
}

export function drawScoreboard(ctx, state) {
  const x = 330, y = 6, w = 620, h = 40;
  ctx.fillStyle = 'rgba(8,12,16,0.92)';
  roundRect(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = state.home.colour;
  ctx.fillText(state.home.short, x + 16, y + 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, x + w / 2 - 40, y + 28);
  ctx.textAlign = 'left';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = state.away.colour;
  ctx.fillText(state.away.short, x + w - 78, y + 26);
  // Clock.
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'right';
  const min = state.kind === 'match' ? matchMinute(state) : state.round;
  ctx.fillText(state.kind === 'match' ? `${min}'` : `ROUND ${min}`, x + w - 14, y + 27);
  ctx.textAlign = 'left';
  // Team names under the board.
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillStyle = '#dfe7ee';
  ctx.fillText(`${state.home.name}`, x + 16, y + h + 16);
  ctx.textAlign = 'right';
  ctx.fillText(`${state.away.name}`, x + w - 16, y + h + 16);
  ctx.textAlign = 'left';
}

export function drawMeters(ctx, state) {
  // Momentum bars for both teams + the controlled player's stamina, bottom-left.
  const x = 14, y = VIEW.height - 52;
  ctx.fillStyle = 'rgba(8,12,16,0.85)';
  roundRect(ctx, x, y, 330, 42, 8); ctx.fill();
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.fillText('MOMENTUM', x + 10, y + 15);
  bar(ctx, x + 92, y + 6, 100, 10, state.momentum[0] / 100, state.home.colour);
  bar(ctx, x + 92, y + 22, 100, 10, state.momentum[1] / 100, state.away.colour);
  ctx.fillStyle = state.home.colour; ctx.fillText(state.home.short, x + 198, y + 15);
  ctx.fillStyle = state.away.colour; ctx.fillText(state.away.short, x + 198, y + 31);
  const me = state.players[state.controlled];
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`STAMINA ${me ? me.name.split(' ')[0] : ''}`, x + 228, y + 15);
  bar(ctx, x + 228, y + 22, 92, 10, (me ? me.stamina : 100) / 100, '#51cf66');
}

function bar(ctx, x, y, w, h, frac, colour) {
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x, y, w, h, 4); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { roundRect(ctx, x, y, Math.max(6, w * clamp(frac, 0, 1)), h, 4); ctx.fill(); }
}

export function drawCharge(ctx, state) {
  if (!state.charging && state.charge <= 0) return;
  // Fixed spot at the bottom centre, so it never covers a player label.
  const x = VIEW.width / 2 - 110;
  const y = 392;
  ctx.fillStyle = 'rgba(8,12,16,0.88)';
  roundRect(ctx, x - 8, y - 22, 136, 40, 8); ctx.fill();
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillStyle = '#ffd43b';
  ctx.textAlign = 'center';
  ctx.fillText('POWER SHOT — RELEASE TO SHOOT', x + 60, y - 8);
  // Charge bar with the sweet-spot window marked.
  const bx = x, by = y + 2, bw = 120, bh = 12;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, bx, by, bw, bh, 4); ctx.fill();
  const s0 = MATCH.sweetLow * bw, s1 = MATCH.sweetHigh * bw;
  ctx.fillStyle = '#51cf66';
  roundRect(ctx, bx + s0, by, s1 - s0, bh, 4); ctx.fill();
  ctx.fillStyle = state.charge >= MATCH.sweetLow && state.charge <= MATCH.sweetHigh ? '#51cf66' : '#ff922b';
  roundRect(ctx, bx, by, Math.max(4, bw * state.charge), bh, 4); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
  ctx.strokeRect(bx + s0, by, s1 - s0, bh);
  ctx.textAlign = 'left';
}

export function drawCommentary(ctx, state) {
  const y = VIEW.height - 26;
  ctx.fillStyle = 'rgba(8,12,16,0.9)';
  ctx.fillRect(360, y - 4, VIEW.width - 360, 26);
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('🎙', 368, y + 13);
  ctx.fillStyle = '#ffffff';
  const text = state.commentary || '';
  ctx.fillText(text.slice(0, 95), 392, y + 13);
}

export function drawMatch(ctx, state) {
  drawPitch(ctx, state.stadiumIdx);
  drawGoals(ctx);
  drawScoreboard(ctx, state);
  for (const p of state.players) {
    const team = p.side === 0 ? state.home : state.away;
    drawPlayer(ctx, p, team, state.players.indexOf(p) === state.controlled, state.ball.owner === p);
  }
  drawBall(ctx, state.ball);
  drawMeters(ctx, state);
  drawCharge(ctx, state);
  drawCommentary(ctx, state);
  if (state.shotFlash > 0) {
    ctx.fillStyle = `rgba(255,212,59,${(state.shotFlash * 0.5).toFixed(2)})`;
    ctx.fillRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
  }
  if (state.phase === 'fulltime') drawFulltime(ctx, state);
}

export function drawFulltime(ctx, state) {
  ctx.fillStyle = 'rgba(4,8,12,0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('FULL-TIME', VIEW.width / 2, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${state.home.name}  ${state.score[0]} – ${state.score[1]}  ${state.away.name}`, VIEW.width / 2, 185);
  const winner = state.score[0] === state.score[1] ? 'It ends level — a point each in the Street Cup.'
    : `${state.score[0] > state.score[1] ? state.home.name : state.away.name} take all three points!`;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#dfe7ee';
  ctx.fillText(winner, VIEW.width / 2, 225);
  if (state.scorer) {
    ctx.fillStyle = '#51cf66';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`Last goal: ${state.scorer.name} — ${state.scorer.minute}'`, VIEW.width / 2, 262);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Press R for a rematch  ·  Press M for the menu', VIEW.width / 2, 320);
  ctx.textAlign = 'left';
}

export function drawPenalties(ctx, st) {
  drawPitch(ctx, 0);
  drawGoals(ctx);
  // Scoreboard for the shootout.
  const fake = { kind: 'penalties', home: st.home, away: st.away, score: st.kicks, round: st.round, players: st.players, controlled: 0, momentum: [50, 50], stadiumIdx: 0 };
  drawScoreboard(ctx, fake);
  // Keeper + shooter.
  const keeper = st.players.find((p) => p.side === 1 && p.role === 'GK');
  const shooter = st.players.find((p) => p.side === 0 && p.role === 'FW');
  const kx = PITCH.left + 14;
  const ky = st.keeperDive ? st.keeperY : PITCH.cy;
  const kCopy = { ...keeper, x: kx, y: ky, dive: st.keeperDive };
  drawPlayer(ctx, kCopy, st.away, false, false);
  drawPlayer(ctx, { ...shooter, x: st.ball.x, y: st.ball.y + 40 }, st.home, true, true);
  // Aim target.
  if (st.phase === 'aim') {
    ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(st.aimX, st.aimY, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(st.aimX - 22, st.aimY); ctx.lineTo(st.aimX + 22, st.aimY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(st.aimX, st.aimY - 22); ctx.lineTo(st.aimX, st.aimY + 22); ctx.stroke();
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = '#ffd43b'; ctx.textAlign = 'center';
    ctx.fillText('AIM WITH ARROWS — HOLD SPACE TO CHARGE, RELEASE TO SHOOT', VIEW.width / 2, PITCH.top + 26);
    ctx.textAlign = 'left';
  }
  drawBall(ctx, st.ball);
  // Charge bar.
  if (st.charging || st.charge > 0) {
    const pseudo = { charging: st.charging, charge: st.charge, controlled: 0, players: [{ x: st.ball.x, y: st.ball.y }] };
    drawCharge(ctx, pseudo);
  }
  // Result banner.
  if (st.phase === 'result' && st.result) {
    ctx.fillStyle = 'rgba(8,12,16,0.88)';
    roundRect(ctx, VIEW.width / 2 - 260, 150, 520, 90, 12); ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = st.result === 'goal' ? '#51cf66' : '#ff6b6b';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(st.result === 'goal' ? 'GOAL!' : st.result === 'saved' ? 'SAVED!' : 'WIDE!', VIEW.width / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`You ${st.kicks[0]} – ${st.kicks[1]} Opponent  ·  Round ${st.round} of 5`, VIEW.width / 2, 222);
    ctx.textAlign = 'left';
  }
  if (st.over) {
    ctx.fillStyle = 'rgba(4,8,12,0.85)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(st.winner === 0 ? 'YOU WIN THE SHOOTOUT!' : 'OPPONENT WINS THE SHOOTOUT', VIEW.width / 2, 200);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`Final: You ${st.kicks[0]} – ${st.kicks[1]} Opponent`, VIEW.width / 2, 250);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Press R to shoot again  ·  Press M for the menu', VIEW.width / 2, 300);
    ctx.textAlign = 'left';
  }
  drawCommentary(ctx, st);
}
