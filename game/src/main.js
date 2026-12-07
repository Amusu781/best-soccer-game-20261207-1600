// Street Cup — entry point. Menu, team select, league table, match, cup and
// penalty shootout, all drawn on one canvas. ?shot=goal|play|fulltime|
// penalties renders one staged frame for the dossier; ?selftest=1 plays a
// whole match headlessly and reports the result in the page.

import { VIEW, TEAMS, STADIUMS, MATCH } from './config.js';
import { mulberry32, clamp } from './rng.js';
import { newMatch, newPenalties, stepMatch, stepPenalties, newTable, applyResult, sortedTable, matchMinute, STEP } from './world.js';
import { drawMatch, drawPenalties, drawFulltime } from './render.js';
import { createInput, attachInput, consumePress } from './input.js';
import { SCENES } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const input = createInput();
attachInput(input, canvas);

const app = {
  screen: 'menu',          // menu | select | table | match | penalties
  mode: 'league',          // league | cup | penalties
  teamIdx: 0,
  stadiumIdx: 0,
  oppIdx: 1,
  match: null,
  pens: null,
  table: newTable(),
  cupRound: 0,             // 0 QF, 1 SF, 2 Final
  cupAlive: true,
  played: 0,
  selectRow: 0,
  demo: null,              // attract-mode pilot match behind the menu
  rand: mulberry32(20261207),
};

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

// ---------- tiny synth: whistle, kick thump, goal cheer (no audio files) ----------
let audioCtx = null;
function beep(freq, dur, type, gain) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.08, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch { /* sound is optional */ }
}
function whistle() { beep(2200, 0.25, 'square', 0.05); setTimeout(() => beep(2200, 0.4, 'square', 0.05), 300); }

// ---------- match flow ----------
function startMatch(homeIdx, awayIdx, stadiumIdx, seed) {
  app.match = newMatch(homeIdx, awayIdx, stadiumIdx, seed);
  app.screen = 'match';
  app.played += 1;
  announce(`${TEAMS[homeIdx].name} versus ${TEAMS[awayIdx].name}. Kick-off!`);
  whistle();
}

function startPenalties(homeIdx, awayIdx, seed) {
  app.pens = newPenalties(homeIdx, awayIdx, seed);
  app.screen = 'penalties';
  announce('Penalty shootout. Aim with the arrow keys, hold Space to charge, release to shoot.');
}

function nextOpponent() {
  // League: cycle the other seven teams in order. Cup: fixed bracket order.
  if (app.mode === 'cup') {
    const bracket = [3, 5, 1];
    return bracket[app.cupRound] ?? 1;
  }
  return (app.teamIdx + 1 + app.played) % TEAMS.length === app.teamIdx
    ? (app.teamIdx + 2 + app.played) % TEAMS.length
    : (app.teamIdx + 1 + app.played) % TEAMS.length;
}

function finishMatch() {
  const m = app.match;
  if (!m) return;
  const homeIdx = TEAMS.indexOf(m.home);
  const awayIdx = TEAMS.indexOf(m.away);
  if (app.mode === 'league') applyResult(app.table, homeIdx, awayIdx, m.score[0], m.score[1]);
  if (app.mode === 'cup') {
    if (m.score[0] > m.score[1]) {
      app.cupRound += 1;
      if (app.cupRound > 2) { app.cupAlive = false; }
    } else {
      app.cupAlive = false;
    }
  }
  whistle();
  announce(`Full-time: ${m.home.name} ${m.score[0]} – ${m.score[1]} ${m.away.name}. Press R for a rematch, M for the menu.`);
}

// ---------- menu / select / table drawing ----------
function drawPanel(x, y, w, h) {
  ctx.fillStyle = 'rgba(8,12,16,0.92)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawMenu() {
  ctx.fillStyle = '#0d1b12';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Painted pitch stripes behind the title.
  for (let i = 0; i < 8; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#1d7a33' : '#17632a';
    ctx.fillRect(0, i * 60, VIEW.width, 60);
  }
  ctx.fillStyle = 'rgba(4,8,12,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('STREET CUP', VIEW.width / 2, 120);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('8 teams, 3 stadiums, 1 charged shot — hold, release, top bins', VIEW.width / 2, 158);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#dfe7ee';
  ctx.fillText('5-a-side street soccer from Lagos. Charge the power shot into the green window', VIEW.width / 2, 188);
  ctx.fillText('and the keeper cannot reach the top corner. League, cup, or endless penalties.', VIEW.width / 2, 210);
  drawPanel(440, 240, 400, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('1 — LEAGUE  (8 teams, play them all)', VIEW.width / 2, 282);
  ctx.fillText('2 — CUP  (knockout: QF, SF, Final)', VIEW.width / 2, 316);
  ctx.fillText('3 — PENALTIES  (endless shootout)', VIEW.width / 2, 350);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#ffd43b';
  ctx.fillText('Move: WASD / arrows · Charge shot: hold SPACE · Pass: X · Sprint: SHIFT', VIEW.width / 2, 420);
  ctx.fillStyle = '#dfe7ee';
  ctx.fillText('Click the pitch to pass toward the mouse. A match lasts 2 minutes — shown as 90′.', VIEW.width / 2, 444);
  ctx.textAlign = 'left';
}

function drawSelect() {
  ctx.fillStyle = '#0d1b12';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`Pick your team — ${app.mode.toUpperCase()} MODE`, VIEW.width / 2, 60);
  ctx.fillStyle = '#dfe7ee';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Arrow keys or click to choose · Enter to kick off', VIEW.width / 2, 88);
  const cols = 4, rows = 2, cw = 280, ch = 130, ox = 80, oy = 120;
  TEAMS.forEach((t, i) => {
    const cx = ox + (i % cols) * cw;
    const cy = oy + Math.floor(i / cols) * ch;
    const sel = i === app.selectRow;
    drawPanel(cx, cy, cw - 16, ch - 16);
    if (sel) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(cx, cy, cw - 16, ch - 16, 12); ctx.stroke();
    }
    ctx.fillStyle = t.colour;
    ctx.beginPath(); ctx.arc(cx + 34, cy + 34, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(t.short, cx + 34, cy + 39);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(t.name, cx + 68, cy + 32);
    ctx.fillStyle = '#b8c4cf';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(t.home, cx + 68, cy + 56);
    ctx.fillText(`Stadium ${1 + (i % 3)} of 3`, cx + 68, cy + 80);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(`Stadium: ${STADIUMS[app.stadiumIdx].name} — press S to change`, VIEW.width / 2, 420);
  ctx.textAlign = 'left';
}

function drawTable() {
  ctx.fillStyle = '#0d1b12';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('STREET CUP — LEAGUE TABLE', VIEW.width / 2, 56);
  const rows = sortedTable(app.table);
  const x = 240, y0 = 96, rh = 34;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#b8c4cf';
  ctx.textAlign = 'left';
  ctx.fillText('#', x, y0);
  ctx.fillText('TEAM', x + 40, y0);
  ctx.fillText('P', x + 420, y0);
  ctx.fillText('W', x + 470, y0);
  ctx.fillText('D', x + 520, y0);
  ctx.fillText('L', x + 570, y0);
  ctx.fillText('GD', x + 620, y0);
  ctx.fillText('PTS', x + 690, y0);
  rows.forEach((r, i) => {
    const y = y0 + (i + 1) * rh;
    const mine = TEAMS.indexOf(r.team) === app.teamIdx;
    if (mine) { ctx.fillStyle = 'rgba(255,212,59,0.16)'; ctx.fillRect(x - 12, y - 22, 780, rh); }
    ctx.fillStyle = mine ? '#ffd43b' : '#ffffff';
    ctx.font = (mine ? 'bold ' : '') + '17px system-ui, sans-serif';
    ctx.fillText(String(i + 1), x, y);
    ctx.fillStyle = r.team.colour;
    ctx.beginPath(); ctx.arc(x + 28, y - 5, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = mine ? '#ffd43b' : '#ffffff';
    ctx.fillText(r.team.name + (mine ? '  (YOU)' : ''), x + 44, y);
    ctx.fillText(String(r.p), x + 420, y);
    ctx.fillText(String(r.w), x + 470, y);
    ctx.fillText(String(r.d), x + 520, y);
    ctx.fillText(String(r.l), x + 570, y);
    ctx.fillText(String(r.gf - r.ga), x + 620, y);
    ctx.fillText(String(r.pts), x + 690, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('Press N for your next league match  ·  Press M for the menu', VIEW.width / 2, 440);
  ctx.textAlign = 'left';
}

// ---------- frame loop ----------
let last = performance.now();
let finished = false;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (app.screen === 'menu') {
    if (consumePress(input, 'Digit1')) { app.mode = 'league'; app.screen = 'select'; }
    if (consumePress(input, 'Digit2')) { app.mode = 'cup'; app.cupRound = 0; app.cupAlive = true; app.screen = 'select'; }
    if (consumePress(input, 'Digit3')) { app.mode = 'penalties'; app.screen = 'select'; }
    drawMenu();
  } else if (app.screen === 'select') {
    if (consumePress(input, 'ArrowUp')) app.selectRow = (app.selectRow + 4) % 8;
    if (consumePress(input, 'ArrowDown')) app.selectRow = (app.selectRow + 4) % 8;
    if (consumePress(input, 'ArrowLeft')) app.selectRow = (app.selectRow + 7) % 8;
    if (consumePress(input, 'ArrowRight')) app.selectRow = (app.selectRow + 1) % 8;
    if (consumePress(input, 'KeyS')) app.stadiumIdx = (app.stadiumIdx + 1) % STADIUMS.length;
    if (consumePress(input, 'Enter')) {
      app.teamIdx = app.selectRow;
      app.oppIdx = nextOpponent();
      if (app.mode === 'penalties') startPenalties(app.teamIdx, app.oppIdx, 1000 + app.played * 31);
      else startMatch(app.teamIdx, app.oppIdx, app.stadiumIdx, 5000 + app.played * 97);
    }
    if (consumePress(input, 'KeyM')) app.screen = 'menu';
    drawSelect();
  } else if (app.screen === 'table') {
    if (consumePress(input, 'KeyN')) {
      app.oppIdx = nextOpponent();
      startMatch(app.teamIdx, app.oppIdx, app.stadiumIdx, 5000 + app.played * 97);
    }
    if (consumePress(input, 'KeyM')) app.screen = 'menu';
    drawTable();
  } else if (app.screen === 'match' && app.match) {
    const m = app.match;
    const wasPlaying = m.phase === 'play';
    stepMatch(m, input, dt, app.rand);
    if (wasPlaying && m.phase === 'fulltime' && !finished) {
      finished = true;
      finishMatch();
    }
    drawMatch(ctx, m);
    if (m.phase === 'fulltime') {
      if (consumePress(input, 'KeyR')) {
        finished = false;
        startMatch(TEAMS.indexOf(m.home), TEAMS.indexOf(m.away), app.stadiumIdx, 5000 + app.played * 97);
      }
      if (consumePress(input, 'KeyM')) { finished = false; app.screen = app.mode === 'league' ? 'table' : 'menu'; }
    }
  } else if (app.screen === 'penalties' && app.pens) {
    stepPenalties(app.pens, input, dt, app.rand);
    drawPenalties(ctx, app.pens);
    if (consumePress(input, 'KeyR')) startPenalties(app.teamIdx, app.oppIdx, 1000 + app.played * 31);
    if (consumePress(input, 'KeyM')) app.screen = 'menu';
  }
  requestAnimationFrame(frame);
}

// ---------- staged screenshot frame ----------
const shot = params.get('shot');
if (shot && SCENES[shot]) {
  const scene = SCENES[shot]();
  if (scene.kind === 'penalties') drawPenalties(ctx, scene);
  else drawMatch(ctx, scene);
  announce(`Street Cup staged frame: ${shot}.`);
} else if (params.get('selftest') === '1') {
  // Headless check: play a whole match with the pilot, then a shootout round.
  const result = selfTest();
  const pre = document.createElement('pre');
  pre.id = 'selftest-result';
  pre.textContent = result;
  document.body.appendChild(pre);
  announce(result);
} else {
  requestAnimationFrame(frame);
}

function selfTest() {
  const lines = [];
  try {
    const rand = mulberry32(60606);
    const m = newMatch(0, 2, 0, 60606);
    const pilot = (st) => {
      const me = st.players[st.controlled];
      const b = st.ball;
      const inp = { up: false, down: false, left: false, right: false, shoot: false, pass: false, sprint: false };
      if (st.phase !== 'play') return inp;
      if (b.owner === me) {
        if (Math.hypot(1190 - me.x, 240 - me.y) < 240) {
          if (st.charge < 0.78) inp.shoot = true;
        } else { inp.right = true; inp.sprint = true; }
      } else {
        if (b.x > me.x) inp.right = true;
        if (b.x < me.x) inp.left = true;
        if (b.y > me.y) inp.down = true;
        if (b.y < me.y) inp.up = true;
      }
      return inp;
    };
    let steps = 0;
    while (m.phase === 'play' && steps < MATCH.seconds * 60 + 60) {
      stepMatch(m, pilot(m), STEP, rand);
      steps += 1;
    }
    lines.push(`match: phase=${m.phase} steps=${steps} score=${m.score[0]}-${m.score[1]} minute=${matchMinute(m)} events=${m.events.length}`);
    if (m.phase !== 'fulltime') throw new Error('match never reached full-time');
    const pens = newPenalties(0, 5, 777);
    const prand = mulberry32(778);
    let psteps = 0;
    while (!pens.over && psteps < 60 * 120) {
      const inp = { up: false, down: false, left: false, right: false, shoot: pens.phase === 'aim' && pens.charge < 0.78, pass: false, sprint: false };
      stepPenalties(pens, inp, STEP, prand);
      psteps += 1;
    }
    lines.push(`penalties: over=${pens.over} kicks=${pens.kicks[0]}-${pens.kicks[1]} steps=${psteps}`);
    if (!pens.over) throw new Error('shootout never finished');
    const table = newTable();
    applyResult(table, 0, 2, 3, 1);
    lines.push(`table: ${sortedTable(table)[0].team.short} top with ${sortedTable(table)[0].pts} pts`);
    lines.push('SELFTEST OK');
  } catch (err) {
    lines.push(`SELFTEST FAIL: ${err.message}`);
  }
  return lines.join('\n');
}
