import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildTireProp } from './carModel.js';
import { homeSign } from './physics.js';
import { buildAds } from './ads.js';
import { mergeStatic } from './batch.js';

// Arena dimensions (meters) — enclosed Rocket-League-style pitch.
export const ARENA = {
  halfX: 32.5,       // field half-width (25% larger than the original 26)
  halfZ: 50,          // field half-length (25% larger than the original 40)
  height: 22.5,       // wall/ceiling height (25% larger than the original 18)
  goalHalfWidth: 10.625,
  goalHeight: 9.375,
  goalDepth: 6.25,
  cornerCut: 8.75,    // size of the 45-degree corner bevels
  kickboard: 3.2,     // height of the solid workbench border boards
};

const TEAM_HEX = { blue: 0x2fa3ff, orange: 0xff7a2f };

function canvasTex(w, h, draw, opts = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  if (opts.color !== false) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = opts.aniso || 8;
  if (opts.repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  return tex;
}

function rand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------------------------------------------------------------- textures

function workshopBackdropTexture() {
  return canvasTex(4, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#07080c');
    g.addColorStop(0.45, '#1b1712');
    g.addColorStop(0.7, '#2d241a');
    g.addColorStop(1, '#120f0b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

// Plywood workbench top: grain, glue stains, saw kerfs, sawdust, pencil marks.
function benchTexture() {
  const r = rand(7);
  return canvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#9c7347';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const y = r() * h;
      ctx.strokeStyle = `rgba(${70 + r() * 40},${42 + r() * 25},${20 + r() * 15},${0.08 + r() * 0.18})`;
      ctx.lineWidth = 1 + r() * 4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 64) ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * (4 + r() * 10));
      ctx.stroke();
    }
    // plywood sheet seams
    ctx.strokeStyle = 'rgba(40,24,10,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
    // oil / glue / paint stains
    for (let i = 0; i < 26; i++) {
      const x = r() * w, y = r() * h, rad = 10 + r() * 60;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const dark = r() < 0.7;
      g.addColorStop(0, dark ? 'rgba(30,18,8,0.45)' : 'rgba(40,90,160,0.25)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    // saw kerfs and scratches
    for (let i = 0; i < 60; i++) {
      ctx.strokeStyle = `rgba(255,235,200,${0.08 + r() * 0.12})`;
      ctx.lineWidth = 1;
      const x = r() * w, y = r() * h, a = r() * Math.PI, l = 20 + r() * 120;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    // sawdust specks
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = `rgba(${200 + r() * 55},${170 + r() * 50},${120 + r() * 40},${r() * 0.35})`;
      ctx.fillRect(r() * w, r() * h, 1.5, 1.5);
    }
    // pencil measurement marks
    ctx.strokeStyle = 'rgba(40,40,40,0.5)';
    for (let i = 0; i < 40; i++) {
      const x = 40 + i * 24;
      ctx.beginPath(); ctx.moveTo(x, 20); ctx.lineTo(x, i % 5 === 0 ? 44 : 32); ctx.stroke();
    }
  }, { repeat: [3, 3] });
}

// Painted turf: mow stripes, team-tinted halves, crisp white markings.
function turfTexture(W, L) {
  const CW = 1024, CH = Math.round(1024 * (L / W));
  const px = (x) => ((x + W / 2) / W) * CW;
  const pz = (z) => ((z + L / 2) / L) * CH; // canvas top = world -Z
  const s = CW / W; // px per metre
  const r = rand(3);
  return canvasTex(CW, CH, (ctx) => {
    ctx.fillStyle = '#137a2c';
    ctx.fillRect(0, 0, CW, CH);
    // mow stripes across the pitch
    const stripes = 14;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(0, pz(-ARENA.halfZ) + (i * (pz(ARENA.halfZ) - pz(-ARENA.halfZ))) / stripes, CW, (pz(ARENA.halfZ) - pz(-ARENA.halfZ)) / stripes);
    }
    // team halves (blue home = +Z, orange home = -Z)
    const tint = (team, z0, z1) => {
      const g = ctx.createLinearGradient(0, pz(z0), 0, pz(z1));
      const c = team === 'blue' ? '47,163,255' : '255,122,47';
      g.addColorStop(0, `rgba(${c},0.0)`);
      g.addColorStop(1, `rgba(${c},0.16)`);
      ctx.fillStyle = g;
      ctx.fillRect(px(-ARENA.halfX), Math.min(pz(z0), pz(z1)), px(ARENA.halfX) - px(-ARENA.halfX), Math.abs(pz(z1) - pz(z0)));
    };
    tint(homeSign('blue') > 0 ? 'blue' : 'orange', 0, ARENA.halfZ);
    tint(homeSign('blue') > 0 ? 'orange' : 'blue', 0, -ARENA.halfZ);
    // grass blade noise
    for (let i = 0; i < 26000; i++) {
      ctx.fillStyle = r() < 0.5 ? `rgba(20,60,20,${r() * 0.25})` : `rgba(140,220,120,${r() * 0.12})`;
      ctx.fillRect(r() * CW, r() * CH, 1, 2);
    }
    // markings
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 0.35 * s;
    ctx.strokeRect(px(-ARENA.halfX + 0.6), pz(-ARENA.halfZ + 0.6), (ARENA.halfX - 0.6) * 2 * s, (ARENA.halfZ - 0.6) * 2 * s);
    ctx.beginPath(); ctx.moveTo(px(-ARENA.halfX), pz(0)); ctx.lineTo(px(ARENA.halfX), pz(0)); ctx.stroke();
    ctx.beginPath(); ctx.arc(px(0), pz(0), 9 * s, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(px(0), pz(0), 0.6 * s, 0, Math.PI * 2); ctx.fill();
    for (const zs of [-1, 1]) {
      const zl = zs * ARENA.halfZ;
      // penalty box + six-yard box + arc
      const pbW = ARENA.goalHalfWidth + 9, pbD = 15;
      ctx.strokeRect(px(-pbW), Math.min(pz(zl), pz(zl - zs * pbD)), pbW * 2 * s, pbD * s);
      const gbW = ARENA.goalHalfWidth + 3, gbD = 6;
      ctx.strokeRect(px(-gbW), Math.min(pz(zl), pz(zl - zs * gbD)), gbW * 2 * s, gbD * s);
      ctx.beginPath();
      ctx.arc(px(0), pz(zl - zs * pbD), 6 * s, zs > 0 ? Math.PI : 0, zs > 0 ? 0 : Math.PI, zs < 0);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(px(0), pz(zl - zs * 11), 0.5 * s, 0, Math.PI * 2); ctx.fill();
    }
    // corner arcs
    for (const xs of [-1, 1]) for (const zs of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(px(xs * (ARENA.halfX - 0.6)), pz(zs * (ARENA.halfZ - 0.6)), 2 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    // turf mat edge binding (outside the field)
    ctx.strokeStyle = '#0f0f0f';
    ctx.lineWidth = 0.8 * s;
    ctx.strokeRect(2, 2, CW - 4, CH - 4);
  });
}

function grassBumpTexture() {
  const r = rand(11);
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = Math.floor(60 + r() * 140);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(r() * w, r() * h, 1, 1 + r() * 3);
    }
  }, { repeat: [70, 110], color: false });
}

// Pine 2x4 border board (sponsor LED boards are mounted on its inner face).
function kickboardTexture() {
  const r = rand(5);
  return canvasTex(2048, 128, (ctx, w, h) => {
    ctx.fillStyle = '#c9a26b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      ctx.strokeStyle = `rgba(120,80,40,${0.1 + r() * 0.2})`;
      ctx.lineWidth = 1 + r() * 2;
      const y = r() * h;
      ctx.beginPath(); ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 80) ctx.lineTo(x, y + Math.sin(x * 0.004 + i) * 6);
      ctx.stroke();
    }
    for (let i = 0; i < 7; i++) { // knots
      const x = r() * w, y = 20 + r() * (h - 40);
      ctx.fillStyle = 'rgba(90,55,25,0.55)';
      ctx.beginPath(); ctx.ellipse(x, y, 10 + r() * 8, 5 + r() * 3, 0, 0, Math.PI * 2); ctx.fill();
    }
    // screw heads
    ctx.fillStyle = '#d8d8d8';
    for (let x = 30; x < w; x += 256) {
      for (const y of [14, h - 14]) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
    }
  }, { repeat: [1, 1] });
}

function pegboardTexture() {
  return canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#6b5236';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#20170e';
    for (let y = 16; y < h; y += 32) for (let x = 16; x < w; x += 32) {
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }, { repeat: [14, 6] });
}

function netTexture(colorCss) {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = colorCss;
    ctx.lineWidth = 3;
    const step = 32;
    // hexagonal net mesh
    for (let y = 0; y <= h + step; y += step * 0.866) {
      const row = Math.round(y / (step * 0.866));
      for (let x = (row % 2) * step / 2; x <= w + step; x += step) {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
          const xx = x + Math.cos(a) * step * 0.5, yy = y + Math.sin(a) * step * 0.5;
          if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  }, { repeat: [4, 2] });
}

function goalZoneTexture() {
  return canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.0)');
    g.addColorStop(1, 'rgba(255,255,255,0.85)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 3;
    for (let y = 0; y < h; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  });
}

function lipoLabelTexture() {
  return canvasTex(1024, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#0d0d10'); g.addColorStop(1, '#1d1f26');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#39ff14';
    ctx.fillRect(0, h * 0.72, w, h * 0.08);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 150px "Rajdhani", "Arial Black", Arial, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('NITRO-CORE', 40, h * 0.3);
    ctx.font = '700 72px "Rajdhani", Arial, sans-serif';
    ctx.fillStyle = '#c9ccd6';
    ctx.fillText('6S 22.2V  5000mAh  100C  LiPo', 44, h * 0.58);
    ctx.font = '600 40px Arial, sans-serif';
    ctx.fillStyle = '#111';
    ctx.fillText('CHARGE AT 1C • NEVER LEAVE UNATTENDED', 44, h * 0.76);
  });
}

function transmitterScreenTexture() {
  return canvasTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#04161c'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#5ff6ff';
    ctx.font = '700 34px monospace';
    ctx.fillText('2.4GHz', 14, 44);
    ctx.font = '600 22px monospace';
    ctx.fillText('MDL 13  PRO-PULSE', 14, 80);
    ctx.fillRect(14, 96, 160, 12);
    ctx.fillStyle = '#04161c'; ctx.fillRect(150, 98, 22, 8);
  });
}

// ---------------------------------------------------------------- props

function blobShadow(w, l) {
  const tex = canvasTex(128, 128, (ctx, cw, ch) => {
    const g = ctx.createRadialGradient(cw / 2, ch / 2, 0, cw / 2, ch / 2, cw / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.6)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.05;
  return m;
}

function buildScrewdriver(handleColor, tip = 'phillips') {
  const g = new THREE.Group();
  const handleMat = new THREE.MeshPhysicalMaterial({ color: handleColor, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, metalness: 0.0, sheen: 0.4 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.85 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe8ebef, roughness: 0.12, metalness: 1.0 });
  // fluted handle along +X
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 22, 10), handleMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.x = 11;
  g.add(handle);
  for (let i = 0; i < 10; i++) { // rubber grip inserts in the flutes
    const a = (i / 10) * Math.PI * 2;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(14, 0.9, 1.4), rubberMat);
    strip.position.set(12, Math.cos(a) * 4.2, Math.sin(a) * 4.2);
    strip.rotation.x = a;
    g.add(strip);
  }
  const cap = new THREE.Mesh(new THREE.SphereGeometry(4.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), handleMat);
  cap.rotation.z = -Math.PI / 2;
  cap.position.x = 22;
  g.add(cap);
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.2, 3, 16), chrome);
  ferrule.rotation.z = Math.PI / 2;
  ferrule.position.x = -1.5;
  g.add(ferrule);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 34, 14), chrome);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = -20;
  g.add(shaft);
  const tipGeo = tip === 'hex' ? new THREE.CylinderGeometry(1.1, 1.1, 4, 6) : new THREE.ConeGeometry(1.1, 4, 4);
  const tipMesh = new THREE.Mesh(tipGeo, chrome);
  tipMesh.rotation.z = Math.PI / 2;
  tipMesh.position.x = -39;
  g.add(tipMesh);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function buildHexKey(len, shortLen, radius, color) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.9 });
  const long = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
  long.rotation.z = Math.PI / 2;
  long.position.x = len / 2 + radius;
  g.add(long);
  const short = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, shortLen, 6), mat);
  short.position.set(0, 0, -shortLen / 2 - radius);
  short.rotation.x = Math.PI / 2;
  g.add(short);
  const bend = new THREE.Mesh(new THREE.TorusGeometry(radius, radius, 6, 8, Math.PI / 2), mat);
  bend.rotation.x = Math.PI / 2;
  bend.position.set(radius, 0, -radius);
  bend.rotation.z = Math.PI;
  g.add(bend);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function buildLipo() {
  const g = new THREE.Group();
  const label = lipoLabelTexture();
  const shrink = new THREE.MeshPhysicalMaterial({ color: 0x1b1d24, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(30, 11, 15, 4, 1.6), shrink);
  body.position.y = 5.5;
  g.add(body);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(28, 13.5), new THREE.MeshPhysicalMaterial({ map: label, roughness: 0.3, clearcoat: 1 }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 11.02;
  g.add(top);
  // main leads: thick silicone wire to a yellow connector
  const wire = (color, z) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(15, 5, z), new THREE.Vector3(22, 4, z * 1.4),
      new THREE.Vector3(27, 1.4, z * 2.2), new THREE.Vector3(34, 1.2, z * 1.2),
    ]);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.75, 8, false), new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
    g.add(m);
  };
  wire(0xd0021b, 2.2);
  wire(0x111111, -2.2);
  const plug = new THREE.Mesh(new RoundedBoxGeometry(4, 2.6, 5, 2, 0.5), new THREE.MeshStandardMaterial({ color: 0xffc400, roughness: 0.4 }));
  plug.position.set(35.5, 1.4, 0);
  g.add(plug);
  // white balance lead
  const bal = new THREE.CatmullRomCurve3([
    new THREE.Vector3(15, 8, -5), new THREE.Vector3(20, 9, -9), new THREE.Vector3(24, 1, -12),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(bal, 16, 0.35, 6, false), new THREE.MeshStandardMaterial({ color: 0xf1f1f1, roughness: 0.6 })));
  const balPlug = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 1.2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
  balPlug.position.set(24.5, 0.8, -12.5);
  g.add(balPlug);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// Generic pistol-grip 2.4GHz surface transmitter (original design).
function buildTransmitter() {
  const g = new THREE.Group();
  const shell = new THREE.MeshPhysicalMaterial({ color: 0x1d2027, roughness: 0.45, clearcoat: 0.6 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xd0021b, roughness: 0.35, metalness: 0.4 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.9 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xbfc4cc, roughness: 0.25, metalness: 1 });

  const body = new THREE.Mesh(new RoundedBoxGeometry(10, 20, 26, 4, 2.4), shell);
  body.position.set(0, 26, 0);
  g.add(body);
  const grip = new THREE.Mesh(new RoundedBoxGeometry(8, 22, 9, 4, 3), rubber);
  grip.position.set(0, 12, -5);
  grip.rotation.x = -0.28;
  g.add(grip);
  const trigger = new THREE.Mesh(new RoundedBoxGeometry(3, 8, 3.2, 2, 1.2), accent);
  trigger.position.set(0, 16.5, 4.5);
  trigger.rotation.x = 0.25;
  g.add(trigger);
  // steering wheel on the right side
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(6.5, 1.3, 12, 32), rubber);
  wheel.position.set(7.5, 30, 6);
  wheel.rotation.y = Math.PI / 2;
  g.add(wheel);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 2, 16), accent);
  hub.rotation.z = Math.PI / 2;
  hub.position.set(7.5, 30, 6);
  g.add(hub);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.8, 11, 1.4), metal);
    spoke.position.set(7.5, 30, 6);
    spoke.rotation.x = a;
    g.add(spoke);
  }
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 3, 12), metal);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.set(5.5, 30, 6);
  g.add(shaft);
  // screen + switches
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(7, 4.2), new THREE.MeshBasicMaterial({ map: transmitterScreenTexture() }));
  screen.position.set(0, 33.5, -10.5);
  screen.rotation.x = -0.5;
  screen.rotation.y = Math.PI;
  g.add(screen);
  for (let i = 0; i < 4; i++) {
    const k = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.6, 10), metal);
    k.position.set(-3 + i * 2, 37, -6 + (i % 2) * 2);
    g.add(k);
  }
  // antenna stub + LED
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 16, 10), rubber);
  ant.position.set(0, 42, -8);
  ant.rotation.x = -0.35;
  g.add(ant);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), new THREE.MeshBasicMaterial({ color: 0x39ff14 }));
  led.position.set(0, 36.5, -11);
  g.add(led);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function buildNut(size) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 1, roughness: 0.3 });
  const nut = new THREE.Mesh(new THREE.CylinderGeometry(size, size, size * 0.8, 6), mat);
  nut.position.y = size * 0.4;
  g.add(nut);
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.5, size * 0.5, size * 0.82, 16), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 }));
  hole.position.y = size * 0.4;
  g.add(hole);
  return g;
}

// ---------------------------------------------------------------- arena

export function buildArena(scene) {
  scene.background = workshopBackdropTexture();
  scene.fog = new THREE.Fog(0x241d16, 150, 460);

  const group = new THREE.Group();
  group.name = 'arena';
  const H = ARENA.height;
  const KB = ARENA.kickboard;
  const goals = {};

  // --- workbench top (well beyond the field) and pegboard shop walls
  const bench = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 520),
    new THREE.MeshStandardMaterial({ map: benchTexture(), roughness: 0.78, metalness: 0.0 })
  );
  bench.rotation.x = -Math.PI / 2;
  bench.position.y = -0.42;
  bench.receiveShadow = true;
  group.add(bench);
  const pegMat = new THREE.MeshStandardMaterial({ map: pegboardTexture(), roughness: 0.9 });
  for (const [x, z, ry, w] of [[0, -230, 0, 520], [0, 230, Math.PI, 520], [-230, 0, Math.PI / 2, 520], [230, 0, -Math.PI / 2, 520]]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, 170), pegMat);
    wall.position.set(x, 85 - 0.42, z);
    wall.rotation.y = ry;
    group.add(wall);
  }
  // hanging shop light fixtures (emissive tubes the bloom picks up)
  const tubeMat = new THREE.MeshBasicMaterial({ color: 0xbfb7a6 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x30343b, roughness: 0.5, metalness: 0.6 });
  for (const x of [-34, 34]) for (const z of [-60, 0, 60]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 40), housingMat);
    housing.position.set(x, 78, z);
    group.add(housing);
    for (const dx of [-1.3, 1.3]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 38, 8), tubeMat);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(x + dx, 77.2, z);
      group.add(tube);
    }
  }

  // --- turf mat (thin slab sitting on the bench, includes the goal floors)
  const matW = ARENA.halfX * 2 + 16, matL = ARENA.halfZ * 2 + 24;
  const turfMat = new THREE.MeshStandardMaterial({
    map: turfTexture(matW, matL), bumpMap: grassBumpTexture(), bumpScale: 1.2,
    roughness: 0.95, metalness: 0.0,
  });
  const turfSide = new THREE.MeshStandardMaterial({ color: 0x14361d, roughness: 1 });
  const turf = new THREE.Mesh(new THREE.BoxGeometry(matW, 0.42, matL), [turfSide, turfSide, turfMat, turfSide, turfSide, turfSide]);
  turf.position.y = -0.21;
  turf.receiveShadow = true;
  group.add(turf);

  // --- workbench border walls: pine kickboards + clear Lexan above + aluminium extrusion posts
  const kbTex = kickboardTexture();
  const lexanMat = new THREE.MeshStandardMaterial({
    color: 0xdfeaff, transparent: true, opacity: 0.05, roughness: 0.05, metalness: 0.0, envMapIntensity: 0.4,
    side: THREE.DoubleSide, depthWrite: false,
  });
  const aluMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ad, roughness: 0.45, metalness: 0.9 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x8a6239, roughness: 0.7 });

  function kickboard(len, x, z, ry) {
    const t = kbTex.clone();
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(Math.max(0.3, len / 60), 1);
    const faceMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.72 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(len, KB, 1.2), [capMat, capMat, capMat, capMat, faceMat, faceMat]);
    board.position.set(x, KB / 2 - 0.05, z);
    board.rotation.y = ry;
    board.castShadow = true;
    board.receiveShadow = true;
    group.add(board);
  }
  function lexan(len, h, x, y, z, ry) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(len, h), lexanMat);
    p.position.set(x, y, z);
    p.rotation.y = ry;
    p.renderOrder = 3;
    group.add(p);
  }
  function post(x, z, h = H) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, h, 0.7), aluMat);
    p.position.set(x, h / 2, z);
    p.castShadow = true;
    group.add(p);
  }
  // side walls
  for (const xs of [-1, 1]) {
    const x = xs * (ARENA.halfX + 0.6);
    kickboard(ARENA.halfZ * 2 + 1.2, x, 0, Math.PI / 2);
    lexan(ARENA.halfZ * 2, H - KB, xs * ARENA.halfX, KB + (H - KB) / 2, 0, Math.PI / 2);
    for (let z = -ARENA.halfZ; z <= ARENA.halfZ + 0.01; z += 12.5) post(xs * (ARENA.halfX + 0.6), z);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, ARENA.halfZ * 2), aluMat);
    rail.position.set(xs * (ARENA.halfX + 0.6), H, 0);
    group.add(rail);
  }
  // end walls with the goal mouth cut out
  const sideSeg = ARENA.halfX - ARENA.goalHalfWidth;
  for (const zs of [-1, 1]) {
    const z = zs * (ARENA.halfZ + 0.6);
    for (const xs of [-1, 1]) {
      const cx = xs * (ARENA.goalHalfWidth + sideSeg / 2);
      kickboard(sideSeg + 0.6, cx + xs * 0.3, z, 0);
      lexan(sideSeg, H - KB, cx, KB + (H - KB) / 2, zs * ARENA.halfZ, 0);
      post(xs * (ARENA.halfX + 0.6), z);
      post(xs * (ARENA.goalHalfWidth + 0.6), z);
    }
    lexan(ARENA.goalHalfWidth * 2, H - ARENA.goalHeight, 0, ARENA.goalHeight + (H - ARENA.goalHeight) / 2, zs * ARENA.halfZ, 0);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(ARENA.halfX * 2 + 1.4, 0.7, 0.7), aluMat);
    rail.position.set(0, H, z);
    group.add(rail);
  }

  // --- goals: glowing team frames, hex nets, goal-zone glow on the turf
  function buildGoal(team) {
    const zSign = homeSign(team); // each team's own net sits at its home end
    const color = TEAM_HEX[team];
    const g = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.4 });
    const r = 0.38;
    const zLine = zSign * ARENA.halfZ;
    for (const xs of [-1, 1]) {
      const postMesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, ARENA.goalHeight, 16), frameMat);
      postMesh.position.set(xs * ARENA.goalHalfWidth, ARENA.goalHeight / 2, zLine);
      g.add(postMesh);
      const backPost = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, ARENA.goalHeight, 10), frameMat);
      backPost.position.set(xs * ARENA.goalHalfWidth, ARENA.goalHeight / 2, zLine + zSign * ARENA.goalDepth);
      g.add(backPost);
      const roofBar = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, ARENA.goalDepth, 10), frameMat);
      roofBar.rotation.x = Math.PI / 2;
      roofBar.position.set(xs * ARENA.goalHalfWidth, ARENA.goalHeight, zLine + zSign * ARENA.goalDepth / 2);
      g.add(roofBar);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, ARENA.goalHalfWidth * 2 + r * 2, 16), frameMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, ARENA.goalHeight, zLine);
    g.add(bar);
    const backBar = bar.clone();
    backBar.scale.set(0.6, 1, 0.6);
    backBar.position.z = zLine + zSign * ARENA.goalDepth;
    g.add(backBar);

    const netMat = new THREE.MeshStandardMaterial({
      map: netTexture('#ffffff'), color, emissive: color, emissiveIntensity: 0.9,
      transparent: true, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.05,
    });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.goalHalfWidth * 2, ARENA.goalHeight), netMat);
    back.position.set(0, ARENA.goalHeight / 2, zLine + zSign * ARENA.goalDepth);
    g.add(back);
    for (const xs of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.goalDepth, ARENA.goalHeight), netMat);
      side.rotation.y = Math.PI / 2;
      side.position.set(xs * ARENA.goalHalfWidth, ARENA.goalHeight / 2, zLine + zSign * ARENA.goalDepth / 2);
      g.add(side);
    }
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.goalHalfWidth * 2, ARENA.goalDepth), netMat);
    roof.rotation.x = Math.PI / 2;
    roof.position.set(0, ARENA.goalHeight, zLine + zSign * ARENA.goalDepth / 2);
    g.add(roof);
    // dark backstop so the net reads against the shop behind it
    const backstop = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.goalHalfWidth * 2, ARENA.goalHeight),
      new THREE.MeshStandardMaterial({ color: 0x05070d, roughness: 1 }));
    backstop.position.set(0, ARENA.goalHeight / 2, zLine + zSign * (ARENA.goalDepth + 0.3));
    backstop.rotation.y = zSign > 0 ? Math.PI : 0;
    g.add(backstop);

    // glowing goal zone in front of the mouth
    const zoneMat = new THREE.MeshBasicMaterial({
      map: goalZoneTexture(), color, transparent: true, opacity: 0.45,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const zoneDepth = 7;
    const zone = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.goalHalfWidth * 2 + 4, zoneDepth), zoneMat);
    zone.rotation.x = -Math.PI / 2;
    if (zSign < 0) zone.rotation.z = Math.PI; // gradient brightest at the goal line
    zone.position.set(0, 0.04, zLine - zSign * zoneDepth / 2);
    zone.renderOrder = 1;
    g.add(zone);
    // goal-line light strip + floor of the goal glow
    const strip = new THREE.Mesh(new THREE.BoxGeometry(ARENA.goalHalfWidth * 2, 0.08, 0.5), new THREE.MeshBasicMaterial({ color }));
    strip.position.set(0, 0.05, zLine);
    g.add(strip);
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.goalHalfWidth * 2, ARENA.goalDepth), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
    inside.rotation.x = -Math.PI / 2;
    inside.position.set(0, 0.05, zLine + zSign * ARENA.goalDepth / 2);
    g.add(inside);

    const light = new THREE.PointLight(color, 40, 30, 2);
    light.position.set(0, ARENA.goalHeight * 0.6, zLine + zSign * 2);
    g.add(light);

    goals[team] = { group: g, zSign, frameMat, netMat, zoneMat, light, flash: 0, baseLight: 40 };
    return g;
  }
  group.add(buildGoal('blue'), buildGoal('orange'));

  // sponsor ads: LED boards, jumbotrons over the nets, wall posters, shop flag, turf paint
  const ads = buildAds(group, ARENA, { homeSign, teamHex: TEAM_HEX, maxAnisotropy: 8 });

  // --- boost pads: hex plates on the turf; big pads carry a floating orb
  const boostPads = [];
  const padBaseMat = new THREE.MeshStandardMaterial({ color: 0x2b2f38, roughness: 0.4, metalness: 0.85 });
  function addPad(x, z, big) {
    const pad = new THREE.Group();
    pad.position.set(x, 0, z);
    const radius = big ? 1.6 : 1.05;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.08, 0.16, 6), padBaseMat);
    base.position.y = 0.08;
    base.receiveShadow = true;
    pad.add(base);
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xff8c00, emissiveIntensity: 2.4, roughness: 0.3 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.82, 0.09, 6, 6), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.rotation.z = Math.PI / 6;
    ring.position.y = 0.17;
    pad.add(ring);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const core = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.55, 6), coreMat);
    core.rotation.x = -Math.PI / 2;
    core.position.y = 0.18;
    pad.add(core);
    let orb = null, beam = null;
    if (big) {
      orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), new THREE.MeshStandardMaterial({ color: 0xffc640, emissive: 0xff9a00, emissiveIntensity: 2.2, roughness: 0.2, flatShading: true }));
      orb.position.y = 1.6;
      pad.add(orb);
      beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 4, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa020, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 2;
      pad.add(beam);
    }
    for (const o of [ring, core, orb, beam]) if (o) o.userData.dynamic = true; // animated: never batched
    pad.userData = {
      active: true, big, respawn: 0, amount: big ? 100 : 25,
      ring, ringMat, core, orb, beam, phase: Math.random() * 10,
      setActive(on) {
        this.active = on;
        ringMat.emissiveIntensity = on ? 2.4 : 0.15;
        core.visible = on;
        if (orb) orb.visible = on;
        if (beam) beam.visible = on;
      },
    };
    group.add(pad);
    boostPads.push(pad);
  }
  const padZ = ARENA.halfZ * 0.62;
  addPad(-ARENA.halfX + 4, padZ, true);
  addPad(ARENA.halfX - 4, padZ, true);
  addPad(-ARENA.halfX + 4, -padZ, true);
  addPad(ARENA.halfX - 4, -padZ, true);
  addPad(-ARENA.halfX + 4, 0, true);
  addPad(ARENA.halfX - 4, 0, true);
  addPad(0, ARENA.halfZ * 0.55, false);   // behind each kickoff spot, not under it
  addPad(0, -ARENA.halfZ * 0.55, false);
  addPad(-ARENA.halfX * 0.55, 0, false);
  addPad(ARENA.halfX * 0.55, 0, false);
  addPad(-ARENA.halfX * 0.5, ARENA.halfZ * 0.5, false);
  addPad(ARENA.halfX * 0.5, ARENA.halfZ * 0.5, false);
  addPad(-ARENA.halfX * 0.5, -ARENA.halfZ * 0.5, false);
  addPad(ARENA.halfX * 0.5, -ARENA.halfZ * 0.5, false);
  addPad(-ARENA.halfX * 0.2, ARENA.halfZ * 0.8, false);
  addPad(ARENA.halfX * 0.2, ARENA.halfZ * 0.8, false);
  addPad(-ARENA.halfX * 0.2, -ARENA.halfZ * 0.8, false);
  addPad(ARENA.halfX * 0.2, -ARENA.halfZ * 0.8, false);

  // --- oversized workshop props around the perimeter (on the bench)
  const props = new THREE.Group();
  props.position.y = -0.42;
  const place = (obj, x, z, ry = 0, shadow = [0, 0]) => {
    obj.position.set(x, obj.position.y, z);
    obj.rotation.y = ry;
    props.add(obj);
    if (shadow[0]) {
      const s = blobShadow(shadow[0], shadow[1]);
      s.position.set(x, 0.06, z);
      s.rotation.z = -ry;
      props.add(s);
    }
    return obj;
  };
  // giant screwdrivers
  const sd1 = buildScrewdriver(0xd0021b);
  sd1.position.y = 4.6;
  place(sd1, -62, -40, 0.35, [70, 14]);
  const sd2 = buildScrewdriver(0xffc400, 'hex');
  sd2.position.y = 4.6;
  place(sd2, 66, 52, Math.PI + 0.5, [70, 14]);
  // hex wrenches
  const hk1 = buildHexKey(34, 11, 1.5, 0x2e3138);
  hk1.position.y = 1.5;
  place(hk1, 58, -30, -0.9, [40, 16]);
  const hk2 = buildHexKey(26, 9, 1.2, 0x1846ff);
  hk2.position.y = 1.2;
  place(hk2, -56, 78, 2.3, [30, 14]);
  // spare RC tires: a stack and a leaner
  for (let i = 0; i < 2; i++) {
    const t = buildTireProp(9, 7, i ? '#1846ff' : '#d0021b');
    t.rotation.z = Math.PI / 2;
    const holder = new THREE.Group();
    holder.add(t);
    holder.position.y = 3.5 + i * 7;
    place(holder, -60, 22 + i * 0.6, i * 0.4, i ? [0, 0] : [26, 26]);
  }
  const lean = buildTireProp(9, 7, '#ffc400');
  lean.position.y = 9;
  lean.rotation.x = 0.25;
  place(lean, 62, -72, 0.6, [22, 14]);
  // LiPo packs
  const lipo1 = buildLipo();
  place(lipo1, 56, 10, -Math.PI / 2 + 0.2, [40, 22]);
  const lipo2 = buildLipo();
  place(lipo2, -48, -78, 0.9, [40, 22]);
  // pistol-grip transmitter behind the orange (-Z) end
  const tx = buildTransmitter();
  tx.scale.setScalar(1.15);
  place(tx, -24, -86, 0.5, [30, 30]);
  // hardware scattered on the bench
  for (const [x, z, sz] of [[48, -60, 2.4], [52, -56, 1.8], [-44, 46, 2.2], [42, 80, 2.6], [-70, -10, 2], [30, -84, 2]]) {
    place(buildNut(sz), x, z, Math.random() * Math.PI);
  }
  group.add(props);

  // one draw call per material for everything static (walls, props, frames, ad bezels...)
  mergeStatic(group, { keep: (o) => o.userData.dynamic === true });
  scene.add(group);

  // --- lighting: warm shop key + cool fill, bright and saturated
  const hemi = new THREE.HemisphereLight(0xd6e4ff, 0x4a3420, 0.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.0);
  sun.position.set(25, 60, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -ARENA.halfX - 12;
  sun.shadow.camera.right = ARENA.halfX + 12;
  sun.shadow.camera.top = ARENA.halfZ + 14;
  sun.shadow.camera.bottom = -ARENA.halfZ - 14;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 160;
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x9fc4ff, 0.45);
  fill.position.set(-30, 25, -40);
  scene.add(fill);

  const time = { t: 0 };
  function update(dt) {
    time.t += dt;
    ads.update(dt);
    const t = time.t;
    for (const pad of boostPads) {
      const u = pad.userData;
      u.ring.rotation.z += dt * (u.big ? 1.4 : 0.8);
      if (u.active) u.core.material.opacity = 0.6 + Math.sin(t * 4 + u.phase) * 0.25;
      if (u.orb) {
        u.orb.rotation.y += dt * 1.6;
        u.orb.rotation.x += dt * 0.7;
        u.orb.position.y = 1.6 + Math.sin(t * 2.2 + u.phase) * 0.25;
      }
    }
    for (const team of ['blue', 'orange']) {
      const g = goals[team];
      g.flash = Math.max(0, g.flash - dt);
      const f = g.flash > 0 ? (0.5 + 0.5 * Math.sin(t * 30)) * Math.min(1, g.flash) : 0;
      g.frameMat.emissiveIntensity = 1.6 + f * 2;
      g.netMat.emissiveIntensity = 0.9 + f * 1.3;
      g.zoneMat.opacity = 0.4 + Math.sin(t * 2 + (team === 'blue' ? 0 : 1.5)) * 0.08 + f * 0.12;
      g.light.intensity = g.baseLight + f * 90;
    }
  }
  // Make a net strobe after a goal (team = the net that was scored on).
  function flashGoal(team, seconds = 3) { if (goals[team]) goals[team].flash = seconds; }

  return {
    group,
    boostPads,
    bounds: {
      halfX: ARENA.halfX, halfZ: ARENA.halfZ, height: ARENA.height,
      goalHalfWidth: ARENA.goalHalfWidth, goalHeight: ARENA.goalHeight, goalDepth: ARENA.goalDepth,
    },
    goalHalfWidth: ARENA.goalHalfWidth,
    goalHeight: ARENA.goalHeight,
    goalDepth: ARENA.goalDepth,
    goals,
    update,
    flashGoal,
  };
}
