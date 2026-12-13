import { CARS } from './cars.js';

export const state = {
  selectedCarId: CARS[0].id,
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
      // prefsVersion 2 introduced the Pro-Pulse 13 house car: move everyone onto
      // it once so the overhauled vehicle is what they see; later picks stick.
      if (p.selectedCarId && p.prefsVersion >= 2 && CARS.some(c => c.id === p.selectedCarId)) state.selectedCarId = p.selectedCarId;
      if (p.playerName) state.playerName = p.playerName;
      if (typeof p.invertSteering === 'boolean') state.invertSteering = p.invertSteering;
      if ([120, 180, 300].includes(p.matchLength)) state.matchLength = p.matchLength;
    }
  } catch (e) { /* ignore corrupt prefs */ }
}

export function savePrefs() {
  try {
    localStorage.setItem('rcleague_prefs', JSON.stringify({
      prefsVersion: 2,
      selectedCarId: state.selectedCarId,
      matchLength: state.matchLength,
      playerName: state.playerName,
      invertSteering: state.invertSteering,
    }));
  } catch (e) { /* storage unavailable */ }
}
