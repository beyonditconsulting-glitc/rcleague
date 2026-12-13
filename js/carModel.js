import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';

// Cross-section of the body shell, traced once around: starts at the lower-right
// rocker panel, up over the flared fender, up the side glass, across the roof
// apex, back down the other side, and closed at a slightly recessed belly point.
// `y` doubles as the texture-U coordinate (0 = rocker/skirt, 1 = roof).
const CROSS_SECTION = [
  { x: 0.68, y: 0.04 },
  { x: 0.82, y: 0.24 },
  { x: 0.66, y: 0.46 },
  { x: 0.42, y: 0.66 },
  { x: 0.20, y: 0.88 },
  { x: 0.09, y: 1.00 },
  { x: -0.09, y: 1.00 },
  { x: -0.20, y: 0.88 },
  { x: -0.42, y: 0.66 },
  { x: -0.66, y: 0.46 },
  { x: -0.82, y: 0.24 },
  { x: -0.68, y: 0.04 },
  { x: 0.00, y: -0.04 },
];

// Per-class body dimensions (meters, roughly 1/8-1/10 scale RC proportions before `scale`)
// plus a longitudinal `profile`: stations from nose (t=0) to tail (t=1) giving the
// width/height multiplier of the cross-section at that point, which is lofted into
// a smooth contoured shell instead of stacked boxes.
const CLASS_CONFIG = {
  monsterTruck: {
    bodyW: 0.62, bodyL: 1.05, bodyH: 0.30, shellH: 0.46, deck: 0.46,
    wheelRF: 0.40, wheelRR: 0.40, wheelW: 0.28, clearance: 0.40, track: 0.56,
    wing: false, cage: true, bed: false,
    profile: [
      { t: 0.00, w: 0.30, h: 0.30, y: 0.15 },
      { t: 0.14, w: 0.85, h: 0.65, y: 0.05 },
      { t: 0.30, w: 0.82, h: 0.95, y: 0.00 },
      { t: 0.50, w: 0.80, h: 1.00, y: 0.00 },
      { t: 0.68, w: 0.85, h: 0.88, y: 0.00 },
      { t: 0.84, w: 0.92, h: 0.65, y: 0.05 },
      { t: 1.00, w: 0.32, h: 0.30, y: 0.15 },
    ],
  },
  buggy: {
    bodyW: 0.52, bodyL: 0.95, bodyH: 0.20, shellH: 0.2, deck: 0.30,
    wheelRF: 0.26, wheelRR: 0.26, wheelW: 0.20, clearance: 0.22, track: 0.36,
    wing: true, cage: true, bed: false,
    profile: [
      { t: 0.00, w: 0.18, h: 0.16, y: 0.05 },
      { t: 0.14, w: 0.55, h: 0.35, y: 0.00 },
      { t: 0.30, w: 0.88, h: 0.55, y: 0.00 },
      { t: 0.46, w: 0.82, h: 0.78, y: 0.00 },
      { t: 0.62, w: 0.88, h: 0.55, y: 0.00 },
      { t: 0.80, w: 0.96, h: 0.42, y: 0.00 },
      { t: 1.00, w: 0.58, h: 0.28, y: 0.00 },
    ],
  },
  truggy: {
    bodyW: 0.56, bodyL: 1.00, bodyH: 0.24, shellH: 0.27, deck: 0.34,
    wheelRF: 0.30, wheelRR: 0.30, wheelW: 0.24, clearance: 0.28, track: 0.42,
    wing: true, cage: true, bed: false,
    profile: [
      { t: 0.00, w: 0.22, h: 0.22, y: 0.08 },
      { t: 0.14, w: 0.70, h: 0.50, y: 0.00 },
      { t: 0.32, w: 0.86, h: 0.82, y: 0.00 },
      { t: 0.50, w: 0.82, h: 0.92, y: 0.00 },
      { t: 0.68, w: 0.86, h: 0.75, y: 0.00 },
      { t: 0.84, w: 0.95, h: 0.55, y: 0.00 },
      { t: 1.00, w: 0.45, h: 0.28, y: 0.05 },
    ],
  },
  shortCourse: {
    bodyW: 0.58, bodyL: 1.05, bodyH: 0.22, shellH: 0.29, deck: 0.34,
    wheelRF: 0.30, wheelRR: 0.30, wheelW: 0.24, clearance: 0.26, track: 0.42,
    wing: false, cage: false, bed: true,
    profile: [
      { t: 0.00, w: 0.28, h: 0.32, y: 0.10 },
      { t: 0.14, w: 0.80, h: 0.65, y: 0.00 },
      { t: 0.30, w: 0.78, h: 1.00, y: 0.00 },
      { t: 0.46, w: 0.75, h: 0.95, y: 0.00 },
      { t: 0.60, w: 0.90, h: 0.55, y: 0.00 },
      { t: 0.80, w: 0.92, h: 0.50, y: 0.00 },
      { t: 1.00, w: 0.55, h: 0.35, y: 0.05 },
    ],
  },
  stadiumTruck: {
    bodyW: 0.56, bodyL: 1.02, bodyH: 0.22, shellH: 0.26, deck: 0.32,
    wheelRF: 0.28, wheelRR: 0.28, wheelW: 0.22, clearance: 0.26, track: 0.4,
    wing: false, cage: false, bed: true,
    profile: [
      { t: 0.00, w: 0.28, h: 0.30, y: 0.10 },
      { t: 0.14, w: 0.80, h: 0.62, y: 0.00 },
      { t: 0.30, w: 0.78, h: 0.98, y: 0.00 },
      { t: 0.46, w: 0.75, h: 0.90, y: 0.00 },
      { t: 0.60, w: 0.90, h: 0.52, y: 0.00 },
      { t: 0.80, w: 0.92, h: 0.48, y: 0.00 },
      { t: 1.00, w: 0.55, h: 0.32, y: 0.05 },
    ],
  },
  rockCrawler: {
    bodyW: 0.54, bodyL: 0.95, bodyH: 0.26, shellH: 0.42, deck: 0.40,
    wheelRF: 0.40, wheelRR: 0.40, wheelW: 0.22, clearance: 0.38, track: 0.56,
    wing: false, cage: true, bed: false,
    profile: [
      { t: 0.00, w: 0.55, h: 0.70, y: 0.05 },
      { t: 0.16, w: 0.85, h: 0.90, y: 0.00 },
      { t: 0.34, w: 0.85, h: 1.00, y: 0.00 },
      { t: 0.50, w: 0.85, h: 1.00, y: 0.00 },
      { t: 0.66, w: 0.85, h: 1.00, y: 0.00 },
      { t: 0.84, w: 0.85, h: 0.90, y: 0.00 },
      { t: 1.00, w: 0.55, h: 0.70, y: 0.05 },
    ],
  },
  drag: {
    bodyW: 0.48, bodyL: 1.25, bodyH: 0.18, shellH: 0.13, deck: 0.26,
    wheelRF: 0.16, wheelRR: 0.46, wheelW: 0.30, clearance: 0.18, track: 0.52,
    wing: false, cage: false, bed: false,
    profile: [
      { t: 0.00, w: 0.12, h: 0.12, y: 0.00 },
      { t: 0.10, w: 0.30, h: 0.18, y: 0.00 },
      { t: 0.30, w: 0.55, h: 0.25, y: 0.00 },
      { t: 0.55, w: 0.60, h: 0.55, y: 0.00 },
      { t: 0.68, w: 0.55, h: 0.30, y: 0.00 },
      { t: 0.85, w: 0.70, h: 0.35, y: 0.00 },
      { t: 1.00, w: 0.40, h: 0.18, y: 0.00 },
    ],
  },
  van: {
    bodyW: 0.60, bodyL: 1.08, bodyH: 0.42, shellH: 0.62, deck: 0.54,
    wheelRF: 0.38, wheelRR: 0.38, wheelW: 0.26, clearance: 0.38, track: 0.48,
    wing: false, cage: false, bed: false,
    profile: [
      { t: 0.00, w: 0.60, h: 0.80, y: 0.00 },
      { t: 0.12, w: 0.90, h: 0.95, y: 0.00 },
      { t: 0.30, w: 0.88, h: 1.00, y: 0.00 },
      { t: 0.50, w: 0.88, h: 1.00, y: 0.00 },
      { t: 0.70, w: 0.88, h: 1.00, y: 0.00 },
      { t: 0.88, w: 0.90, h: 0.90, y: 0.00 },
      { t: 1.00, w: 0.55, h: 0.72, y: 0.00 },
    ],
  },
};

// ---------- procedural textures (canvas-baked, no external assets) ----------

function makeLiveryTexture(carColorHex, accentHex, brandLetter) {
  const base = new THREE.Color(carColorHex);
  const accent = new THREE.Color(accentHex);
  const W = 256, H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, W, H);

  // rocker/skirt band (low on the body, dark)
  ctx.fillStyle = 'rgba(8,8,12,0.92)';
  ctx.fillRect(0, 0, W * 0.15, H);

  // roof band (darker shade of the body color, factory two-tone look)
  const roof = base.clone().multiplyScalar(0.42);
  ctx.fillStyle = `#${roof.getHexString()}`;
  ctx.fillRect(W * 0.82, 0, W * 0.18, H);

  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  [0.15, 0.82].forEach((f) => {
    ctx.beginPath(); ctx.moveTo(W * f, 0); ctx.lineTo(W * f, H); ctx.stroke();
  });

  // diagonal accent stripe + thin pinstripe, racing-livery style
  ctx.save();
  ctx.fillStyle = `#${accent.getHexString()}`;
  ctx.translate(W * 0.46, H * 0.5);
  ctx.rotate(-0.22);
  ctx.fillRect(-W * 0.065, -H * 0.65, W * 0.13, H * 1.3);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.translate(W * 0.58, H * 0.5);
  ctx.rotate(-0.22);
  ctx.fillRect(-W * 0.014, -H * 0.65, W * 0.028, H * 1.3);
  ctx.restore();

  // brand-initial door decal
  ctx.save();
  ctx.translate(W * 0.47, H * 0.44);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'bold 56px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(brandLetter, 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCarbonTexture() {
  const S = 32;
  const canvas = document.createElement('canvas');
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#131313';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#242424';
  const cell = 4;
  for (let y = 0; y < S; y += cell) {
    for (let x = 0; x < S; x += cell) {
      if (((x / cell) + (y / cell)) % 2 === 0) ctx.fillRect(x, y, cell, cell);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

// ---------- lofted body shell ----------

function buildLoftShell(profile, bodyW, bodyL, shellH, baselineY) {
  const stations = profile.map(s => ({
    w: s.w, h: s.h, y: s.y || 0,
    z: bodyL * (0.5 - s.t),
  }));
  const nSta = stations.length;
  const nPts = CROSS_SECTION.length;
  const positions = [];
  const uvs = [];

  for (let s = 0; s < nSta; s++) {
    const st = stations[s];
    for (let i = 0; i < nPts; i++) {
      const p = CROSS_SECTION[i];
      const x = p.x * (bodyW / 2) * st.w;
      const y = baselineY + Math.max(0, p.y) * shellH * st.h + st.y * shellH;
      positions.push(x, y, st.z);
      uvs.push(Math.max(0, p.y), s / (nSta - 1));
    }
  }

  const indices = [];
  for (let s = 0; s < nSta - 1; s++) {
    for (let i = 0; i < nPts; i++) {
      const i2 = (i + 1) % nPts;
      const a = s * nPts + i;
      const b = s * nPts + i2;
      const c = (s + 1) * nPts + i2;
      const d = (s + 1) * nPts + i;
      indices.push(a, b, d, b, c, d);
    }
  }

  // nose + tail fan caps so the mesh is closed
  const noseCenter = positions.length / 3;
  positions.push(0, baselineY + stations[0].y * shellH, stations[0].z);
  uvs.push(0.5, 0);
  for (let i = 0; i < nPts; i++) {
    const i2 = (i + 1) % nPts;
    indices.push(noseCenter, i2, i);
  }

  const tailCenter = positions.length / 3;
  const tailBase = (nSta - 1) * nPts;
  positions.push(0, baselineY + stations[nSta - 1].y * shellH, stations[nSta - 1].z);
  uvs.push(0.5, 1);
  for (let i = 0; i < nPts; i++) {
    const i2 = (i + 1) % nPts;
    indices.push(tailCenter, tailBase + i, tailBase + i2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------- wheels ----------
// Lathe-turned tire with rounded shoulders + a spoked, two-tone rim face.
// Textures are cached per accent colour so 8 wheels don't bake 16 canvases.

const _texCache = new Map();
function cached(key, make) {
  if (!_texCache.has(key)) _texCache.set(key, make());
  return _texCache.get(key);
}

function makeTireTreadTexture() {
  return cached('tread', () => {
    const W = 128, H = 64;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    // sidewalls (top/bottom quarter of V) + tread band (middle)
    ctx.fillStyle = '#161616';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0b0b0b';
    ctx.fillRect(0, H * 0.22, W, H * 0.56);
    // staggered pin/lug tread
    ctx.fillStyle = '#2a2a2a';
    const lugs = 8;
    for (let i = 0; i < lugs; i++) {
      const x = (i / lugs) * W;
      for (let r = 0; r < 3; r++) {
        const off = (r % 2) * (W / lugs) * 0.5;
        ctx.fillRect(x + off + 2, H * (0.26 + r * 0.17), (W / lugs) * 0.42, H * 0.1);
      }
    }
    // sidewall lettering ticks
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    for (let i = 0; i < 16; i++) {
      ctx.fillRect(i * (W / 16) + 2, H * 0.06, 4, 2);
      ctx.fillRect(i * (W / 16) + 2, H * 0.9, 4, 2);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(5, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

function makeRimFaceTexture(accentHex, spokes = 6) {
  return cached(`rim:${accentHex}:${spokes}`, () => {
    const accent = new THREE.Color(accentHex);
    const S = 256;
    const canvas = document.createElement('canvas');
    canvas.width = S; canvas.height = S;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, S, S);
    const c = S / 2;
    // anodised outer lip
    ctx.beginPath(); ctx.arc(c, c, S * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = `#${accent.getHexString()}`; ctx.fill();
    // cut-out between lip and hub (transparent -> alphaTest)
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath(); ctx.arc(c, c, S * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    // machined spokes
    ctx.strokeStyle = '#d9dde3';
    ctx.lineCap = 'round';
    ctx.lineWidth = S * 0.075;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * S * 0.1, c + Math.sin(a) * S * 0.1);
      ctx.lineTo(c + Math.cos(a) * S * 0.44, c + Math.sin(a) * S * 0.44);
      ctx.stroke();
    }
    // hub + hex nut
    ctx.beginPath(); ctx.arc(c, c, S * 0.13, 0, Math.PI * 2);
    ctx.fillStyle = `#${accent.clone().multiplyScalar(0.7).getHexString()}`; ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.lineTo(c + Math.cos(a) * S * 0.06, c + Math.sin(a) * S * 0.06);
    }
    ctx.closePath(); ctx.fillStyle = '#f0f0f0'; ctx.fill();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

function buildWheel(radius, width, accent, spokes = 6) {
  const g = new THREE.Group();
  const rimR = radius * 0.6;

  // rounded-shoulder tire profile revolved around the axle
  const w = width / 2;
  const pts = [
    new THREE.Vector2(rimR, -w * 0.96),
    new THREE.Vector2(radius * 0.9, -w),
    new THREE.Vector2(radius * 0.975, -w * 0.9),
    new THREE.Vector2(radius, -w * 0.68),
    new THREE.Vector2(radius, w * 0.68),
    new THREE.Vector2(radius * 0.975, w * 0.9),
    new THREE.Vector2(radius * 0.9, w),
    new THREE.Vector2(rimR, w * 0.96),
  ];
  const tireMat = new THREE.MeshStandardMaterial({ map: makeTireTreadTexture(), roughness: 0.92, metalness: 0.0, side: THREE.DoubleSide });
  const tire = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);

  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.3, metalness: 0.95 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, width * 0.9, 24, 1, true), barrelMat);
  barrel.rotation.z = Math.PI / 2;
  g.add(barrel);

  const backMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.8 });
  const back = new THREE.Mesh(new THREE.CircleGeometry(rimR, 20), backMat);
  back.rotation.y = Math.PI / 2;
  g.add(back);

  const faceMat = new THREE.MeshStandardMaterial({
    map: makeRimFaceTexture(accent, spokes), alphaTest: 0.5, transparent: false,
    roughness: 0.28, metalness: 0.85, side: THREE.DoubleSide,
  });
  for (const side of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(rimR * 0.99, 28), faceMat);
    face.position.x = side * width * 0.4;
    face.rotation.y = side * Math.PI / 2;
    g.add(face);
  }
  return g;
}

// Spare tire for the arena props (same construction, any size).
export function buildTireProp(radius, width, accent = '#ffcc00') {
  return buildWheel(radius, width, accent, 5);
}

// ---------- shocks, antenna, light pods ----------

function addShocks(group, cfg, chassisY, accentHex) {
  const bodyMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.3, metalness: 0.5 });
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.15, metalness: 0.95 });
  const topY = chassisY + cfg.bodyH * 0.9;
  const bottomY = chassisY * 0.2;
  const len = Math.max(0.1, topY - bottomY);
  const corners = [
    [-cfg.bodyW * 0.5, cfg.bodyL * 0.3],
    [cfg.bodyW * 0.5, cfg.bodyL * 0.3],
    [-cfg.bodyW * 0.5, -cfg.bodyL * 0.3],
    [cfg.bodyW * 0.5, -cfg.bodyL * 0.3],
  ];
  for (const [x, z] of corners) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, len, 6), shaftMat);
    shaft.position.set(x, (topY + bottomY) / 2, z);
    group.add(shaft);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, len * 0.5, 8), bodyMat);
    body.position.set(x, bottomY + len * 0.32, z);
    group.add(body);
  }
}

function addDetails(group, cfg, chassisY, accentHex) {
  const antMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.6 });
  const tipMat = new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 0.7 });
  const antAngle = 0.3;
  const antLen = 0.42;
  const antBaseX = cfg.bodyW * 0.28, antBaseY = chassisY + cfg.shellH * 0.95, antBaseZ = -cfg.bodyL * 0.4;
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.012, antLen, 6), antMat);
  antenna.position.set(antBaseX, antBaseY + Math.cos(antAngle) * antLen * 0.5, antBaseZ);
  antenna.rotation.z = antAngle;
  group.add(antenna);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), tipMat);
  tip.position.set(antBaseX + Math.sin(antAngle) * antLen, antBaseY + Math.cos(antAngle) * antLen, antBaseZ);
  group.add(tip);

  const podMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0xfff6d2, emissive: 0xfff6d2, emissiveIntensity: 1.3 });
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.03), podMat);
    pod.position.set(side * cfg.bodyW * 0.3, chassisY + cfg.bodyH * 0.3, cfg.bodyL * 0.46);
    group.add(pod);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), lensMat);
    lens.position.set(side * cfg.bodyW * 0.3, chassisY + cfg.bodyH * 0.3, cfg.bodyL * 0.46 + 0.016);
    group.add(lens);
  }
}

// ---------- shared helpers for the Pro-Pulse body + rocket kit ----------

const TEAM_STYLE = {
  // body: candy base (dark->bright), accent: stripes, glow: underglow/thrusters, core: plasma core
  blue:   { body: ['#021452', '#0d36e0', '#3d6dff'], accent: '#d0021b', glow: '#22e6ff', core: '#d8fbff', flag: '#39ff14' },
  orange: { body: ['#6e0606', '#d4140f', '#ff5a1f'], accent: '#1846ff', glow: '#ff7a1a', core: '#fff1c4', flag: '#ff2bd6' },
};
export function teamStyle(team) { return TEAM_STYLE[team] || TEAM_STYLE.blue; }

function makeGlowTexture(roundRect = false) {
  return cached(`glow:${roundRect}`, () => {
    const S = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = S;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(roundRect ? 0.45 : 0.2, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

function makeFlameTexture() {
  return cached('flame', () => {
    const W = 32, H = 128;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    // cone UV: v=1 at the base (nozzle) -> v=0 at the tip
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    g.addColorStop(0.85, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

function makeTextDecalTexture(text, opts = {}) {
  const W = opts.w || 512, H = opts.h || 128;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  if (opts.roundel) {
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, Math.min(W, H) * 0.47, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.lineWidth = Math.min(W, H) * 0.06;
    ctx.strokeStyle = opts.ring || '#111111'; ctx.stroke();
  } else if (opts.plate) {
    ctx.fillStyle = opts.plate;
    const r = H * 0.22;
    ctx.beginPath();
    ctx.moveTo(r, 4); ctx.lineTo(W - r, 4); ctx.quadraticCurveTo(W - 4, 4, W - 4, r);
    ctx.lineTo(W - 4, H - r); ctx.quadraticCurveTo(W - 4, H - 4, W - r, H - 4);
    ctx.lineTo(r, H - 4); ctx.quadraticCurveTo(4, H - 4, 4, H - r);
    ctx.lineTo(4, r); ctx.quadraticCurveTo(4, 4, r, 4);
    ctx.fill();
  }
  ctx.font = `italic 900 ${opts.size || Math.round(H * 0.68)}px "Rajdhani", "Arial Black", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (opts.stroke) {
    ctx.lineWidth = opts.strokeWidth || 10;
    ctx.strokeStyle = opts.stroke;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, W / 2, H / 2 + 4);
  }
  ctx.fillStyle = opts.color || '#ffffff';
  ctx.fillText(text, W / 2, H / 2 + 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Candy-flake livery for the Pro-Pulse shell. Loft UVs: U = height around the
// cross-section (0 rocker -> 1 roof, mirrored on both sides), V = length
// (0 nose -> 1 tail). Canvas y is flipped (CanvasTexture.flipY).
function makeProPulseLivery(team) {
  const st = teamStyle(team);
  const W = 512, H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const U = (u) => u * W;
  const V = (v) => (1 - v) * H;

  // candy base: dark low on the flanks -> bright metallic up top
  const base = ctx.createLinearGradient(0, 0, W, 0);
  base.addColorStop(0.0, st.body[0]);
  base.addColorStop(0.45, st.body[1]);
  base.addColorStop(1.0, st.body[2]);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // metal flake sparkle
  for (let i = 0; i < 9000; i++) {
    const a = Math.random();
    ctx.fillStyle = a > 0.6 ? `rgba(255,255,255,${0.12 + Math.random() * 0.3})` : `rgba(0,0,0,${Math.random() * 0.15})`;
    ctx.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5);
  }

  // carbon rocker / side skirt
  ctx.fillStyle = '#121418';
  ctx.fillRect(0, 0, U(0.13), H);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, U(0.13), 2);

  // geometric side chevrons in the accent colour (lower flank, along the length)
  ctx.fillStyle = st.accent;
  for (let k = 0; k < 4; k++) {
    const v0 = 0.18 + k * 0.17;
    ctx.beginPath();
    ctx.moveTo(U(0.16), V(v0));
    ctx.lineTo(U(0.42), V(v0 + 0.05));
    ctx.lineTo(U(0.16), V(v0 + 0.10));
    ctx.lineTo(U(0.16), V(v0 + 0.07));
    ctx.lineTo(U(0.32), V(v0 + 0.05));
    ctx.lineTo(U(0.16), V(v0 + 0.03));
    ctx.closePath();
    ctx.fill();
  }
  // long accent sweep with a white pinstripe
  ctx.beginPath();
  ctx.moveTo(U(0.14), V(0.02));
  ctx.lineTo(U(0.5), V(0.12));
  ctx.lineTo(U(0.56), V(0.98));
  ctx.lineTo(U(0.46), V(0.98));
  ctx.lineTo(U(0.42), V(0.16));
  ctx.lineTo(U(0.14), V(0.08));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(U(0.565), 0, U(0.012), H);

  // twin roof racing stripes (U near 1 = roof centreline -> one stripe pair on top)
  ctx.fillStyle = '#f4f6ff';
  ctx.fillRect(U(0.9), 0, U(0.035), H);
  ctx.fillStyle = st.accent;
  ctx.fillRect(U(0.95), 0, U(0.05), H);

  // tinted glass: side windows, windshield, rear window
  const glass = (u0, u1, v0, v1, slant) => {
    const gr = ctx.createLinearGradient(U(u0), 0, U(u1), 0);
    gr.addColorStop(0, '#05070c');
    gr.addColorStop(0.6, '#141c2c');
    gr.addColorStop(1, '#2a3550');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(U(u0), V(v0 + slant));
    ctx.lineTo(U(u1), V(v0));
    ctx.lineTo(U(u1), V(v1));
    ctx.lineTo(U(u0), V(v1 - slant * 0.5));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0a0a0a';
    ctx.lineWidth = 4;
    ctx.stroke();
  };
  glass(0.6, 0.86, 0.37, 0.62, 0.04);  // side glass
  glass(0.78, 0.99, 0.27, 0.36, 0.0);  // windshield
  glass(0.82, 0.99, 0.64, 0.7, 0.0);   // rear window

  // shut lines
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  [[0.3, 0.13, 0.6], [0.62, 0.13, 0.6]].forEach(([v, u0, u1]) => {
    ctx.beginPath(); ctx.moveTo(U(u0), V(v)); ctx.lineTo(U(u1), V(v)); ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Raycast helpers to seat parts and decals exactly on the curved shell.
const _ray = new THREE.Raycaster();
function surfaceHit(mesh, origin, dir) {
  _ray.set(origin, dir.clone().normalize());
  const hits = _ray.intersectObject(mesh, false);
  return hits.length ? hits[0] : null;
}
function topY(mesh, x, z, fallback) {
  const h = surfaceHit(mesh, new THREE.Vector3(x, 10, z), new THREE.Vector3(0, -1, 0));
  return h ? h.point.y : fallback;
}

function orientFromBasis(xAxis, yAxis, zAxis) {
  const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  return new THREE.Euler().setFromRotationMatrix(m);
}

// Projected sticker on the shell: side = 'left' | 'right' | 'top'.
function addDecal(group, shell, tex, side, at, size) {
  let orient;
  if (side === 'right') orient = orientFromBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0));
  else if (side === 'left') orient = orientFromBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0));
  // 'top' reads from behind (chase cam), 'hood' reads from in front of the car
  else if (side === 'hood') orient = orientFromBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0));
  else orient = orientFromBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
  // find the surface point under the requested spot
  let p;
  if (side === 'top' || side === 'hood') {
    p = new THREE.Vector3(at.x, topY(shell, at.x, at.z, at.y), at.z);
  } else {
    const sx = side === 'right' ? 1 : -1;
    const h = surfaceHit(shell, new THREE.Vector3(sx * 5, at.y, at.z), new THREE.Vector3(-sx, 0, 0));
    p = h ? h.point : new THREE.Vector3(at.x * sx, at.y, at.z);
  }
  const geo = new DecalGeometry(shell, p, orient, size);
  if (!geo.attributes.position || geo.attributes.position.count === 0) return null;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, depthWrite: false, roughness: 0.25, metalness: 0.15,
    // the lofted shell's winding is inward (it renders DoubleSide), so decals
    // cut from it must be double-sided too or they get back-face culled
    side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const decal = new THREE.Mesh(geo, mat);
  decal.renderOrder = 2;
  group.add(decal);
  return decal;
}

// Twin rear rocket thrusters + underglow, fitted to every car so boost always
// has a visible source. Returns the FX handles animated by updateCarFx().
function addRocketKit(group, opts) {
  const { team, nozzleX, nozzleY, nozzleZ, nozzleR, glowW, glowL } = opts;
  const st = teamStyle(team);
  const alu = new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.28, metalness: 1.0 });
  const darkAlu = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.4, metalness: 0.9 });
  const fx = { flames: [], nozzles: [], underglow: null, turbines: [] };

  for (const sx of [-1, 1]) {
    const nz = new THREE.Group();
    nz.position.set(sx * nozzleX, nozzleY, nozzleZ);
    // bell nozzle turned on a lathe, opening toward -Z
    const r = nozzleR;
    const bellPts = [
      new THREE.Vector2(r * 0.55, 0.0),
      new THREE.Vector2(r * 0.75, -r * 0.4),
      new THREE.Vector2(r * 0.8, -r * 1.2),
      new THREE.Vector2(r * 1.0, -r * 1.9),
      new THREE.Vector2(r * 1.12, -r * 2.2),
      new THREE.Vector2(r * 0.98, -r * 2.25),
      new THREE.Vector2(r * 0.86, -r * 1.95),
    ];
    const bell = new THREE.Mesh(new THREE.LatheGeometry(bellPts, 20), alu);
    bell.rotation.x = Math.PI / 2; // lathe axis Y -> -Z after rotation
    nz.add(bell);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.05, r * 0.1, 6, 20), darkAlu);
    ring.position.z = -r * 2.2;
    nz.add(ring);
    // turbine face: glowing cone + dark blades
    const coreMat = new THREE.MeshBasicMaterial({ color: st.glow, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 0.78, r * 0.9, 18), coreMat);
    cone.rotation.x = -Math.PI / 2;
    cone.position.z = -r * 1.5;
    nz.add(cone);
    const blades = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(r * 0.12, r * 0.7, r * 0.05), darkAlu);
      b.rotation.z = (i / 6) * Math.PI * 2;
      b.position.set(Math.sin(b.rotation.z) * -r * 0.3, Math.cos(b.rotation.z) * r * 0.3, 0);
      blades.add(b);
    }
    blades.position.z = -r * 1.3;
    nz.add(blades);
    fx.turbines.push(blades);

    // exhaust flame: outer team-coloured cone + white-hot inner core
    const flameTex = makeFlameTexture();
    const outerMat = new THREE.MeshBasicMaterial({ map: flameTex, color: st.glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const innerMat = new THREE.MeshBasicMaterial({ map: flameTex, color: st.core, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const flameLen = r * 7;
    const outer = new THREE.Mesh(new THREE.ConeGeometry(r * 0.95, flameLen, 16, 1, true), outerMat);
    outer.geometry.translate(0, flameLen / 2, 0); // wide base at the nozzle, tip along +Y
    outer.rotation.x = -Math.PI / 2;               // +Y -> -Z (out the back)
    outer.position.z = -r * 2.15;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(r * 0.45, flameLen * 0.55, 12, 1, true), innerMat);
    inner.geometry.translate(0, flameLen * 0.55 / 2, 0);
    inner.rotation.x = -Math.PI / 2;
    inner.position.z = -r * 2.15;
    nz.add(outer, inner);
    fx.flames.push({ outer, inner, coreMat, length: 0 });
    fx.nozzles.push(new THREE.Vector3(sx * nozzleX, nozzleY, nozzleZ - r * 2.4));
    group.add(nz);
  }

  // underglow pool on the ground beneath the chassis
  const glowMat = new THREE.MeshBasicMaterial({ map: makeGlowTexture(true), color: st.glow, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(glowW, glowL), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.02;
  glow.renderOrder = 1;
  group.add(glow);
  fx.underglow = glow;
  // neon tube strips along the chassis sides
  const tubeMat = new THREE.MeshBasicMaterial({ color: st.glow });
  for (const sx of [-1, 1]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, glowL * 0.5, 6), tubeMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(sx * glowW * 0.2, opts.tubeY, 0);
    group.add(tube);
  }
  return fx;
}

// Flexing whip antenna with a neon pennant. Returns the segment chain.
function addWhipAntenna(group, base, color, segs = 6, segLen = 0.075) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5, metalness: 0.3 });
  const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.03, 10), new THREE.MeshStandardMaterial({ color: 0xc0c4cc, metalness: 1, roughness: 0.25 }));
  mount.position.copy(base);
  group.add(mount);
  const chain = [];
  let parent = new THREE.Group();
  parent.position.copy(base).add(new THREE.Vector3(0, 0.015, 0));
  group.add(parent);
  const root = parent;
  for (let i = 0; i < segs; i++) {
    const r0 = 0.0065 - i * 0.0007, r1 = 0.0065 - (i + 1) * 0.0007;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(r1, 0.002), Math.max(r0, 0.0025), segLen, 6), mat);
    seg.position.y = segLen / 2;
    parent.add(seg);
    const joint = new THREE.Group();
    joint.position.y = segLen;
    parent.add(joint);
    chain.push(parent);
    parent = joint;
  }
  // pennant flag at the tip
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.lineTo(-0.11, -0.025);
  flagShape.lineTo(0, -0.05);
  flagShape.closePath();
  const flagMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, side: THREE.DoubleSide, roughness: 0.5 });
  const flag = new THREE.Mesh(new THREE.ShapeGeometry(flagShape), flagMat);
  flag.rotation.y = -Math.PI / 2; // flag streams toward -Z (rearward)
  const flagPivot = new THREE.Group();
  flagPivot.add(flag);
  parent.add(flagPivot);
  return { root, chain, flag: flagPivot };
}

function addCrown(group, pos, scale = 1) {
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc533, metalness: 1, roughness: 0.18, emissive: 0x3a2400, emissiveIntensity: 0.4 });
  const crown = new THREE.Group();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.03, 20, 1, true), gold);
  band.material.side = THREE.DoubleSide;
  band.position.y = 0.015;
  crown.add(band);
  const gemColors = [0xff1744, 0x2979ff, 0x00e676, 0xff1744, 0x2979ff];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 6), gold);
    spike.position.set(Math.cos(a) * 0.047, 0.05, Math.sin(a) * 0.047);
    crown.add(spike);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), gold);
    ball.position.set(Math.cos(a) * 0.047, 0.072, Math.sin(a) * 0.047);
    crown.add(ball);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.008), new THREE.MeshStandardMaterial({ color: gemColors[i], emissive: gemColors[i], emissiveIntensity: 0.8, metalness: 0.2, roughness: 0.1 }));
    gem.position.set(Math.cos(a) * 0.051, 0.016, Math.sin(a) * 0.051);
    crown.add(gem);
  }
  crown.position.copy(pos);
  crown.scale.setScalar(scale);
  crown.rotation.z = -0.12; // worn at a jaunty angle
  group.add(crown);
  return crown;
}

// Silver R-clip through a white nylon body post (holds the Lexan shell on).
function addBodyClip(group, pos) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 8), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 }));
  post.position.copy(pos).add(new THREE.Vector3(0, 0.012, 0));
  group.add(post);
  const clip = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0028, 6, 18, Math.PI * 1.6), new THREE.MeshStandardMaterial({ color: 0xe6e9ee, metalness: 1, roughness: 0.15 }));
  clip.position.copy(pos).add(new THREE.Vector3(0, 0.02, 0));
  clip.rotation.y = Math.PI / 2;
  group.add(clip);
}

// ---------- Pro-Pulse 13: wide-body 1/10 buggy/coupe hybrid ----------

const PRO_PULSE = {
  bodyW: 1.02, bodyL: 1.1, shellH: 0.36, clearance: 0.13, bodyH: 0.2, deck: 0.42,
  wheelRF: 0.165, wheelRR: 0.19, wheelWF: 0.15, wheelWR: 0.2,
  trackF: 0.4, trackR: 0.36, axleF: 0.37, axleR: -0.34,
  // forward rake: nose sits low, tail rides high (y offsets in shellH units)
  profile: [
    { t: 0.00, w: 0.50, h: 0.14, y: -0.04 },
    { t: 0.07, w: 0.62, h: 0.24, y: -0.03 },
    { t: 0.18, w: 0.66, h: 0.33, y: -0.02 },
    { t: 0.30, w: 0.84, h: 0.52, y: 0.00 },
    { t: 0.44, w: 0.86, h: 0.98, y: 0.02 },
    { t: 0.60, w: 0.90, h: 0.96, y: 0.04 },
    { t: 0.72, w: 1.00, h: 0.62, y: 0.08 },
    { t: 0.86, w: 1.00, h: 0.54, y: 0.12 },
    { t: 1.00, w: 0.86, h: 0.44, y: 0.15 },
  ],
};

function buildProPulse(car, brandInfo, team) {
  const c = PRO_PULSE;
  const st = teamStyle(team);
  const group = new THREE.Group();
  group.name = car.id;
  const chassisY = c.clearance;

  const carbonMat = new THREE.MeshStandardMaterial({ map: makeCarbonTexture(), color: 0x9aa0aa, roughness: 0.32, metalness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.55, metalness: 0.3 });
  const aluMat = new THREE.MeshStandardMaterial({ color: 0xb8bec8, roughness: 0.3, metalness: 1.0 });
  const accentAnodized = new THREE.MeshStandardMaterial({ color: st.accent, roughness: 0.3, metalness: 0.85 });

  // aluminium chassis plate + battery tray
  const plate = new THREE.Mesh(new THREE.BoxGeometry(c.bodyW * 0.5, 0.025, c.bodyL * 0.78), aluMat);
  plate.position.set(0, chassisY * 0.55, 0);
  plate.castShadow = true;
  group.add(plate);

  // Lexan shell
  const shellMat = new THREE.MeshPhysicalMaterial({
    map: makeProPulseLivery(team), roughness: 0.26, metalness: 0.55,
    clearcoat: 1.0, clearcoatRoughness: 0.04, side: THREE.DoubleSide,
    envMapIntensity: 1.3,
  });
  const shell = new THREE.Mesh(buildLoftShell(c.profile, c.bodyW, c.bodyL, c.shellH, chassisY), shellMat);
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);
  shell.updateMatrixWorld(true);

  // front impact splitter (carbon plate + accent lip)
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(c.bodyW * 0.82, 0.014, 0.16), carbonMat);
  splitter.position.set(0, chassisY - 0.03, c.bodyL / 2 - 0.02);
  group.add(splitter);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(c.bodyW * 0.84, 0.02, 0.012), accentAnodized);
  lip.position.set(0, chassisY - 0.025, c.bodyL / 2 + 0.06);
  group.add(lip);
  for (const sx of [-1, 1]) {
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.05, 0.1), carbonMat);
    canard.position.set(sx * c.bodyW * 0.41, chassisY - 0.005, c.bodyL / 2 + 0.01);
    group.add(canard);
  }

  // open-wheel front suspension: upper/lower A-arms, steering knuckle, shocks
  const shockBody = new THREE.MeshStandardMaterial({ color: st.accent, roughness: 0.25, metalness: 0.9 });
  const shockShaft = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.1, metalness: 1.0 });
  const bar = (a, b, r, mat) => {
    const dir = b.clone().sub(a);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dir.length(), 6), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    group.add(m);
    return m;
  };
  for (const sx of [-1, 1]) {
    const hub = new THREE.Vector3(sx * (c.trackF - c.wheelWF * 0.5), c.wheelRF, c.axleF);
    for (const [y, dz] of [[c.wheelRF - 0.06, 0.05], [c.wheelRF - 0.06, -0.05], [c.wheelRF + 0.05, 0.03], [c.wheelRF + 0.05, -0.03]]) {
      bar(new THREE.Vector3(sx * 0.1, y, c.axleF + dz), hub.clone().setY(y), 0.008, darkMat);
    }
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.05), accentAnodized);
    knuckle.position.copy(hub);
    group.add(knuckle);
    const top = new THREE.Vector3(sx * 0.13, chassisY + 0.17, c.axleF - 0.03);
    const bottom = new THREE.Vector3(sx * (c.trackF - 0.13), c.wheelRF - 0.05, c.axleF - 0.01);
    bar(top, bottom, 0.006, shockShaft);
    const mid = top.clone().lerp(bottom, 0.35);
    bar(top, mid, 0.016, shockBody);
    // rear shocks peek out under the wide fenders
    const rTop = new THREE.Vector3(sx * 0.14, chassisY + 0.16, c.axleR + 0.06);
    const rBot = new THREE.Vector3(sx * (c.trackR - 0.08), c.wheelRR - 0.08, c.axleR + 0.04);
    bar(rTop, rBot, 0.006, shockShaft);
    bar(rTop, rTop.clone().lerp(rBot, 0.4), 0.017, shockBody);
  }

  // oversized carbon rear wing with accent endplates on aluminium struts
  const wingY = chassisY + 0.4;
  const wingZ = -c.bodyL / 2 + 0.02;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(c.bodyW * 1.22, 0.012, 0.21), carbonMat);
  wing.position.set(0, wingY, wingZ);
  wing.rotation.x = -0.12;
  wing.castShadow = true;
  group.add(wing);
  const gurney = new THREE.Mesh(new THREE.BoxGeometry(c.bodyW * 1.22, 0.025, 0.006), accentAnodized);
  gurney.position.set(0, wingY + 0.01, wingZ - 0.105);
  group.add(gurney);
  for (const sx of [-1, 1]) {
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.11, 0.26), accentAnodized);
    end.position.set(sx * c.bodyW * 0.61, wingY - 0.02, wingZ);
    group.add(end);
    const deckY = topY(shell, sx * 0.1, wingZ + 0.08, chassisY + c.shellH * 0.6);
    bar(new THREE.Vector3(sx * 0.1, deckY - 0.01, wingZ + 0.08), new THREE.Vector3(sx * 0.1, wingY - 0.005, wingZ + 0.02), 0.008, aluMat);
  }

  // halo headlights: lens + glowing ring, flush with the nose
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const haloMat = new THREE.MeshBasicMaterial({ color: 0xbff4ff });
  const headlights = [];
  for (const sx of [-1, 1]) {
    const hy = chassisY + 0.025;
    const hit = surfaceHit(shell, new THREE.Vector3(sx * 0.13, hy, 3), new THREE.Vector3(0, 0, -1));
    const p = hit ? hit.point : new THREE.Vector3(sx * 0.13, hy, c.bodyL / 2);
    const n = hit && hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 0, 1);
    const holder = new THREE.Group();
    holder.position.copy(p).addScaledVector(n, 0.004);
    holder.lookAt(holder.position.clone().add(n));
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), lensMat);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 6, 24), haloMat);
    holder.add(lens, halo);
    group.add(holder);
    headlights.push(halo);
  }
  // tail light bar
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff1030 });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(c.bodyW * 0.7, 0.012, 0.006), tailMat);
  const tailHit = surfaceHit(shell, new THREE.Vector3(0, chassisY + 0.1, -3), new THREE.Vector3(0, 0, 1));
  tail.position.copy(tailHit ? tailHit.point : new THREE.Vector3(0, chassisY + 0.1, -c.bodyL / 2)).add(new THREE.Vector3(0, 0, -0.004));
  group.add(tail);

  // sponsor decals + race number
  const pro = makeTextDecalTexture('PRO-PULSE', { color: '#ffffff', stroke: '#0a0a0a', strokeWidth: 12 });
  const boostTech = makeTextDecalTexture('BOOST-TECH', { color: '#0a0a0a', plate: '#ffd21f', size: 74 });
  const nitro = makeTextDecalTexture('NITRO-CORE', { color: '#ffffff', plate: '#111111', size: 70 });
  const num = makeTextDecalTexture('13', { w: 256, h: 256, roundel: true, ring: st.accent, color: '#0a0a0a', size: 170 });
  for (const side of ['left', 'right']) {
    addDecal(group, shell, pro, side, { x: 0.3, y: chassisY + c.shellH * 0.2, z: 0.03 }, new THREE.Vector3(0.38, 0.085, 0.2));
    addDecal(group, shell, num, side, { x: 0.3, y: chassisY + c.shellH * 0.5, z: 0.06 }, new THREE.Vector3(0.17, 0.17, 0.2));
    addDecal(group, shell, nitro, side, { x: 0.3, y: chassisY + c.shellH * 0.42, z: -0.36 }, new THREE.Vector3(0.22, 0.055, 0.2));
  }
  addDecal(group, shell, boostTech, 'hood', { x: 0, y: chassisY + c.shellH * 0.4, z: 0.36 }, new THREE.Vector3(0.24, 0.06, 0.3));
  addDecal(group, shell, num, 'top', { x: 0, y: chassisY + c.shellH, z: 0.0 }, new THREE.Vector3(0.17, 0.17, 0.3));

  // silver roof/hood body clips
  for (const [x, z] of [[0, 0.28], [0, -0.3], [0.17, -0.3], [-0.17, -0.3]]) {
    addBodyClip(group, new THREE.Vector3(x, topY(shell, x, z, chassisY + c.shellH * 0.5), z));
  }

  // roof novelty topper: mini crown
  addCrown(group, new THREE.Vector3(0.0, topY(shell, 0, -0.12, chassisY + c.shellH) - 0.004, -0.12), 1.15);

  // flexing whip antenna with neon pennant (rear-left of the roof)
  const antBase = new THREE.Vector3(-0.2, 0, -0.24);
  antBase.y = topY(shell, antBase.x, antBase.z, chassisY + c.shellH * 0.7);
  const antenna = addWhipAntenna(group, antBase, st.flag);

  // wheels: staggered (bigger, wider rears = raked stance), dish rims in team accent
  const wheels = {};
  const mount = (key, x, z, r, w) => {
    const wh = buildWheel(r, w, st.accent, 5);
    wh.rotation.order = 'YXZ'; // steer (Y) first, then spin about the wheel's own axle (X): no wobble
    wh.position.set(x, r, z);
    group.add(wh);
    wheels[key] = wh;
  };
  mount('fl', -c.trackF, c.axleF, c.wheelRF, c.wheelWF);
  mount('fr', c.trackF, c.axleF, c.wheelRF, c.wheelWF);
  mount('rl', -c.trackR, c.axleR, c.wheelRR, c.wheelWR);
  mount('rr', c.trackR, c.axleR, c.wheelRR, c.wheelWR);

  const fx = addRocketKit(group, {
    team, nozzleX: 0.15, nozzleY: chassisY + 0.11, nozzleZ: -c.bodyL / 2 + 0.03, nozzleR: 0.062,
    glowW: c.bodyW * 1.55, glowL: c.bodyL * 1.45, tubeY: chassisY * 0.4,
  });
  fx.antenna = antenna;
  fx.headlights = headlights;

  const scale = car.scale || 1;
  group.scale.setScalar(scale);
  return {
    group,
    wheels,
    wheelRadius: c.wheelRR * scale,
    halfLength: (c.bodyL / 2) * scale,
    halfWidth: (c.trackR + c.wheelWR / 2) * scale,
    height: (c.deck + 0.3) * scale,
    fx,
  };
}

// ---------- assembly ----------

// opts.team: 'blue' | 'orange' - picks underglow/thruster colours (and the
// Pro-Pulse livery). Defaults to blue for the garage preview.
export function buildCarMesh(car, brandInfo, opts = {}) {
  const team = opts.team || 'blue';
  if (car.chassisType === 'proPulse') return buildProPulse(car, brandInfo, team);

  const cfg = CLASS_CONFIG[car.chassisType] || CLASS_CONFIG.buggy;
  const scale = car.scale || 1;
  const group = new THREE.Group();
  group.name = car.id;

  const accent = brandInfo.accent;
  const trimColor = new THREE.Color(brandInfo.trim);
  const trimMat = new THREE.MeshStandardMaterial({ map: makeCarbonTexture(), color: trimColor, roughness: 0.45, metalness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6, metalness: 0.2 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.4, metalness: 0.2, emissive: accent, emissiveIntensity: 0.08 });

  const chassisY = cfg.clearance;

  // Chassis tub (barely visible, mostly hidden by shell, grounds the silhouette)
  const tub = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW * 0.9, cfg.bodyH * 0.35, cfg.bodyL * 0.88), darkMat);
  tub.position.set(0, chassisY * 0.6, 0);
  tub.castShadow = true;
  group.add(tub);

  // Lofted, contoured body shell with painted livery (glossy clear-coated Lexan)
  const brandLetter = (brandInfo.name || '?')[0].toUpperCase();
  const liveryTex = makeLiveryTexture(car.color, accent, brandLetter);
  const shellMat = new THREE.MeshPhysicalMaterial({
    map: liveryTex, roughness: 0.28, metalness: 0.35,
    clearcoat: 1.0, clearcoatRoughness: 0.06, side: THREE.DoubleSide,
    envMapIntensity: 1.2,
  });
  const shellGeo = buildLoftShell(cfg.profile, cfg.bodyW, cfg.bodyL, cfg.shellH, chassisY);
  const shell = new THREE.Mesh(shellGeo, shellMat);
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);

  addShocks(group, cfg, chassisY, accent);
  addDetails(group, cfg, chassisY, accent);

  // Roll cage (buggy/truggy/monster truck/rock crawler)
  if (cfg.cage) {
    const barRadius = 0.025;
    const cageTop = cfg.deck;
    const pts = [
      [[-cfg.bodyW * 0.4, chassisY + cfg.bodyH * 0.6, cfg.bodyL * 0.25], [-cfg.bodyW * 0.4, chassisY + cageTop, -cfg.bodyL * 0.15]],
      [[cfg.bodyW * 0.4, chassisY + cfg.bodyH * 0.6, cfg.bodyL * 0.25], [cfg.bodyW * 0.4, chassisY + cageTop, -cfg.bodyL * 0.15]],
      [[-cfg.bodyW * 0.4, chassisY + cageTop, -cfg.bodyL * 0.15], [cfg.bodyW * 0.4, chassisY + cageTop, -cfg.bodyL * 0.15]],
      [[-cfg.bodyW * 0.4, chassisY + cageTop, -cfg.bodyL * 0.4], [cfg.bodyW * 0.4, chassisY + cageTop, -cfg.bodyL * 0.4]],
      [[-cfg.bodyW * 0.4, chassisY + cageTop, -cfg.bodyL * 0.15], [-cfg.bodyW * 0.4, chassisY + cageTop, -cfg.bodyL * 0.4]],
      [[cfg.bodyW * 0.4, chassisY + cageTop, -cfg.bodyL * 0.15], [cfg.bodyW * 0.4, chassisY + cageTop, -cfg.bodyL * 0.4]],
    ];
    for (const [a, b] of pts) {
      const start = new THREE.Vector3(...a);
      const end = new THREE.Vector3(...b);
      const dir = end.clone().sub(start);
      const len = dir.length();
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(barRadius, barRadius, len, 6), trimMat);
      bar.position.copy(start).add(end).multiplyScalar(0.5);
      bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      group.add(bar);
    }
  }

  // Pickup bed (short course / stadium truck)
  if (cfg.bed) {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW * 0.85, cfg.bodyH * 0.5, cfg.bodyL * 0.3), darkMat);
    bed.position.set(0, chassisY + cfg.bodyH * 0.8, -cfg.bodyL * 0.3);
    group.add(bed);
    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW * 0.7, 0.04, 0.04), accentMat);
    lightBar.position.set(0, chassisY + cfg.bodyH * 1.1, -cfg.bodyL * 0.42);
    group.add(lightBar);
  }

  // Rear wing (buggy/truggy)
  if (cfg.wing) {
    const wingPost1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.03), darkMat);
    wingPost1.position.set(-cfg.bodyW * 0.3, chassisY + cfg.bodyH * 1.3, -cfg.bodyL * 0.42);
    group.add(wingPost1);
    const wingPost2 = wingPost1.clone();
    wingPost2.position.x = cfg.bodyW * 0.3;
    group.add(wingPost2);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW * 0.95, 0.02, cfg.bodyL * 0.16), trimMat);
    wing.position.set(0, chassisY + cfg.bodyH * 1.42, -cfg.bodyL * 0.44);
    wing.castShadow = true;
    group.add(wing);
  }

  // Wheels
  const axleFront = cfg.bodyL * 0.34;
  const axleRear = -cfg.bodyL * 0.34;
  const trackHalf = cfg.track;
  const wheels = {};

  function mountWheel(key, x, z, radius) {
    const w = buildWheel(radius, cfg.wheelW, accent);
    w.rotation.order = 'YXZ'; // steer (Y) first, then spin about the wheel's own axle (X): no wobble
    w.position.set(x, radius, z);
    group.add(w);
    wheels[key] = w;
  }
  mountWheel('fl', -trackHalf, axleFront, cfg.wheelRF);
  mountWheel('fr', trackHalf, axleFront, cfg.wheelRF);
  mountWheel('rl', -trackHalf, axleRear, cfg.wheelRR);
  mountWheel('rr', trackHalf, axleRear, cfg.wheelRR);

  // Rocket League kit on every rig: twin rear thrusters + team underglow
  const fx = addRocketKit(group, {
    team,
    nozzleX: cfg.bodyW * 0.17,
    nozzleY: chassisY + cfg.bodyH * 0.55,
    nozzleZ: -cfg.bodyL / 2 + 0.02,
    nozzleR: 0.04 + cfg.bodyW * 0.02,
    glowW: (trackHalf + cfg.wheelW) * 2.0,
    glowL: cfg.bodyL * 1.4,
    tubeY: chassisY * 0.45,
  });

  group.scale.setScalar(scale);

  const maxRadius = Math.max(cfg.wheelRF, cfg.wheelRR);

  return {
    group,
    wheels,
    wheelRadius: maxRadius * scale,
    halfLength: (cfg.bodyL / 2) * scale,
    halfWidth: (cfg.bodyW / 2 + cfg.wheelW / 2) * scale,
    height: (cfg.deck + 0.3) * scale,
    fx,
  };
}

// Per-frame animation of a built car's FX: thruster flames + turbines,
// underglow pulse, antenna flex and pennant flutter, headlight shimmer.
// s: { boosting, flying, kick, speed, accel, time, dt }
export function updateCarFx(built, s) {
  const fx = built.fx;
  if (!fx) return;
  const thrust = s.boosting || s.flying ? 1 : 0;
  for (const f of fx.flames) {
    const target = thrust ? 1 + (s.kick > 0 ? 0.6 : 0) : 0;
    f.length += (target - f.length) * Math.min(1, s.dt * 14);
    const flicker = 0.85 + Math.random() * 0.3;
    const len = Math.max(0.001, f.length * flicker);
    f.outer.scale.set(1 + f.length * 0.15, len, 1 + f.length * 0.15);
    f.inner.scale.set(1, len, 1);
    f.outer.material.opacity = Math.min(1, f.length) * 0.85;
    f.inner.material.opacity = Math.min(1, f.length);
    f.outer.visible = f.inner.visible = f.length > 0.02;
    f.coreMat.opacity = 0.55 + f.length * 0.45;
  }
  for (const t of fx.turbines) t.rotation.z += s.dt * (6 + Math.abs(s.speed) * 1.5 + thrust * 40);
  if (fx.underglow) {
    fx.underglow.material.opacity = 0.42 + Math.sin(s.time * 3.2) * 0.06 + thrust * 0.25;
  }
  if (fx.antenna) {
    // the whip bends back under acceleration and wobbles with speed
    const bendBack = Math.max(-0.5, Math.min(0.9, s.accel * 0.025 + Math.abs(s.speed) * 0.012));
    const wobble = Math.sin(s.time * 9) * (0.04 + Math.min(0.12, Math.abs(s.speed) * 0.004));
    const n = fx.antenna.chain.length;
    fx.antenna.chain.forEach((seg, i) => {
      const k = (i + 1) / n;
      seg.rotation.x = -(bendBack * 0.32 * k) + wobble * k;
      seg.rotation.z = Math.sin(s.time * 7 + i) * 0.02 * k;
    });
    fx.antenna.flag.rotation.y = Math.sin(s.time * (10 + Math.abs(s.speed) * 0.4)) * 0.35;
  }
  if (fx.headlights) {
    for (const h of fx.headlights) h.scale.setScalar(1 + Math.sin(s.time * 6) * 0.04);
  }
}
