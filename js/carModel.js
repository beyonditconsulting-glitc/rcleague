import * as THREE from 'three';

// Per-class body dimensions (meters, roughly 1/8-1/10 scale RC proportions before `scale` multiplier).
const CLASS_CONFIG = {
  monsterTruck: { bodyW: 0.62, bodyL: 1.05, bodyH: 0.30, deck: 0.46, wheelRF: 0.40, wheelRR: 0.40, wheelW: 0.28, clearance: 0.40, wing: false, cage: true, bed: false },
  buggy:        { bodyW: 0.52, bodyL: 0.95, bodyH: 0.20, deck: 0.30, wheelRF: 0.26, wheelRR: 0.26, wheelW: 0.20, clearance: 0.22, wing: true,  cage: true, bed: false },
  truggy:       { bodyW: 0.56, bodyL: 1.00, bodyH: 0.24, deck: 0.34, wheelRF: 0.30, wheelRR: 0.30, wheelW: 0.24, clearance: 0.28, wing: true,  cage: true, bed: false },
  shortCourse:  { bodyW: 0.58, bodyL: 1.05, bodyH: 0.22, deck: 0.34, wheelRF: 0.30, wheelRR: 0.30, wheelW: 0.24, clearance: 0.26, wing: false, cage: false, bed: true },
  stadiumTruck: { bodyW: 0.56, bodyL: 1.02, bodyH: 0.22, deck: 0.32, wheelRF: 0.28, wheelRR: 0.28, wheelW: 0.22, clearance: 0.26, wing: false, cage: false, bed: true },
  rockCrawler:  { bodyW: 0.54, bodyL: 0.95, bodyH: 0.26, deck: 0.40, wheelRF: 0.40, wheelRR: 0.40, wheelW: 0.22, clearance: 0.38, wing: false, cage: true, bed: false },
  drag:         { bodyW: 0.48, bodyL: 1.25, bodyH: 0.18, deck: 0.26, wheelRF: 0.16, wheelRR: 0.46, wheelW: 0.30, clearance: 0.18, wing: false, cage: false, bed: false },
  van:          { bodyW: 0.60, bodyL: 1.08, bodyH: 0.42, deck: 0.54, wheelRF: 0.38, wheelRR: 0.38, wheelW: 0.26, clearance: 0.38, wing: false, cage: false, bed: false },
};

function tireMat() {
  return new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.95, metalness: 0.05 });
}
function rimMat(accent) {
  return new THREE.MeshStandardMaterial({ color: accent || 0xcfcfcf, roughness: 0.4, metalness: 0.7 });
}

function buildWheel(radius, width, accent) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20), tireMat());
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width * 1.02, 10), rimMat(accent));
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  // lug/spoke detail
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width * 0.9, radius * 0.1, radius * 1.0), rimMat(accent));
    spoke.rotation.x = (i / 5) * Math.PI * 2;
    g.add(spoke);
  }
  return g;
}

export function buildCarMesh(car, brandInfo) {
  const cfg = CLASS_CONFIG[car.chassisType] || CLASS_CONFIG.buggy;
  const scale = car.scale || 1;
  const group = new THREE.Group();
  group.name = car.id;

  const bodyColor = new THREE.Color(car.color);
  const accent = new THREE.Color(brandInfo.accent);
  const trim = new THREE.Color(brandInfo.trim);

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.35, metalness: 0.25 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.4, metalness: 0.2, emissive: accent, emissiveIntensity: 0.08 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6, metalness: 0.2 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trim, roughness: 0.5, metalness: 0.2 });

  const chassisY = cfg.clearance;

  // Main chassis tub
  const tub = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW, cfg.bodyH * 0.5, cfg.bodyL * 0.9), darkMat);
  tub.position.set(0, chassisY, 0);
  tub.castShadow = true;
  group.add(tub);

  // Upper body shell (tapered via two stacked boxes)
  const shellLower = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW * 0.95, cfg.bodyH, cfg.bodyL), bodyMat);
  shellLower.position.set(0, chassisY + cfg.bodyH * 0.55, 0);
  shellLower.castShadow = true;
  group.add(shellLower);

  const shellUpper = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW * 0.72, cfg.bodyH * 0.7, cfg.bodyL * 0.55), bodyMat);
  shellUpper.position.set(0, chassisY + cfg.bodyH * 1.15, cfg.bodyL * 0.05);
  shellUpper.castShadow = true;
  group.add(shellUpper);

  // Hood accent stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW * 0.18, cfg.bodyH * 0.15, cfg.bodyL * 0.95), accentMat);
  stripe.position.set(0, chassisY + cfg.bodyH * 0.95, 0);
  group.add(stripe);

  // Front bumper / grille
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW * 1.02, cfg.bodyH * 0.35, 0.08), trimMat);
  bumper.position.set(0, chassisY + 0.02, cfg.bodyL / 2 + 0.03);
  group.add(bumper);

  // Roll cage (buggy/truggy/monster truck/rock crawler)
  if (cfg.cage) {
    const cageMat = trimMat;
    const barRadius = 0.025 * scale;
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
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(barRadius, barRadius, len, 6), cageMat);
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
    const wing = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW * 0.95, 0.02, cfg.bodyL * 0.16), accentMat);
    wing.position.set(0, chassisY + cfg.bodyH * 1.42, -cfg.bodyL * 0.44);
    wing.castShadow = true;
    group.add(wing);
  }

  // Wheels
  const axleFront = cfg.bodyL * 0.34;
  const axleRear = -cfg.bodyL * 0.34;
  const trackHalf = cfg.bodyW * 0.56;
  const wheels = {};
  const wheelAccent = brandInfo.accent;

  function mountWheel(key, x, z, radius) {
    const w = buildWheel(radius, cfg.wheelW, wheelAccent);
    w.position.set(x, radius, z);
    group.add(w);
    wheels[key] = w;
  }
  mountWheel('fl', -trackHalf, axleFront, cfg.wheelRF);
  mountWheel('fr', trackHalf, axleFront, cfg.wheelRF);
  mountWheel('rl', -trackHalf, axleRear, cfg.wheelRR);
  mountWheel('rr', trackHalf, axleRear, cfg.wheelRR);

  group.scale.setScalar(scale);

  // Lift whole car so wheel bottoms sit at y=0 locally (already true since wheel.position.y = radius)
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
