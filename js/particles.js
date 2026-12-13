import * as THREE from 'three';

// Shared soft round sprite (radial falloff) used by every particle effect.
let _softTex = null;
function softTexture() {
  if (_softTex) return _softTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.25)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  _softTex = new THREE.CanvasTexture(canvas);
  _softTex.colorSpace = THREE.SRGBColorSpace;
  return _softTex;
}

// Burst of glowing points (goal explosions, demolitions, hard hits).
// API kept from the original: new ParticleBurst(scene, color, count); burst(origin); update(dt).
export class ParticleBurst {
  constructor(scene, color, count = 60, opts = {}) {
    this.scene = scene;
    this.count = count;
    this.speedMin = opts.speedMin ?? 4;
    this.speedMax = opts.speedMax ?? 11;
    this.gravity = opts.gravity ?? 14;
    this.maxLife = opts.life ?? 1.4;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: opts.size ?? 0.55, map: softTexture(), vertexColors: true,
      transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.visible = false;
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.velocities = new Array(count).fill(null).map(() => new THREE.Vector3());
    this.life = 0;
    this.setColors([color]);
  }

  // Each particle picks one of the given colors at random.
  setColors(colorList) {
    const cols = this.points.geometry.attributes.color.array;
    const c = new THREE.Color();
    for (let i = 0; i < this.count; i++) {
      c.set(colorList[i % colorList.length]);
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  burst(origin, scale = 1) {
    const positions = this.points.geometry.attributes.position.array;
    for (let i = 0; i < this.count; i++) {
      positions[i * 3] = origin.x;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const speed = (this.speedMin + Math.random() * (this.speedMax - this.speedMin)) * scale;
      this.velocities[i].set(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.abs(Math.cos(phi)) * speed + 3 * scale,
        Math.sin(phi) * Math.sin(theta) * speed
      );
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.visible = true;
    this.points.material.opacity = 1;
    this.life = this.maxLife;
  }

  update(dt) {
    if (this.life <= 0) return;
    this.life -= dt;
    const positions = this.points.geometry.attributes.position.array;
    const drag = Math.pow(0.6, dt);
    for (let i = 0; i < this.count; i++) {
      const v = this.velocities[i];
      v.multiplyScalar(drag);
      v.y -= this.gravity * dt;
      positions[i * 3] += v.x * dt;
      positions[i * 3 + 1] = Math.max(0.05, positions[i * 3 + 1] + v.y * dt);
      positions[i * 3 + 2] += v.z * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.material.opacity = Math.max(0, this.life / this.maxLife);
    if (this.life <= 0) this.points.visible = false;
  }

  dispose() {
    this.scene.remove(this.points);
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

// Thruster exhaust: pooled additive sprites emitted from one or more nozzle
// positions, drifting backwards and shifting from a hot core color to the outer
// flame color as they fade. API kept: update(dt, emitting, positionOrArray[, velocity]).
export class BoostTrail {
  constructor(scene, color, opts = {}) {
    this.scene = scene;
    this.coreColor = new THREE.Color(opts.core ?? 0xffffff);
    this.color = new THREE.Color(color);
    this.poolSize = opts.pool ?? 90;
    this.rate = opts.rate ?? 0.016;
    this.life = opts.life ?? 0.42;
    this.baseScale = opts.scale ?? 0.55;
    this.maxOpacity = opts.opacity ?? 0.9;
    this.pool = [];
    this.live = [];
    for (let i = 0; i < this.poolSize; i++) {
      const mat = new THREE.SpriteMaterial({
        map: softTexture(), color: this.color.clone(), transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      s.userData = { life: 0, vx: 0, vy: 0, vz: 0, scale: 1 };
      scene.add(s);
      this.pool.push(s);
    }
    this.spawnTimer = 0;
    this._tmp = new THREE.Color();
  }

  _emit(p, vel, intensity) {
    const s = this.pool.pop();
    if (!s) return;
    s.visible = true;
    s.position.set(p.x + (Math.random() - 0.5) * 0.08, p.y + (Math.random() - 0.5) * 0.08, p.z + (Math.random() - 0.5) * 0.08);
    const ud = s.userData;
    ud.life = this.life * (0.75 + Math.random() * 0.5);
    ud.maxLife = ud.life;
    ud.vx = (vel ? vel.x : 0) + (Math.random() - 0.5) * 1.2;
    ud.vy = (vel ? vel.y : 0) + Math.random() * 0.8;
    ud.vz = (vel ? vel.z : 0) + (Math.random() - 0.5) * 1.2;
    ud.scale = this.baseScale * (0.7 + Math.random() * 0.5) * intensity;
    s.scale.setScalar(ud.scale);
    this.live.push(s);
  }

  // positions: {x,y,z} or an array of them (one per nozzle).
  // exhaustVel: world velocity given to new particles (e.g. backwards out of the nozzle).
  update(dt, emitting, positions, exhaustVel = null, intensity = 1) {
    this.spawnTimer -= dt;
    if (emitting) {
      const list = Array.isArray(positions) ? positions : [positions];
      while (this.spawnTimer <= 0) {
        this.spawnTimer += this.rate;
        for (const p of list) this._emit(p, exhaustVel, intensity);
      }
    } else {
      this.spawnTimer = Math.max(this.spawnTimer, 0);
    }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i];
      const ud = s.userData;
      ud.life -= dt;
      if (ud.life <= 0) {
        s.visible = false;
        s.material.opacity = 0;
        this.live.splice(i, 1);
        this.pool.push(s);
        continue;
      }
      const t = 1 - ud.life / ud.maxLife; // 0 fresh -> 1 dying
      s.position.x += ud.vx * dt;
      s.position.y += ud.vy * dt;
      s.position.z += ud.vz * dt;
      s.scale.setScalar(ud.scale * (1 + t * 1.6));
      this._tmp.copy(this.coreColor).lerp(this.color, Math.min(1, t * 2.2));
      s.material.color.copy(this._tmp);
      s.material.opacity = (1 - t) * this.maxOpacity;
    }
  }

  dispose() {
    for (const s of [...this.pool, ...this.live]) {
      this.scene.remove(s);
      s.material.dispose();
    }
    this.pool.length = 0;
    this.live.length = 0;
  }
}

// Expanding glowing ring on the ground/in the air (goal explosion shockwave).
export class Shockwave {
  constructor(scene) {
    this.scene = scene;
    const geo = new THREE.RingGeometry(0.85, 1, 64);
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.visible = false;
    this.sphereMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), this.sphereMat);
    this.sphere.visible = false;
    scene.add(this.mesh, this.sphere);
    this.life = 0;
    this.maxLife = 1.1;
  }

  fire(origin, color, facingZ = 1) {
    this.mesh.position.set(origin.x, origin.y, origin.z);
    this.mesh.rotation.set(0, facingZ > 0 ? 0 : Math.PI, 0);
    this.sphere.position.copy(this.mesh.position);
    this.mat.color.set(color);
    this.sphereMat.color.set(color);
    this.mesh.visible = this.sphere.visible = true;
    this.life = this.maxLife;
  }

  update(dt) {
    if (this.life <= 0) return;
    this.life -= dt;
    const t = 1 - Math.max(0, this.life) / this.maxLife;
    const ease = 1 - Math.pow(1 - t, 3);
    this.mesh.scale.setScalar(1 + ease * 26);
    this.mat.opacity = (1 - t) * 0.6;
    this.sphere.scale.setScalar(1 + ease * 9);
    this.sphereMat.opacity = Math.max(0, 0.35 - t * 1.2);
    if (this.life <= 0) this.mesh.visible = this.sphere.visible = false;
  }
}
