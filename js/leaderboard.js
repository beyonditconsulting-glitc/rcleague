// Global leaderboard backed by kvdb.io - a free, keyless JSON key-value store.
// No account or API key is required: the bucket below is just a fixed, public
// namespace that this game's players share. Falls back to a per-browser
// localStorage leaderboard automatically if the remote store can't be reached.

const KVDB_BUCKET = 'rcleague-global-lb-k7f3q9x2m1';
const KVDB_URL = `https://kvdb.io/${KVDB_BUCKET}/leaderboard`;

const LOCAL_KEY = 'rcleague_local_leaderboard';
const MAX_ENTRIES = 30;
const PHOTO_SIZE = 112;

// Resize/crop an image file down to a small square JPEG blob, both to keep
// uploads light and so arbitrary huge photos never bloat the leaderboard.
export function resizeImageToBlob(file, size = PHOTO_SIZE) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      img.onerror = reject;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('toBlob failed')), 'image/jpeg', 0.65);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function readLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}

function writeLocal(entries) {
  try {
    entries.sort((a, b) => b.score - a.score || a.createdAt - b.createdAt);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
  } catch (e) { /* storage full or unavailable */ }
}

async function fetchRemoteEntries() {
  const res = await fetch(KVDB_URL, { cache: 'no-store' });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`kvdb GET failed (${res.status})`);
  const text = await res.text();
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) { return []; }
}

async function writeRemoteEntries(entries) {
  const res = await fetch(KVDB_URL, { method: 'PUT', body: JSON.stringify(entries) });
  if (!res.ok) throw new Error(`kvdb PUT failed (${res.status})`);
}

/**
 * Submit a match result to the shared global leaderboard. Falls back to a
 * per-browser local leaderboard automatically if the remote store errors out.
 */
export async function submitScore({ playerName, score, opponentScore, car, photoFile }) {
  const name = (playerName || 'Driver').trim().slice(0, 20) || 'Driver';

  let photoBlob = null;
  if (photoFile) {
    try { photoBlob = await resizeImageToBlob(photoFile); }
    catch (e) { /* ignore bad image, submit without photo */ }
  }
  const photoDataUrl = photoBlob ? await blobToDataURL(photoBlob) : null;

  const entry = {
    playerName: name,
    score,
    opponentScore,
    carId: car.id,
    carBrand: car.brand,
    carModel: car.model,
    photoDataUrl,
    createdAt: Date.now(),
  };

  try {
    const entries = await fetchRemoteEntries();
    entries.push(entry);
    entries.sort((a, b) => b.score - a.score || a.createdAt - b.createdAt);
    await writeRemoteEntries(entries.slice(0, MAX_ENTRIES));
    return { ok: true, remote: true };
  } catch (e) {
    const entries = readLocal();
    entries.push(entry);
    writeLocal(entries);
    return { ok: true, remote: false, error: e.message || String(e) };
  }
}

export async function fetchTop(limit = 20) {
  try {
    const entries = await fetchRemoteEntries();
    entries.sort((a, b) => b.score - a.score || a.createdAt - b.createdAt);
    return {
      ok: true,
      remote: true,
      rows: entries.slice(0, limit).map(e => ({
        playerName: e.playerName, score: e.score, opponentScore: e.opponentScore,
        carBrand: e.carBrand, carModel: e.carModel, photoUrl: e.photoDataUrl,
      })),
    };
  } catch (e) {
    const entries = readLocal().slice(0, limit);
    return {
      ok: true,
      remote: false,
      error: e.message || String(e),
      rows: entries.map(e => ({
        playerName: e.playerName, score: e.score, opponentScore: e.opponentScore,
        carBrand: e.carBrand, carModel: e.carModel, photoUrl: e.photoDataUrl,
      })),
    };
  }
}

export async function renderLeaderboard(listEl, statusEl) {
  statusEl.textContent = 'Loading…';
  listEl.innerHTML = '';
  const { remote, error, rows } = await fetchTop(30);

  if (remote) {
    statusEl.textContent = rows.length ? 'Global leaderboard — top drivers.' : 'No scores yet. Be the first!';
  } else {
    statusEl.textContent = `Couldn't reach the global leaderboard${error ? ` (${error})` : ''} — showing scores saved on this device instead.`;
  }

  rows.forEach((r, i) => {
    const row = document.createElement('div');
    row.className = 'leaderboard-row' + (i === 0 ? ' rank-1' : '');
    const img = document.createElement('img');
    img.src = r.photoUrl || defaultAvatar();
    img.alt = r.playerName;
    row.innerHTML = `<div class="rank">#${i + 1}</div>`;
    row.appendChild(img);
    const nameCol = document.createElement('div');
    nameCol.innerHTML = `<div class="name">${escapeHtml(r.playerName)}</div><div class="car">${escapeHtml(r.carBrand)} ${escapeHtml(r.carModel)}</div>`;
    row.appendChild(nameCol);
    const result = document.createElement('div');
    result.className = 'car';
    result.textContent = `W-L: ${r.score}-${r.opponentScore}`;
    row.appendChild(result);
    const scoreEl = document.createElement('div');
    scoreEl.className = 'score';
    scoreEl.textContent = r.score;
    row.appendChild(scoreEl);
    listEl.appendChild(row);
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function defaultAvatar() {
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" rx="20" fill="#2a2e52"/><text x="50%" y="56%" font-size="20" text-anchor="middle" fill="#9aa3c4" font-family="sans-serif">?</text></svg>`
  );
}
