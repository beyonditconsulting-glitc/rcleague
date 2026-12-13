import { CARS } from './cars.js';

// Default car: the Pro-Pulse 13 body, which drives with the same stats as the
// original default (Kraton 8S), so it moves the way the game always has.
const DEFAULT_CAR_ID = 'rcl-pro-pulse-13';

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
      // prefsVersion 3 briefly forced everyone back onto the Kraton 8S; undo that
      // once (back to the Pro-Pulse default) while keeping every other saved pick.
      const forced = p.prefsVersion === 3 && p.selectedCarId === 'arrma-kraton-8s';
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
      prefsVersion: 4,
      selectedCarId: state.selectedCarId,
      matchLength: state.matchLength,
      playerName: state.playerName,
      invertSteering: state.invertSteering,
    }));
  } catch (e) { /* storage unavailable */ }
}
