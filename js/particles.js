import * as THREE from 'three';

// Minimal reusable point-sprite particle burst/trail system.
export class ParticleBurst {
  constructor(scene, color, count = 60) {
    this.scene = scene;
    this.count = count;
    const positions = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color, size: 0.35, transparent: true, opacity: 1, depthWrite: false });
    this.points = new THREE.Points(geo, mat);
    this.points.visible = false;
    scene.add(this.points);
    this.velocities = new Array(count).fill(null).map(() => new THREE.Vector3());
    this.life = 0;
    this.maxLife = 1.4;
  }

  burst(origin) {
    const positions = this.points.geometry.attributes.position.array;
    for (let i = 0; i < this.count; i++) {
      positions[i * 3] = origin.x;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const speed = 4 + Math.random() * 7;
      this.velocities[i].set(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.abs(Math.cos(phi)) * speed + 3,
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
    for (let i = 0; i < this.count; i++) {
      this.velocities[i].y -= 14 * dt;
      positions[i * 3] += this.velocities[i].x * dt;
      positions[i * 3 + 1] += this.velocities[i].y * dt;
      positions[i * 3 + 2] += this.velocities[i].z * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.material.opacity = Math.max(0, this.life / this.maxLife);
    if (this.life <= 0) this.points.visible = false;
  }
}

// Short-lived trail of fading sprites spawned behind a boosting car.
export class BoostTrail {
  constructor(scene, color) {
    this.scene = scene;
    this.color = color;
    this.sprites = [];
    this.spawnTimer = 0;
  }

  update(dt, emitting, position) {
    this.spawnTimer -= dt;
    if (emitting && this.spawnTimer <= 0) {
      this.spawnTimer = 0.025;
      const mat = new THREE.SpriteMaterial({ color: this.color, transparent: true, opacity: 0.85, depthWrite: false });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(position.x, position.y, position.z);
      sprite.scale.setScalar(0.5 + Math.random() * 0.3);
      sprite.userData.life = 0.45;
      this.scene.add(sprite);
      this.sprites.push(sprite);
    }
    for (let i = this.sprites.length - 1; i >= 0; i--) {
      const s = this.sprites[i];
      s.userData.life -= dt;
      s.scale.multiplyScalar(1 + dt * 1.2);
      s.material.opacity = Math.max(0, s.userData.life / 0.45) * 0.85;
      if (s.userData.life <= 0) {
        this.scene.remove(s);
        s.material.dispose();
        this.sprites.splice(i, 1);
      }
    }
  }
}
