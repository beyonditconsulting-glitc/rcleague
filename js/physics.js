// Self-contained arcade physics: no external physics engine.
// Tuned for a fast, Rocket-League-flavored feel rather than real-world RC accuracy.

export const GRAVITY = 22;
export const BALL_RADIUS = 1.3;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

export class CarController {
  constructor(car, dims, team, spawn) {
    this.car = car;
    this.dims = dims; // { halfLength, halfWidth, wheelRadius }
    this.team = team; // 'blue' | 'orange'
    this.pos = { x: spawn.x, y: dims.wheelRadius, z: spawn.z };
    this.yaw = spawn.yaw || 0;
    this.vel = { x: 0, y: 0, z: 0 };
    this.speed = 0;            // signed forward speed (local)
    this.yawRate = 0;
    this.grounded = true;
    this.boost = 100;
    this.boosting = false;
    this.jumpsUsed = 0;
    this.jumpHeld = false;
    this.flipTimer = 0;
    this.flipPitch = 0;
    this.flipRoll = 0;
    this.demoTimer = 0;        // >0 while destroyed/respawning
    this.supersonic = false;
    this.lastHitTime = -10;

    const s = car.stats;
    this.maxSpeed = 14 + s.topSpeed * 3.4;
    this.accel = 11 + s.acceleration * 3.1;
    this.maxYawRate = 1.7 + s.handling * 0.30;
    this.boostTopSpeedBonus = 9 + s.boost * 1.6;
    this.boostAccel = 16 + s.boost * 2.6;
    this.armor = s.armor;
  }

  get forward() {
    return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
  }

  respawn(spawn) {
    this.pos = { x: spawn.x, y: this.dims.wheelRadius, z: spawn.z };
    this.yaw = spawn.yaw || 0;
    this.vel = { x: 0, y: 0, z: 0 };
    this.speed = 0;
    this.yawRate = 0;
    this.grounded = true;
    this.jumpsUsed = 0;
    this.flipTimer = 0;
    this.flipPitch = 0;
    this.flipRoll = 0;
    this.demoTimer = 0;
  }

  update(dt, input, bounds) {
    if (this.demoTimer > 0) {
      this.demoTimer -= dt;
      return;
    }
    const f = this.forward;
    const onGroundNow = this.pos.y <= this.dims.wheelRadius + 0.01 && this.vel.y <= 0.001;
    this.grounded = onGroundNow;
    if (this.grounded) {
      this.pos.y = this.dims.wheelRadius;
      this.vel.y = 0;
      this.jumpsUsed = 0;
      this.flipTimer = Math.max(0, this.flipTimer - dt * 3);
    }

    this.boosting = input.boost && this.boost > 0.5 && this.grounded;
    if (this.boosting) this.boost = clamp(this.boost - dt * 33, 0, 100);
    else this.boost = clamp(this.boost + dt * 4, 0, 100); // slow passive regen when not boosting (arcade-friendly)

    if (this.grounded) {
      const targetMax = this.maxSpeed + (this.boosting ? this.boostTopSpeedBonus : 0);
      const accelNow = this.boosting ? this.boostAccel : this.accel;
      let throttle = input.throttle;
      if (this.boosting && throttle <= 0) throttle = 1;

      if (throttle !== 0) {
        this.speed += throttle * accelNow * dt;
      } else {
        // engine braking / rolling friction toward 0
        this.speed -= Math.sign(this.speed) * accelNow * 0.6 * dt;
        if (Math.abs(this.speed) < 0.4) this.speed = 0;
      }
      this.speed = clamp(this.speed, -targetMax * 0.55, targetMax);

      // steering: less authority at low speed & when reversing feels natural
      const speedFactor = clamp(Math.abs(this.speed) / 6, 0.25, 1);
      const dirSign = this.speed < 0 ? -1 : 1;
      const targetYawRate = input.steer * this.maxYawRate * speedFactor * dirSign;
      this.yawRate = lerp(this.yawRate, targetYawRate, clamp(dt * 8, 0, 1));
      this.yaw += this.yawRate * dt;

      // drift: widen slip, boosts yaw rate a bit, lowers grip (handled visually elsewhere)
      if (input.drift && Math.abs(this.speed) > 4) {
        this.yaw += input.steer * this.maxYawRate * 0.9 * dt;
      }

      this.vel.x = Math.sin(this.yaw) * this.speed;
      this.vel.z = Math.cos(this.yaw) * this.speed;
    } else {
      // airborne: light directional air control (RL-ish), gravity handled below
      this.yawRate = lerp(this.yawRate, input.steer * 1.4, dt * 3);
      this.yaw += this.yawRate * dt;
      this.vel.x *= (1 - dt * 0.15);
      this.vel.z *= (1 - dt * 0.15);
      if (this.boosting) {
        this.vel.x += f.x * this.boostAccel * 0.6 * dt;
        this.vel.z += f.z * this.boostAccel * 0.6 * dt;
        this.vel.y += 6 * dt;
      }
    }

    // Jump / flip (double jump like RL)
    if (input.jumpPressed && this.jumpsUsed < 2 && this.demoTimer <= 0) {
      if (this.jumpsUsed === 0) {
        this.vel.y = 9.5;
        this.grounded = false;
      } else {
        this.vel.y = Math.max(this.vel.y, 7.5);
        this.flipTimer = 1;
        this.flipPitch = -input.throttle || -1;
        this.flipRoll = input.steer;
      }
      this.jumpsUsed++;
    }

    if (!this.grounded) {
      this.vel.y -= GRAVITY * dt;
    }

    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;

    if (this.pos.y <= this.dims.wheelRadius) {
      this.pos.y = this.dims.wheelRadius;
      if (this.vel.y < 0) this.vel.y = 0;
    }
    if (this.pos.y > bounds.height - 0.5) {
      this.pos.y = bounds.height - 0.5;
      if (this.vel.y > 0) this.vel.y = 0;
    }

    // Arena wall containment (simple box clamp with bounce-back)
    const margin = this.dims.halfWidth;
    const maxX = bounds.halfX - margin;
    const maxZ = bounds.halfZ + 4 - margin; // allow slight overshoot into goal mouth area
    if (this.pos.x > maxX) { this.pos.x = maxX; this.vel.x *= -0.2; }
    if (this.pos.x < -maxX) { this.pos.x = -maxX; this.vel.x *= -0.2; }
    if (this.pos.z > maxZ) { this.pos.z = maxZ; this.vel.z *= -0.2; }
    if (this.pos.z < -maxZ) { this.pos.z = -maxZ; this.vel.z *= -0.2; }

    this.supersonic = this.boosting && Math.abs(this.speed) > this.maxSpeed * 0.9;
  }
}

export class BallState {
  constructor(spawn) {
    this.pos = { x: spawn.x, y: spawn.y, z: spawn.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.spin = { x: 0, y: 0, z: 0 };
  }

  reset(spawn) {
    this.pos = { x: spawn.x, y: spawn.y, z: spawn.z };
    this.vel = { x: 0, y: 0, z: 0 };
  }

  update(dt, bounds, arenaInfo) {
    this.vel.y -= GRAVITY * 0.85 * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;

    const r = BALL_RADIUS;
    const restitution = 0.62;
    const friction = 0.985;

    if (this.pos.y <= r) {
      this.pos.y = r;
      if (this.vel.y < 0) this.vel.y = -this.vel.y * restitution;
      this.vel.x *= friction;
      this.vel.z *= friction;
    }
    if (this.pos.y > bounds.height - r) {
      this.pos.y = bounds.height - r;
      if (this.vel.y > 0) this.vel.y = -this.vel.y * restitution;
    }

    const inGoalMouthX = Math.abs(this.pos.x) < arenaInfo.goalHalfWidth - r;
    const nearBackWall = Math.abs(this.pos.z) > bounds.halfZ - r;
    const insideGoalDepth = Math.abs(this.pos.z) < bounds.halfZ + 5 - r;

    const maxX = bounds.halfX - r;
    if (!(inGoalMouthX && insideGoalDepth)) {
      if (this.pos.x > maxX) { this.pos.x = maxX; this.vel.x = -this.vel.x * restitution; }
      if (this.pos.x < -maxX) { this.pos.x = -maxX; this.vel.x = -this.vel.x * restitution; }
    }

    const maxZ = bounds.halfZ - r;
    if (!(inGoalMouthX)) {
      if (this.pos.z > maxZ) { this.pos.z = maxZ; this.vel.z = -this.vel.z * restitution; }
      if (this.pos.z < -maxZ) { this.pos.z = -maxZ; this.vel.z = -this.vel.z * restitution; }
    } else {
      const backLimit = bounds.halfZ + ARENA_GOAL_DEPTH_FALLBACK - r;
      if (this.pos.z > backLimit) { this.pos.z = backLimit; this.vel.z = -this.vel.z * restitution; }
      if (this.pos.z < -backLimit) { this.pos.z = -backLimit; this.vel.z = -this.vel.z * restitution; }
    }

    // air drag
    this.vel.x *= 0.999;
    this.vel.z *= 0.999;
  }
}
const ARENA_GOAL_DEPTH_FALLBACK = 5;

export function detectGoal(ball, arenaInfo, bounds) {
  if (Math.abs(ball.pos.x) > arenaInfo.goalHalfWidth) return null;
  if (ball.pos.y > arenaInfo.goalHeight) return null;
  if (ball.pos.z > bounds.halfZ + 1.0) return 'blue';   // ball went into +Z (orange) net => blue team scores
  if (ball.pos.z < -(bounds.halfZ + 1.0)) return 'orange'; // ball went into -Z (blue) net => orange team scores
  return null;
}

export function resolveCarBallCollision(carCtrl, dims, ball) {
  const dx = ball.pos.x - carCtrl.pos.x;
  const dy = (ball.pos.y) - (carCtrl.pos.y + dims.height * 0.3);
  const dz = ball.pos.z - carCtrl.pos.z;
  const carRadius = Math.max(dims.halfLength, dims.halfWidth) * 0.95;
  const minDist = carRadius + BALL_RADIUS;
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq >= minDist * minDist || distSq < 0.0001) return false;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist, ny = dy / dist, nz = dz / dist;
  const overlap = minDist - dist;

  ball.pos.x += nx * overlap;
  ball.pos.y += ny * overlap * 0.6;
  ball.pos.z += nz * overlap;

  const carSpeed = Math.hypot(carCtrl.vel.x, carCtrl.vel.z);
  const hitPower = 10 + carSpeed * 1.4 + (carCtrl.boosting ? 9 : 0) + carCtrl.armor * 0.4;

  ball.vel.x = ball.vel.x * 0.3 + nx * hitPower;
  ball.vel.y = ball.vel.y * 0.3 + Math.max(ny, 0.15) * hitPower * 0.8 + 2;
  ball.vel.z = ball.vel.z * 0.3 + nz * hitPower;

  return true;
}

export function resolveCarCarCollision(a, b) {
  const dx = b.pos.x - a.pos.x;
  const dz = b.pos.z - a.pos.z;
  const dy = b.pos.y - a.pos.y;
  const minDist = (a.dims.halfWidth + b.dims.halfWidth) * 1.1;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist || distSq < 0.0001) return null;
  if (Math.abs(dy) > 1.5) return null;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist, nz = dz / dist;
  const overlap = minDist - dist;

  a.pos.x -= nx * overlap * 0.5;
  a.pos.z -= nz * overlap * 0.5;
  b.pos.x += nx * overlap * 0.5;
  b.pos.z += nz * overlap * 0.5;

  const aSpeed = Math.hypot(a.vel.x, a.vel.z);
  const bSpeed = Math.hypot(b.vel.x, b.vel.z);
  const relative = Math.hypot(a.vel.x - b.vel.x, a.vel.z - b.vel.z);

  const push = 6 + relative * 0.6;
  a.vel.x -= nx * push * 0.5;
  a.vel.z -= nz * push * 0.5;
  b.vel.x += nx * push * 0.5;
  b.vel.z += nz * push * 0.5;

  let demoedTeam = null;
  const DEMO_SPEED_THRESHOLD = 16;
  if (a.boosting && aSpeed > DEMO_SPEED_THRESHOLD && aSpeed > bSpeed + 4 && b.demoTimer <= 0) {
    b.demoTimer = 3.2;
    demoedTeam = b.team;
  } else if (b.boosting && bSpeed > DEMO_SPEED_THRESHOLD && bSpeed > aSpeed + 4 && a.demoTimer <= 0) {
    a.demoTimer = 3.2;
    demoedTeam = a.team;
  }
  return demoedTeam;
}
