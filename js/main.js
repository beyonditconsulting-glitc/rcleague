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
  if (!currentMatch) return;
  currentMatch.setPaused(true);
  document.getElementById('hud').classList.add('hidden');
  showScreen('screen-pause');
}

function startMatch() {
  for (const s of screens) document.getElementById(s).classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  document.getElementById('score-blue').textContent = '0';
  document.getElementById('score-orange').textContent = '0';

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
      document.getElementById('hud-clock').textContent = fmtClock(d.timeRemaining);
      document.getElementById('boost-fill').style.width = `${d.boost}%`;
      document.getElementById('boost-label').textContent = Math.round(d.boost);
      document.getElementById('speed-readout').innerHTML = `${d.speedMph} <small>mph</small>`;
      setAbilityIcon('turbo', d.turboCharge);
      setAbilityIcon('smoke', d.smokeCharge);
      setAbilityIcon('oil', d.oilCharge);
      document.getElementById('smoke-overlay').classList.toggle('active', !!d.smokeFog);
    },
    onKickoff: () => {
      const banner = document.getElementById('kickoff-banner');
      banner.textContent = 'KICK OFF!';
      banner.classList.remove('hidden');
    },
    onKickoffGo: () => {
      document.getElementById('kickoff-banner').classList.add('hidden');
    },
    onGoal: (scorer) => {
      const banner = document.getElementById('goal-banner');
      banner.textContent = 'GOAL!';
      banner.style.color = scorer === 'blue' ? 'var(--blue)' : 'var(--orange)';
      banner.classList.remove('hidden');
      setTimeout(() => banner.classList.add('hidden'), 2200);
    },
    onMatchEnd: (result) => {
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
  if (result.playerScore > result.aiScore) title.textContent = 'Victory!';
  else if (result.playerScore < result.aiScore) title.textContent = 'Defeat';
  else title.textContent = 'Draw';

  document.getElementById('end-score').textContent = `${result.playerScore} — ${result.aiScore}`;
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
