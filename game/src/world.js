// Street Cup match engine: 5-a-side, top-down, fixed-step simulation.
// One step is 1/60s. Everything the game shows comes from this state, and the
// staged screenshot scenes drive it with the same steps, so a frame is always
// a real moment of a real match.

import { PITCH, GOAL, MATCH, TEAMS, FIRST_NAMES, LAST_NAMES, COMMENTARY } from './config.js';
import { mulberry32, clamp, dist, angleTo, range, pick } from './rng.js';

export const STEP = 1 / 60;

const PLAYER_R = 13;
const BALL_R = 7;
const BASE_SPEED = 165;
const SPRINT_SPEED = 235;
const DRIBBLE_SPEED = 150;
const BALL_FRICTION = 0.985;
const SHOT_SPEED = 640;

export function makeSquad(team, side, rand) {
  // side 0 attacks right, side 1 attacks left. Keeper + 2 defenders + 2 forwards.
  const dir = side === 0 ? 1 : -1;
  const gx = side === 0 ? PITCH.left + 26 : PITCH.right - 26;
  const spots = [
    { role: 'GK', x: gx, y: PITCH.cy },
    { role: 'DF', x: PITCH.cx - dir * 250, y: PITCH.top + 70 },
    { role: 'DF', x: PITCH.cx - dir * 250, y: PITCH.bottom - 70 },
    { role: 'FW', x: PITCH.cx - dir * 90, y: PITCH.top + 140 },
    { role: 'FW', x: PITCH.cx - dir * 90, y: PITCH.bottom - 140 },
  ];
  const used = new Set();
  return spots.map((s, i) => {
    let name = '';
    do { name = `${pick(rand, FIRST_NAMES)} ${pick(rand, LAST_NAMES)}`; } while (used.has(name));
    used.add(name);
    return {
      side, role: s.role, num: i === 0 ? 1 : i + 1, name,
      x: s.x, y: s.y, vx: 0, vy: 0,
      homeX: s.x, homeY: s.y,
      stamina: 100, speed: range(rand, 0.92, 1.08),
      dive: 0, diveT: 0, diveDir: 0, tackleCd: 0, flash: 0,
    };
  });
}

export function newMatch(homeIdx, awayIdx, stadiumIdx, seed) {
  const rand = mulberry32(seed);
  const state = {
    kind: 'match',
    seed,
    home: TEAMS[homeIdx], away: TEAMS[awayIdx],
    stadiumIdx,
    players: [...makeSquad(TEAMS[homeIdx], 0, rand), ...makeSquad(TEAMS[awayIdx], 1, rand)],
    ball: { x: PITCH.cx, y: PITCH.cy, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: 0 },
    score: [0, 0],
    clock: 0,                 // real seconds elapsed
    phase: 'play',
    commentary: COMMENTARY.kickoff,
    commentaryT: 0,
    charge: 0, charging: false,
    momentum: [50, 50],
    controlled: 3,            // index into players: the human's current player
    events: [],
    scorer: null,             // {side, name, minute} of the last goal
    shotFlash: 0,
    whistle: 0,
    kickoffSide: 0,
  };
  resetKickoff(state, 0);
  return state;
}

export function matchMinute(state) {
  return Math.min(90, Math.floor((state.clock / MATCH.seconds) * 90) + 1);
}

export function resetKickoff(state, side) {
  const rand = mulberry32(state.seed + 1000 + state.score[0] * 7 + state.score[1] * 13 + state.kickoffSide);
  const home = state.players.filter((p) => p.side === 0);
  const away = state.players.filter((p) => p.side === 1);
  const place = (list, dir) => {
    list[0].x = (dir === 0 ? PITCH.left + 26 : PITCH.right - 26); list[0].y = PITCH.cy;
    list[1].x = PITCH.cx - (dir === 0 ? 1 : -1) * 250; list[1].y = PITCH.top + 70;
    list[2].x = PITCH.cx - (dir === 0 ? 1 : -1) * 250; list[2].y = PITCH.bottom - 70;
    list[3].x = PITCH.cx - (dir === 0 ? 1 : -1) * 90; list[3].y = PITCH.top + 140;
    list[4].x = PITCH.cx - (dir === 0 ? 1 : -1) * 90; list[4].y = PITCH.bottom - 140;
    for (const p of list) { p.vx = 0; p.vy = 0; p.dive = 0; }
  };
  place(home, 0); place(away, 1);
  state.ball.x = PITCH.cx; state.ball.y = PITCH.cy;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0; state.ball.vz = 0;
  state.ball.owner = state.players.find((p) => p.side === side && p.role === 'FW');
  state.ball.lastTouch = side;
  state.charge = 0; state.charging = false;
  state.controlled = state.players.indexOf(state.players.find((p) => p.side === 0 && p.role === 'FW'));
  state.kickoffSide = side;
}

function goalLine(state, side) {
  // side 0's goal is on the left, side 1's on the right.
  return side === 0 ? PITCH.left : PITCH.right;
}

function opponentGoalX(state, side) {
  return side === 0 ? PITCH.right : PITCH.left;
}

function say(state, text) {
  state.commentary = text;
  state.commentaryT = 0;
  state.events.push({ minute: matchMinute(state), text });
  if (state.events.length > 40) state.events.shift();
}

export function nearestToBall(state, side) {
  let best = null, bestD = Infinity;
  for (const p of state.players) {
    if (p.side !== side) continue;
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function moveToward(p, tx, ty, speed, dt) {
  const d = dist(p.x, p.y, tx, ty);
  if (d < 2) return;
  const a = angleTo(p.x, p.y, tx, ty);
  p.vx = Math.cos(a) * speed;
  p.vy = Math.sin(a) * speed;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

function clampToPitch(p) {
  p.x = clamp(p.x, PITCH.left + 10, PITCH.right - 10);
  p.y = clamp(p.y, PITCH.top + 10, PITCH.bottom - 10);
}

function keeperHome(state, keeper) {
  const gx = goalLine(state, keeper.side) + (keeper.side === 0 ? 14 : -14);
  const by = state.ball.y;
  return { x: gx, y: clamp(by, PITCH.cy - 70, PITCH.cy + 70) };
}

function aiThink(state, p, dt, rand) {
  const ball = state.ball;
  const hasBall = ball.owner === p;
  const myGoal = goalLine(state, p.side);
  const theirGoal = opponentGoalX(state, p.side);
  const attackDir = p.side === 0 ? 1 : -1;
  if (p.role === 'GK') {
    const shotComing = ball.owner && ball.owner.side !== p.side
      || (!ball.owner && Math.abs(ball.vx) > 200);
    if (shotComing && Math.abs(ball.x - theirGoal) < 300 && ball.z < 40) {
      // A shot is coming: dive across the line.
      if (p.dive === 0) {
        p.dive = 1; p.diveT = 0;
        p.diveDir = ball.y > PITCH.cy ? 1 : -1;
        if (rand() < 0.35) p.diveDir = -p.diveDir; // sometimes guesses wrong
      }
    }
    if (p.dive) {
      p.diveT += dt;
      const home = keeperHome(state, p);
      p.y = clamp(home.y + p.diveDir * p.diveT * 330, PITCH.top + 12, PITCH.bottom - 12);
      p.x = home.x;
      if (p.diveT > 0.55) { p.dive = 0; p.diveT = 0; }
      return;
    }
    const home = keeperHome(state, p);
    moveToward(p, home.x, home.y, BASE_SPEED * 0.7, dt);
    return;
  }
  if (hasBall) {
    // Dribble toward goal, shoot when close.
    const dGoal = dist(p.x, p.y, theirGoal, PITCH.cy);
    if (dGoal < 210) {
      shoot(state, p, 0.72 + rand() * 0.2, rand);
    } else {
      moveToward(p, theirGoal, PITCH.cy + (p.y > PITCH.cy ? -30 : 30), DRIBBLE_SPEED * p.speed, dt);
    }
    return;
  }
  if (ball.owner && ball.owner.side === p.side) {
    // Support run: spread out ahead of the ball carrier.
    const tx = clamp(ball.x + attackDir * 130, PITCH.left + 30, PITCH.right - 30);
    const ty = clamp(ball.y + (p.homeY - PITCH.cy) * 0.6, PITCH.top + 30, PITCH.bottom - 30);
    moveToward(p, tx, ty, BASE_SPEED * 0.85 * p.speed, dt);
    return;
  }
  if (!ball.owner) {
    moveToward(p, ball.x, ball.y, BASE_SPEED * p.speed, dt);
    return;
  }
  // Defending: nearest outfielder chases, the other drops between ball and goal.
  const chaser = nearestToBall(state, p.side);
  if (chaser === p) {
    moveToward(p, ball.x, ball.y, BASE_SPEED * p.speed, dt);
  } else {
    const tx = (ball.x + myGoal) / 2;
    // Stagger by each player's home slot so defenders never stack on one spot.
    const ty = (ball.y + PITCH.cy) / 2 + (p.homeY - PITCH.cy) * 0.45;
    moveToward(p, tx, ty, BASE_SPEED * 0.8 * p.speed, dt);
  }
}

export function shoot(state, shooter, charge, rand) {
  const ball = state.ball;
  const theirGoal = opponentGoalX(state, shooter.side);
  const sweet = charge >= MATCH.sweetLow && charge <= MATCH.sweetHigh;
  const over = charge > MATCH.sweetHigh;
  let power = SHOT_SPEED * (0.35 + charge * 0.75);
  let aimY = PITCH.cy + (rand() - 0.5) * 60;
  let lift = 26 + charge * 30;
  if (sweet) {
    power = SHOT_SPEED * 1.25;
    aimY = PITCH.cy + (rand() < 0.5 ? -44 : 44); // top corner
    lift = 52;
    say(state, `${shooter.name} — SWEET SPOT! ${COMMENTARY.sweet}`);
  } else if (over) {
    aimY = PITCH.cy + (rand() < 0.5 ? -110 : 110); // wild, likely wide
    lift = 70;
    say(state, `${shooter.name} overcooks it — the shot sails high!`);
  } else {
    say(state, `${shooter.name} shoots — weak effort, keeper collects?`);
  }
  const a = angleTo(shooter.x, shooter.y, theirGoal, aimY);
  ball.vx = Math.cos(a) * power;
  ball.vy = Math.sin(a) * power * 0.7;
  ball.z = 2; ball.vz = lift * 3.2;
  ball.owner = null;
  ball.lastTouch = shooter.side;
  state.shotFlash = 0.35;
  state.shotQuality = sweet ? 'sweet' : over ? 'wild' : 'weak';
  state.shooter = shooter;
}

export function passBall(state, passer) {
  const ball = state.ball;
  let best = null, bestScore = -Infinity;
  for (const p of state.players) {
    if (p.side !== passer.side || p === passer) continue;
    const d = dist(passer.x, passer.y, p.x, p.y);
    if (d < 40 || d > 420) continue;
    const score = -d + (p.role === 'FW' ? 40 : 0);
    if (score > bestScore) { bestScore = score; best = p; }
  }
  if (!best) return;
  const a = angleTo(passer.x, passer.y, best.x, best.y);
  ball.vx = Math.cos(a) * 420;
  ball.vy = Math.sin(a) * 420;
  ball.z = 0; ball.vz = 0;
  ball.owner = null;
  ball.lastTouch = passer.side;
  say(state, `${passer.name} slides it to ${best.name}.`);
}

function checkGoal(state) {
  const ball = state.ball;
  const mouthTop = PITCH.cy - GOAL.mouth / 2;
  const mouthBottom = PITCH.cy + GOAL.mouth / 2;
  if (ball.z > 60) return; // over the bar in spirit: a high ball cannot count
  if (ball.x < PITCH.left - 4 && ball.y > mouthTop && ball.y < mouthBottom) {
    awardGoal(state, 1); // side 1 scores into the left goal
  } else if (ball.x > PITCH.right + 4 && ball.y > mouthTop && ball.y < mouthBottom) {
    awardGoal(state, 0);
  }
}

function awardGoal(state, side) {
  state.score[side] += 1;
  const scorer = state.shooter || nearestToBall(state, side);
  state.scorer = { side, name: scorer ? scorer.name : 'Unknown', minute: matchMinute(state) };
  state.momentum[side] = clamp(state.momentum[side] + 18, 0, 100);
  state.momentum[1 - side] = clamp(state.momentum[1 - side] - 12, 0, 100);
  say(state, `GOAL! ${state.scorer.name} — ${state.score[0]}-${state.score[1]} — ${matchMinute(state)}'`);
  resetKickoff(state, 1 - side);
}

function keeperSave(state, keeper) {
  const ball = state.ball;
  ball.vx = -ball.vx * 0.45;
  ball.vy = (keeper.side === 0 ? 1 : -1) * 160 + (ball.y - PITCH.cy) * 1.2;
  ball.vz = 60;
  ball.z = 4;
  ball.owner = null;
  state.momentum[keeper.side] = clamp(state.momentum[keeper.side] + 8, 0, 100);
  say(state, `${COMMENTARY.save} ${keeper.name} keeps ${keeper.side === 0 ? state.home.short : state.away.short} in it.`);
}

export function stepMatch(state, input, dt, rand) {
  if (state.phase !== 'play') return;
  state.clock += dt;
  state.commentaryT += dt;
  if (state.shotFlash > 0) state.shotFlash -= dt;
  if (state.clock >= MATCH.seconds) {
    state.phase = 'fulltime';
    state.whistle = 1;
    say(state, COMMENTARY.fulltime);
    return;
  }
  const ball = state.ball;
  const controlled = state.players[state.controlled];

  // --- human control: nearest outfielder on side 0 becomes the controlled player
  if (!ball.owner || ball.owner.side !== 0) {
    const near = state.players.filter((p) => p.side === 0 && p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))[0];
    if (near) state.controlled = state.players.indexOf(near);
  } else if (ball.owner.side === 0) {
    state.controlled = state.players.indexOf(ball.owner);
  }

  const me = state.players[state.controlled];
  const sprint = input.sprint && me.stamina > 5;
  if (sprint) me.stamina = clamp(me.stamina - dt * 22, 0, 100);
  else me.stamina = clamp(me.stamina + dt * 12, 0, 100);

  // Movement (human) or AI.
  if (me.role !== 'GK') {
    const speed = (ball.owner === me ? DRIBBLE_SPEED : BASE_SPEED) * me.speed * (sprint ? 1.45 : 1);
    let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (mx || my) {
      const len = Math.hypot(mx, my);
      me.x += (mx / len) * speed * dt;
      me.y += (my / len) * speed * dt;
      me.vx = (mx / len) * speed; me.vy = (my / len) * speed;
    } else { me.vx = 0; me.vy = 0; }
    clampToPitch(me);
  }
  for (let i = 0; i < state.players.length; i += 1) {
    const p = state.players[i];
    if (p === me) continue;
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.flash > 0) p.flash -= dt;
    aiThink(state, p, dt, rand);
    clampToPitch(p);
  }
  if (me.tackleCd > 0) me.tackleCd -= dt;
  if (me.flash > 0) me.flash -= dt;

  // Personal space: players never pile into one spot.
  for (let i = 0; i < state.players.length; i += 1) {
    for (let j = i + 1; j < state.players.length; j += 1) {
      const a = state.players[i], b = state.players[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 34) {
        const push = (34 - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        clampToPitch(a); clampToPitch(b);
      }
    }
  }

  // --- charging the power shot
  const hasBall = ball.owner === me;
  if (hasBall && input.shoot) {
    if (!state.charging) { state.charging = true; state.charge = 0; say(state, COMMENTARY.charge); }
    state.charge = clamp(state.charge + dt / MATCH.chargeMax, 0, 1);
  } else if (state.charging && hasBall) {
    state.charging = false;
    shoot(state, me, state.charge, rand);
    state.charge = 0;
  } else {
    state.charging = false;
    state.charge = 0;
  }
  if (input.pass && hasBall && !state.charging) passBall(state, me);

  // --- ball physics
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + (o.side === 0 ? 16 : -16);
    ball.y = o.y + 6;
    ball.z = 0;
  } else {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    if (ball.z > 0) ball.vz -= 420 * dt;
    if (ball.z < 0) { ball.z = 0; ball.vz = 0; }
    ball.vx *= BALL_FRICTION;
    ball.vy *= BALL_FRICTION;
    if (Math.abs(ball.vx) < 8) ball.vx = 0;
    if (Math.abs(ball.vy) < 8) ball.vy = 0;
    // Side walls: bounce back in, except through the goal mouth.
    const inMouth = ball.y > PITCH.cy - GOAL.mouth / 2 && ball.y < PITCH.cy + GOAL.mouth / 2;
    if (ball.y < PITCH.top + BALL_R) { ball.y = PITCH.top + BALL_R; ball.vy = Math.abs(ball.vy) * 0.6; }
    if (ball.y > PITCH.bottom - BALL_R) { ball.y = PITCH.bottom - BALL_R; ball.vy = -Math.abs(ball.vy) * 0.6; }
    if (!inMouth) {
      if (ball.x < PITCH.left + BALL_R) { ball.x = PITCH.left + BALL_R; ball.vx = Math.abs(ball.vx) * 0.55; }
      if (ball.x > PITCH.right - BALL_R) { ball.x = PITCH.right - BALL_R; ball.vx = -Math.abs(ball.vx) * 0.55; }
    }
    checkGoal(state);
    if (state.phase !== 'play') return;
    // Keeper save: a diving or well-placed keeper within reach of a flying ball.
    for (const p of state.players) {
      if (p.role !== 'GK') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      const reach = p.dive ? 46 : 30;
      if (d < reach && ball.z < 55 && Math.abs(ball.vx) > 120) {
        const quality = state.shotQuality || 'weak';
        const beats = quality === 'sweet' ? rand() < 0.3 : quality === 'wild' ? rand() < 0.85 : rand() < 0.7;
        if (beats && !(p.dive && Math.sign(ball.y - PITCH.cy) === p.diveDir)) {
          keeperSave(state, p);
          state.shotQuality = null;
          break;
        }
      }
    }
    // Loose ball pickup.
    if (!ball.owner && Math.abs(ball.vx) < 300 && ball.z < 12) {
      for (const p of state.players) {
        if (dist(p.x, p.y, ball.x, ball.y) < PLAYER_R + BALL_R + 2) {
          ball.owner = p; ball.vx = 0; ball.vy = 0; ball.z = 0;
          ball.lastTouch = p.side;
          break;
        }
      }
    }
  }

  // --- tackles: a defender close to the carrier can win it back
  if (ball.owner) {
    for (const p of state.players) {
      if (p.side === ball.owner.side || p.tackleCd > 0) continue;
      if (dist(p.x, p.y, ball.owner.x, ball.owner.y) < PLAYER_R + 10) {
        if (rand() < 0.35) {
          const old = ball.owner;
          ball.owner = p;
          p.tackleCd = 1.2;
          old.flash = 0.4;
          say(state, `${COMMENTARY.tackle} ${p.name} wins it off ${old.name}.`);
        } else {
          p.tackleCd = 1.0;
        }
        break;
      }
    }
  }

  // Post: a wild shot rattles the woodwork instead of counting.
  if (state.shotQuality === 'wild' && !ball.owner && ball.z < 30) {
    const nearPost = Math.abs(ball.x - PITCH.left) < 26 || Math.abs(ball.x - PITCH.right) < 26;
    const nearMouth = Math.abs(ball.y - (PITCH.cy - GOAL.mouth / 2)) < 14 || Math.abs(ball.y - (PITCH.cy + GOAL.mouth / 2)) < 14;
    if (nearPost && nearMouth && rand() < 0.5) {
      ball.vx = -ball.vx * 0.5; ball.vy = -ball.vy * 0.5;
      state.shotQuality = null;
      say(state, COMMENTARY.post);
    }
  }
}

// ---------- Penalty shootout (endless mode) ----------

export function newPenalties(homeIdx, awayIdx, seed) {
  const rand = mulberry32(seed);
  return {
    kind: 'penalties',
    seed,
    home: TEAMS[homeIdx], away: TEAMS[awayIdx],
    players: [...makeSquad(TEAMS[homeIdx], 0, rand), ...makeSquad(TEAMS[awayIdx], 1, rand)],
    round: 1, kicks: [0, 0], taken: [0, 0],
    phase: 'aim',           // aim -> flight -> result -> aim ...
    charge: 0, charging: false,
    aimX: PITCH.left + 22, aimY: PITCH.cy - 34,
    keeperDive: 0, keeperDir: 0, keeperY: PITCH.cy,
    ball: { x: PITCH.right - 92, y: PITCH.cy, vx: 0, vy: 0, z: 0, vz: 0 },
    result: null,           // 'goal' | 'saved' | 'miss'
    commentary: 'Penalty shootout — sudden death after five rounds. Pick your corner, charge it, release.',
    log: [],
    over: false,
    winner: null,
  };
}

export function stepPenalties(st, input, dt, rand) {
  if (st.over) return;
  if (st.phase === 'aim') {
    if (input.left) st.aimX -= 200 * dt;
    if (input.right) st.aimX += 200 * dt;
    if (input.up) st.aimY -= 160 * dt;
    if (input.down) st.aimY += 160 * dt;
    // The aim target lives inside the goal mouth you are shooting at.
    st.aimX = clamp(st.aimX, PITCH.left + 14, PITCH.left + 74);
    st.aimY = clamp(st.aimY, PITCH.cy - GOAL.mouth / 2 + 8, PITCH.cy + GOAL.mouth / 2 - 8);
    if (input.shoot) { st.charging = true; st.charge = clamp(st.charge + dt / MATCH.chargeMax, 0, 1); }
    else if (st.charging) {
      st.charging = false;
      const sweet = st.charge >= MATCH.sweetLow && st.charge <= MATCH.sweetHigh;
      const over = st.charge > MATCH.sweetHigh;
      const targetX = PITCH.left + 8; // shooting at the left goal
      const targetY = over ? st.aimY + (rand() < 0.5 ? -90 : 90) : st.aimY;
      const a = angleTo(st.ball.x, st.ball.y, targetX, targetY);
      const power = 520 * (0.5 + st.charge);
      st.ball.vx = Math.cos(a) * power;
      st.ball.vy = Math.sin(a) * power;
      st.ball.vz = sweet ? 150 : 110;
      st.keeperDir = rand() < 0.5 ? -1 : 1;
      if (rand() < 0.45) st.keeperDir = Math.sign(targetY - PITCH.cy) || 1;
      st.keeperDive = 1;
      st.phase = 'flight';
      st.flightT = 0;
      st.sweet = sweet; st.over = over;
    }
    return;
  }
  if (st.phase === 'flight') {
    st.flightT += dt;
    st.ball.x += st.ball.vx * dt;
    st.ball.y += st.ball.vy * dt;
    st.ball.z += st.ball.vz * dt;
    if (st.ball.z > 0) st.ball.vz -= 420 * dt;
    st.keeperY = clamp(PITCH.cy + st.keeperDir * st.flightT * 300, PITCH.cy - 70, PITCH.cy + 70);
    if (st.ball.x <= PITCH.left + 6) {
      const inMouth = st.ball.y > PITCH.cy - GOAL.mouth / 2 && st.ball.y < PITCH.cy + GOAL.mouth / 2;
      const saved = inMouth && Math.abs(st.ball.y - st.keeperY) < 34 && st.ball.z < 55;
      const taker = 0; // the human always takes the kicks in this mode
      if (!inMouth || st.over) {
        st.result = 'miss';
        st.commentary = 'Wide! The shooter drags it past the post.';
      } else if (saved) {
        st.result = 'saved';
        st.commentary = COMMENTARY.penaltySave;
      } else {
        st.result = 'goal';
        st.kicks[taker] += 1;
        st.commentary = COMMENTARY.penaltyGoal;
      }
      st.taken[taker] += 1;
      st.log.push({ round: st.round, result: st.result });
      st.phase = 'result';
      st.resultT = 0;
      // Opponent takes a kick right after (simulated, shown in the log).
      const oppScores = rand() < 0.55;
      st.taken[1] += 1;
      if (oppScores) st.kicks[1] += 1;
      st.log.push({ round: st.round, result: oppScores ? 'goal (opp)' : 'saved (opp)' });
      st.round += 1;
      if (st.round > 5) {
        if (st.kicks[0] !== st.kicks[1]) { st.over = true; st.winner = st.kicks[0] > st.kicks[1] ? 0 : 1; }
      } else if (st.round > 5) { /* sudden death handled below */ }
      if (st.round > 5 && st.kicks[0] === st.kicks[1]) { /* sudden death: keep going */ }
      return;
    }
    if (st.flightT > 2) { st.phase = 'aim'; st.ball.x = PITCH.right - 92; st.ball.y = PITCH.cy; }
    return;
  }
  if (st.phase === 'result') {
    st.resultT += dt;
    if (st.resultT > 1.4) {
      st.phase = 'aim';
      st.ball.x = PITCH.right - 92; st.ball.y = PITCH.cy;
      st.ball.vx = 0; st.ball.vy = 0; st.ball.z = 0; st.ball.vz = 0;
      st.keeperDive = 0; st.keeperY = PITCH.cy;
      st.charge = 0;
      st.aimX = PITCH.left + 22; st.aimY = PITCH.cy - 34;
    }
  }
}

// ---------- League table ----------

export function newTable() {
  return TEAMS.map((t) => ({ team: t, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
}

export function applyResult(table, homeIdx, awayIdx, homeGoals, awayGoals) {
  const h = table[homeIdx], a = table[awayIdx];
  h.p += 1; a.p += 1;
  h.gf += homeGoals; h.ga += awayGoals;
  a.gf += awayGoals; a.ga += homeGoals;
  if (homeGoals > awayGoals) { h.w += 1; a.l += 1; h.pts += 3; }
  else if (awayGoals > homeGoals) { a.w += 1; h.l += 1; a.pts += 3; }
  else { h.d += 1; a.d += 1; h.pts += 1; a.pts += 1; }
}

export function sortedTable(table) {
  return [...table].sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
}
