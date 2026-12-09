import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js';

const LOCAL_KEY = 'rcleague_local_leaderboard';
const MAX_LOCAL_ENTRIES = 50;
const PHOTO_SIZE = 160;

let client = null;

export function isRemoteConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function getClient() {
  if (client) return client;
  if (!isRemoteConfigured()) return null;
  if (!window.supabase || !window.supabase.createClient) return null;
  client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return client;
}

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
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('toBlob failed')), 'image/jpeg', 0.78);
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
    localStorage.setItem(LOCAL_KEY, JSON.stringify(entries.slice(0, MAX_LOCAL_ENTRIES)));
  } catch (e) { /* storage full or unavailable */ }
}

/**
 * Submit a match result. Falls back to a per-browser local leaderboard
 * automatically when no Supabase project has been configured yet.
 */
export async function submitScore({ playerName, score, opponentScore, car, photoFile }) {
  const name = (playerName || 'Driver').trim().slice(0, 20) || 'Driver';
  const sb = getClient();

  let photoBlob = null;
  if (photoFile) {
    try { photoBlob = await resizeImageToBlob(photoFile); }
    catch (e) { /* ignore bad image, submit without photo */ }
  }

  if (sb) {
    try {
      let photoUrl = null;
      if (photoBlob) {
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error: uploadErr } = await sb.storage.from('avatars').upload(path, photoBlob, {
          contentType: 'image/jpeg',
          cacheControl: '31536000',
        });
        if (!uploadErr) {
          const { data } = sb.storage.from('avatars').getPublicUrl(path);
          photoUrl = data?.publicUrl || null;
        }
      }
      const { error: insertErr } = await sb.from('leaderboard').insert({
        player_name: name,
        score,
        opponent_score: opponentScore,
        car_id: car.id,
        car_brand: car.brand,
        car_model: car.model,
        photo_url: photoUrl,
      });
      if (insertErr) throw insertErr;
      return { ok: true, remote: true };
    } catch (e) {
      return { ok: false, remote: true, error: e.message || String(e) };
    }
  }

  // Local fallback
  const entries = readLocal();
  const photoDataUrl = photoBlob ? await blobToDataURL(photoBlob) : null;
  entries.push({
    playerName: name,
    score,
    opponentScore,
    carId: car.id,
    carBrand: car.brand,
    carModel: car.model,
    photoDataUrl,
    createdAt: Date.now(),
  });
  writeLocal(entries);
  return { ok: true, remote: false };
}

export async function fetchTop(limit = 20) {
  const sb = getClient();
  if (sb) {
    const { data, error } = await sb
      .from('leaderboard')
      .select('player_name, score, opponent_score, car_brand, car_model, photo_url, created_at')
      .order('score', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(limit);
    if (error) return { ok: false, remote: true, error: error.message, rows: [] };
    return {
      ok: true,
      remote: true,
      rows: data.map(r => ({
        playerName: r.player_name, score: r.score, opponentScore: r.opponent_score,
        carBrand: r.car_brand, carModel: r.car_model, photoUrl: r.photo_url,
      })),
    };
  }
  const entries = readLocal().slice(0, limit);
  return {
    ok: true,
    remote: false,
    rows: entries.map(e => ({
      playerName: e.playerName, score: e.score, opponentScore: e.opponentScore,
      carBrand: e.carBrand, carModel: e.carModel, photoUrl: e.photoDataUrl,
    })),
  };
}

export async function renderLeaderboard(listEl, statusEl) {
  statusEl.textContent = 'Loading…';
  listEl.innerHTML = '';
  const { ok, remote, error, rows } = await fetchTop(30);

  if (!remote) {
    statusEl.textContent = 'Showing scores saved on this device. Ask the site owner to connect Supabase for a global leaderboard.';
  } else if (!ok) {
    statusEl.textContent = `Couldn't load the global leaderboard (${error}). Showing nothing.`;
  } else {
    statusEl.textContent = rows.length ? 'Global leaderboard — top drivers.' : 'No scores yet. Be the first!';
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
