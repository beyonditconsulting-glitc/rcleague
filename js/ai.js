// Lightweight ball-chasing / positioning AI driver.
import { attackSign } from './physics.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const DIFFICULTY = {
  rookie:   { aim: 0.35, reaction: 0.35, boostUse: 0.3, aggression: 0.5 },
  pro:      { aim: 0.7,  reaction: 0.65, boostUse: 0.6, aggression: 0.75 },
  allstar:  { aim: 0.95, reaction: 0.9,  boostUse: 0.85, aggression: 1.0 },
};

export class AIDriver {
  constructor(team, difficulty = 'pro') {
    this.team = team; // 'orange' typically the AI side
    this.cfg = DIFFICULTY[difficulty] || DIFFICULTY.pro;
    this.jumpCooldown = 0;
    this.noiseSeed = Math.random() * 1000;
    this.t = 0;
    this.aerialStage = 0; // 0 idle, 1 jumped (waiting to dodge)
    this.aerialTimer = 0;
    this.reverseTimer = 0;  // hysteresis so reversing doesn't flip-flop each frame
    this.reverseSteer = 0;
    this.stuckTime = 0;
    this.recoverTimer = 0;
  }

  computeInput(dt, car, ball, bounds, arenaInfo) {
    this.t += dt;
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);

    // Own/enemy goal come from the shared team convention (see physics.attackSign).
    // This used to be mirrored, so the AI defended the player's net and kept
    // knocking the ball into its own - goals "for no reason".
    const atk = attackSign(car.team);
    const ownGoalZ = -atk * bounds.halfZ;
    const enemyGoalZ = atk * bounds.halfZ;

    const ballIsOnMySide = Math.sign(ball.pos.z) === Math.sign(ownGoalZ);
    const distToBall = Math.hypot(ball.pos.x - car.pos.x, ball.pos.z - car.pos.z);
    const ballToOwnGoalDist = Math.abs(ball.pos.z - ownGoalZ);

    let targetX, targetZ;
    let wantBoost = false;

    const defensiveNeed = ballToOwnGoalDist < bounds.halfZ * 0.6 && ballIsOnMySide;

    // Attack geometry: line up behind the ball on the ball->goal line, then
    // drive through it. If we're on the wrong side of the ball, swing wide
    // around it instead of shoving it back toward our own net.
    const aimX = clampN(-ball.pos.x * 0.15, -4, 4); // aim near the middle of the mouth
    let gx = aimX - ball.pos.x, gz = enemyGoalZ - ball.pos.z;
    const gl = Math.hypot(gx, gz) || 1;
    gx /= gl; gz /= gl;
    let cbx = ball.pos.x - car.pos.x, cbz = ball.pos.z - car.pos.z;
    const cbl = Math.hypot(cbx, cbz) || 1;
    const alignment = (cbx / cbl) * gx + (cbz / cbl) * gz; // 1 = car is right behind the ball

    const goalSide = (car.pos.z - ball.pos.z) * Math.sign(enemyGoalZ) > 0.5; // car between ball and enemy goal
    const homeDir = Math.sign(ownGoalZ);
    const ballHeadingHome = ball.vel.z * homeDir > 12 && (ball.pos.z * homeDir) > -bounds.halfZ * 0.3;
    if ((defensiveNeed || ballHeadingHome) && goalSide) {
      // retreat goal-side: run back toward our own net, passing beside the ball
      const side = car.pos.x >= ball.pos.x ? 1 : -1;
      targetX = ball.pos.x + side * 4.5;
      targetZ = (ball.pos.z + ownGoalZ) * 0.5;
      wantBoost = true;
    } else if (alignment > 0.72) {
      // lined up: drive straight through the ball toward the goal
      targetX = ball.pos.x + gx * 3;
      targetZ = ball.pos.z + gz * 3;
      wantBoost = alignment > 0.85 && Math.random() < this.cfg.boostUse;
    } else {
      // circle in behind the ball. When we're level with or past it, swing
      // wide on our own side (perpendicular to the attack line) so we don't
      // clip it back toward our own net on the way round.
      const back = 3 + (1 - alignment) * 4;
      targetX = ball.pos.x - gx * back;
      targetZ = ball.pos.z - gz * back;
      if (goalSide || alignment < 0.2) {
        const px = -gz, pz = gx;
        const side = ((car.pos.x - ball.pos.x) * px + (car.pos.z - ball.pos.z) * pz) >= 0 ? 1 : -1;
        const wide = 6 + Math.max(0, -alignment) * 4;
        targetX += px * side * wide;
        targetZ += pz * side * wide;
      }
      wantBoost = distToBall > 14 && Math.random() < this.cfg.boostUse;
    }
    // About to touch the ball in a way that knocks it toward our own net?
    // Veer off to the side instead (unless it's genuinely lined up for a clear).
    const towardHome = (cbz / cbl) * Math.sign(ownGoalZ);
    const badTouch = cbl < 6 && towardHome > 0.35 && alignment < 0.3;
    if (badTouch) {
      const side = car.pos.x >= ball.pos.x ? 1 : -1;
      targetX = ball.pos.x + side * 7;
      targetZ = ball.pos.z + Math.sign(ownGoalZ) * 2;
    }
    targetX = clampN(targetX, -bounds.halfX + 1.5, bounds.halfX - 1.5);
    targetZ = clampN(targetZ, -bounds.halfZ + 1.5, bounds.halfZ - 1.5);

    // Inside a goal box (chased the ball in): drive back out onto the pitch first.
    if (Math.abs(car.pos.z) > bounds.halfZ - 1) {
      targetX = 0;
      targetZ = Math.sign(car.pos.z) * (bounds.halfZ - 8);
    }

    // small noise so AI isn't perfectly robotic
    const noise = Math.sin(this.t * 1.3 + this.noiseSeed) * (1 - this.cfg.aim) * 3;
    targetX += noise;

    const dx = targetX - car.pos.x;
    const dz = targetZ - car.pos.z;
    const desiredYaw = Math.atan2(dx, dz);
    const diff = angleDiff(desiredYaw, car.yaw);

    let steer = clampN(diff * 2.2 * this.cfg.aim, -1, 1);
    let throttle = 1;

    // stuck detection: pushing the throttle but not moving (wall, goal post)
    this.reverseTimer = Math.max(0, this.reverseTimer - dt);
    this.recoverTimer = Math.max(0, this.recoverTimer - dt);
    if (Math.abs(car.speed) < 1.5 && car.grounded) this.stuckTime += dt; else this.stuckTime = 0;
    if (this.stuckTime > 1.0 && this.recoverTimer <= 0) {
      this.recoverTimer = 0.9;
      this.stuckTime = 0;
      this.reverseSteer = diff >= 0 ? 1 : -1;
    }

    if (this.recoverTimer > 0) {
      throttle = -1;
      steer = this.reverseSteer;
    } else if (this.reverseTimer > 0 || Math.abs(diff) > Math.PI * 0.62) {
      // reverse out of a bad angle; latch the decision briefly so the
      // diff sign flip near +/-180 degrees can't make it oscillate. Steering
      // here swings the nose the same way in reverse as going forward (arcade
      // steering, see CarController), so steer toward the target, not away.
      if (this.reverseTimer <= 0) {
        this.reverseTimer = 0.6;
        this.reverseSteer = diff >= 0 ? 1 : -1;
      }
      throttle = -0.7;
      steer = this.reverseSteer;
      if (Math.abs(diff) < Math.PI * 0.35) this.reverseTimer = 0; // swung round: go
    }

    const dist = Math.hypot(dx, dz);
    if (dist < 2.5) throttle *= clampN(dist / 2.5, 0.2, 1);

    // Corner speed: the turning circle at top speed is huge, so brake for
    // sharp turns instead of orbiting the ball forever.
    if (throttle > 0) {
      const absDiff = Math.abs(diff);
      const cornerSpeed = 12 + (car.maxSpeed - 12) * clampN(1 - absDiff / 1.1, 0, 1);
      if (car.speed > cornerSpeed + 4) throttle = -0.6;
      else if (car.speed > cornerSpeed) throttle = 0;
      if (absDiff > 0.3) wantBoost = false;
    }

    // Simple aerial touch: jump at a ball bouncing just ahead and above, then
    // dodge forward into it a moment later (better AIs do it more often).
    let jumpPressed = false;
    this.aerialTimer = Math.max(0, this.aerialTimer - dt);
    const ballDist3 = Math.hypot(ball.pos.x - car.pos.x, ball.pos.z - car.pos.z);
    const facingBall = Math.abs(angleDiff(Math.atan2(ball.pos.x - car.pos.x, ball.pos.z - car.pos.z), car.yaw)) < 0.45;
    if (this.aerialStage === 0) {
      if (car.grounded && this.jumpCooldown <= 0 && facingBall && ballDist3 < 7.5
          && ball.pos.y > 2.6 && ball.pos.y < 7 && Math.random() < this.cfg.reaction) {
        jumpPressed = true;
        this.aerialStage = 1;
        this.aerialTimer = 0.28;
        this.jumpCooldown = 2.2 - this.cfg.reaction;
      }
    } else if (this.aerialStage === 1) {
      if (car.grounded && this.aerialTimer <= 0) this.aerialStage = 0;
      else if (!car.grounded && this.aerialTimer <= 0) {
        jumpPressed = true; // forward dodge (throttle is 1 here)
        throttle = 1;
        steer = 0;
        this.aerialStage = 0;
      }
    }
    const drift = Math.abs(diff) > 0.8 && Math.abs(car.speed) > 6;

    // Special abilities: occasional, scaled by aggression/difficulty so rookies use them rarely.
    const useChance = this.cfg.aggression;
    const turboPressed = car.turboCooldown <= 0 && Math.abs(car.speed) > 4
      && Math.random() < 0.6 * dt * useChance;
    const smokePressed = car.smokeCooldown <= 0 && !defensiveNeed
      && Math.random() < 0.25 * dt * useChance;
    const oilPressed = car.oilCooldown <= 0
      && Math.random() < 0.2 * dt * useChance;

    return {
      throttle,
      steer,
      boost: wantBoost && car.boost > 15,
      jumpPressed,
      drift,
      turboPressed,
      smokePressed,
      oilPressed,
    };
  }
}

function clampN(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
