import {
  CatEntity,
  DIFFICULTY_CONFIGS,
  Difficulty,
  DogEntity,
  EdgeSide,
  FloatingText,
  HudSnapshot,
  MouseEntity,
  MouseKind,
  Obstacle,
  Particle,
  PawPrint,
  PickupItem,
} from '../types/game';
import { toPersianDigits } from '../utils/persian';
import { soundEngine } from '../utils/sound';
import { ARENA_H, ARENA_W, COURTYARD_OBSTACLES, WALL_PAD } from './constants';
import { RenderWorldState } from './renderer';

const HIGH_SCORE_KEY = 'cat_mouse_highscore';

export function loadHighScore(): number {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(score: number): void {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // Ignore storage errors
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(current: number, target: number, t: number): number {
  const diff = normalizeAngle(target - current);
  return current + diff * t;
}

function resolveCircleObstacle(
  entity: { x: number; y: number; radius: number },
  obs: Obstacle
): void {
  const closestX = clamp(entity.x, obs.x, obs.x + obs.w);
  const closestY = clamp(entity.y, obs.y, obs.y + obs.h);
  const dx = entity.x - closestX;
  const dy = entity.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq < entity.radius * entity.radius) {
    const dist = Math.sqrt(distSq);
    if (dist > 0.001) {
      const overlap = entity.radius - dist;
      entity.x += (dx / dist) * overlap;
      entity.y += (dy / dist) * overlap;
    } else {
      const leftPen = entity.x - obs.x;
      const rightPen = obs.x + obs.w - entity.x;
      const topPen = entity.y - obs.y;
      const bottomPen = obs.y + obs.h - entity.y;
      const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
      if (minPen === leftPen) entity.x = obs.x - entity.radius;
      else if (minPen === rightPen) entity.x = obs.x + obs.w + entity.radius;
      else if (minPen === topPen) entity.y = obs.y - entity.radius;
      else entity.y = obs.y + obs.h + entity.radius;
    }
  }
}

function isInsideRect(x: number, y: number, obs: Obstacle, pad = 0): boolean {
  return (
    x >= obs.x - pad &&
    x <= obs.x + obs.w + pad &&
    y >= obs.y - pad &&
    y <= obs.y + obs.h + pad
  );
}

export class GameSimulation {
  public difficulty: Difficulty = 'normal';
  public time = 0;
  public nextEntityId = 1;
  public obstacles: Obstacle[] = COURTYARD_OBSTACLES;

  public cat!: CatEntity;
  public mice: MouseEntity[] = [];
  public dogs: DogEntity[] = [];
  public pickups: PickupItem[] = [];
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];
  public pawPrints: PawPrint[] = [];

  public score = 0;
  public highScore = loadHighScore();
  public isNewRecord = false;
  public lives = 3;
  public maxLives = 3;
  public combo = 0;
  public comboTimer = 0;
  public maxCombo = 0;
  public wave = 1;
  public miceCaught = 0;
  public rewardMiceCaught = 0;
  public coinsEarnedRun = 0;
  public dogsEscaped = 0;

  public dogSpawnTimer = 10;
  public pickupSpawnTimer = 14;
  public screenShake = 0;
  private pawTimer = 0;

  public pointerTarget = { x: ARENA_W / 2, y: ARENA_H / 2, active: false };

  constructor(difficulty: Difficulty = 'normal', initialLives = 3) {
    this.reset(difficulty, initialLives);
  }

  public reset(difficulty: Difficulty, initialLives = 3): void {
    this.difficulty = difficulty;
    const cfg = DIFFICULTY_CONFIGS[difficulty];

    this.time = 0;
    this.score = 0;
    this.highScore = loadHighScore();
    this.isNewRecord = false;
    this.lives = Math.max(0, Math.min(3, initialLives));
    this.maxLives = 3;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.wave = 1;
    this.miceCaught = 0;
    this.rewardMiceCaught = 0;
    this.coinsEarnedRun = 0;
    this.dogsEscaped = 0;

    this.cat = {
      x: ARENA_W / 2,
      y: ARENA_H / 2,
      vx: 0,
      vy: 0,
      angle: 0,
      radius: 19,
      dashTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: 2.1,
      dashDirX: 1,
      dashDirY: 0,
      invulnTimer: 0,
      speedBoostTimer: 0,
      doubleScoreTimer: 0,
      stepPhase: 0,
      tailPhase: 0,
      inBush: false,
      pounceScale: 1,
    };

    this.mice = [];
    this.dogs = [];
    this.pickups = [];
    this.particles = [];
    this.floatingTexts = [];
    this.pawPrints = [];
    this.screenShake = 0;
    this.pointerTarget.active = false;

    this.dogSpawnTimer = this.randomRange(cfg.dogIntervalMin * 0.75, cfg.dogIntervalMax * 0.85);
    this.pickupSpawnTimer = 13;

    // Seed initial yard with varied mice including a speedy reward mouse early on
    this.spawnMouse('gray');
    this.spawnMouse('gray');
    this.spawnMouse('agile');
    this.spawnMouse('speed_reward');
    for (let i = 4; i < cfg.mouseCount; i++) {
      this.spawnMouse();
    }
  }

  private randomRange(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }

  private findSafeSpawnPoint(radius: number, minCatDist = 140): { x: number; y: number } {
    for (let attempt = 0; attempt < 30; attempt++) {
      const x = this.randomRange(WALL_PAD + radius + 16, ARENA_W - WALL_PAD - radius - 16);
      const y = this.randomRange(WALL_PAD + radius + 16, ARENA_H - WALL_PAD - radius - 16);
      const distCat = Math.hypot(x - this.cat.x, y - this.cat.y);
      if (distCat < minCatDist) continue;
      const blocked = this.obstacles.some((o) => o.solid && isInsideRect(x, y, o, radius + 10));
      if (!blocked) return { x, y };
    }
    return { x: WALL_PAD + 60, y: WALL_PAD + 60 };
  }

  private spawnMouse(forcedKind?: MouseKind): void {
    let kind: MouseKind = forcedKind ?? 'gray';
    if (!forcedKind) {
      const roll = Math.random();
      if (roll < 0.11) kind = 'golden_reward';
      else if (roll < 0.29) kind = 'speed_reward';
      else if (roll < 0.55) kind = 'agile';
      else kind = 'gray';
    }

    const radius =
      kind === 'speed_reward'
        ? 11.5
        : kind === 'agile'
          ? 11.5
          : kind === 'golden_reward'
            ? 12.5
            : 13;

    const pos = this.findSafeSpawnPoint(radius, 150);
    const waveBoost = 1 + Math.min(this.wave - 1, 8) * 0.04;
    const baseSpeed =
      (kind === 'speed_reward'
        ? 182
        : kind === 'golden_reward'
          ? 172
          : kind === 'agile'
            ? 152
            : 115) * waveBoost;

    this.mice.push({
      id: this.nextEntityId++,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      angle: Math.random() * Math.PI * 2,
      kind,
      radius,
      baseSpeed,
      wanderAngle: Math.random() * Math.PI * 2,
      wanderTimer: this.randomRange(0.4, 1.4),
      panicTimer: 0,
      stepPhase: Math.random() * Math.PI * 2,
      lifeTimer: 0,
      maxLife: kind === 'golden_reward' ? 12 : kind === 'speed_reward' ? 15 : null,
    });
  }

  private spawnDog(): void {
    const cfg = DIFFICULTY_CONFIGS[this.difficulty];
    const edges: EdgeSide[] = ['top', 'bottom', 'left', 'right'];
    const entryEdge = edges[Math.floor(Math.random() * edges.length)];

    let gateX = ARENA_W / 2;
    let gateY = WALL_PAD;
    let startX = gateX;
    let startY = -40;

    if (entryEdge === 'top') {
      gateX = this.randomRange(150, ARENA_W - 150);
      gateY = WALL_PAD;
      startX = gateX;
      startY = -36;
    } else if (entryEdge === 'bottom') {
      gateX = this.randomRange(150, ARENA_W - 150);
      gateY = ARENA_H - WALL_PAD;
      startX = gateX;
      startY = ARENA_H + 36;
    } else if (entryEdge === 'left') {
      gateX = WALL_PAD;
      gateY = this.randomRange(120, ARENA_H - 120);
      startX = -36;
      startY = gateY;
    } else {
      gateX = ARENA_W - WALL_PAD;
      gateY = this.randomRange(120, ARENA_H - 120);
      startX = ARENA_W + 36;
      startY = gateY;
    }

    const isDoberman = this.wave >= 3 && Math.random() < 0.42;
    const waveSpeedBonus = Math.min(this.wave - 1, 7) * 7;
    const baseSpeed = cfg.dogBaseSpeed + waveSpeedBonus + (isDoberman ? 24 : 0);

    this.dogs.push({
      id: this.nextEntityId++,
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      angle: Math.atan2(this.cat.y - startY, this.cat.x - startX),
      radius: isDoberman ? 23 : 26,
      variant: isDoberman ? 'doberman' : 'bulldog',
      state: 'WARNING',
      warningTimer: 2.1,
      activeTimer: 0,
      maxActiveTime: cfg.dogDuration + Math.min(this.wave - 1, 5) * 0.5,
      lungeCooldown: this.randomRange(2.2, 3.4),
      lungePrepTimer: 0,
      lungeTimer: 0,
      lungeDirX: 1,
      lungeDirY: 0,
      barkTimer: 0.2,
      barkBubbleTimer: 0,
      entryEdge,
      gateX,
      gateY,
      stepPhase: 0,
      baseSpeed,
      detourDir: Math.random() < 0.5 ? 1 : -1,
      detourTimer: 0,
      prevCheckX: startX,
      prevCheckY: startY,
      stuckCheckTimer: 0,
      leavingTimer: 0,
    });

    soundEngine.playDogWarning();
    this.addFloatingText(
      clamp(gateX, 110, ARENA_W - 110),
      clamp(gateY, 65, ARENA_H - 55),
      'هشدار! هاپو داره میاد!',
      '#FCA5A5',
      1.05
    );
  }

  private spawnPickup(): void {
    const pos = this.findSafeSpawnPoint(18, 120);
    this.pickups.push({
      id: this.nextEntityId++,
      x: pos.x,
      y: pos.y,
      kind: 'catnip',
      radius: 17,
      lifeTimer: 12,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  public triggerDash(inputDirX = 0, inputDirY = 0): boolean {
    if (this.cat.dashCooldown > 0 || this.cat.dashTimer > 0) return false;

    let dx = inputDirX;
    let dy = inputDirY;
    const mag = Math.hypot(dx, dy);
    if (mag > 0.1) {
      dx /= mag;
      dy /= mag;
    } else {
      dx = Math.cos(this.cat.angle);
      dy = Math.sin(this.cat.angle);
    }

    this.cat.dashDirX = dx;
    this.cat.dashDirY = dy;
    this.cat.angle = Math.atan2(dy, dx);
    this.cat.dashTimer = 0.21;
    this.cat.dashCooldown =
      this.cat.speedBoostTimer > 0 ? this.cat.dashMaxCooldown * 0.5 : this.cat.dashMaxCooldown;
    this.cat.pounceScale = 1.24;

    soundEngine.playDash();
    this.spawnDustBurst(this.cat.x, this.cat.y, '#FDE68A', 8);
    return true;
  }

  private spawnDustBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = this.randomRange(35, 120);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        radius: this.randomRange(2.5, 5.5),
        color,
        alpha: 0.85,
        life: 0.35,
        maxLife: 0.35,
      });
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -42,
      text,
      color,
      life: 1.25,
      maxLife: 1.25,
      scale,
    });
  }

  public step(
    dt: number,
    inputDir: { x: number; y: number }
  ): { gameOver: boolean; immediateSync: boolean } {
    const prevCoins = this.coinsEarnedRun;
    const prevLives = this.lives;
    const prevDogs = this.dogsEscaped;
    this.time += dt;
    this.screenShake = Math.max(0, this.screenShake - dt * 28);

    const cfg = DIFFICULTY_CONFIGS[this.difficulty];

    // Combo decay
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }

    // Cat timers
    this.cat.dashCooldown = Math.max(0, this.cat.dashCooldown - dt);
    this.cat.invulnTimer = Math.max(0, this.cat.invulnTimer - dt);
    this.cat.speedBoostTimer = Math.max(0, this.cat.speedBoostTimer - dt);
    this.cat.doubleScoreTimer = Math.max(0, this.cat.doubleScoreTimer - dt);
    this.cat.pounceScale += (1 - this.cat.pounceScale) * Math.min(1, dt * 12);

    // Check if cat is hiding in a bush
    this.cat.inBush = this.obstacles.some(
      (o) => o.kind === 'bush' && isInsideRect(this.cat.x, this.cat.y, o, -4)
    );

    // Cat movement
    const speedMultiplier = this.cat.speedBoostTimer > 0 ? 1.35 : 1;
    if (this.cat.dashTimer > 0) {
      this.cat.dashTimer -= dt;
      const dashSpeed = cfg.catSpeed * 2.45 * speedMultiplier;
      this.cat.vx = this.cat.dashDirX * dashSpeed;
      this.cat.vy = this.cat.dashDirY * dashSpeed;
      this.cat.stepPhase += dt * 24;
    } else {
      let mx = inputDir.x;
      let my = inputDir.y;

      if (Math.hypot(mx, my) < 0.05 && this.pointerTarget.active) {
        const pdx = this.pointerTarget.x - this.cat.x;
        const pdy = this.pointerTarget.y - this.cat.y;
        const pDist = Math.hypot(pdx, pdy);
        if (pDist > 10) {
          mx = pdx / pDist;
          my = pdy / pDist;
        }
      }

      const mag = Math.hypot(mx, my);
      if (mag > 0.05) {
        mx /= mag;
        my /= mag;
        const moveSpeed = cfg.catSpeed * speedMultiplier;
        this.cat.vx = mx * moveSpeed;
        this.cat.vy = my * moveSpeed;
        this.cat.angle = lerpAngle(this.cat.angle, Math.atan2(my, mx), Math.min(1, dt * 16));
        this.cat.stepPhase += dt * 15 * speedMultiplier;
      } else {
        this.cat.vx *= Math.pow(0.001, dt);
        this.cat.vy *= Math.pow(0.001, dt);
      }
    }

    this.cat.tailPhase += dt * (Math.hypot(this.cat.vx, this.cat.vy) > 40 ? 9 : 4);
    this.cat.x += this.cat.vx * dt;
    this.cat.y += this.cat.vy * dt;

    this.cat.x = clamp(this.cat.x, WALL_PAD + this.cat.radius, ARENA_W - WALL_PAD - this.cat.radius);
    this.cat.y = clamp(this.cat.y, WALL_PAD + this.cat.radius, ARENA_H - WALL_PAD - this.cat.radius);
    for (const obs of this.obstacles) {
      if (obs.solid) resolveCircleObstacle(this.cat, obs);
    }

    this.pawTimer -= dt;
    if (this.pawTimer <= 0 && Math.hypot(this.cat.vx, this.cat.vy) > 85 && !this.cat.inBush) {
      this.pawTimer = 0.14;
      this.pawPrints.push({
        x: this.cat.x,
        y: this.cat.y,
        angle: this.cat.angle,
        life: 2.0,
        maxLife: 2.0,
      });
    }

    this.updateMice(dt, cfg.mouseCount);

    this.pickupSpawnTimer -= dt;
    if (this.pickupSpawnTimer <= 0) {
      this.pickupSpawnTimer = this.randomRange(13, 19);
      if (this.pickups.length < 2) {
        this.spawnPickup();
      }
    }
    this.updatePickups(dt);

    this.dogSpawnTimer -= dt;
    if (this.dogSpawnTimer <= 0) {
      const maxSimultaneousDogs = this.wave >= 5 ? 2 : 1;
      if (this.dogs.length < maxSimultaneousDogs) {
        this.spawnDog();
      }
      const waveFactor = Math.max(0.68, 1 - (this.wave - 1) * 0.05);
      this.dogSpawnTimer = this.randomRange(
        cfg.dogIntervalMin * waveFactor,
        cfg.dogIntervalMax * waveFactor
      );
    }

    const hurtResult = this.updateDogs(dt);
    this.updateEffects(dt);

    const immediateSync =
      this.coinsEarnedRun !== prevCoins ||
      this.lives !== prevLives ||
      this.dogsEscaped !== prevDogs;

    return { gameOver: hurtResult.gameOver, immediateSync };
  }

  private updateMice(dt: number, targetCount: number): void {
    const remaining: MouseEntity[] = [];

    for (const m of this.mice) {
      m.lifeTimer += dt;
      if (m.maxLife !== null && m.lifeTimer >= m.maxLife) {
        this.spawnDustBurst(
          m.x,
          m.y,
          m.kind === 'speed_reward' ? '#34D399' : '#FDE047',
          6
        );
        continue;
      }

      const distToCat = Math.hypot(m.x - this.cat.x, m.y - this.cat.y);
      const catchDist = this.cat.radius + m.radius + (this.cat.dashTimer > 0 ? 10 : 2);

      if (distToCat <= catchDist) {
        this.miceCaught += 1;
        this.combo += 1;
        this.comboTimer = 2.6;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;

        const basePts =
          m.kind === 'golden_reward'
            ? 40
            : m.kind === 'speed_reward'
              ? 25
              : m.kind === 'agile'
                ? 20
                : 10;
        const coinReward =
          m.kind === 'golden_reward'
            ? 4
            : m.kind === 'speed_reward'
              ? 3
              : m.kind === 'agile'
                ? 2
                : 1;
        this.coinsEarnedRun += coinReward;

        const comboMult = Math.min(this.combo, 5);
        const bonusMult = this.cat.doubleScoreTimer > 0 ? 2 : 1;
        const earned = basePts * comboMult * bonusMult;
        this.score += earned;

        // Grant temporary abilities from reward mice
        if (m.kind === 'speed_reward') {
          this.rewardMiceCaught += 1;
          this.cat.speedBoostTimer = 6.0;
          this.cat.dashCooldown = Math.min(this.cat.dashCooldown, 0.4);
          soundEngine.playPickup();
          this.spawnDustBurst(m.x, m.y, '#34D399', 14);
          this.addFloatingText(
            m.x,
            m.y - 16,
            `+${toPersianDigits(coinReward)} سکه · سرعت بیشتر!`,
            '#6EE7B7',
            1.15
          );
        } else if (m.kind === 'golden_reward') {
          this.rewardMiceCaught += 1;
          this.cat.doubleScoreTimer = 7.0;
          soundEngine.playGoldenCatch();
          this.spawnDustBurst(m.x, m.y, '#FACC15', 16);
          this.addFloatingText(
            m.x,
            m.y - 16,
            `+${toPersianDigits(coinReward)} سکه · امتیاز ×۲!`,
            '#FDE047',
            1.2
          );
        } else {
          soundEngine.playCatchMouse(this.combo);
          this.spawnDustBurst(m.x, m.y, '#F8FAFC', 9);
          this.addFloatingText(
            m.x,
            m.y - 14,
            `+${toPersianDigits(coinReward)} سکه`,
            '#FEF3C7',
            1
          );
        }

        const newWave = Math.floor(this.score / 140) + 1;
        if (newWave > this.wave) {
          this.wave = newWave;
          this.addFloatingText(
            ARENA_W / 2,
            90,
            `مرحله ${toPersianDigits(this.wave)}!`,
            '#FBBF24',
            1.25
          );
        }

        if (this.score > this.highScore) {
          this.highScore = this.score;
          this.isNewRecord = true;
          saveHighScore(this.highScore);
        }

        continue;
      }

      const senseRange = this.cat.inBush ? 115 : 175;
      let moveX = 0;
      let moveY = 0;
      let speed = m.baseSpeed;

      if (distToCat < senseRange) {
        m.panicTimer = 0.45;
        const awayX = (m.x - this.cat.x) / Math.max(distToCat, 1);
        const awayY = (m.y - this.cat.y) / Math.max(distToCat, 1);
        const zig =
          m.kind === 'agile' || m.kind === 'speed_reward'
            ? Math.sin(this.time * 11 + m.id) * 0.55
            : 0;
        moveX = awayX - awayY * zig;
        moveY = awayY + awayX * zig;
        speed *= 1.32;
      } else {
        m.panicTimer = Math.max(0, m.panicTimer - dt);
        m.wanderTimer -= dt;
        if (m.wanderTimer <= 0) {
          m.wanderTimer = this.randomRange(0.5, 1.5);
          m.wanderAngle += this.randomRange(-1.4, 1.4);
        }
        moveX = Math.cos(m.wanderAngle);
        moveY = Math.sin(m.wanderAngle);
        speed *= 0.65;
      }

      const margin = WALL_PAD + 48;
      if (m.x < margin) moveX += 1.1;
      if (m.x > ARENA_W - margin) moveX -= 1.1;
      if (m.y < margin) moveY += 1.1;
      if (m.y > ARENA_H - margin) moveY -= 1.1;

      const mag = Math.hypot(moveX, moveY) || 1;
      m.vx = (moveX / mag) * speed;
      m.vy = (moveY / mag) * speed;
      m.angle = lerpAngle(m.angle, Math.atan2(m.vy, m.vx), Math.min(1, dt * 12));
      m.stepPhase += dt * (speed * 0.11);

      m.x += m.vx * dt;
      m.y += m.vy * dt;

      m.x = clamp(m.x, WALL_PAD + m.radius, ARENA_W - WALL_PAD - m.radius);
      m.y = clamp(m.y, WALL_PAD + m.radius, ARENA_H - WALL_PAD - m.radius);

      for (const obs of this.obstacles) {
        if (obs.solid) {
          const prevX = m.x;
          const prevY = m.y;
          resolveCircleObstacle(m, obs);
          if (m.x !== prevX || m.y !== prevY) {
            m.wanderAngle += Math.PI * 0.6;
          }
        }
      }

      remaining.push(m);
    }

    this.mice = remaining;

    while (this.mice.length < targetCount) {
      this.spawnMouse();
    }
  }

  private updatePickups(dt: number): void {
    const kept: PickupItem[] = [];
    for (const p of this.pickups) {
      p.lifeTimer -= dt;
      if (p.lifeTimer <= 0) continue;

      const dist = Math.hypot(p.x - this.cat.x, p.y - this.cat.y);
      if (dist <= p.radius + this.cat.radius) {
        soundEngine.playPickup();
        if (p.kind === 'milk') {
          if (this.lives < this.maxLives) {
            this.lives += 1;
            this.addFloatingText(p.x, p.y - 14, '+۱ جان!', '#FCA5A5', 1.15);
          } else {
            this.score += 25;
            this.addFloatingText(p.x, p.y - 14, '+۲۵ شیر تازه', '#FFFFFF', 1.1);
          }
          this.spawnDustBurst(p.x, p.y, '#FFFFFF', 10);
        } else {
          this.cat.speedBoostTimer = 6.0;
          this.cat.dashCooldown = 0;
          this.addFloatingText(p.x, p.y - 14, 'سرعت بیشتر!', '#6EE7B7', 1.15);
          this.spawnDustBurst(p.x, p.y, '#34D399', 12);
        }
        continue;
      }
      kept.push(p);
    }
    this.pickups = kept;
  }

  private findBlockingObstacle(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    radius: number,
    lookDist: number
  ): Obstacle | null {
    const steps = [radius * 0.55, lookDist * 0.65, lookDist];
    for (const dist of steps) {
      const px = x + dirX * dist;
      const py = y + dirY * dist;
      for (const obs of this.obstacles) {
        if (obs.solid && isInsideRect(px, py, obs, radius + 4)) {
          return obs;
        }
      }
    }
    return null;
  }

  private hasLineOfSight(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    radius: number
  ): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(2, Math.ceil(dist / 24));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = x1 + dx * t;
      const py = y1 + dy * t;
      for (const obs of this.obstacles) {
        if (obs.solid && isInsideRect(px, py, obs, radius + 2)) {
          return false;
        }
      }
    }
    return true;
  }

  private pickDetourDirection(
    dog: DogEntity,
    obs: Obstacle,
    nx: number,
    ny: number,
    targetX: number,
    targetY: number
  ): number {
    const margin = WALL_PAD + dog.radius + 10;
    const clearance = Math.max(obs.w, obs.h) * 0.5 + dog.radius + 26;
    const obsCx = obs.x + obs.w / 2;
    const obsCy = obs.y + obs.h / 2;

    const scoreSide = (sign: number): number => {
      const tx = -ny * sign;
      const ty = nx * sign;
      const probeX = obsCx + tx * clearance;
      const probeY = obsCy + ty * clearance;
      const outPenalty =
        probeX < margin ||
        probeX > ARENA_W - margin ||
        probeY < margin ||
        probeY > ARENA_H - margin
          ? 2000
          : 0;
      return (
        outPenalty +
        Math.hypot(probeX - dog.x, probeY - dog.y) +
        Math.hypot(targetX - probeX, targetY - probeY)
      );
    };

    return scoreSide(1) <= scoreSide(-1) ? 1 : -1;
  }

  private steerDogAroundObstacles(
    dog: DogEntity,
    targetX: number,
    targetY: number,
    dt: number
  ): { dirX: number; dirY: number } {
    const dx = targetX - dog.x;
    const dy = targetY - dog.y;
    const dist = Math.hypot(dx, dy) || 1;
    const toTargetX = dx / dist;
    const toTargetY = dy / dist;

    // Stuck detection over 0.25s intervals
    dog.stuckCheckTimer += dt;
    if (dog.stuckCheckTimer >= 0.25) {
      const moved = Math.hypot(dog.x - dog.prevCheckX, dog.y - dog.prevCheckY);
      dog.prevCheckX = dog.x;
      dog.prevCheckY = dog.y;
      dog.stuckCheckTimer = 0;

      if (moved < dog.baseSpeed * 0.06) {
        dog.detourDir = dog.detourDir === 1 ? -1 : 1;
        dog.detourTimer = 0.9;
      }
    }

    const blockingObs = this.findBlockingObstacle(
      dog.x,
      dog.y,
      toTargetX,
      toTargetY,
      dog.radius,
      dog.radius + 42
    );
    const touchingObs = this.obstacles.find(
      (o) => o.solid && isInsideRect(dog.x, dog.y, o, dog.radius + 5)
    );
    const activeObs = blockingObs ?? touchingObs ?? null;

    if (!activeObs) {
      if (dog.detourTimer > 0) {
        if (this.hasLineOfSight(dog.x, dog.y, targetX, targetY, dog.radius)) {
          dog.detourTimer = 0;
          return { dirX: toTargetX, dirY: toTargetY };
        }
        dog.detourTimer = Math.max(0, dog.detourTimer - dt);
        const sideX = -toTargetY * dog.detourDir;
        const sideY = toTargetX * dog.detourDir;
        const bx = toTargetX * 0.65 + sideX * 0.55;
        const by = toTargetY * 0.65 + sideY * 0.55;
        const bMag = Math.hypot(bx, by) || 1;
        return { dirX: bx / bMag, dirY: by / bMag };
      }
      return { dirX: toTargetX, dirY: toTargetY };
    }

    // Outward normal from closest point on obstacle to dog
    const closestX = clamp(dog.x, activeObs.x, activeObs.x + activeObs.w);
    const closestY = clamp(dog.y, activeObs.y, activeObs.y + activeObs.h);
    let nx = dog.x - closestX;
    let ny = dog.y - closestY;
    const nDist = Math.hypot(nx, ny);
    if (nDist > 0.001) {
      nx /= nDist;
      ny /= nDist;
    } else {
      const obsCx = activeObs.x + activeObs.w / 2;
      const obsCy = activeObs.y + activeObs.h / 2;
      const cdx = dog.x - obsCx;
      const cdy = dog.y - obsCy;
      const cLen = Math.hypot(cdx, cdy) || 1;
      nx = cdx / cLen;
      ny = cdy / cLen;
    }

    if (dog.detourTimer <= 0) {
      dog.detourDir = this.pickDetourDirection(dog, activeObs, nx, ny, targetX, targetY);
      dog.detourTimer = 0.75;
    } else {
      dog.detourTimer = Math.max(0, dog.detourTimer - dt);
    }

    let tx = -ny * dog.detourDir;
    let ty = nx * dog.detourDir;

    // Flip detour side if current tangent pushes into outer arena fence
    const nextProbeX = dog.x + tx * (dog.radius + 22);
    const nextProbeY = dog.y + ty * (dog.radius + 22);
    const fenceMargin = WALL_PAD + dog.radius + 4;
    if (
      nextProbeX < fenceMargin ||
      nextProbeX > ARENA_W - fenceMargin ||
      nextProbeY < fenceMargin ||
      nextProbeY > ARENA_H - fenceMargin
    ) {
      dog.detourDir = -dog.detourDir;
      tx = -ny * dog.detourDir;
      ty = nx * dog.detourDir;
    }

    const pushOut = touchingObs ? 0.28 : 0.1;
    const sx = tx * 0.94 + nx * pushOut;
    const sy = ty * 0.94 + ny * pushOut;
    const sMag = Math.hypot(sx, sy) || 1;
    return { dirX: sx / sMag, dirY: sy / sMag };
  }

  private updateDogs(dt: number): { gameOver: boolean } {
    const activeDogs: DogEntity[] = [];
    let gameOver = false;

    for (const dog of this.dogs) {
      dog.barkBubbleTimer = Math.max(0, dog.barkBubbleTimer - dt);

      if (dog.state === 'WARNING') {
        dog.warningTimer -= dt;
        if (dog.warningTimer <= 0) {
          dog.state = 'ENTERING';
          soundEngine.playDogBark();
          dog.barkBubbleTimer = 1.0;
          this.screenShake = 5;
          this.particles.push({
            x: dog.gateX,
            y: dog.gateY,
            vx: 0,
            vy: 0,
            radius: 18,
            color: 'rgba(239, 68, 68, 0.8)',
            alpha: 1,
            life: 0.35,
            maxLife: 0.35,
            ring: true,
          });
        }
        activeDogs.push(dog);
        continue;
      }

      if (dog.state === 'ENTERING') {
        const targetX = clamp(dog.gateX, WALL_PAD + dog.radius + 26, ARENA_W - WALL_PAD - dog.radius - 26);
        const targetY = clamp(dog.gateY, WALL_PAD + dog.radius + 26, ARENA_H - WALL_PAD - dog.radius - 26);
        const dx = targetX - dog.x;
        const dy = targetY - dog.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          dog.state = 'CHASING';
        } else {
          dog.x += (dx / dist) * dog.baseSpeed * 1.15 * dt;
          dog.y += (dy / dist) * dog.baseSpeed * 1.15 * dt;
          dog.angle = lerpAngle(dog.angle, Math.atan2(dy, dx), Math.min(1, dt * 12));
          dog.stepPhase += dt * 16;
        }
        activeDogs.push(dog);
        continue;
      }

      if (dog.state === 'LEAVING') {
        dog.leavingTimer += dt;
        const dx = dog.gateX - dog.x;
        const dy = dog.gateY - dog.y;
        const dist = Math.hypot(dx, dy);
        let exitX = dx;
        let exitY = dy;
        const nearGate = dist < 24 || dog.leavingTimer > 4.5;

        if (nearGate) {
          if (dog.entryEdge === 'top') { exitX = 0; exitY = -1; }
          if (dog.entryEdge === 'bottom') { exitX = 0; exitY = 1; }
          if (dog.entryEdge === 'left') { exitX = -1; exitY = 0; }
          if (dog.entryEdge === 'right') { exitX = 1; exitY = 0; }
        } else {
          const steered = this.steerDogAroundObstacles(dog, dog.gateX, dog.gateY, dt);
          exitX = steered.dirX;
          exitY = steered.dirY;
        }

        dog.x += exitX * dog.baseSpeed * 1.25 * dt;
        dog.y += exitY * dog.baseSpeed * 1.25 * dt;
        if (!nearGate) {
          for (const obs of this.obstacles) {
            if (obs.solid) resolveCircleObstacle(dog, obs);
          }
        }
        dog.angle = lerpAngle(dog.angle, Math.atan2(exitY, exitX), Math.min(1, dt * 10));
        dog.stepPhase += dt * 15;

        const outOfBounds =
          dog.x < -50 || dog.x > ARENA_W + 50 || dog.y < -50 || dog.y > ARENA_H + 50;
        if (!outOfBounds) {
          activeDogs.push(dog);
        }
        continue;
      }

      dog.activeTimer += dt;
      if (dog.activeTimer >= dog.maxActiveTime) {
        dog.state = 'LEAVING';
        this.dogsEscaped += 1;
        soundEngine.playDogLeave();
        this.addFloatingText(dog.x, dog.y - 24, 'فرار موفق! (۰ سکه)', '#86EFAC', 1.08);
        activeDogs.push(dog);
        continue;
      }

      dog.barkTimer -= dt;
      if (dog.barkTimer <= 0) {
        dog.barkTimer = this.randomRange(2.4, 4.0);
        dog.barkBubbleTimer = 0.75;
        soundEngine.playDogBark();
      }

      const inBush = this.obstacles.some(
        (o) => o.kind === 'bush' && isInsideRect(dog.x, dog.y, o, 0)
      );

      if (dog.state === 'LUNGING_PREP') {
        dog.lungePrepTimer -= dt;
        dog.angle = lerpAngle(
          dog.angle,
          Math.atan2(dog.lungeDirY, dog.lungeDirX),
          Math.min(1, dt * 16)
        );
        if (dog.lungePrepTimer <= 0) {
          dog.state = 'LUNGING';
          dog.lungeTimer = 0.36;
          dog.barkBubbleTimer = 0.55;
          soundEngine.playDogBark();
          this.spawnDustBurst(dog.x, dog.y, '#FCA5A5', 8);
        }
      } else if (dog.state === 'LUNGING') {
        dog.lungeTimer -= dt;
        const lungeSpeed = dog.baseSpeed * 2.05 * (inBush ? 0.78 : 1);
        dog.x += dog.lungeDirX * lungeSpeed * dt;
        dog.y += dog.lungeDirY * lungeSpeed * dt;
        dog.stepPhase += dt * 24;
        if (dog.lungeTimer <= 0) {
          dog.state = 'CHASING';
          dog.lungeCooldown = this.randomRange(2.3, 3.6);
        }
      } else {
        const dxToCat = this.cat.x - dog.x;
        const dyToCat = this.cat.y - dog.y;
        const distToCat = Math.hypot(dxToCat, dyToCat) || 1;
        const speedMod = (inBush ? 0.76 : 1) * (this.cat.inBush && distToCat > 110 ? 0.82 : 1);

        const { dirX, dirY } = this.steerDogAroundObstacles(dog, this.cat.x, this.cat.y, dt);

        dog.x += dirX * dog.baseSpeed * speedMod * dt;
        dog.y += dirY * dog.baseSpeed * speedMod * dt;
        dog.angle = lerpAngle(dog.angle, Math.atan2(dirY, dirX), Math.min(1, dt * 10));
        dog.stepPhase += dt * 15;

        dog.lungeCooldown -= dt;
        if (
          dog.lungeCooldown <= 0 &&
          distToCat < 220 &&
          distToCat > 65 &&
          !this.cat.inBush &&
          this.hasLineOfSight(dog.x, dog.y, this.cat.x, this.cat.y, dog.radius)
        ) {
          dog.state = 'LUNGING_PREP';
          dog.lungePrepTimer = 0.42;
          dog.lungeDirX = dxToCat / distToCat;
          dog.lungeDirY = dyToCat / distToCat;
        }
      }

      dog.x = clamp(dog.x, WALL_PAD + dog.radius, ARENA_W - WALL_PAD - dog.radius);
      dog.y = clamp(dog.y, WALL_PAD + dog.radius, ARENA_H - WALL_PAD - dog.radius);
      for (const obs of this.obstacles) {
        if (obs.solid) resolveCircleObstacle(dog, obs);
      }

      const biteDist = Math.hypot(dog.x - this.cat.x, dog.y - this.cat.y);
      if (biteDist < dog.radius + this.cat.radius - 4 && this.cat.invulnTimer <= 0) {
        this.lives -= 1;
        this.combo = 0;
        this.comboTimer = 0;
        this.cat.invulnTimer = 1.6;
        this.screenShake = 14;

        const kx = (this.cat.x - dog.x) / Math.max(biteDist, 1);
        const ky = (this.cat.y - dog.y) / Math.max(biteDist, 1);
        this.cat.x = clamp(this.cat.x + kx * 42, WALL_PAD + this.cat.radius, ARENA_W - WALL_PAD - this.cat.radius);
        this.cat.y = clamp(this.cat.y + ky * 42, WALL_PAD + this.cat.radius, ARENA_H - WALL_PAD - this.cat.radius);

        soundEngine.playCatHurt();
        this.spawnDustBurst(this.cat.x, this.cat.y, '#EF4444', 14);
        this.addFloatingText(this.cat.x, this.cat.y - 24, 'آخ! -۱ جان', '#FCA5A5', 1.2);

        if (this.lives <= 0) {
          soundEngine.playGameOver();
          gameOver = true;
        }
      }

      activeDogs.push(dog);
    }

    this.dogs = activeDogs;
    return { gameOver };
  }

  private updateEffects(dt: number): void {
    this.particles = this.particles.filter((p) => {
      p.life -= dt;
      if (p.ring) {
        p.radius += dt * 110;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
      }
      return p.life > 0;
    });

    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.life -= dt;
      ft.y += ft.vy * dt;
      return ft.life > 0;
    });

    this.pawPrints = this.pawPrints.filter((pp) => {
      pp.life -= dt;
      return pp.life > 0;
    });
  }

  public getRenderWorld(): RenderWorldState {
    return {
      time: this.time,
      cat: this.cat,
      mice: this.mice,
      dogs: this.dogs,
      obstacles: this.obstacles,
      pickups: this.pickups,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      pawPrints: this.pawPrints,
      pointerTarget: this.pointerTarget,
      screenShake: this.screenShake,
    };
  }

  public getHudSnapshot(): HudSnapshot {
    const dashReadyRatio =
      this.cat.dashCooldown <= 0
        ? 1
        : clamp(1 - this.cat.dashCooldown / this.cat.dashMaxCooldown, 0, 1);

    return {
      score: this.score,
      highScore: this.highScore,
      lives: this.lives,
      maxLives: this.maxLives,
      combo: this.combo,
      comboTimer: this.comboTimer,
      dashReadyRatio,
      wave: this.wave,
      miceCaught: this.miceCaught,
      rewardMiceCaught: this.rewardMiceCaught,
      coinsEarnedRun: this.coinsEarnedRun,
      dogsEscaped: this.dogsEscaped,
      maxCombo: this.maxCombo,
      dogWarningActive: this.dogs.some((d) => d.state === 'WARNING'),
      dogChasingActive: this.dogs.some((d) => d.state !== 'WARNING' && d.state !== 'LEAVING'),
      speedBoostTimer: this.cat.speedBoostTimer,
      doubleScoreTimer: this.cat.doubleScoreTimer,
      inBush: this.cat.inBush,
      isNewRecord: this.isNewRecord,
    };
  }
}
