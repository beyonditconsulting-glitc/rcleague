import * as THREE from 'three';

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

function makeTireTreadTexture() {
  const W = 64, H = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0d0d0d';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#262626';
  const lugs = 7;
  for (let i = 0; i < lugs; i++) {
    const x = (i / lugs) * W;
    ctx.save();
    ctx.translate(x + W / lugs / 2, H / 2);
    ctx.rotate(0.4);
    ctx.fillRect(-(W / lugs) * 0.32, -H * 0.6, (W / lugs) * 0.64, H * 1.2);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRimTexture(accentHex) {
  const accent = new THREE.Color(accentHex);
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(0, 0, S, S);
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.48, 0, Math.PI * 2);
  ctx.fillStyle = `#${accent.getHexString()}`;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S * 0.30, 0, Math.PI * 2);
  ctx.fillStyle = '#1a1a1a';
  ctx.fill();
  ctx.fillStyle = '#d8d8d8';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bx = S / 2 + Math.cos(a) * S * 0.18;
    const by = S / 2 + Math.sin(a) * S * 0.18;
    ctx.beginPath();
    ctx.arc(bx, by, S * 0.025, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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

function buildWheel(radius, width, accent) {
  const g = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({ map: makeTireTreadTexture(), roughness: 0.95, metalness: 0.05 });
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 28), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);

  const rimMat = new THREE.MeshStandardMaterial({ map: makeRimTexture(accent), roughness: 0.35, metalness: 0.75 });
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width * 1.01, 24), rimMat);
  rim.rotation.z = Math.PI / 2;
  g.add(rim);

  return g;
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

// ---------- assembly ----------

export function buildCarMesh(car, brandInfo) {
  const cfg = CLASS_CONFIG[car.chassisType] || CLASS_CONFIG.buggy;
  const scale = car.scale || 1;
  const group = new THREE.Group();
  group.name = car.id;

  const accent = brandInfo.accent;
  const trimColor = new THREE.Color(brandInfo.trim);
  const trimMat = new THREE.MeshStandardMaterial({ map: makeCarbonTexture(), color: trimColor, roughness: 0.55, metalness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6, metalness: 0.2 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.4, metalness: 0.2, emissive: accent, emissiveIntensity: 0.08 });

  const chassisY = cfg.clearance;

  // Chassis tub (barely visible, mostly hidden by shell, grounds the silhouette)
  const tub = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW * 0.9, cfg.bodyH * 0.35, cfg.bodyL * 0.88), darkMat);
  tub.position.set(0, chassisY * 0.6, 0);
  tub.castShadow = true;
  group.add(tub);

  // Lofted, contoured body shell with painted livery
  const brandLetter = (brandInfo.name || '?')[0].toUpperCase();
  const liveryTex = makeLiveryTexture(car.color, accent, brandLetter);
  const shellMat = new THREE.MeshPhysicalMaterial({
    map: liveryTex, roughness: 0.32, metalness: 0.12,
    clearcoat: 1.0, clearcoatRoughness: 0.18, side: THREE.DoubleSide,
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
    w.position.set(x, radius, z);
    group.add(w);
    wheels[key] = w;
  }
  mountWheel('fl', -trackHalf, axleFront, cfg.wheelRF);
  mountWheel('fr', trackHalf, axleFront, cfg.wheelRF);
  mountWheel('rl', -trackHalf, axleRear, cfg.wheelRR);
  mountWheel('rr', trackHalf, axleRear, cfg.wheelRR);

  group.scale.setScalar(scale);

  const maxRadius = Math.max(cfg.wheelRF, cfg.wheelRR);

  return {
    group,
    wheels,
    wheelRadius: maxRadius * scale,
    halfLength: (cfg.bodyL / 2) * scale,
    halfWidth: (cfg.bodyW / 2 + cfg.wheelW / 2) * scale,
    height: (cfg.deck + 0.3) * scale,
  };
}
