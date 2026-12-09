// Lightweight ball-chasing / positioning AI driver.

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
  }

  computeInput(dt, car, ball, bounds, arenaInfo) {
    this.t += dt;
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);

    const ownGoalZ = car.team === 'blue' ? -bounds.halfZ : bounds.halfZ;
    const enemyGoalZ = car.team === 'blue' ? bounds.halfZ : -bounds.halfZ;

    const ballIsOnMySide = car.team === 'blue' ? ball.pos.z < 0 : ball.pos.z > 0;
    const distToBall = Math.hypot(ball.pos.x - car.pos.x, ball.pos.z - car.pos.z);
    const ballToOwnGoalDist = Math.abs(ball.pos.z - ownGoalZ);

    let targetX, targetZ;
    let wantBoost = false;

    const defensiveNeed = ballToOwnGoalDist < bounds.halfZ * 0.6 && ballIsOnMySide;

    if (defensiveNeed && this.cfg.aggression < 1.2) {
      // get between ball and own goal, slightly biased to hit it away
      const biasToward = enemyGoalZ > 0 ? 1 : -1;
      targetX = ball.pos.x * 0.6;
      targetZ = ball.pos.z + biasToward * 2.2;
      wantBoost = distToBall > 12;
    } else {
      // attack: aim a point on the far side of the ball from the enemy goal, so hitting
      // the ball pushes it toward the goal.
      const toGoalX = 0 - ball.pos.x;
      const toGoalZ = enemyGoalZ - ball.pos.z;
      const len = Math.hypot(toGoalX, toGoalZ) || 1;
      const behindOffset = 2.6;
      targetX = ball.pos.x - (toGoalX / len) * behindOffset;
      targetZ = ball.pos.z - (toGoalZ / len) * behindOffset;
      wantBoost = distToBall > 8 && Math.random() < this.cfg.boostUse;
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
    if (Math.abs(diff) > Math.PI * 0.62) {
      throttle = -0.6; // reverse out of a bad angle
      steer = -steer;
    }

    const dist = Math.hypot(dx, dz);
    if (dist < 2.5) throttle *= clampN(dist / 2.5, 0.2, 1);

    const jumpPressed = false; // kept simple/stable: AI stays grounded, still a strong ball-chaser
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
