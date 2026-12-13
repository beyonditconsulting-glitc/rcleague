import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { buildArena } from './arena.js';
import { mergeStatic, collectObjects } from './batch.js';
import { buildCarMesh, updateCarFx, teamStyle } from './carModel.js';
import { getCar, CARS, BRANDS } from './cars.js';
import {
  CarController, BallState, BALL_RADIUS, detectGoal, resolveCarBallCollision,
  resolveCarCarCollision, homeSign,
} from './physics.js';
import { AIDriver } from './ai.js';
import { ParticleBurst, BoostTrail, Shockwave } from './particles.js';

const TEAM_HEX = { blue: 0x2fa3ff, orange: 0xff7a2f };

// ---------------------------------------------------------------- the ball
// Miniature hexagonal soccer ball: a Goldberg polyhedron (80 hexagons + 12
// pentagons, the dual of a subdivided icosahedron) built as inset panels over a
// glowing seam core. The seams take the colour of the last team to touch it.
function buildHexBallGeometry(radius) {
  const ico = new THREE.IcosahedronGeometry(1, 2);
  const pos = ico.attributes.position;
  const verts = [];
  const index = new Map();
  const faces = [];
  const key = (v) => `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
  for (let i = 0; i < pos.count; i += 3) {
    const f = [];
    for (let k = 0; k < 3; k++) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, i + k).normalize();
      const kk = key(v);
      if (!index.has(kk)) { index.set(kk, verts.length); verts.push(v); }
      f.push(index.get(kk));
    }
    faces.push(f);
  }
  ico.dispose();
  const centroids = faces.map((f) => new THREE.Vector3().add(verts[f[0]]).add(verts[f[1]]).add(verts[f[2]]).normalize());
  const vertFaces = verts.map(() => []);
  faces.forEach((f, fi) => f.forEach((v) => vertFaces[v].push(fi)));

  const positions = [];
  const normals = [];
  const colors = [];
  const hexCol = new THREE.Color(0xf4f6fb);
  const pentCol = new THREE.Color(0x15171f);
  const tmpT = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  for (let vi = 0; vi < verts.length; vi++) {
    const n = verts[vi];
    tmpT.set(1, 0, 0);
    if (Math.abs(n.x) > 0.9) tmpT.set(0, 1, 0);
    tmpT.sub(n.clone().multiplyScalar(tmpT.dot(n))).normalize();
    tmpB.crossVectors(n, tmpT);
    const ring = vertFaces[vi]
      .map((fi) => centroids[fi])
      .sort((a, b) => {
        const da = a.clone().sub(n), db = b.clone().sub(n);
        return Math.atan2(da.dot(tmpB), da.dot(tmpT)) - Math.atan2(db.dot(tmpB), db.dot(tmpT));
      })
      .map((c) => n.clone().lerp(c, 0.86).normalize().multiplyScalar(radius));
    const center = n.clone().multiplyScalar(radius * 1.004);
    const col = ring.length === 5 ? pentCol : hexCol;
    for (let i = 0; i < ring.length; i++) {
      let a = ring[i], b = ring[(i + 1) % ring.length];
      const cr = new THREE.Vector3().subVectors(a, center).cross(new THREE.Vector3().subVectors(b, center));
      if (cr.dot(n) < 0) { const t = a; a = b; b = t; }
      for (const p of [center, a, b]) {
        positions.push(p.x, p.y, p.z);
        // slightly domed panels: blend the flat panel normal with the radial one
        const nn = p.clone().normalize().multiplyScalar(0.4).add(n.clone().multiplyScalar(0.6)).normalize();
        normals.push(nn.x, nn.y, nn.z);
        colors.push(col.r, col.g, col.b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

function smokeTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(210,210,215,0.9)');
  grad.addColorStop(0.5, 'rgba(160,160,170,0.5)');
  grad.addColorStop(1, 'rgba(140,140,150,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function oilTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(10,8,6,1)');
  grad.addColorStop(0.75, 'rgba(18,14,10,0.95)');
  grad.addColorStop(1, 'rgba(18,14,10,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(100,140,170,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(size * 0.4, size * 0.45, size * 0.22, size * 0.12, 0.6, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function mphFromMs(ms) { return Math.round(Math.abs(ms) * 2.2369); }

// Each team kicks off from its own half, facing the net it attacks.
const KICKOFF_SPAWNS = {
  player: { x: 0, z: homeSign('blue') * 17.5, yaw: homeSign('blue') > 0 ? Math.PI : 0 },
  ai: { x: 0, z: homeSign('orange') * 17.5, yaw: homeSign('orange') > 0 ? Math.PI : 0 },
  ballCenter: { x: 0, y: BALL_RADIUS + 3, z: 0 },
};

const KICKOFF_SECONDS = 3;
const GOAL_REPLAY_SECONDS = 3.8;
const FULLTIME_SECONDS = 2.8;

export class Match {
  constructor(canvas, opts) {
    this.canvas = canvas;
    // opts: { carId, difficulty, matchLength, invertSteering, onHud, onKickoff,
    //         onKickoffTick, onKickoffGo, onGoal, onOvertime, onFullTime,
    //         onMatchEnd, onPauseRequest, onCameraMode }
    this.opts = opts;
    this.phase = 'kickoff'; // kickoff | playing | goal | fulltime | paused | ended
    this.scoreBlue = 0;
    this.scoreOrange = 0;
    this.timeRemaining = opts.matchLength;
    this.overtime = false;
    this.overtimeElapsed = 0;
    this.keys = {};
    // Taps are latched on keydown and consumed by the next simulation step, so a
    // quick press of Space/Q/E/R can never fall between two frames and get lost.
    this.pressed = {};
    this.aerialFocus = 0;        // 0..1 chase-cam tilt toward a ball in the air
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    this._frameTimeAvg = 1 / 60;
    this._perfTimer = 0;
    this.cameraMode = 'chase';   // 'chase' | 'ball'
    this.ballCamBlend = 0;       // 0 = chase framing, 1 = ball-cam framing (smoothed)
    this.shake = 0;
    this.time = 0;
    this.clock = new THREE.Clock();
    this._initScene();
    this._initEntities();
    this._initInput();
    this._kickoffSequence(true);
  }

  _initScene() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 800);

    // image-based reflections for clear-coated shells, chrome and carbon
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this._envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this._envTex;
    this.scene.environmentIntensity = 0.3;

    this.arenaInfo = buildArena(this.scene);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.55, 0.45, 1.0);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this._resize = () => {
      const w = window.innerWidth, h = window.innerHeight;
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(w, h);
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.setSize(w, h);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', this._resize);
    this._resize();
  }

  _initEntities() {
    const playerCar = getCar(this.opts.carId);
    this.playerBuilt = buildCarMesh(playerCar, BRANDS[playerCar.brand], { team: 'blue' });
    this.scene.add(this.playerBuilt.group);
    this.playerDims = { halfLength: this.playerBuilt.halfLength, halfWidth: this.playerBuilt.halfWidth, wheelRadius: this.playerBuilt.wheelRadius, height: this.playerBuilt.height };
    this.playerCtrl = new CarController(playerCar, this.playerDims, 'blue', KICKOFF_SPAWNS.player);
    this.playerMesh = this.playerBuilt.group;
    this.playerWheels = this.playerBuilt.wheels;
    const blueStyle = teamStyle('blue');
    this.playerTrail = new BoostTrail(this.scene, blueStyle.glow, { core: blueStyle.core, scale: 0.32, life: 0.32, opacity: 0.55 });

    const aiPool = CARS.filter(c => c.id !== playerCar.id);
    const aiCarData = aiPool[Math.floor(Math.random() * aiPool.length)];
    this.aiBuilt = buildCarMesh(aiCarData, BRANDS[aiCarData.brand], { team: 'orange' });
    this.scene.add(this.aiBuilt.group);
    this.aiDims = { halfLength: this.aiBuilt.halfLength, halfWidth: this.aiBuilt.halfWidth, wheelRadius: this.aiBuilt.wheelRadius, height: this.aiBuilt.height };
    this.aiCtrl = new CarController(aiCarData, this.aiDims, 'orange', KICKOFF_SPAWNS.ai);
    this.aiMesh = this.aiBuilt.group;
    this.aiWheels = this.aiBuilt.wheels;
    const orangeStyle = teamStyle('orange');
    this.aiTrail = new BoostTrail(this.scene, orangeStyle.glow, { core: orangeStyle.core, scale: 0.32, life: 0.32, opacity: 0.55 });
    this.aiDriver = new AIDriver('orange', this.opts.difficulty);
    this.aiCarName = `${BRANDS[aiCarData.brand].name} ${aiCarData.model}`;

    for (const built of [this.playerBuilt, this.aiBuilt]) {
      built.group.traverse((o) => {
        if (o.isMesh && !o.material.isMeshBasicMaterial && !o.material.transparent) o.castShadow = true;
      });
      // bake the static body parts into one mesh per material (animated parts stay live)
      const live = collectObjects([built.fx, built.wheels]);
      mergeStatic(built.group, { keep: (o) => live.has(o) });
      // tiny parts (bolts, clips, hub caps) add shadow draw calls but no visible shadow
      built.group.updateMatrixWorld(true);
      built.group.traverse((o) => {
        if (!o.isMesh || !o.castShadow) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const s = o.getWorldScale(new THREE.Vector3());
        if (o.geometry.boundingSphere.radius * Math.max(s.x, s.y, s.z) < 0.1) o.castShadow = false;
      });
    }
    this._prevSpeed = { player: 0, ai: 0 };

    // ball: hex panels over a glowing seam core
    this.ball = new BallState(KICKOFF_SPAWNS.ballCenter);
    this.ballMesh = new THREE.Group();
    const panels = new THREE.Mesh(buildHexBallGeometry(BALL_RADIUS), new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.32, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.15,
    }));
    panels.castShadow = true;
    this.ballSeamMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0xbfd6ff, emissiveIntensity: 0.8, roughness: 0.5 });
    const core = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS * 0.985, 32, 24), this.ballSeamMat);
    this.ballMesh.add(core, panels);
    this.scene.add(this.ballMesh);
    this.ballLight = new THREE.PointLight(0xffffff, 0, 14, 2);
    this.scene.add(this.ballLight);
    this._seamColor = new THREE.Color(0xbfd6ff);
    this._tmpColor = new THREE.Color();
    // ground marker so the ball's position reads while it's in the air
    const markerTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d');
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    this.ballMarker = new THREE.Mesh(new THREE.PlaneGeometry(BALL_RADIUS * 2.6, BALL_RADIUS * 2.6),
      new THREE.MeshBasicMaterial({ map: markerTex, transparent: true, depthWrite: false }));
    this.ballMarker.rotation.x = -Math.PI / 2;
    this.scene.add(this.ballMarker);

    // FX
    this.goalParticles = new ParticleBurst(this.scene, 0xffdd55, 260, { speedMin: 8, speedMax: 26, life: 2.2, size: 0.9, gravity: 10 });
    this.goalSparks = new ParticleBurst(this.scene, 0xffffff, 120, { speedMin: 14, speedMax: 34, life: 1.4, size: 0.5, gravity: 6 });
    this.hitSparks = new ParticleBurst(this.scene, 0xffffff, 40, { speedMin: 3, speedMax: 9, life: 0.5, size: 0.35, gravity: 8 });
    this.demoBurst = new ParticleBurst(this.scene, 0xff5522, 120, { speedMin: 4, speedMax: 14, life: 1.3, size: 0.7, gravity: 12 });
    this.padBurst = new ParticleBurst(this.scene, 0xffc640, 30, { speedMin: 2, speedMax: 6, life: 0.6, size: 0.45, gravity: 4 });
    this.shockwave = new Shockwave(this.scene);
    this.goalFlash = new THREE.PointLight(0xffffff, 0, 70, 1.6);
    this.scene.add(this.goalFlash);

    this.cameraPos = new THREE.Vector3(0, 10, 30);
    this.cameraLook = new THREE.Vector3();
    this._tmpV = new THREE.Vector3();

    // Special-ability hazards (smoke clouds / oil slicks), shared assets
    this.smokeClouds = [];
    this.oilSlicks = [];
    this.playerInSmoke = false;
    this._smokeTex = smokeTexture();
    this._oilGeo = new THREE.CircleGeometry(1, 24);
    this._oilTex = oilTexture();
  }

  _initInput() {
    this._onKeyDown = (e) => {
      // Space/arrow keys scroll the page on some browsers; the game owns them.
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) { this.keys[e.code] = true; return; }
      this.keys[e.code] = true;
      this.pressed[e.code] = true;
      if (e.code === 'KeyC') this.toggleBallCam();
      if (e.code === 'Escape') this.opts.onPauseRequest && this.opts.onPauseRequest();
    };
    this._onKeyUp = (e) => { this.keys[e.code] = false; };
    this._onBlur = () => { this.keys = {}; this.pressed = {}; };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  toggleBallCam() {
    this.cameraMode = this.cameraMode === 'chase' ? 'ball' : 'chase';
    this.opts.onCameraMode && this.opts.onCameraMode(this.cameraMode);
  }

  _readPlayerInput() {
    const k = this.keys;
    const throttle = (k['KeyW'] || k['ArrowUp'] ? 1 : 0) - (k['KeyS'] || k['ArrowDown'] ? 1 : 0);
    let steer = (k['KeyD'] || k['ArrowRight'] ? 1 : 0) - (k['KeyA'] || k['ArrowLeft'] ? 1 : 0);
    if (this.opts.invertSteering) steer = -steer;
    const boost = !!(k['ShiftLeft'] || k['ShiftRight']);
    const drift = !!(k['ControlLeft'] || k['ControlRight']);
    const take = (code) => { const p = !!this.pressed[code]; this.pressed[code] = false; return p; };
    const jumpPressed = take('Space');
    const turboPressed = take('KeyQ');
    const smokePressed = take('KeyE');
    const oilPressed = take('KeyR');

    return { throttle, steer, boost, jumpPressed, drift, turboPressed, smokePressed, oilPressed };
  }

  _kickoffSequence(first) {
    this.phase = 'kickoff';
    this.playerCtrl.respawn(KICKOFF_SPAWNS.player);
    this.aiCtrl.respawn(KICKOFF_SPAWNS.ai);
    this.playerCtrl.boost = Math.max(this.playerCtrl.boost, 33);
    this.aiCtrl.boost = Math.max(this.aiCtrl.boost, 33);
    this.ball.reset(KICKOFF_SPAWNS.ballCenter);
    this.ballMesh.visible = true;
    this.kickoffTimer = KICKOFF_SECONDS;
    this._lastTick = null;
    this._clearHazards();
    // snap the camera behind the player so the kickoff starts framed
    this._snapCamera = true;
    this.opts.onKickoff && this.opts.onKickoff(first);
  }

  _spawnSmoke(ctrl) {
    const f = ctrl.forward;
    const bx = ctrl.pos.x - f.x * (ctrl.dims.halfLength + 1.2);
    const bz = ctrl.pos.z - f.z * (ctrl.dims.halfLength + 1.2);
    const group = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.SpriteMaterial({ map: this._smokeTex, transparent: true, opacity: 0.8, depthWrite: false });
      const spr = new THREE.Sprite(mat);
      spr.position.set((Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.9, (Math.random() - 0.5) * 1.6);
      spr.scale.setScalar(1.8 + Math.random() * 1.2);
      group.add(spr);
    }
    group.position.set(bx, 0, bz);
    this.scene.add(group);
    this.smokeClouds.push({ group, x: bx, z: bz, radius: 3.2, life: 3.2, maxLife: 3.2 });
  }

  _spawnOil(ctrl) {
    const f = ctrl.forward;
    const bx = ctrl.pos.x - f.x * (ctrl.dims.halfLength + 1.0);
    const bz = ctrl.pos.z - f.z * (ctrl.dims.halfLength + 1.0);
    const mat = new THREE.MeshStandardMaterial({ map: this._oilTex, transparent: true, roughness: 0.15, metalness: 0.4 });
    const mesh = new THREE.Mesh(this._oilGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(1.9, 1.9, 1);
    mesh.position.set(bx, 0.03, bz);
    this.scene.add(mesh);
    this.oilSlicks.push({ mesh, x: bx, z: bz, radius: 1.9, used: false, life: 9 });
  }

  _updateHazards(dt) {
    for (let i = this.smokeClouds.length - 1; i >= 0; i--) {
      const c = this.smokeClouds[i];
      c.life -= dt;
      const t = 1 - c.life / c.maxLife;
      for (const s of c.group.children) s.material.opacity = Math.max(0, (1 - t) * 0.8);
      c.group.scale.setScalar(1 + t * 0.6);
      if (c.life <= 0) {
        this.scene.remove(c.group);
        for (const s of c.group.children) s.material.dispose();
        this.smokeClouds.splice(i, 1);
        continue;
      }
      for (const ctrl of [this.playerCtrl, this.aiCtrl]) {
        const dx = ctrl.pos.x - c.x, dz = ctrl.pos.z - c.z;
        if (dx * dx + dz * dz < c.radius * c.radius) ctrl.applySlow();
      }
    }

    this.playerInSmoke = this.smokeClouds.some((c) => {
      const dx = this.playerCtrl.pos.x - c.x, dz = this.playerCtrl.pos.z - c.z;
      return dx * dx + dz * dz < c.radius * c.radius;
    });

    for (let i = this.oilSlicks.length - 1; i >= 0; i--) {
      const o = this.oilSlicks[i];
      o.life -= dt;
      if (!o.used) {
        for (const ctrl of [this.playerCtrl, this.aiCtrl]) {
          const dx = ctrl.pos.x - o.x, dz = ctrl.pos.z - o.z;
          if (dx * dx + dz * dz < o.radius * o.radius && ctrl.grounded && ctrl.spinOutTimer <= 0 && ctrl.demoTimer <= 0) {
            ctrl.spinOut();
            o.used = true;
            o.life = Math.min(o.life, 0.5);
          }
        }
      }
      if (o.life <= 0) {
        this.scene.remove(o.mesh);
        o.mesh.material.dispose();
        this.oilSlicks.splice(i, 1);
      }
    }
  }

  _clearHazards() {
    for (const c of this.smokeClouds) {
      this.scene.remove(c.group);
      for (const s of c.group.children) s.material.dispose();
    }
    this.smokeClouds.length = 0;
    for (const o of this.oilSlicks) {
      this.scene.remove(o.mesh);
      o.mesh.material.dispose();
    }
    this.oilSlicks.length = 0;
    this.playerInSmoke = false;
  }

  setPaused(paused) {
    if (paused) {
      // ignore repeat pause requests (Esc twice) so the saved phase can't
      // become 'paused' and lock the match after resuming
      if (this.phase === 'paused' || this.phase === 'ended') return;
      this._prePausePhase = this.phase;
      this.phase = 'paused';
      this.keys = {};
      this.pressed = {};
    } else if (this.phase === 'paused') {
      this.phase = this._prePausePhase || 'playing';
      this.clock.getDelta(); // drop the paused interval
    }
  }

  dispose() {
    window.removeEventListener('resize', this._resize);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    cancelAnimationFrame(this._raf);
    this._clearHazards();
    this._smokeTex.dispose();
    this._oilTex.dispose();
    this._oilGeo.dispose();
    this.playerTrail.dispose();
    this.aiTrail.dispose();
    this._envTex.dispose();
    this.renderer.dispose();
  }

  start() {
    this.clock.start();
    const loop = () => {
      this._raf = requestAnimationFrame(loop);
      // Simulate in steps of at most 1/60s so the game runs at true speed even
      // when rendering is slow (it used to slow-motion below 20 fps).
      const frameDt = Math.min(this.clock.getDelta(), 0.1);
      const steps = Math.min(6, Math.max(1, Math.ceil(frameDt * 60 - 1e-6)));
      const dt = frameDt / steps;
      for (let i = 0; i < steps; i++) {
        this._lastStep = i === steps - 1;
        this._update(dt);
      }
      this._adaptQuality(frameDt);
      this.composer.render();
    };
    loop();
  }

  // Drop render resolution a notch if the machine can't hold ~40fps, so play
  // stays smooth on laptops/phones (never raises it again to avoid flip-flopping).
  _adaptQuality(frameDt) {
    if (this.phase !== 'playing' && this.phase !== 'kickoff') return;
    this._frameTimeAvg += (frameDt - this._frameTimeAvg) * 0.05;
    this._perfTimer += frameDt;
    if (this._perfTimer < 2) return;
    if (this._frameTimeAvg > 1 / 40 && this.pixelRatio > 0.75) {
      this.pixelRatio = Math.max(0.75, +(this.pixelRatio - 0.25).toFixed(2));
      this._resize();
      this._perfTimer = 0;
      this._frameTimeAvg = 1 / 60;
    }
  }

  // ---------------------------------------------------------------- update

  _update(dt) {
    if (this.phase === 'paused' || this.phase === 'ended') return;
    if (this.phase !== 'playing') this.pressed = {};
    this.time += dt;
    const bounds = this.arenaInfo.bounds;
    this.arenaInfo.update(dt);
    this._updateFx(dt);

    if (this.phase === 'kickoff') {
      this.kickoffTimer -= dt;
      const tick = Math.ceil(this.kickoffTimer);
      if (tick !== this._lastTick && tick > 0) {
        this._lastTick = tick;
        this.opts.onKickoffTick && this.opts.onKickoffTick(tick);
      }
      this._updateWheelsVisual(0);
      this._syncMeshes();
      this._updateCarFx(dt);
      this._updateCamera(dt);
      if (this.kickoffTimer <= 0) {
        this.phase = 'playing';
        this.opts.onKickoffGo && this.opts.onKickoffGo();
      }
      this._pushHud();
      return;
    }

    if (this.phase === 'goal' || this.phase === 'fulltime') {
      // cars coast on with no input while the goal explosion / full-time plays out
      const idle = { throttle: 0, steer: 0, boost: false, jumpPressed: false, drift: false };
      this.playerCtrl.update(dt, idle, bounds);
      this.aiCtrl.update(dt, idle, bounds);
      if (this.phase === 'fulltime') this.ball.update(dt, bounds, this.arenaInfo);
      this._syncMeshes(dt);
      this._updateWheelsVisual(dt);
      this._updateCarFx(dt);
      this._updateCamera(dt);
      this._pushHud();
      if (this.phase === 'goal') {
        this.goalTimer -= dt;
        if (this.goalTimer <= 0) {
          if (this.overtime) this._enterFullTime();
          else this._kickoffSequence(false);
        }
      } else {
        this.fulltimeTimer -= dt;
        if (this.fulltimeTimer <= 0) this._endMatch();
      }
      return;
    }

    // ---- playing ----
    if (this.overtime) {
      this.overtimeElapsed += dt;
    } else {
      this.timeRemaining -= dt;
      if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        if (this.scoreBlue === this.scoreOrange) {
          // tied at 0:00 -> sudden-death overtime, next goal wins
          this.overtime = true;
          this.overtimeElapsed = 0;
          this.opts.onOvertime && this.opts.onOvertime();
        } else {
          this._enterFullTime();
          return;
        }
      }
    }

    const playerInput = this._readPlayerInput();
    const aiInput = this.aiDriver.computeInput(dt, this.aiCtrl, this.ball, bounds, this.arenaInfo);

    if (playerInput.smokePressed && this.playerCtrl.smokeCooldown <= 0) {
      this.playerCtrl.smokeCooldown = this.playerCtrl.smokeCooldownMax;
      this._spawnSmoke(this.playerCtrl);
    }
    if (playerInput.oilPressed && this.playerCtrl.oilCooldown <= 0) {
      this.playerCtrl.oilCooldown = this.playerCtrl.oilCooldownMax;
      this._spawnOil(this.playerCtrl);
    }
    if (aiInput.smokePressed && this.aiCtrl.smokeCooldown <= 0) {
      this.aiCtrl.smokeCooldown = this.aiCtrl.smokeCooldownMax;
      this._spawnSmoke(this.aiCtrl);
    }
    if (aiInput.oilPressed && this.aiCtrl.oilCooldown <= 0) {
      this.aiCtrl.oilCooldown = this.aiCtrl.oilCooldownMax;
      this._spawnOil(this.aiCtrl);
    }

    this.playerCtrl.update(dt, playerInput, bounds);
    this.aiCtrl.update(dt, aiInput, bounds);

    this._updateHazards(dt);

    const hitP = resolveCarBallCollision(this.playerCtrl, this.playerDims, this.ball);
    const hitA = resolveCarBallCollision(this.aiCtrl, this.aiDims, this.ball);
    for (const hit of [hitP, hitA]) {
      if (hit && hit.power > 18) {
        this.hitSparks.setColors([0xffffff, TEAM_HEX[this.ball.lastTouch]]);
        this.hitSparks.burst(hit.point, Math.min(1.6, hit.power / 30));
      }
    }
    const demoedTeam = resolveCarCarCollision(this.playerCtrl, this.aiCtrl);
    if (demoedTeam) {
      const victim = demoedTeam === 'blue' ? this.playerCtrl : this.aiCtrl;
      this.demoBurst.setColors([0xff5522, 0xffc640, 0x333333, TEAM_HEX[demoedTeam]]);
      this.demoBurst.burst({ x: victim.pos.x, y: victim.pos.y + 0.6, z: victim.pos.z });
    }
    if (demoedTeam === 'blue') this.playerCtrl.respawn(KICKOFF_SPAWNS.player);
    if (demoedTeam === 'orange') this.aiCtrl.respawn(KICKOFF_SPAWNS.ai);

    this.ball.update(dt, bounds, this.arenaInfo);

    this._updateBoostPads(dt);
    this._checkBoostPads(this.playerCtrl);
    this._checkBoostPads(this.aiCtrl);

    const scorer = detectGoal(this.ball, this.arenaInfo, bounds);
    if (scorer) this._onGoal(scorer);

    this._syncMeshes(dt);
    this._updateWheelsVisual(dt);
    this._updateCarFx(dt);
    this._updateCamera(dt);
    this._pushHud();
  }

  _onGoal(scorer) {
    if (scorer === 'blue') this.scoreBlue++; else this.scoreOrange++;
    const conceded = scorer === 'blue' ? 'orange' : 'blue';
    const ownGoal = !!this.ball.lastTouch && this.ball.lastTouch !== scorer;
    const p = { x: this.ball.pos.x, y: this.ball.pos.y, z: this.ball.pos.z };

    // goal explosion: multicolour burst, sparks, shockwave ring, flash, net strobe
    this.goalParticles.setColors([TEAM_HEX[scorer], TEAM_HEX[scorer], 0xffffff, 0xffdd55]);
    this.goalParticles.burst(p, 1.2);
    this.goalSparks.setColors([0xffffff, TEAM_HEX[scorer]]);
    this.goalSparks.burst(p, 1);
    this.shockwave.fire(p, TEAM_HEX[scorer], Math.sign(p.z) || 1);
    this.goalFlash.color.setHex(TEAM_HEX[scorer]);
    this.goalFlash.position.set(p.x, p.y + 2, p.z - Math.sign(p.z) * 4);
    this.goalFlash.intensity = 800;
    this.arenaInfo.flashGoal(conceded, GOAL_REPLAY_SECONDS);
    this.ballMesh.visible = false;
    this.shake = 1.1;
    this._goalPos = p;

    this.phase = 'goal';
    this.goalTimer = GOAL_REPLAY_SECONDS;
    this.opts.onGoal && this.opts.onGoal(scorer, this.scoreBlue, this.scoreOrange, {
      playerScored: scorer === 'blue',
      ownGoal,
      overtime: this.overtime,
      matchOver: this.overtime,
    });
  }

  _enterFullTime() {
    this.phase = 'fulltime';
    this.fulltimeTimer = FULLTIME_SECONDS;
    this.opts.onFullTime && this.opts.onFullTime({
      playerScore: this.scoreBlue, aiScore: this.scoreOrange, overtime: this.overtime,
    });
  }

  _updateBoostPads(dt) {
    for (const pad of this.arenaInfo.boostPads) {
      const u = pad.userData;
      if (u.active) continue;
      u.respawn -= dt; // frame-rate independent (was a fixed 1/60 per call)
      if (u.respawn <= 0) {
        if (u.setActive) u.setActive(true); else { u.active = true; pad.visible = true; }
      }
    }
  }

  _checkBoostPads(ctrl) {
    if (ctrl.demoTimer > 0) return;
    for (const pad of this.arenaInfo.boostPads) {
      const u = pad.userData;
      if (!u.active) continue;
      const dx = pad.position.x - ctrl.pos.x;
      const dz = pad.position.z - ctrl.pos.z;
      const r = u.big ? 2.2 : 1.5;
      if (dx * dx + dz * dz < r * r && ctrl.pos.y < 3 && ctrl.boost < 99.5) {
        ctrl.boost = Math.min(100, ctrl.boost + u.amount);
        u.respawn = u.big ? 10 : 4;
        if (u.setActive) u.setActive(false); else { u.active = false; pad.visible = false; }
        this.padBurst.burst({ x: pad.position.x, y: 0.4, z: pad.position.z }, u.big ? 1.4 : 0.8);
      }
    }
  }

  _updateFx(dt) {
    this.goalParticles.update(dt);
    this.goalSparks.update(dt);
    this.hitSparks.update(dt);
    this.demoBurst.update(dt);
    this.padBurst.update(dt);
    this.shockwave.update(dt);
    this.goalFlash.intensity *= Math.pow(0.08, dt);
    // ease bloom down while the goal-explosion lighting is up so it never whites out
    const bloomTarget = this.phase === 'goal' ? 0.3 : 0.55;
    this.bloomPass.strength += (bloomTarget - this.bloomPass.strength) * Math.min(1, dt * 4);
    this.shake = Math.max(0, this.shake - dt * 1.6);
  }

  _carFxFor(ctrl, built, trail, key, dt) {
    const accel = (ctrl.speed - this._prevSpeed[key]) / Math.max(dt, 1e-4);
    this._prevSpeed[key] = ctrl.speed;
    const thrusting = (ctrl.boosting || ctrl.flying) && ctrl.demoTimer <= 0;
    updateCarFx(built, {
      boosting: ctrl.boosting && ctrl.demoTimer <= 0,
      flying: ctrl.flying && ctrl.demoTimer <= 0,
      kick: ctrl.boostKickTimer,
      speed: ctrl.speed,
      accel: dt > 0 ? accel : 0,
      time: this.time,
      dt,
    });
    // exhaust particles from the two nozzle tips, blown backwards
    const nozzles = built.fx ? built.fx.nozzles : [];
    const worldNozzles = nozzles.map((n) => built.group.localToWorld(n.clone()));
    const f = ctrl.forward;
    const exhaust = { x: -f.x * 7 + ctrl.vel.x * 0.4, y: 0.6, z: -f.z * 7 + ctrl.vel.z * 0.4 };
    trail.update(dt, thrusting, worldNozzles.length ? worldNozzles : { x: ctrl.pos.x, y: ctrl.pos.y, z: ctrl.pos.z }, exhaust, ctrl.boostKickTimer > 0 ? 1.5 : 1);
  }

  _updateCarFx(dt) {
    this.playerMesh.updateMatrixWorld();
    this.aiMesh.updateMatrixWorld();
    this._carFxFor(this.playerCtrl, this.playerBuilt, this.playerTrail, 'player', dt);
    this._carFxFor(this.aiCtrl, this.aiBuilt, this.aiTrail, 'ai', dt);
  }

  _syncMeshes(dt = 1 / 60) {
    const syncCar = (mesh, ctrl, dims) => {
      mesh.position.set(ctrl.pos.x, ctrl.pos.y - dims.wheelRadius, ctrl.pos.z);
      mesh.rotation.set(0, ctrl.yaw, 0);
      mesh.visible = ctrl.demoTimer <= 0;
      if (ctrl.flipActive) {
        if (ctrl.flipAxis === 'roll') mesh.rotateZ(ctrl.flipAngle);
        else mesh.rotateX(ctrl.flipAngle);
      } else if (ctrl.flyPitch) {
        mesh.rotateX(ctrl.flyPitch);
      } else if (ctrl.grounded) {
        // subtle body roll in corners / squat under throttle, RC-suspension feel
        mesh.rotateZ(-ctrl.yawRate * Math.min(1, Math.abs(ctrl.speed) / 20) * 0.06);
      }
    };
    syncCar(this.playerMesh, this.playerCtrl, this.playerDims);
    syncCar(this.aiMesh, this.aiCtrl, this.aiDims);

    this.ballMesh.position.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
    const w = this.ball.spin;
    const wl = Math.hypot(w.x, w.z);
    if (wl > 1e-3) this.ballMesh.rotateOnWorldAxis(this._tmpV.set(w.x / wl, 0, w.z / wl), wl * dt);
    const speed = Math.hypot(this.ball.vel.x, this.ball.vel.z, this.ball.vel.y);
    // seams glow in the last-touch team colour, brighter the faster it moves
    const target = this.ball.lastTouch ? TEAM_HEX[this.ball.lastTouch] : 0xbfd6ff;
    this._seamColor.lerp(this._tmpColor.setHex(target), Math.min(1, dt * 5));
    this.ballSeamMat.emissive.copy(this._seamColor);
    this.ballSeamMat.emissiveIntensity = 0.7 + Math.min(1.3, speed * 0.035);
    this.ballLight.color.copy(this._seamColor);
    this.ballLight.position.copy(this.ballMesh.position);
    this.ballLight.intensity = this.ballMesh.visible ? 3 + Math.min(16, speed * 0.5) : 0;
    this.ballMarker.visible = this.ballMesh.visible;
    this.ballMarker.position.set(this.ball.pos.x, 0.06, this.ball.pos.z);
    const h = Math.max(0, this.ball.pos.y - BALL_RADIUS);
    this.ballMarker.material.opacity = Math.max(0.15, 1 - h / 18);
    this.ballMarker.scale.setScalar(1 + h * 0.04);
  }

  _updateWheelsVisual(dt) {
    // Real wheel rpm at speed is ~200 rad/s - several radians per rendered
    // frame, which strobes (wheels look like they stutter or spin backwards).
    // Cap the visual spin so each frame turns well under half a spoke gap.
    const maxRate = Math.min(28, 0.5 / Math.max(this._frameTimeAvg || 1 / 60, 1 / 144));
    const applySpin = (wheels, ctrl) => {
      const rate = ctrl.speed / Math.max(ctrl.dims.wheelRadius, 0.01);
      const spin = Math.max(-maxRate, Math.min(maxRate, rate)) * dt;
      for (const key of ['fl', 'fr', 'rl', 'rr']) {
        const w = wheels[key];
        if (!w) continue;
        w.rotation.x += spin;
        if (key === 'fl' || key === 'fr') {
          w.rotation.y = ctrl.yawRate * -0.4;
        }
      }
    };
    applySpin(this.playerWheels, this.playerCtrl);
    applySpin(this.aiWheels, this.aiCtrl);
  }

  _updateCamera(dt) {
    const ctrl = this.playerCtrl;
    const f = ctrl.forward;
    const ball = this.ball.pos;

    // smooth blend between chase framing and ball-cam framing
    const wantBall = this.cameraMode === 'ball' && (this.phase === 'playing' || this.phase === 'kickoff') ? 1 : 0;
    this.ballCamBlend += (wantBall - this.ballCamBlend) * Math.min(1, dt * 4);

    // --- chase cam (original framing, lifts toward a nearby aerial ball)
    const back = 6.5 + (ctrl.supersonic ? 2.2 : 0);
    const ballDist = Math.hypot(ball.x - ctrl.pos.x, ball.z - ctrl.pos.z);
    const ballNear = Math.max(0, 1 - ballDist / 13);
    const ballAbove = Math.max(0, Math.min(ball.y - ctrl.pos.y, 10));
    const liftBoost = ballNear * ballAbove;
    const chasePos = new THREE.Vector3(ctrl.pos.x - f.x * back, ctrl.pos.y + 2.6 + liftBoost * 0.35, ctrl.pos.z - f.z * back);
    const chaseLook = new THREE.Vector3(ctrl.pos.x + f.x * 6, ctrl.pos.y + 0.8 + liftBoost * 0.9, ctrl.pos.z + f.z * 6);

    // Keep the ball in focus while it's in the air (and while you're airborne
    // going for it): tilt the chase cam toward a raised ball that's ahead of you.
    const toBx = ball.x - ctrl.pos.x, toBz = ball.z - ctrl.pos.z;
    const bDist = Math.hypot(toBx, toBz) || 1;
    const ahead = Math.max(0, (toBx * f.x + toBz * f.z) / bDist);
    const ballHigh = Math.max(0, ball.y - ctrl.pos.y - 1.5);
    let aerial = Math.min(1, ballHigh / 6) * ahead * Math.max(0, 1 - bDist / 45);
    if (!ctrl.grounded && ctrl.demoTimer <= 0) aerial = Math.max(aerial, 0.7 * ahead * Math.max(0, 1 - bDist / 60));
    this.aerialFocus += (aerial - this.aerialFocus) * Math.min(1, dt * 3);
    if (this.aerialFocus > 0.001) {
      // pull back and up a little, then tilt toward the ball...
      chasePos.x -= f.x * this.aerialFocus * 2;
      chasePos.z -= f.z * this.aerialFocus * 2;
      chasePos.y += this.aerialFocus * 2;
      chaseLook.lerp(this._tmpV.set(ball.x, ball.y, ball.z), this.aerialFocus * 0.55);
      // ...but never so far that your own car drops out of the bottom of the frame
      const lookH = Math.hypot(chaseLook.x - chasePos.x, chaseLook.z - chasePos.z) || 1;
      const carH = Math.hypot(ctrl.pos.x - chasePos.x, ctrl.pos.z - chasePos.z) || 1;
      const carPitch = Math.atan2(ctrl.pos.y - 0.2 - chasePos.y, carH);
      const maxPitch = carPitch + THREE.MathUtils.degToRad(24);
      if (Math.atan2(chaseLook.y - chasePos.y, lookH) > maxPitch) chaseLook.y = chasePos.y + Math.tan(maxPitch) * lookH;
    }

    // --- ball cam (original framing): behind the car, away from the car/ball midpoint, looking at the ball
    const midX = (ctrl.pos.x + ball.x) / 2;
    const midZ = (ctrl.pos.z + ball.z) / 2;
    const dirX = ctrl.pos.x - midX, dirZ = ctrl.pos.z - midZ;
    const len = Math.hypot(dirX, dirZ) || 1;
    const ballCamPos = new THREE.Vector3(
      ctrl.pos.x + (dirX / len) * 4,
      ctrl.pos.y + 5,
      ctrl.pos.z + (dirZ / len) * 4
    );
    const ballCamLook = new THREE.Vector3(ball.x, ball.y, ball.z);

    let desiredPos = chasePos.lerp(ballCamPos, this.ballCamBlend);
    let desiredLook = chaseLook.lerp(ballCamLook, this.ballCamBlend);

    if (this.phase === 'goal' && this._goalPos) {
      // slow orbit around the explosion
      const g = this._goalPos;
      const zs = Math.sign(g.z) || 1;
      const a = (GOAL_REPLAY_SECONDS - this.goalTimer) * 0.35;
      desiredPos = new THREE.Vector3(g.x + Math.sin(a) * 14, 7 + (GOAL_REPLAY_SECONDS - this.goalTimer) * 1.2, g.z - zs * (16 + Math.cos(a) * 4));
      desiredLook = new THREE.Vector3(g.x * 0.5, 4, g.z);
    } else if (this.phase === 'fulltime') {
      desiredPos = new THREE.Vector3(ctrl.pos.x + 9, ctrl.pos.y + 5, ctrl.pos.z + 9);
      desiredLook = new THREE.Vector3(ctrl.pos.x, ctrl.pos.y + 0.6, ctrl.pos.z);
    }

    const t = this._snapCamera ? 1 : Math.min(1, dt * 5.5);
    this._snapCamera = false;
    this.cameraPos.lerp(desiredPos, t);
    this.cameraLook.lerp(desiredLook, t);
    this.camera.position.copy(this.cameraPos);
    if (this.shake > 0) {
      const s = this.shake * this.shake * 0.6;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
    }
    this.camera.lookAt(this.cameraLook);

    // original FOV: only widens at supersonic speed
    const targetFov = ctrl.supersonic ? 82 : 72;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 4);
    this.camera.updateProjectionMatrix();
  }

  _pushHud() {
    if (this._lastStep === false) return; // only once per rendered frame
    const p = this.playerCtrl;
    this.opts.onHud && this.opts.onHud({
      scoreBlue: this.scoreBlue,
      scoreOrange: this.scoreOrange,
      timeRemaining: this.timeRemaining,
      overtime: this.overtime,
      overtimeElapsed: this.overtimeElapsed,
      boost: p.boost,
      boosting: p.boosting || p.flying,
      speedMph: mphFromMs(p.speed),
      supersonic: p.supersonic,
      turboCharge: 1 - p.turboCooldown / p.turboCooldownMax,
      smokeCharge: 1 - p.smokeCooldown / p.smokeCooldownMax,
      oilCharge: 1 - p.oilCooldown / p.oilCooldownMax,
      smokeFog: this.playerInSmoke,
      cameraMode: this.cameraMode,
    });
  }

  _endMatch() {
    this.phase = 'ended';
    this.opts.onMatchEnd && this.opts.onMatchEnd({
      playerScore: this.scoreBlue,
      aiScore: this.scoreOrange,
      overtime: this.overtime,
      opponentCar: this.aiCarName,
    });
  }
}
