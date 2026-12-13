// Self-contained arcade physics: no external physics engine.
// Tuned for a fast, Rocket-League-flavored feel rather than real-world RC accuracy.

export const GRAVITY = 22;
export const BALL_RADIUS = 1.3;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

// Single source of truth for which net each team attacks. Blue spawns at +Z
// facing -Z and attacks the -Z net (defending +Z); orange is the mirror image.
// Physics, goal detection, AI and the arena all read from here so they can
// never disagree again (the AI used to defend the wrong net, which produced a
// stream of own goals that looked like rounds ending for no reason).
export function attackSign(team) { return team === 'blue' ? -1 : 1; }
export function homeSign(team) { return -attackSign(team); }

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
    this.flipActive = false;  // true while a double-jump flip animation is playing
    this.flipElapsed = 0;
    this.flipDuration = 0.5;
    this.flipAxis = 'pitch';  // 'pitch' (front/back flip) or 'roll' (side flip)
    this.flipDir = -1;
    this.flipAngle = 0;       // current visual rotation offset from the flip, in radians
    this.flying = false;      // true while holding boost in the air
    this.flyPitch = 0;        // visual/flight nose pitch while flying, in radians
    this.demoTimer = 0;        // >0 while destroyed/respawning
    this.supersonic = false;
    this.lastHitTime = -10;
    this.ballHitCooldown = 0;  // brief lockout so one touch = one impulse
    this.boostKickTimer = 0;   // >0 right after boost engages (forward impulse + FX)
    this.dodgeTimer = 0;       // >0 right after a directional dodge (stronger ball hits)
    this._wasBoosting = false;
    this._wasGrounded = true;

    // Special abilities: cooldown-gated, independent of the Shift boost meter.
    this.turboCooldown = 0;
    this.turboCooldownMax = 7;
    this.turboFlashTimer = 0;  // >0 briefly after a turbo fires, for visual feedback
    this.turboBurstTimer = 0;  // >0 while the temporary top-speed bonus is active
    this.smokeCooldown = 0;
    this.smokeCooldownMax = 9;
    this.oilCooldown = 0;
    this.oilCooldownMax = 9;
    this.spinOutTimer = 0;     // >0 while spun out by an oil slick
    this._spinDir = 1;
    this.slowTimer = 0;        // >0 while slowed by a smoke cloud

    const s = car.stats;
    this.maxSpeed = 14 + s.topSpeed * 3.4;
    this.accel = 9 + s.acceleration * 2.5; // accel toned down ~20% per feedback (was 11 + s.acceleration * 3.1)
    this.maxYawRate = (1.7 + s.handling * 0.30) * 0.5; // turning sensitivity halved per feedback
    this.boostTopSpeedBonus = 9 + s.boost * 1.6;
    this.boostAccel = 16 + s.boost * 2.6;
    this.armor = s.armor;
  }

  // Called externally when the car drives over an (unused) oil slick.
  spinOut(dir) {
    if (this.spinOutTimer > 0) return;
    this.spinOutTimer = 0.9;
    this._spinDir = dir || (Math.random() < 0.5 ? -1 : 1);
    this.speed *= 0.45;
  }

  // Called externally, every frame the car is inside a smoke cloud.
  applySlow() {
    this.slowTimer = Math.max(this.slowTimer, 0.3);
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
    this.flipActive = false;
    this.flipElapsed = 0;
    this.flipAngle = 0;
    this.flying = false;
    this.flyPitch = 0;
    this.demoTimer = 0;
    this.boostKickTimer = 0;
    this.dodgeTimer = 0;
    this.ballHitCooldown = 0;
    this._wasBoosting = false;
    this._wasGrounded = true;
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
      // Landing: carry the airborne momentum (dodges, flight) into ground speed
      // instead of snapping back to whatever speed we had at take-off.
      if (!this._wasGrounded) {
        this.speed = this.vel.x * f.x + this.vel.z * f.z;
      }
      this.pos.y = this.dims.wheelRadius;
      this.vel.y = 0;
      this.jumpsUsed = 0;
      if (this.flipActive) { this.flipActive = false; this.flipAngle = 0; this.flipElapsed = 0; }
      this.flying = false;
      this.flyPitch = lerp(this.flyPitch, 0, clamp(dt * 6, 0, 1));
    }

    this.boosting = input.boost && this.boost > 0.5 && this.grounded;
    if (this.boosting) this.boost = clamp(this.boost - dt * 33, 0, 100);
    else this.boost = clamp(this.boost + dt * 4, 0, 100); // slow passive regen when not boosting (arcade-friendly)

    // Special ability cooldowns recharge continuously.
    this.turboCooldown = Math.max(0, this.turboCooldown - dt);
    this.smokeCooldown = Math.max(0, this.smokeCooldown - dt);
    this.oilCooldown = Math.max(0, this.oilCooldown - dt);
    this.turboFlashTimer = Math.max(0, this.turboFlashTimer - dt);
    this.turboBurstTimer = Math.max(0, this.turboBurstTimer - dt);
    this.slowTimer = Math.max(0, this.slowTimer - dt);
    this.ballHitCooldown = Math.max(0, this.ballHitCooldown - dt);
    this.boostKickTimer = Math.max(0, this.boostKickTimer - dt);
    this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);

    if (input.turboPressed && this.turboCooldown <= 0 && this.grounded) {
      this.turboCooldown = this.turboCooldownMax;
      this.turboFlashTimer = 0.45;
      this.turboBurstTimer = 1.1;
      const kick = this.maxSpeed * 0.35 + 4;
      this.speed += Math.sign(this.speed) >= 0 ? kick : -kick;
    }

    if (this.grounded) {
      const slowMul = this.slowTimer > 0 ? 0.55 : 1;
      const turboBonus = this.turboBurstTimer > 0 ? this.maxSpeed * 0.5 + 6 : 0;
      const targetMax = (this.maxSpeed + (this.boosting ? this.boostTopSpeedBonus : 0) + turboBonus) * slowMul;
      const accelNow = (this.boosting ? this.boostAccel : this.accel) * slowMul * (this.turboBurstTimer > 0 ? 1.6 : 1);

      if (this.spinOutTimer > 0) {
        // oil-slick spin-out: ignore player input, spin freely and bleed speed
        this.spinOutTimer -= dt;
        this.yawRate = this._spinDir * 7;
        this.yaw += this.yawRate * dt;
        this.speed *= Math.pow(0.35, dt);
      } else {
        let throttle = input.throttle;
        if (this.boosting && throttle <= 0) throttle = 1;

        // Boost engage: instant forward velocity impulse (the thrusters "kick").
        if (this.boosting && !this._wasBoosting) {
          this.speed = Math.max(this.speed, 0) + 3.5;
          this.boostKickTimer = 0.3;
        }

        if (throttle !== 0) {
          this.speed += throttle * accelNow * dt;
        } else {
          // engine braking / rolling friction toward 0
          this.speed -= Math.sign(this.speed) * accelNow * 0.6 * dt;
          if (Math.abs(this.speed) < 0.4) this.speed = 0;
        }
        this.speed = clamp(this.speed, -targetMax * 0.55, targetMax);

        // steering: less authority at low speed; direction stays consistent whether
        // driving forward or reversing (arcade-style, not wheel-realistic) so that
        // e.g. the left key always swings the car's nose the same way on screen.
        const speedFactor = clamp(Math.abs(this.speed) / 6, 0.25, 1);
        const targetYawRate = input.steer * this.maxYawRate * speedFactor;
        this.yawRate = lerp(this.yawRate, targetYawRate, clamp(dt * 8, 0, 1));
        this.yaw += this.yawRate * dt;

        // drift: widen slip, boosts yaw rate a bit, lowers grip (handled visually elsewhere)
        if (input.drift && Math.abs(this.speed) > 4) {
          this.yaw += input.steer * this.maxYawRate * 0.9 * dt;
        }
      }

      this.vel.x = Math.sin(this.yaw) * this.speed;
      this.vel.z = Math.cos(this.yaw) * this.speed;
    } else {
      // airborne: light directional air control (RL-ish), gravity handled below
      this.yawRate = lerp(this.yawRate, input.steer * 0.7, dt * 3);
      this.yaw += this.yawRate * dt;
      this.vel.x *= (1 - dt * 0.15);
      this.vel.z *= (1 - dt * 0.15);

      // Flight: hold boost while airborne to keep climbing (RL-style flying).
      // Throttle pitches the nose - forward dives, back climbs - and steers thrust.
      this.flying = Boolean(input.boost) && this.boost > 0.5 && !this.flipActive;
      if (this.flying) {
        this.boost = clamp(this.boost - dt * 24, 0, 100);
        const targetPitch = clamp(-input.throttle, -1, 1) * (Math.PI / 3.2);
        this.flyPitch = lerp(this.flyPitch, targetPitch, clamp(dt * 4, 0, 1));
        const thrust = this.boostAccel * 0.9;
        this.vel.y += (Math.sin(-this.flyPitch) * thrust + 7) * dt;
        this.vel.y = clamp(this.vel.y, -16, 16);
        const drive = Math.cos(this.flyPitch) * thrust;
        this.vel.x += f.x * drive * dt;
        this.vel.z += f.z * drive * dt;
      } else {
        this.flyPitch = lerp(this.flyPitch, 0, clamp(dt * 3, 0, 1));
      }
    }

    // Jump / dodge (double jump like RL): the second jump mid-air is a dodge.
    // With a direction held it flips that way AND fires a directional velocity
    // impulse (front flip = forward burst, side flip = lateral burst, back flip =
    // backward burst). With no direction it's a neutral front flip that just
    // adds a little height, as before.
    if (input.jumpPressed && this.jumpsUsed < 2 && this.demoTimer <= 0) {
      if (this.jumpsUsed === 0) {
        this.vel.y = 9.5;
        this.grounded = false;
      } else {
        const dirF = input.throttle || 0;
        const dirS = input.steer || 0;
        const hasDir = Math.abs(dirF) > 0.1 || Math.abs(dirS) > 0.1;
        this.flipActive = true;
        this.flipElapsed = 0;
        this.flipAxis = Math.abs(dirS) > Math.abs(dirF) ? 'roll' : 'pitch';
        // Visual rotation signs: +pitch rolls the roof toward the nose (front
        // flip); -roll rolls the roof toward local +X, the side positive steer
        // swings toward.
        this.flipDir = this.flipAxis === 'roll' ? (dirS >= 0 ? -1 : 1) : (dirF < 0 ? -1 : 1);
        if (hasDir) {
          // side vector = d(forward)/d(yaw): the direction positive steer turns toward
          const sx = Math.cos(this.yaw), sz = -Math.sin(this.yaw);
          const DODGE_FWD = 10, DODGE_SIDE = 8.5;
          this.vel.x += f.x * dirF * DODGE_FWD + sx * dirS * DODGE_SIDE;
          this.vel.z += f.z * dirF * DODGE_FWD + sz * dirS * DODGE_SIDE;
          this.vel.y = Math.max(this.vel.y, 3); // dodges flatten the arc like RL
          this.dodgeTimer = 0.45;
        } else {
          this.vel.y = Math.max(this.vel.y, 7.5);
        }
      }
      this.jumpsUsed++;
    }

    if (this.flipActive) {
      this.flipElapsed += dt;
      const t = Math.min(this.flipElapsed / this.flipDuration, 1);
      this.flipAngle = this.flipDir * t * Math.PI * 2;
      if (t >= 1) { this.flipActive = false; this.flipAngle = 0; }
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

    // Arena wall containment (box clamp with bounce-back). Cars can only roll
    // past the goal line through the goal mouth - previously they could clip
    // 4m through the solid back wall anywhere along it.
    const margin = this.dims.halfWidth;
    const maxX = bounds.halfX - margin;
    if (this.pos.x > maxX) { this.pos.x = maxX; this.vel.x *= -0.2; }
    if (this.pos.x < -maxX) { this.pos.x = -maxX; this.vel.x *= -0.2; }
    const gHalf = bounds.goalHalfWidth || 10;
    const gDepth = bounds.goalDepth || 5;
    const gHeight = bounds.goalHeight || 8;
    const insideGoal = Math.abs(this.pos.z) > bounds.halfZ - margin * 0.5;
    if (insideGoal && Math.abs(this.pos.x) < gHalf) {
      const gx = gHalf - margin;
      if (this.pos.x > gx) { this.pos.x = gx; this.vel.x *= -0.2; }
      if (this.pos.x < -gx) { this.pos.x = -gx; this.vel.x *= -0.2; }
      if (this.pos.y > gHeight - 0.4) { this.pos.y = gHeight - 0.4; if (this.vel.y > 0) this.vel.y = 0; }
    }
    const inMouth = Math.abs(this.pos.x) < gHalf - margin * 0.5 && this.pos.y < gHeight;
    const maxZ = inMouth ? bounds.halfZ + gDepth - margin : bounds.halfZ - margin;
    if (this.pos.z > maxZ) { this.pos.z = maxZ; this.vel.z *= -0.2; if (this.grounded) this.speed *= -0.2; }
    if (this.pos.z < -maxZ) { this.pos.z = -maxZ; this.vel.z *= -0.2; if (this.grounded) this.speed *= -0.2; }

    this._wasBoosting = this.boosting;
    this._wasGrounded = this.pos.y <= this.dims.wheelRadius + 0.01 && this.vel.y <= 0.001;

    this.supersonic = (this.boosting && Math.abs(this.speed) > this.maxSpeed * 0.9) || this.turboFlashTimer > 0 || this.flying;
  }
}

export class BallState {
  constructor(spawn) {
    this.pos = { x: spawn.x, y: spawn.y, z: spawn.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.spin = { x: 0, y: 0, z: 0 };
    this.lastTouch = null;     // team that touched it last ('blue' | 'orange')
    this.bounced = false;      // true on any hard surface impact this step (FX hook)
  }

  reset(spawn) {
    this.pos = { x: spawn.x, y: spawn.y, z: spawn.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.spin = { x: 0, y: 0, z: 0 };
    this.lastTouch = null;
  }

  update(dt, bounds, arenaInfo) {
    const prevZ = this.pos.z;
    this.bounced = false;
    this.vel.y -= GRAVITY * 0.85 * dt;

    // speed cap keeps a boosted dodge + splitter hit from tunnelling the walls
    const sp = Math.hypot(this.vel.x, this.vel.y, this.vel.z);
    const MAX_BALL_SPEED = 62;
    if (sp > MAX_BALL_SPEED) {
      const k = MAX_BALL_SPEED / sp;
      this.vel.x *= k; this.vel.y *= k; this.vel.z *= k;
    }

    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;

    const r = BALL_RADIUS;
    // High-bounce miniature ball: lively floor bounces, slightly softer walls.
    const floorRestitution = 0.78;
    const wallRestitution = 0.72;
    const netRestitution = 0.3; // nets swallow the ball

    if (this.pos.y <= r) {
      this.pos.y = r;
      if (this.vel.y < 0) {
        if (this.vel.y < -2) this.bounced = true;
        this.vel.y = -this.vel.y * floorRestitution;
        if (this.vel.y < 0.6) this.vel.y = 0; // settle instead of micro-bouncing forever
      }
      // rolling resistance (frame-rate independent)
      const roll = Math.pow(0.55, dt);
      this.vel.x *= roll;
      this.vel.z *= roll;
    }
    if (this.pos.y > bounds.height - r) {
      this.pos.y = bounds.height - r;
      if (this.vel.y > 0) { this.vel.y = -this.vel.y * wallRestitution; this.bounced = true; }
    }

    const maxX = bounds.halfX - r;
    if (this.pos.x > maxX) { this.pos.x = maxX; this.vel.x = -Math.abs(this.vel.x) * wallRestitution; this.bounced = true; }
    if (this.pos.x < -maxX) { this.pos.x = -maxX; this.vel.x = Math.abs(this.vel.x) * wallRestitution; this.bounced = true; }

    // Back walls with a real goal mouth. The ball may only cross the goal-line
    // plane through the opening (under the crossbar, between the posts). Before
    // this fix the whole strip above the goal was open too, so a high ball could
    // sail through the solid wall, drop inside the net and count as a goal.
    const goalHalf = arenaInfo.goalHalfWidth;
    const goalH = arenaInfo.goalHeight;
    const goalDepth = arenaInfo.goalDepth || ARENA_GOAL_DEPTH_FALLBACK;
    const lineZ = bounds.halfZ - r;
    if (Math.abs(this.pos.z) > lineZ) {
      const s = Math.sign(this.pos.z);
      const wasInside = Math.abs(prevZ) > lineZ;
      const canEnter = Math.abs(this.pos.x) < goalHalf - r * 0.5 && this.pos.y < goalH - r * 0.5;
      if (wasInside || canEnter) {
        // inside the goal box: back net, side nets and roof net
        const backZ = bounds.halfZ + goalDepth - r;
        if (Math.abs(this.pos.z) > backZ) { this.pos.z = s * backZ; this.vel.z = -this.vel.z * netRestitution; }
        const gx = goalHalf - r;
        if (this.pos.x > gx) { this.pos.x = gx; this.vel.x = -Math.abs(this.vel.x) * netRestitution; }
        if (this.pos.x < -gx) { this.pos.x = -gx; this.vel.x = Math.abs(this.vel.x) * netRestitution; }
        const gy = goalH - r;
        if (this.pos.y > gy) { this.pos.y = gy; this.vel.y = -Math.abs(this.vel.y) * netRestitution; }
      } else {
        this.pos.z = s * lineZ;
        this.vel.z = -s * Math.abs(this.vel.z) * wallRestitution;
        this.bounced = true;
      }
    }

    // air drag (frame-rate independent)
    const drag = Math.pow(0.94, dt);
    this.vel.x *= drag;
    this.vel.z *= drag;

    // angular velocity for the rolling visual
    this.spin.x = this.vel.z / r;
    this.spin.z = -this.vel.x / r;
  }
}
const ARENA_GOAL_DEPTH_FALLBACK = 5;

// Returns the team that SCORED, or null. A goal needs the whole ball over the line.
export function detectGoal(ball, arenaInfo, bounds) {
  if (Math.abs(ball.pos.x) > arenaInfo.goalHalfWidth) return null;
  if (ball.pos.y > arenaInfo.goalHeight) return null;
  const line = bounds.halfZ + BALL_RADIUS * 0.9;
  // Whichever team attacks the net the ball is in scores.
  if (ball.pos.z > line) return attackSign('blue') > 0 ? 'blue' : 'orange';
  if (ball.pos.z < -line) return attackSign('blue') < 0 ? 'blue' : 'orange';
  return null;
}

// Car-vs-ball contact. The car is a sphere centred a little above its chassis.
// Momentum transfer is driven by the closing speed along the contact normal plus
// a share of the car's own velocity, scaled up when the ball meets the front
// impact splitter (dead-ahead hits) and during a dodge. Returns hit info or null.
export function resolveCarBallCollision(carCtrl, dims, ball) {
  if (carCtrl.demoTimer > 0) return null;
  const dx = ball.pos.x - carCtrl.pos.x;
  const dy = (ball.pos.y) - (carCtrl.pos.y + dims.height * 0.3);
  const dz = ball.pos.z - carCtrl.pos.z;
  const carRadius = Math.max(dims.halfLength, dims.halfWidth) * 0.95;
  const minDist = carRadius + BALL_RADIUS;
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq >= minDist * minDist || distSq < 0.0001) return null;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist, ny = dy / dist, nz = dz / dist;
  const overlap = minDist - dist;

  ball.pos.x += nx * overlap;
  ball.pos.y += ny * overlap * 0.6;
  ball.pos.z += nz * overlap;
  if (ball.pos.y < BALL_RADIUS) ball.pos.y = BALL_RADIUS;

  // still in contact from the previous touch: separation only
  if (carCtrl.ballHitCooldown > 0) return null;
  carCtrl.ballHitCooldown = 0.09;

  const f = carCtrl.forward;
  const hLen = Math.hypot(nx, nz) || 1;
  const frontness = clamp((nx * f.x + nz * f.z) / hLen, 0, 1); // 1 = square on the splitter
  const carSpeed = Math.hypot(carCtrl.vel.x, carCtrl.vel.z);
  const closing = Math.max(0,
    (carCtrl.vel.x - ball.vel.x) * nx +
    (carCtrl.vel.y - ball.vel.y) * ny +
    (carCtrl.vel.z - ball.vel.z) * nz);

  const splitter = 1 + frontness * 0.35;
  const dodge = (carCtrl.flipActive || carCtrl.dodgeTimer > 0) ? 1.35 : 1;
  const hitPower = (7 + closing * 1.05 + (carCtrl.boosting ? 6 : 0) + carCtrl.armor * 0.35) * splitter * dodge;
  const carry = 0.45 * frontness; // share of the car's own velocity handed to the ball

  ball.vel.x = ball.vel.x * 0.25 + nx * hitPower + carCtrl.vel.x * carry;
  ball.vel.y = ball.vel.y * 0.25 + Math.max(ny, 0.12) * hitPower * 0.8 + 2
    + frontness * carSpeed * 0.12 + Math.max(0, carCtrl.vel.y) * 0.5;
  ball.vel.z = ball.vel.z * 0.25 + nz * hitPower + carCtrl.vel.z * carry;

  ball.lastTouch = carCtrl.team;
  return {
    power: hitPower,
    frontness,
    point: {
      x: carCtrl.pos.x + nx * carRadius,
      y: carCtrl.pos.y + dims.height * 0.3 + ny * carRadius,
      z: carCtrl.pos.z + nz * carRadius,
    },
  };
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
