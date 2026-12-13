import * as THREE from 'three';

// Sponsor / advertising placements for the Workbench Stadium:
//  - rotating LED ad boards along the inside of every kickboard
//  - LED "jumbotron" banners above both nets (primary sponsor + rotation)
//  - printed posters and a hanging shop flag on the pegboard walls around the bench
//  - painted logos on the turf (centre circle + midfield wordmarks)
//
// To add or swap an ad: drop an image in assets/ads/ and add an entry to AD_CREATIVES,
// then reference its id in one of the playlists / placements below.

const AD_DIR = new URL('../assets/ads/', import.meta.url).href;

// bg: colour used to letterbox the creative on wide boards; photo: true → use a
// darkened, blurred copy of the art itself as the letterbox fill instead.
export const AD_CREATIVES = {
  'litdecals':            { file: 'litdecals.webp', bg: '#ffffff' },
  'litdecals-round':      { file: 'litdecals-round.webp', bg: '#ffffff' },
  'findrc-parts':         { file: 'findrc-parts.webp', bg: '#ffffff' },
  'findrc-parts-square':  { file: 'findrc-parts-square.webp', bg: '#ffffff' },
  'rc-major-league':      { file: 'rc-major-league.webp', photo: true },
  'rcleague-hero':        { file: 'rcleague-hero.webp', photo: true },
  'rcleague-wordmark':    { file: 'rcleague-wordmark.webp', bg: '#121724' },
  'rc-basher-derby':      { file: 'rc-basher-derby.webp', photo: true },
  'rampy-rc':             { file: 'rampy-rc.webp', photo: true },
  'rampy-play':           { file: 'rampy-play.webp', bg: '#080b12' },
  'mjm3d-tire':           { file: 'mjm3d-tire.webp', photo: true },
  'mjm3d-plate':          { file: 'mjm3d-plate.webp', photo: true },
  'basher':               { file: 'basher.webp', bg: '#040706' },
  'arrma-mafia':          { file: 'arrma-mafia.webp', photo: true },
  'arrma-mafia-shop':     { file: 'arrma-mafia-shop.webp', bg: '#010101' },
  'arrma-mafia-flag':     { file: 'arrma-mafia-flag.webp', photo: true },
  'arrma-tough':          { file: 'arrma-tough.webp', photo: true },
  'welcome-to-the-mafia': { file: 'welcome-to-the-mafia.webp', photo: true },
};

// Perimeter LED boards cycle through this list (each board starts at a different slot).
const PERIMETER_PLAYLIST = [
  'litdecals', 'rcleague-hero', 'findrc-parts', 'arrma-mafia', 'mjm3d-tire', 'rampy-play',
  'basher', 'rc-major-league', 'welcome-to-the-mafia', 'rc-basher-derby', 'arrma-mafia-shop',
  'mjm3d-plate', 'rcleague-wordmark', 'rampy-rc',
];
// Jumbotrons above the nets: the end's primary sponsor every other slot.
const GOAL_PLAYLISTS = {
  blue: ['litdecals', 'rc-major-league', 'litdecals', 'arrma-mafia', 'litdecals', 'mjm3d-tire', 'litdecals', 'rampy-play'],
  orange: ['findrc-parts', 'rcleague-hero', 'findrc-parts', 'basher', 'findrc-parts', 'rc-basher-derby', 'findrc-parts', 'arrma-mafia-shop'],
};

const ROTATE_SECONDS = 8;     // how long each ad stays up
const FADE_SECONDS = 0.35;    // fade-through-black when an LED board changes ad

// ---------------------------------------------------------------- image loading

const imageCache = new Map();
function loadImage(id) {
  if (imageCache.has(id)) return imageCache.get(id);
  const c = AD_CREATIVES[id];
  const p = new Promise((resolve) => {
    if (!c) { resolve(null); return; }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => { console.warn('[ads] failed to load', c.file); resolve(null); };
    img.src = AD_DIR + c.file;
  });
  imageCache.set(id, p);
  return p;
}

function finishTexture(tex, maxAniso) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

// Plain texture straight from the image (posters, flag, turf paint).
const rawTexCache = new Map();
function rawTexture(id, maxAniso) {
  if (rawTexCache.has(id)) return rawTexCache.get(id);
  const p = loadImage(id).then((img) => (img ? finishTexture(new THREE.Texture(img), maxAniso) : null));
  rawTexCache.set(id, p);
  return p;
}

// Creative composed onto an LED board of a fixed aspect: letterboxed, with LED scanlines + gloss.
const boardTexCache = new Map();
function boardTexture(id, aspect, maxAniso) {
  const key = `${id}@${aspect.toFixed(3)}`;
  if (boardTexCache.has(key)) return boardTexCache.get(key);
  const p = loadImage(id).then((img) => {
    if (!img) return null;
    const c = AD_CREATIVES[id];
    const W = 1024, H = Math.round(W / aspect);
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const ir = img.width / img.height;
    if (c.photo) {
      // cover-fill with a blurred, darkened copy so the letterbox carries the art's colours
      const cw = Math.max(W, H * ir), ch = cw / ir;
      ctx.save();
      ctx.filter = 'blur(14px)';
      ctx.drawImage(img, (W - cw) / 2, (H - ch) / 2, cw, ch);
      ctx.restore();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = c.bg || '#000';
      ctx.fillRect(0, 0, W, H);
    }
    // contain-fit the creative with a small margin
    const pad = c.photo ? 0 : 0.06;
    const aw = W * (1 - pad * 2), ah = H * (1 - pad * 2);
    let dw = aw, dh = aw / ir;
    if (dh > ah) { dh = ah; dw = ah * ir; }
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    // LED pixel rows + top gloss
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    return finishTexture(new THREE.CanvasTexture(canvas), maxAniso);
  });
  boardTexCache.set(key, p);
  return p;
}

// ---------------------------------------------------------------- builders

const bezelMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.5, metalness: 0.7 });
const posterPaperMat = new THREE.MeshBasicMaterial({ color: 0xd9d4c8 });
const posterShadowMat = new THREE.MeshBasicMaterial({ color: 0x1c140c }); // opaque: batches with the rest
const pinMat = new THREE.MeshStandardMaterial({ color: 0xd0021b, roughness: 0.35, metalness: 0.2 });
const grommetMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.3, metalness: 0.95 });
const hookMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5, metalness: 0.8 });

// A rotating LED board. Returns a controller with update(dt).
function ledBoard(parent, { w, h, playlist, start = 0, edgeColor = null, maxAniso }) {
  const g = new THREE.Group();
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, h + 0.24, 0.22), bezelMat);
  bezel.position.z = -0.12;
  bezel.castShadow = true;
  g.add(bezel);
  if (edgeColor !== null) {
    const edgeMat = new THREE.MeshBasicMaterial({ color: edgeColor });
    for (const sy of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.12, 0.24), edgeMat);
      strip.position.set(0, sy * (h / 2 + 0.18), -0.12);
      g.add(strip);
    }
  }
  // screen: unlit so the ads stay readable in any light; color < 1 keeps whites under the bloom threshold
  const mat = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, toneMapped: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  screen.position.z = 0.03;
  g.add(screen);
  parent.add(g);

  const aspect = w / h;
  const textures = new Array(playlist.length).fill(null);
  playlist.forEach((id, i) => boardTexture(id, aspect, maxAniso).then((t) => { textures[i] = t; }));
  const BRIGHT = 0.9;
  const state = { index: start % playlist.length, timer: ROTATE_SECONDS, fade: 0, swapped: true };

  function show(i) {
    const t = textures[i];
    if (!t) return false;
    mat.map = t;
    mat.needsUpdate = true;
    return true;
  }
  function update(dt) {
    if (!mat.map) {
      // wait for the first creative to arrive, then light the board up
      if (show(state.index)) mat.color.setScalar(BRIGHT);
      return;
    }
    state.timer -= dt;
    if (state.timer <= 0 && state.fade <= 0) {
      state.fade = FADE_SECONDS * 2;
      state.swapped = false;
    }
    if (state.fade > 0) {
      state.fade -= dt;
      const half = FADE_SECONDS;
      if (!state.swapped && state.fade <= half) {
        // advance to the next loaded creative
        for (let k = 1; k <= playlist.length; k++) {
          const next = (state.index + k) % playlist.length;
          if (textures[next]) { state.index = next; show(next); break; }
        }
        state.swapped = true;
        state.timer = ROTATE_SECONDS;
      }
      const v = state.fade > half ? (state.fade - half) / half : 1 - Math.max(0, state.fade) / half;
      mat.color.setScalar(BRIGHT * Math.max(0.04, Math.min(1, v)));
    }
  }
  return { group: g, update };
}

// Printed poster pinned to the shop wall: paper margin, slight curl shadow, push pins.
function poster(parent, id, { w, h, maxAniso }) {
  const g = new THREE.Group();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.06, h * 1.08), posterShadowMat);
  shadow.position.set(0.8, -0.9, -0.4);
  g.add(shadow);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.04, h * 1.06), posterPaperMat);
  paper.position.z = 0.0;
  g.add(paper);
  const mat = new THREE.MeshBasicMaterial({ color: 0x0c0c0c, toneMapped: false });
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  art.position.z = 0.35;
  g.add(art);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), pinMat);
    pin.position.set(sx * w * 0.5, sy * h * 0.51, 1.0);
    g.add(pin);
  }
  rawTexture(id, maxAniso).then((t) => {
    if (!t) return;
    mat.map = t;
    mat.color.setScalar(0.86);
    mat.needsUpdate = true;
  });
  parent.add(g);
  return g;
}

// Hanging 3x5 vinyl flag with grommets and gentle cloth folds (animated).
function hangingFlag(parent, id, { w, h, maxAniso }) {
  const g = new THREE.Group();
  const segs = 40;
  const geo = new THREE.PlaneGeometry(w, h, segs, 1);
  const base = geo.attributes.position.array.slice();
  const mat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.85, side: THREE.DoubleSide });
  const cloth = new THREE.Mesh(geo, mat);
  cloth.userData.dynamic = true; // vertices animate every frame
  g.add(cloth);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const gr = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.35, 8, 16), grommetMat);
    gr.position.set(sx * (w / 2 - 2.2), sy * (h / 2 - 2.2), 0.3);
    g.add(gr);
    if (sy > 0) {
      const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 4, 6), hookMat);
      hook.rotation.x = Math.PI / 2;
      hook.position.set(sx * (w / 2 - 2.2), h / 2 - 2.2, -1.6);
      g.add(hook);
    }
  }
  rawTexture(id, maxAniso).then((t) => {
    if (!t) return;
    mat.map = t;
    mat.color.setScalar(1);
    mat.needsUpdate = true;
  });
  parent.add(g);
  const pos = geo.attributes.position;
  let time = Math.random() * 10;
  function update(dt) {
    time += dt;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      const u = x / w + 0.5;
      const pinned = Math.sin(Math.PI * u); // grommet edges stay flat against the wall
      pos.array[i * 3 + 2] = pinned * (Math.sin(u * 9 + time * 0.9) * 1.1 + Math.sin(u * 23 - time * 1.4) * 0.35);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  update(0);
  return { group: g, update };
}

// Logo "painted" onto the turf: lit like the grass, feathered edges, partly transparent.
function turfPaint(parent, id, { w, h, x, z, rotY = 0, opacity = 0.6, maxAniso }) {
  const alpha = document.createElement('canvas');
  alpha.width = 256; alpha.height = Math.max(16, Math.round(256 * h / w));
  const actx = alpha.getContext('2d');
  actx.fillStyle = '#000';
  actx.fillRect(0, 0, alpha.width, alpha.height);
  const m = Math.round(alpha.height * 0.08);
  actx.filter = `blur(${Math.max(2, Math.round(m * 0.6))}px)`;
  actx.fillStyle = '#fff';
  actx.fillRect(m, m, alpha.width - m * 2, alpha.height - m * 2);
  const alphaMap = new THREE.CanvasTexture(alpha);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, alphaMap, transparent: true, opacity: 0, roughness: 0.95, metalness: 0,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.rotation.set(-Math.PI / 2, 0, rotY);
  mesh.position.set(x, 0.02, z);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  parent.add(mesh);
  rawTexture(id, maxAniso).then((t) => {
    if (!t) return;
    mat.map = t;
    mat.opacity = opacity;
    mat.needsUpdate = true;
  });
  return mesh;
}

// ---------------------------------------------------------------- placement

/**
 * Builds every ad placement into `group`.
 * @param {THREE.Group} group arena group
 * @param {object} A arena dimensions (ARENA)
 * @param {object} opts { homeSign(team), teamHex: {blue, orange}, maxAnisotropy }
 * @returns {{ update(dt): void }}
 */
export function buildAds(group, A, opts) {
  const maxAniso = opts.maxAnisotropy || 8;
  const ads = new THREE.Group();
  ads.name = 'ads';
  const animated = [];

  // --- perimeter LED boards on the inside face of the kickboards
  const bw = 7.6, bh = 2.3, by = 0.3 + bh / 2;
  let slot = 0;
  const nextStart = () => (slot++ * 5) % PERIMETER_PLAYLIST.length; // neighbours never show the same ad
  for (const xs of [-1, 1]) {
    const n = 10;
    const pitch = (A.halfZ * 2 - 10) / n;
    for (let i = 0; i < n; i++) {
      const z = -A.halfZ + 5 + pitch * (i + 0.5);
      const b = ledBoard(ads, { w: bw, h: bh, playlist: PERIMETER_PLAYLIST, start: nextStart(), maxAniso });
      b.group.position.set(xs * (A.halfX - 0.08), by, z);
      b.group.rotation.y = xs < 0 ? Math.PI / 2 : -Math.PI / 2;
      animated.push(b);
    }
  }
  const seg = A.halfX - A.goalHalfWidth;
  for (const zs of [-1, 1]) {
    for (const xs of [-1, 1]) {
      const cx = xs * (A.goalHalfWidth + seg / 2);
      for (const off of [-1, 1]) {
        const b = ledBoard(ads, { w: bw, h: bh, playlist: PERIMETER_PLAYLIST, start: nextStart(), maxAniso });
        b.group.position.set(cx + off * (bw / 2 + 0.6), by, zs * (A.halfZ - 0.08));
        b.group.rotation.y = zs < 0 ? 0 : Math.PI;
        animated.push(b);
      }
    }
  }

  // --- jumbotrons above the nets (on the Lexan, facing the pitch)
  for (const team of ['blue', 'orange']) {
    const zSign = opts.homeSign(team);
    const w = A.goalHalfWidth * 1.9, h = w / 3;
    const b = ledBoard(ads, { w, h, playlist: GOAL_PLAYLISTS[team], start: 0, edgeColor: opts.teamHex[team], maxAniso });
    b.group.position.set(0, A.goalHeight + (A.height - A.goalHeight) * 0.5, zSign * (A.halfZ - 0.2));
    b.group.rotation.y = zSign > 0 ? Math.PI : 0;
    animated.push(b);
  }

  // --- posters + hanging flag on the pegboard shop walls (walls sit at ±230)
  const WALL = 229;
  const wallItems = [
    // [wall, along, y, id, width, aspect]
    ['north', -112, 52, 'rc-basher-derby', 66, 16 / 9],
    ['north', 0, 96, 'rc-major-league', 58, 1024 / 791],
    ['north', 112, 52, 'rampy-rc', 66, 16 / 9],
    ['south', -112, 52, 'mjm3d-tire', 66, 16 / 9],
    ['south', 112, 52, 'rcleague-hero', 66, 16 / 9],
    ['west', -110, 50, 'welcome-to-the-mafia', 80, 1640 / 624],
    ['west', 0, 56, 'litdecals-round', 44, 1],
    ['west', 105, 50, 'findrc-parts-square', 44, 768 / 738],
    ['east', -105, 52, 'arrma-tough', 50, 1200 / 985],
    ['east', 0, 52, 'mjm3d-plate', 66, 16 / 9],
    ['east', 110, 52, 'arrma-mafia-shop', 66, 2000 / 1036],
  ];
  const wallFrame = {
    north: (a) => ({ x: a, z: -WALL, ry: 0 }),
    south: (a) => ({ x: -a, z: WALL, ry: Math.PI }),
    west: (a) => ({ x: -WALL, z: a, ry: Math.PI / 2 }),
    east: (a) => ({ x: WALL, z: -a, ry: -Math.PI / 2 }),
  };
  wallItems.forEach(([wall, along, y, id, w, aspect], i) => {
    const f = wallFrame[wall](along);
    const p = poster(ads, id, { w, h: w / aspect, maxAniso });
    p.position.set(f.x, y, f.z);
    p.rotation.set(0, f.ry, ((i * 37) % 7 - 3) * 0.006); // slightly hand-hung
  });
  // the big Arrma Mafia shop flag behind the blue net
  {
    const f = wallFrame.south(0);
    const flag = hangingFlag(ads, 'arrma-mafia-flag', { w: 90, h: 54, maxAniso });
    flag.group.position.set(f.x, 92, f.z + (f.z > 0 ? -2.5 : 2.5));
    flag.group.rotation.y = f.ry;
    animated.push(flag);
  }

  // --- painted turf logos: RC Major League in the centre circle (reads from the player's kickoff spot),
  //     RC League wordmarks either side of it
  turfPaint(ads, 'rc-major-league', { w: 12, h: 12 * 791 / 1024, x: 0, z: 0, rotY: 0, opacity: 0.55, maxAniso });
  // each wordmark reads correctly from its own half looking up-field (i.e. from that team's kickoff spot)
  turfPaint(ads, 'rcleague-wordmark', { w: 12, h: 12 * 107 / 466, x: 0, z: 17, rotY: 0, opacity: 0.4, maxAniso });
  turfPaint(ads, 'rcleague-wordmark', { w: 12, h: 12 * 107 / 466, x: 0, z: -17, rotY: Math.PI, opacity: 0.4, maxAniso });

  group.add(ads);

  return {
    group: ads,
    update(dt) { for (const a of animated) a.update(dt); },
  };
}
