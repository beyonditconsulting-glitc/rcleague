import { state, loadSavedPrefs, savePrefs } from './state.js';
import { getCar, BRANDS } from './cars.js';
import { initGarageScreen, showCar } from './garage.js';
import { Match } from './game.js';
import { submitScore, renderLeaderboard } from './leaderboard.js';

loadSavedPrefs();

const screens = ['screen-menu', 'screen-howto', 'screen-garage', 'screen-setup', 'screen-pause', 'screen-end', 'screen-leaderboard'];
let returnToSetupFromGarage = false;
let currentMatch = null;
let pendingPhotoFile = null;

function showScreen(id) {
  for (const s of screens) {
    document.getElementById(s).classList.toggle('hidden', s !== id);
  }
}

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

// Big centre banner (kickoff countdown, goals, overtime, full time).
let bannerTimer = null;
function showBanner(title, sub, cls, ms) {
  const banner = document.getElementById('goal-banner');
  document.getElementById('goal-title').textContent = title;
  document.getElementById('goal-sub').innerHTML = sub || '';
  banner.className = `goal-banner ${cls || ''}`;
  // restart the pop-in animation
  void banner.offsetWidth;
  banner.classList.add('show');
  clearTimeout(bannerTimer);
  if (ms) bannerTimer = setTimeout(() => banner.classList.add('hidden'), ms);
}
function hideBanner() {
  clearTimeout(bannerTimer);
  document.getElementById('goal-banner').classList.add('hidden');
}

function scoreLine(blue, orange) {
  return `<span class="t-blue">BLUE ${blue}</span> <span class="dash">–</span> <span class="t-orange">${orange} ORANGE</span>`;
}
function leadText(blue, orange) {
  if (blue > orange) return `You lead by ${blue - orange}`;
  if (orange > blue) return `Opponent leads by ${orange - blue}`;
  return 'All square';
}

function pulseScore(team) {
  const el = document.querySelector(`.score-pill.team-${team}`);
  if (!el) return;
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
}

function setAbilityIcon(name, charge) {
  const pct = Math.max(0, Math.min(1, charge));
  const fill = document.getElementById(`ability-${name}-fill`);
  const icon = document.getElementById(`ability-${name}`);
  if (fill) fill.style.height = `${pct * 100}%`;
  if (icon) icon.classList.toggle('ability-ready', pct >= 1);
}

function refreshSetupCarName() {
  const car = getCar(state.selectedCarId);
  document.getElementById('setup-car-name').textContent = `${BRANDS[car.brand].name} ${car.model}`;
}

// ---- Menu ----
document.getElementById('btn-play').addEventListener('click', () => {
  refreshSetupCarName();
  document.getElementById('setup-player-name').value = state.playerName || '';
  document.getElementById('setup-invert-steering').checked = state.invertSteering;
  document.getElementById('setup-length').value = String(state.matchLength);
  showScreen('screen-setup');
});
document.getElementById('btn-garage').addEventListener('click', () => {
  returnToSetupFromGarage = false;
  initGarageScreen();
  showScreen('screen-garage');
});
document.getElementById('btn-leaderboard-open').addEventListener('click', () => {
  showScreen('screen-leaderboard');
  renderLeaderboard(document.getElementById('leaderboard-list'), document.getElementById('leaderboard-status'));
});
document.getElementById('btn-howto').addEventListener('click', () => showScreen('screen-howto'));
document.getElementById('btn-howto-back').addEventListener('click', () => showScreen('screen-menu'));
document.getElementById('btn-leaderboard-back').addEventListener('click', () => showScreen('screen-menu'));

// ---- Garage ----
document.getElementById('btn-garage-back').addEventListener('click', () => {
  showScreen(returnToSetupFromGarage ? 'screen-setup' : 'screen-menu');
  if (returnToSetupFromGarage) refreshSetupCarName();
});
document.getElementById('btn-select-car').addEventListener('click', () => {
  savePrefs();
  showScreen(returnToSetupFromGarage ? 'screen-setup' : 'screen-menu');
  if (returnToSetupFromGarage) refreshSetupCarName();
});

// ---- Setup ----
document.getElementById('btn-setup-back').addEventListener('click', () => showScreen('screen-menu'));
document.getElementById('btn-setup-garage').addEventListener('click', () => {
  returnToSetupFromGarage = true;
  initGarageScreen();
  showScreen('screen-garage');
});
document.getElementById('btn-setup-start').addEventListener('click', () => {
  state.difficulty = document.getElementById('setup-difficulty').value;
  state.matchLength = parseInt(document.getElementById('setup-length').value, 10);
  state.playerName = document.getElementById('setup-player-name').value.trim().slice(0, 20);
  state.invertSteering = document.getElementById('setup-invert-steering').checked;
  savePrefs();
  startMatch();
});

// ---- Pause ----
document.getElementById('btn-pause').addEventListener('click', () => requestPause());
document.getElementById('btn-resume').addEventListener('click', () => {
  if (!currentMatch) return;
  currentMatch.setPaused(false);
  for (const s of screens) document.getElementById(s).classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
});
document.getElementById('btn-quit-match').addEventListener('click', () => {
  if (currentMatch) { currentMatch.dispose(); currentMatch = null; }
  document.getElementById('hud').classList.add('hidden');
  showScreen('screen-menu');
});

function requestPause() {
  if (!currentMatch || currentMatch.phase === 'ended') return;
  currentMatch.setPaused(true);
  document.getElementById('hud').classList.add('hidden');
  showScreen('screen-pause');
}

function startMatch() {
  for (const s of screens) document.getElementById(s).classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  document.getElementById('score-blue').textContent = '0';
  document.getElementById('score-orange').textContent = '0';
  hideBanner();
  const camTag = document.getElementById('cam-tag');
  camTag.innerHTML = 'CAR CAM <kbd>C</kbd>';
  camTag.classList.remove('on');

  if (currentMatch) currentMatch.dispose();
  const canvas = document.getElementById('game-canvas');
  currentMatch = new Match(canvas, {
    carId: state.selectedCarId,
    difficulty: state.difficulty,
    matchLength: state.matchLength,
    invertSteering: state.invertSteering,
    onHud: (d) => {
      document.getElementById('score-blue').textContent = d.scoreBlue;
      document.getElementById('score-orange').textContent = d.scoreOrange;
      const clock = document.getElementById('hud-clock');
      if (d.overtime) {
        clock.textContent = `+${fmtClock(d.overtimeElapsed)}`;
        document.getElementById('hud-clock-sub').textContent = 'OVERTIME · NEXT GOAL WINS';
      } else {
        clock.textContent = fmtClock(d.timeRemaining);
        document.getElementById('hud-clock-sub').textContent = '';
      }
      clock.classList.toggle('overtime', !!d.overtime);
      clock.classList.toggle('warning', !d.overtime && d.timeRemaining <= 30);
      document.getElementById('boost-fill').classList.toggle('active', !!d.boosting);
      document.getElementById('boost-fill').style.width = `${d.boost}%`;
      document.getElementById('boost-label').textContent = Math.round(d.boost);
      document.getElementById('speed-readout').innerHTML = `${d.speedMph} <small>mph</small>`;
      setAbilityIcon('turbo', d.turboCharge);
      setAbilityIcon('smoke', d.smokeCharge);
      setAbilityIcon('oil', d.oilCharge);
      document.getElementById('smoke-overlay').classList.toggle('active', !!d.smokeFog);
    },
    onKickoff: (first) => {
      hideBanner();
      const banner = document.getElementById('kickoff-banner');
      banner.innerHTML = first
        ? '<span class="ko-label">KICKOFF</span><span class="ko-hint">Score in the <b class="t-orange">orange</b> net · defend <b class="t-blue">blue</b></span>'
        : '<span class="ko-label">KICKOFF</span>';
      banner.className = 'kickoff-banner';
    },
    onKickoffTick: (n) => {
      const banner = document.getElementById('kickoff-banner');
      const hint = banner.querySelector('.ko-hint');
      banner.innerHTML = `<span class="ko-count">${n}</span>${hint ? hint.outerHTML : ''}`;
      banner.className = 'kickoff-banner';
      void banner.offsetWidth;
      banner.classList.add('tick');
    },
    onKickoffGo: () => {
      const banner = document.getElementById('kickoff-banner');
      banner.innerHTML = '<span class="ko-count go">GO!</span>';
      banner.className = 'kickoff-banner tick';
      setTimeout(() => banner.classList.add('hidden'), 700);
    },
    onGoal: (scorer, blue, orange, info = {}) => {
      pulseScore(scorer);
      let title;
      if (info.ownGoal) title = scorer === 'blue' ? 'OWN GOAL BY CPU!' : 'OWN GOAL!';
      else title = scorer === 'blue' ? 'YOU SCORED!' : 'OPPONENT SCORED';
      const sub = info.matchOver
        ? `${scoreLine(blue, orange)}<br><span class="lead">${scorer === 'blue' ? 'Overtime winner!' : 'Overtime decider'}</span>`
        : `${scoreLine(blue, orange)}<br><span class="lead">${leadText(blue, orange)} · resetting for kickoff…</span>`;
      showBanner(title, sub, scorer === 'blue' ? 'win' : 'lose', 3500);
    },
    onOvertime: () => {
      showBanner('OVERTIME', 'Tied at 0:00 — <b>next goal wins</b>', 'neutral', 2600);
    },
    onFullTime: (r) => {
      const won = r.playerScore > r.aiScore;
      showBanner(won ? 'FULL TIME — YOU WIN!' : 'FULL TIME — YOU LOSE', scoreLine(r.playerScore, r.aiScore), won ? 'win' : 'lose', 0);
    },
    onCameraMode: (mode) => {
      const tag = document.getElementById('cam-tag');
      tag.innerHTML = `${mode === 'ball' ? 'BALL CAM' : 'CAR CAM'} <kbd>C</kbd>`;
      tag.classList.toggle('on', mode === 'ball');
    },
    onMatchEnd: (result) => {
      hideBanner();
      document.getElementById('hud').classList.add('hidden');
      showMatchEnd(result);
    },
    onPauseRequest: () => requestPause(),
  });
  currentMatch.start();
}

// ---- Match End ----
function showMatchEnd(result) {
  const car = getCar(state.selectedCarId);
  state.lastResult = { ...result, carId: car.id, playerName: state.playerName };

  const title = document.getElementById('end-title');
  const won = result.playerScore > result.aiScore;
  const lost = result.playerScore < result.aiScore;
  if (won) title.textContent = 'Victory!';
  else if (lost) title.textContent = 'Defeat';
  else title.textContent = 'Draw';
  title.className = won ? 't-blue' : lost ? 't-orange' : '';

  document.getElementById('end-score').innerHTML = scoreLine(result.playerScore, result.aiScore);
  const verdict = won ? 'You beat' : lost ? 'You lost to' : 'You drew with';
  document.getElementById('end-detail').textContent =
    `${verdict} the ${result.opponentCar || 'CPU'}${result.overtime ? ' in overtime' : ''}.`;
  document.getElementById('end-status').textContent = '';
  document.getElementById('end-name-input').value = state.playerName || '';
  pendingPhotoFile = null;
  document.getElementById('end-photo-preview').src = defaultAvatarDataUri();
  document.getElementById('end-photo-input').value = '';
  showScreen('screen-end');
}

document.getElementById('end-photo-input').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  pendingPhotoFile = file;
  const reader = new FileReader();
  reader.onload = () => { document.getElementById('end-photo-preview').src = reader.result; };
  reader.readAsDataURL(file);
});

document.getElementById('btn-submit-score').addEventListener('click', async () => {
  const btn = document.getElementById('btn-submit-score');
  const statusEl = document.getElementById('end-status');
  const result = state.lastResult;
  if (!result) return;
  btn.disabled = true;
  statusEl.textContent = 'Submitting…';
  const car = getCar(result.carId);
  const enteredName = document.getElementById('end-name-input').value.trim().slice(0, 20);
  state.playerName = enteredName;
  const res = await submitScore({
    playerName: enteredName || result.playerName || 'Driver',
    score: result.playerScore,
    opponentScore: result.aiScore,
    car: { id: car.id, brand: BRANDS[car.brand].name, model: car.model },
    photoFile: pendingPhotoFile,
  });
  btn.disabled = false;
  if (res.ok) {
    statusEl.textContent = res.remote ? 'Submitted to the global leaderboard!' : 'Saved to this device’s leaderboard.';
  } else {
    statusEl.textContent = `Couldn't submit: ${res.error || 'unknown error'}`;
  }
});

document.getElementById('btn-rematch').addEventListener('click', () => startMatch());
document.getElementById('btn-end-menu').addEventListener('click', () => {
  if (currentMatch) { currentMatch.dispose(); currentMatch = null; }
  showScreen('screen-menu');
});

function defaultAvatarDataUri() {
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="32" fill="#1d2140"/><text x="50%" y="58%" font-size="28" text-anchor="middle" fill="#6d7599" font-family="sans-serif">?</text></svg>`
  );
}

showScreen('screen-menu');
