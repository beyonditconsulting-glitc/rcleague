import { CARS } from './cars.js';

export const state = {
  selectedCarId: CARS[0].id,
  playerName: '',
  difficulty: 'pro',
  matchLength: 180,
  lastResult: null, // { playerScore, aiScore, carId, playerName }
};

export function loadSavedPrefs() {
  try {
    const raw = localStorage.getItem('rcleague_prefs');
    if (raw) {
      const p = JSON.parse(raw);
      if (p.selectedCarId) state.selectedCarId = p.selectedCarId;
      if (p.playerName) state.playerName = p.playerName;
    }
  } catch (e) { /* ignore corrupt prefs */ }
}

export function savePrefs() {
  try {
    localStorage.setItem('rcleague_prefs', JSON.stringify({
      selectedCarId: state.selectedCarId,
      playerName: state.playerName,
    }));
  } catch (e) { /* storage unavailable */ }
}
