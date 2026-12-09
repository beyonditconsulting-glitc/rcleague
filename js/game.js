import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { buildArena } from './arena.js';
import { buildCarMesh } from './carModel.js';
import { getCar, CARS, BRANDS } from './cars.js';
import { CarController, BallState, BALL_RADIUS, detectGoal, resolveCarBallCollision, resolveCarCarCollision } from './physics.js';
import { AIDriver } from './ai.js';
import { ParticleBurst, BoostTrail } from './particles.js';

function ballTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e9e9e9';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#1a1a1a';
  const cell = size / 8;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if ((x + y) % 2 === 0) continue;
      ctx.beginPath();
      const cx = x * cell + cell / 2, cy = y * cell + cell / 2;
      const r = cell * 0.42;
      ctx.moveTo(cx + r, cy);
      for (let i = 1; i <= 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function mphFromMs(ms) { return Math.round(Math.abs(ms) * 2.2369); }

const KICKOFF_SPAWNS = {
  player: { x: 0, z: 14, yaw: Math.PI },
  ai: { x: 0, z: -14, yaw: 0 },
  ballCenter: null, // set from bounds at runtime
};

export class Match {
  constructor(canvas, opts) {
    this.canvas = canvas;
    this.opts = opts; // { carId, difficulty, matchLength, onHud, onGoal, onMatchEnd }
    this.phase = 'kickoff'; // kickoff | playing | goal | paused | ended
    this.scoreBlue = 0;
    this.scoreOrange = 0;
    this.timeRemaining = opts.matchLength;
    this.keys = {};
    this.prevSpace = false;
    this.cameraMode = 'chase';
    this.clock = new THREE.Clock();
    this._bound = {};
    this._initScene();
    this._initEntities();
    this._initInput();
    this._kickoffSequence(true);
  }

  _initScene() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 400);

    this.arenaInfo = buildArena(this.scene);
    KICKOFF_SPAWNS.ballCenter = { x: 0, y: BALL_RADIUS + 3, z: 0 };

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.55, 0.5, 0.82);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this._resize = () => {
      const w = window.innerWidth, h = window.innerHeight;
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', this._resize);
    this._resize();
  }

  _initEntities() {
    const bounds = this.arenaInfo.bounds;

    const playerCar = getCar(this.opts.carId);
    const playerBuilt = buildCarMesh(playerCar, BRANDS[playerCar.brand]);
    this.scene.add(playerBuilt.group);
    this.playerDims = { halfLength: playerBuilt.halfLength, halfWidth: playerBuilt.halfWidth, wheelRadius: playerBuilt.wheelRadius, height: playerBuilt.height };
    this.playerCtrl = new CarController(playerCar, this.playerDims, 'blue', KICKOFF_SPAWNS.player);
    this.playerMesh = playerBuilt.group;
    this.playerWheels = playerBuilt.wheels;
    this.playerTrail = new BoostTrail(this.scene, 0x7fd2ff);

    const aiPool = CARS.filter(c => c.id !== playerCar.id);
    const aiCarData = aiPool[Math.floor(Math.random() * aiPool.length)];
    const aiBuilt = buildCarMesh(aiCarData, BRANDS[aiCarData.brand]);
    this.scene.add(aiBuilt.group);
    this.aiDims = { halfLength: aiBuilt.halfLength, halfWidth: aiBuilt.halfWidth, wheelRadius: aiBuilt.wheelRadius, height: aiBuilt.height };
    this.aiCtrl = new CarController(aiCarData, this.aiDims, 'orange', KICKOFF_SPAWNS.ai);
    this.aiMesh = aiBuilt.group;
    this.aiWheels = aiBuilt.wheels;
    this.aiTrail = new BoostTrail(this.scene, 0xffb37f);
    this.aiDriver = new AIDriver('orange', this.opts.difficulty);

    this.ball = new BallState(KICKOFF_SPAWNS.ballCenter);
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 32, 32);
    const ballMat = new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.55, metalness: 0.05 });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);
    this.ballLight = new THREE.PointLight(0xffffff, 0, 10);
    this.scene.add(this.ballLight);

    this.goalParticles = new ParticleBurst(this.scene, 0xffdd55, 90);

    this.cameraPos = new THREE.Vector3(0, 10, 30);
    this.cameraLook = new THREE.Vector3();
  }

  _initInput() {
    this._onKeyDown = (e) => {
      this.keys[e.code] = true;
      if (e.code === 'KeyC') this.cameraMode = this.cameraMode === 'chase' ? 'ball' : 'chase';
      if (e.code === 'Escape') this.opts.onPauseRequest && this.opts.onPauseRequest();
    };
    this._onKeyUp = (e) => { this.keys[e.code] = false; };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  _readPlayerInput() {
    const k = this.keys;
    const throttle = (k['KeyW'] || k['ArrowUp'] ? 1 : 0) - (k['KeyS'] || k['ArrowDown'] ? 1 : 0);
    let steer = (k['KeyD'] || k['ArrowRight'] ? 1 : 0) - (k['KeyA'] || k['ArrowLeft'] ? 1 : 0);
    if (this.opts.invertSteering) steer = -steer;
    const boost = !!(k['ShiftLeft'] || k['ShiftRight']);
    const spaceNow = !!k['Space'];
    const jumpPressed = spaceNow && !this.prevSpace;
    this.prevSpace = spaceNow;
    const drift = !!(k['ControlLeft'] || k['ControlRight']);
    return { throttle, steer, boost, jumpPressed, drift };
  }

  _kickoffSequence(first) {
    this.phase = 'kickoff';
    this.playerCtrl.respawn(KICKOFF_SPAWNS.player);
    this.aiCtrl.respawn(KICKOFF_SPAWNS.ai);
    this.ball.reset(KICKOFF_SPAWNS.ballCenter);
    this.kickoffTimer = 3;
    this.opts.onKickoff && this.opts.onKickoff(first);
  }

  setPaused(paused) {
    if (paused) {
      this._prePausePhase = this.phase;
      this.phase = 'paused';
    } else {
      this.phase = this._prePausePhase || 'playing';
    }
  }

  dispose() {
    window.removeEventListener('resize', this._resize);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    cancelAnimationFrame(this._raf);
    this.renderer.dispose();
  }

  start() {
    this.clock.start();
    const loop = () => {
      this._raf = requestAnimationFrame(loop);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this._update(dt);
      this.composer.render();
    };
    loop();
  }

  _update(dt) {
    const bounds = this.arenaInfo.bounds;

    if (this.phase === 'kickoff') {
      this.kickoffTimer -= dt;
      this._updateWheelsVisual(0);
      this._updateCamera(dt);
      this._syncMeshes();
      if (this.kickoffTimer <= 0) {
        this.phase = 'playing';
        this.opts.onKickoffGo && this.opts.onKickoffGo();
      }
      this._pushHud();
      return;
    }

    if (this.phase === 'goal') {
      this.goalTimer -= dt;
      this.goalParticles.update(dt);
      this._updateCamera(dt);
      if (this.goalTimer <= 0) this._kickoffSequence(false);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'ended') return;

    // ---- playing ----
    this.timeRemaining -= dt;
    if (this.timeRemaining <= 0) {
      this.timeRemaining = 0;
      this._endMatch();
      return;
    }

    const playerInput = this._readPlayerInput();
    const aiInput = this.aiDriver.computeInput(dt, this.aiCtrl, this.ball, bounds, this.arenaInfo);

    this.playerCtrl.update(dt, playerInput, bounds);
    this.aiCtrl.update(dt, aiInput, bounds);

    resolveCarBallCollision(this.playerCtrl, this.playerDims, this.ball);
    resolveCarBallCollision(this.aiCtrl, this.aiDims, this.ball);
    const demoedTeam = resolveCarCarCollision(this.playerCtrl, this.aiCtrl);
    if (demoedTeam === 'blue') this.playerCtrl.respawn(KICKOFF_SPAWNS.player);
    if (demoedTeam === 'orange') this.aiCtrl.respawn(KICKOFF_SPAWNS.ai);

    this.ball.update(dt, bounds, this.arenaInfo);

    this._checkBoostPads(this.playerCtrl);
    this._checkBoostPads(this.aiCtrl);

    const scorer = detectGoal(this.ball, this.arenaInfo, bounds);
    if (scorer) {
      if (scorer === 'blue') this.scoreBlue++; else this.scoreOrange++;
      this.phase = 'goal';
      this.goalTimer = 2.6;
      this.goalParticles.burst(new THREE.Vector3(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z));
      this.opts.onGoal && this.opts.onGoal(scorer, this.scoreBlue, this.scoreOrange);
    }

    this.playerTrail.update(dt, this.playerCtrl.boosting, { x: this.playerCtrl.pos.x, y: this.playerCtrl.pos.y + 0.1, z: this.playerCtrl.pos.z });
    this.aiTrail.update(dt, this.aiCtrl.boosting, { x: this.aiCtrl.pos.x, y: this.aiCtrl.pos.y + 0.1, z: this.aiCtrl.pos.z });

    this._syncMeshes();
    this._updateWheelsVisual(dt);
    this._updateCamera(dt);
    this._pushHud();
  }

  _checkBoostPads(ctrl) {
    for (const pad of this.arenaInfo.boostPads) {
      if (!pad.userData.active) {
        pad.userData.respawn -= 1 / 60;
        if (pad.userData.respawn <= 0) {
          pad.userData.active = true;
          pad.visible = true;
        }
        continue;
      }
      const dx = pad.position.x - ctrl.pos.x;
      const dz = pad.position.z - ctrl.pos.z;
      const r = pad.userData.big ? 2.0 : 1.3;
      if (dx * dx + dz * dz < r * r && ctrl.boost < 99.5) {
        ctrl.boost = Math.min(100, ctrl.boost + pad.userData.amount);
        pad.userData.active = false;
        pad.userData.respawn = pad.userData.big ? 8 : 5;
        pad.visible = false;
      }
    }
  }

  _syncMeshes() {
    this.playerMesh.position.set(this.playerCtrl.pos.x, this.playerCtrl.pos.y - this.playerDims.wheelRadius, this.playerCtrl.pos.z);
    this.playerMesh.rotation.set(0, this.playerCtrl.yaw, 0);
    this.playerMesh.visible = this.playerCtrl.demoTimer <= 0;
    if (this.playerCtrl.flipTimer > 0) {
      this.playerMesh.rotateX(this.playerCtrl.flipPitch * 0.4);
    }

    this.aiMesh.position.set(this.aiCtrl.pos.x, this.aiCtrl.pos.y - this.aiDims.wheelRadius, this.aiCtrl.pos.z);
    this.aiMesh.rotation.set(0, this.aiCtrl.yaw, 0);
    this.aiMesh.visible = this.aiCtrl.demoTimer <= 0;

    this.ballMesh.position.set(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
    const speed = Math.hypot(this.ball.vel.x, this.ball.vel.z, this.ball.vel.y);
    this.ballMesh.rotation.x += this.ball.vel.z * 0.01;
    this.ballMesh.rotation.z -= this.ball.vel.x * 0.01;
    this.ballLight.position.copy(this.ballMesh.position);
    this.ballLight.intensity = Math.min(3, speed * 0.08);
  }

  _updateWheelsVisual(dt) {
    const applySpin = (wheels, ctrl) => {
      const spin = (ctrl.speed / Math.max(ctrl.dims.wheelRadius, 0.01)) * dt;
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
    let desiredPos, desiredLook;

    if (this.cameraMode === 'chase' || this.phase !== 'playing') {
      const back = 6.5 + (ctrl.supersonic ? 2.2 : 0);
      desiredPos = new THREE.Vector3(
        ctrl.pos.x - f.x * back,
        ctrl.pos.y + 2.6,
        ctrl.pos.z - f.z * back
      );
      desiredLook = new THREE.Vector3(ctrl.pos.x + f.x * 6, ctrl.pos.y + 0.8, ctrl.pos.z + f.z * 6);
    } else {
      const back = 10;
      const midX = (ctrl.pos.x + this.ball.pos.x) / 2;
      const midZ = (ctrl.pos.z + this.ball.pos.z) / 2;
      const dirX = ctrl.pos.x - midX, dirZ = ctrl.pos.z - midZ;
      const len = Math.hypot(dirX, dirZ) || 1;
      desiredPos = new THREE.Vector3(
        ctrl.pos.x + (dirX / len) * back * 0.4,
        ctrl.pos.y + 5,
        ctrl.pos.z + (dirZ / len) * back * 0.4
      );
      desiredLook = new THREE.Vector3(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
    }

    if (this.phase === 'goal') {
      desiredPos = new THREE.Vector3(this.ball.pos.x + 6, this.ball.pos.y + 4, this.ball.pos.z + 10 * Math.sign(this.ball.pos.z || 1));
      desiredLook = new THREE.Vector3(this.ball.pos.x, this.ball.pos.y, this.ball.pos.z);
    }

    const t = Math.min(1, dt * 5.5);
    this.cameraPos.lerp(desiredPos, t);
    this.cameraLook.lerp(desiredLook, t);
    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraLook);

    const targetFov = ctrl.supersonic ? 82 : 72;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 4);
    this.camera.updateProjectionMatrix();
  }

  _pushHud() {
    this.opts.onHud && this.opts.onHud({
      scoreBlue: this.scoreBlue,
      scoreOrange: this.scoreOrange,
      timeRemaining: this.timeRemaining,
      boost: this.playerCtrl.boost,
      speedMph: mphFromMs(this.playerCtrl.speed),
    });
  }

  _endMatch() {
    this.phase = 'ended';
    this.opts.onMatchEnd && this.opts.onMatchEnd({
      playerScore: this.scoreBlue,
      aiScore: this.scoreOrange,
    });
  }
}
