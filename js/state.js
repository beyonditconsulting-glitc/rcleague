import { CARS } from './cars.js';

// The original default car (the Pro-Pulse 13 is selectable in the garage).
const DEFAULT_CAR_ID = 'arrma-kraton-8s';
const FORCED_CAR_ID = 'rcl-pro-pulse-13';

export const state = {
  selectedCarId: DEFAULT_CAR_ID,
  playerName: '',
  difficulty: 'pro',
  matchLength: 300,
  invertSteering: false,
  lastResult: null, // { playerScore, aiScore, carId, playerName }
};

export function loadSavedPrefs() {
  try {
    const raw = localStorage.getItem('rcleague_prefs');
    if (raw) {
      const p = JSON.parse(raw);
      // prefsVersion 2 forced everyone onto the Pro-Pulse 13; undo that once
      // (back to the default car) while keeping every other saved choice.
      const forced = p.prefsVersion === 2 && p.selectedCarId === FORCED_CAR_ID;
      if (p.selectedCarId && !forced && CARS.some(c => c.id === p.selectedCarId)) state.selectedCarId = p.selectedCarId;
      if (p.playerName) state.playerName = p.playerName;
      if (typeof p.invertSteering === 'boolean') state.invertSteering = p.invertSteering;
      if ([120, 180, 300].includes(p.matchLength)) state.matchLength = p.matchLength;
    }
  } catch (e) { /* ignore corrupt prefs */ }
}

export function savePrefs() {
  try {
    localStorage.setItem('rcleague_prefs', JSON.stringify({
      prefsVersion: 3,
      selectedCarId: state.selectedCarId,
      matchLength: state.matchLength,
      playerName: state.playerName,
      invertSteering: state.invertSteering,
    }));
  } catch (e) { /* storage unavailable */ }
}
