// Staged screenshot scenes. Each one plays the real engine forward from a
// fixed seed for a fixed number of steps with a scripted pilot, then returns
// the state to render. Same seed, same frame, every time — no wall clock,
// no Math.random anywhere in the path.

import { newMatch, newPenalties, stepMatch, stepPenalties, STEP } from './world.js';
import { PITCH } from './config.js';
import { mulberry32 } from './rng.js';

const IDLE = { up: false, down: false, left: false, right: false, shoot: false, pass: false, sprint: false };

// Pilot that chases the ball, and shoots with a sweet-spot charge when close.
function pilotFor(state) {
  const me = state.players[state.controlled];
  const ball = state.ball;
  const input = { ...IDLE };
  if (state.phase !== 'play') return input;
  const hasBall = ball.owner === me;
  if (hasBall) {
    // Pass off when a defender closes in.
    const presser = state.players.find((p) => p.side !== me.side
      && Math.hypot(p.x - me.x, p.y - me.y) < 55);
    if (presser) { input.pass = true; return input; }
    const goalX = 1190;
    const d = Math.hypot(goalX - me.x, 240 - me.y);
    if (d < 240) {
      // Hold to charge into the sweet spot, then release.
      if (state.charge < 0.78) { input.shoot = true; }
      return input;
    }
    input.right = true;
    input.up = me.y > 240;
    input.down = me.y < 240;
    input.sprint = true;
    return input;
  }
  // Chase the ball.
  if (ball.x > me.x + 6) input.right = true;
  if (ball.x < me.x - 6) input.left = true;
  if (ball.y > me.y + 6) input.down = true;
  if (ball.y < me.y - 6) input.up = true;
  if (ball.owner && ball.owner.side === 0 && Math.hypot(ball.x - me.x, ball.y - me.y) > 200) {
    input.sprint = true;
  }
  return input;
}

function runSteps(state, steps, pilot) {
  const rand = mulberry32(state.seed + 77);
  for (let i = 0; i < steps; i += 1) {
    const input = pilot ? pilot(state) : { ...IDLE };
    stepMatch(state, input, STEP, rand);
    if (state.phase !== 'play') break;
  }
  return state;
}

// The cover: a goal being scored. Eko Ballers 2-1 up, 78th minute, the
// striker releases a sweet-spot power shot and the keeper dives as the ball
// flies for the top corner. The frame is frozen at the shot's release.
export function sceneGoal() {
  const state = newMatch(0, 2, 0, 20261207);
  state.score = [2, 1];
  state.clock = 103; // 78'
  state.commentary = 'TOP BINS 2-1 — 78\' — the keeper dives, the ball is already past him!';
  // Place the striker with the ball on the edge of the box, keeper set.
  const striker = state.players.find((p) => p.side === 0 && p.role === 'FW' && p.num === 4);
  striker.x = 950; striker.y = 200;
  state.ball.owner = striker;
  state.ball.x = striker.x + 16; state.ball.y = striker.y + 6;
  state.controlled = state.players.indexOf(striker);
  const keeper = state.players.find((p) => p.side === 1 && p.role === 'GK');
  keeper.x = 1176; keeper.y = 240;
  // A defender tracking back far from the striker, so no tackle interrupts
  // the charge; a teammate making the far-post run.
  const def = state.players.find((p) => p.side === 1 && p.role === 'DF');
  def.x = 1150; def.y = 350;
  const mate = state.players.find((p) => p.side === 0 && p.role === 'FW' && p.num === 5);
  mate.x = 1080; mate.y = 330;
  // Charge into the sweet spot and release: the ball is mid-flight, keeper diving.
  const rand = mulberry32(99);
  for (let i = 0; i < 47; i += 1) stepMatch(state, { ...IDLE, shoot: true }, STEP, rand);
  stepMatch(state, { ...IDLE }, STEP, rand); // release -> shoot
  // Let the ball fly a few steps so it is visibly in the air, keeper diving.
  for (let i = 0; i < 8; i += 1) stepMatch(state, { ...IDLE }, STEP, rand);
  state.commentary = 'TOP BINS 2-1 — 78\' — the keeper dives, the ball is already past him!';
  state.score = [2, 1];
  state.clock = 103;
  return state;
}

// Open play: mid-match, both teams up the pitch, ball loose in midfield.
export function scenePlay() {
  const state = newMatch(3, 1, 1, 4242);
  state.score = [1, 1];
  state.clock = 66; // 50'
  state.commentary = 'End to end at the Cage — Lekki Wave break, Yaba Flickers track back.';
  runSteps(state, 60 * 14, pilotFor);
  state.score = [1, 1];
  state.clock = 66;
  state.commentary = 'End to end at the Cage — Lekki Wave break, Yaba Flickers track back.';
  return state;
}

// Full-time: the final whistle state after a finished match.
export function sceneFulltime() {
  const state = newMatch(4, 0, 2, 777);
  state.score = [3, 2];
  state.clock = 120;
  state.phase = 'fulltime';
  state.scorer = { side: 0, name: 'Femi Adeyemi', minute: 88 };
  state.commentary = "Full-time! The street has its winner.";
  return state;
}

// Penalty shootout: the shooter is lining up the decisive kick.
export function scenePenalties() {
  const st = newPenalties(0, 5, 31337);
  st.kicks = [3, 3];
  st.taken = [4, 4];
  st.round = 5;
  st.aimX = PITCH.left + 24; st.aimY = PITCH.cy - 36;
  st.charge = 0.78;
  st.charging = true;
  st.commentary = 'Fifth kick, level at 3-3 — hold the charge, pick your corner...';
  return st;
}

export const SCENES = { goal: sceneGoal, play: scenePlay, fulltime: sceneFulltime, penalties: scenePenalties };
