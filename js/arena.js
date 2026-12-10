import * as THREE from 'three';

// Arena dimensions (meters) — enclosed Rocket-League-style pitch.
export const ARENA = {
  halfX: 32.5,       // field half-width (25% larger than the original 26)
  halfZ: 50,          // field half-length (25% larger than the original 40)
  height: 22.5,       // wall/ceiling height (25% larger than the original 18)
  goalHalfWidth: 10.625,
  goalHeight: 9.375,
  goalDepth: 6.25,
  cornerCut: 8.75,    // size of the 45-degree corner bevels
};

function makeSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0a1030');
  grad.addColorStop(0.45, '#2a2f6b');
  grad.addColorStop(0.75, '#5a4a8a');
  grad.addColorStop(1, '#17182a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function fieldLineTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#163a1e';
  ctx.fillRect(0, 0, size, size);
  // mow stripes
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)';
    ctx.fillRect(0, (i * size) / stripes, size, size / stripes);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, size - 40, size - 40);
  ctx.beginPath();
  ctx.moveTo(20, size / 2); ctx.lineTo(size - 20, size / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.12, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBannerTexture(text, accentHex, bgHex) {
  const W = 1024, H = 192;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, bgHex);
  grad.addColorStop(0.5, '#0d1026');
  grad.addColorStop(1, bgHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, W - 10, H - 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 96px "Rajdhani", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 28;
  ctx.fillText(text, W / 2, H / 2 + 4);
  ctx.shadowBlur = 0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildBanner(text, zSign, accentHex, bgHex) {
  const bannerW = ARENA.goalHalfWidth * 1.9;
  const bannerH = bannerW * 0.19;
  const bannerY = ARENA.goalHeight + (ARENA.height - ARENA.goalHeight) * 0.42;
  const mat = new THREE.MeshStandardMaterial({
    map: makeBannerTexture(text, accentHex, bgHex),
    emissive: new THREE.Color(accentHex), emissiveIntensity: 0.25,
    roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide,
  });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(bannerW, bannerH), mat);
  banner.position.set(0, bannerY, zSign * (ARENA.halfZ - 0.12));
  banner.rotation.y = zSign > 0 ? Math.PI : 0;
  return banner;
}

export function buildArena(scene) {
  scene.background = makeSkyTexture();
  scene.fog = new THREE.Fog(0x1a1f3a, 68, 162);

  const group = new THREE.Group();
  group.name = 'arena';

  // Floor
  const floorGeo = new THREE.PlaneGeometry(ARENA.halfX * 2, ARENA.halfZ * 2);
  const floorMat = new THREE.MeshStandardMaterial({ map: fieldLineTexture(), roughness: 0.9, metalness: 0.05 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x2a2e52, roughness: 0.6, metalness: 0.3, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x15172b, roughness: 0.8, metalness: 0.1, transparent: true, opacity: 0.35, side: THREE.DoubleSide });

  // Side walls (+X / -X), leaving none cut since goals are on Z ends
  const sideWallGeo = new THREE.PlaneGeometry(ARENA.halfZ * 2, ARENA.height);
  const wallXPos = new THREE.Mesh(sideWallGeo, wallMat);
  wallXPos.position.set(ARENA.halfX, ARENA.height / 2, 0);
  wallXPos.rotation.y = -Math.PI / 2;
  group.add(wallXPos);
  const wallXNeg = wallXPos.clone();
  wallXNeg.position.set(-ARENA.halfX, ARENA.height / 2, 0);
  wallXNeg.rotation.y = Math.PI / 2;
  group.add(wallXNeg);

  // Back walls (+Z / -Z) with a goal opening cut via two side panels + a header panel
  function buildBackWall(zSign) {
    const wallGroup = new THREE.Group();
    const sidePanelWidth = ARENA.halfX - ARENA.goalHalfWidth;
    const leftPanel = new THREE.Mesh(new THREE.PlaneGeometry(sidePanelWidth, ARENA.height), wallMat);
    leftPanel.position.set(-(ARENA.goalHalfWidth + sidePanelWidth / 2), ARENA.height / 2, zSign * ARENA.halfZ);
    leftPanel.rotation.y = zSign > 0 ? Math.PI : 0;
    wallGroup.add(leftPanel);
    const rightPanel = leftPanel.clone();
    rightPanel.position.x = ARENA.goalHalfWidth + sidePanelWidth / 2;
    wallGroup.add(rightPanel);
    const header = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.goalHalfWidth * 2, ARENA.height - ARENA.goalHeight), wallMat);
    header.position.set(0, ARENA.goalHeight + (ARENA.height - ARENA.goalHeight) / 2, zSign * ARENA.halfZ);
    header.rotation.y = zSign > 0 ? Math.PI : 0;
    wallGroup.add(header);
    return wallGroup;
  }
  group.add(buildBackWall(1));
  group.add(buildBackWall(-1));

  // Ceiling
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.halfX * 2, ARENA.halfZ * 2), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = ARENA.height;
  group.add(ceiling);

  // Goals: back net box + frame, glowing team-colored trim
  function buildGoal(zSign, color) {
    const goalGroup = new THREE.Group();
    const netMat = new THREE.MeshStandardMaterial({ color: 0x05070f, roughness: 0.9, metalness: 0.0, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.goalHalfWidth * 2, ARENA.goalHeight), netMat);
    backWall.position.set(0, ARENA.goalHeight / 2, zSign * (ARENA.halfZ + ARENA.goalDepth));
    goalGroup.add(backWall);
    const sideL = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.goalDepth, ARENA.goalHeight), netMat);
    sideL.position.set(-ARENA.goalHalfWidth, ARENA.goalHeight / 2, zSign * (ARENA.halfZ + ARENA.goalDepth / 2));
    sideL.rotation.y = Math.PI / 2;
    goalGroup.add(sideL);
    const sideR = sideL.clone();
    sideR.position.x = ARENA.goalHalfWidth;
    goalGroup.add(sideR);
    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.goalHalfWidth * 2, ARENA.goalDepth), netMat);
    topNet.position.set(0, ARENA.goalHeight, zSign * (ARENA.halfZ + ARENA.goalDepth / 2));
    topNet.rotation.x = Math.PI / 2;
    goalGroup.add(topNet);

    const frameMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, roughness: 0.3, metalness: 0.5 });
    const frameThickness = 0.18;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(ARENA.goalHalfWidth * 2 + frameThickness, frameThickness, frameThickness), frameMat);
    topBar.position.set(0, ARENA.goalHeight, zSign * ARENA.halfZ);
    goalGroup.add(topBar);
    const postL = new THREE.Mesh(new THREE.BoxGeometry(frameThickness, ARENA.goalHeight, frameThickness), frameMat);
    postL.position.set(-ARENA.goalHalfWidth, ARENA.goalHeight / 2, zSign * ARENA.halfZ);
    goalGroup.add(postL);
    const postR = postL.clone();
    postR.position.x = ARENA.goalHalfWidth;
    goalGroup.add(postR);

    const light = new THREE.PointLight(color, 4, 18, 2);
    light.position.set(0, ARENA.goalHeight * 0.7, zSign * (ARENA.halfZ - 1));
    goalGroup.add(light);

    return goalGroup;
  }
  const goalBlue = buildGoal(-1, 0x2fa3ff);   // player defends -Z
  const goalOrange = buildGoal(1, 0xff7a2f);  // player defends +Z
  group.add(goalBlue, goalOrange);

  // Sponsor banners spanning the header wall above each goal
  group.add(buildBanner('LitDecals.com', -1, '#2fa3ff', '#0a1030'));
  group.add(buildBanner('FindRC.Parts', 1, '#ff7a2f', '#1a0f05'));

  // Boost pads
  const boostPads = [];
  function addPad(x, z, big) {
    const radius = big ? 1.4 : 0.9;
    const geo = new THREE.CylinderGeometry(radius, radius, 0.08, 24);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffdd55, emissive: 0xffaa00, emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.4 });
    const pad = new THREE.Mesh(geo, mat);
    pad.position.set(x, 0.04, z);
    pad.userData = { active: true, big, respawn: 0, amount: big ? 100 : 25 };
    group.add(pad);
    boostPads.push(pad);
  }
  const padZ = ARENA.halfZ * 0.62;
  addPad(-ARENA.halfX + 4, padZ, true);
  addPad(ARENA.halfX - 4, padZ, true);
  addPad(-ARENA.halfX + 4, -padZ, true);
  addPad(ARENA.halfX - 4, -padZ, true);
  addPad(0, ARENA.halfZ * 0.35, false);
  addPad(0, -ARENA.halfZ * 0.35, false);
  addPad(-ARENA.halfX * 0.55, 0, false);
  addPad(ARENA.halfX * 0.55, 0, false);
  addPad(0, 0, false);

  // Stadium light rigs (visual flair)
  function lightRig(x, z) {
    const rig = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, ARENA.height + 6, 8),
      new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.6, metalness: 0.6 }));
    pole.position.set(x, (ARENA.height + 6) / 2, z);
    rig.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.2 }));
    head.position.set(x, ARENA.height + 5.4, z);
    rig.add(head);
    const spot = new THREE.SpotLight(0xffffff, 2.2, 120, Math.PI / 5, 0.4, 1.2);
    spot.position.set(x, ARENA.height + 5, z);
    spot.target.position.set(0, 0, 0);
    rig.add(spot, spot.target);
    return rig;
  }
  group.add(lightRig(-ARENA.halfX - 6, -ARENA.halfZ - 6));
  group.add(lightRig(ARENA.halfX + 6, -ARENA.halfZ - 6));
  group.add(lightRig(-ARENA.halfX - 6, ARENA.halfZ + 6));
  group.add(lightRig(ARENA.halfX + 6, ARENA.halfZ + 6));

  scene.add(group);

  // Lighting
  const hemi = new THREE.HemisphereLight(0x8fa3ff, 0x1a1a2a, 0.65);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(25, 45, 15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -ARENA.halfX - 10;
  sun.shadow.camera.right = ARENA.halfX + 10;
  sun.shadow.camera.top = ARENA.halfZ + 10;
  sun.shadow.camera.bottom = -ARENA.halfZ - 10;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 150;
  sun.shadow.bias = -0.0015;
  scene.add(sun);

  return {
    group,
    boostPads,
    bounds: { halfX: ARENA.halfX, halfZ: ARENA.halfZ, height: ARENA.height },
    goalHalfWidth: ARENA.goalHalfWidth,
    goalHeight: ARENA.goalHeight,
  };
}
