export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  description: string;
  catSpeed: number;
  mouseCount: number;
  dogIntervalMin: number;
  dogIntervalMax: number;
  dogBaseSpeed: number;
  dogDuration: number;
  startingLives: number;
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'آسان',
    description: 'موش‌های آرام‌تر و هاپوی دیربه‌دیر',
    catSpeed: 285,
    mouseCount: 6,
    dogIntervalMin: 15,
    dogIntervalMax: 20,
    dogBaseSpeed: 185,
    dogDuration: 7.5,
    startingLives: 3,
  },
  normal: {
    id: 'normal',
    label: 'معمولی',
    description: 'تعادل عالی بین شکار موش و فرار از هاپو',
    catSpeed: 295,
    mouseCount: 6,
    dogIntervalMin: 11,
    dogIntervalMax: 16,
    dogBaseSpeed: 215,
    dogDuration: 8.5,
    startingLives: 3,
  },
  hard: {
    id: 'hard',
    label: 'چالشی',
    description: 'هاپوهای هارتر، سریع‌تر و هیجان بیشتر',
    catSpeed: 305,
    mouseCount: 7,
    dogIntervalMin: 8.5,
    dogIntervalMax: 13,
    dogBaseSpeed: 242,
    dogDuration: 10,
    startingLives: 3,
  },
};

export interface CatEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  dashTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  dashDirX: number;
  dashDirY: number;
  invulnTimer: number;
  speedBoostTimer: number;
  doubleScoreTimer: number;
  stepPhase: number;
  tailPhase: number;
  inBush: boolean;
  pounceScale: number;
}

export type MouseKind = 'gray' | 'agile' | 'speed_reward' | 'golden_reward';

export interface MouseEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  kind: MouseKind;
  radius: number;
  baseSpeed: number;
  wanderAngle: number;
  wanderTimer: number;
  panicTimer: number;
  stepPhase: number;
  lifeTimer: number;
  maxLife: number | null;
}

export type DogState = 'WARNING' | 'ENTERING' | 'CHASING' | 'LUNGING_PREP' | 'LUNGING' | 'LEAVING';
export type DogVariant = 'bulldog' | 'doberman';
export type EdgeSide = 'top' | 'bottom' | 'left' | 'right';

export interface DogEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  variant: DogVariant;
  state: DogState;
  warningTimer: number;
  activeTimer: number;
  maxActiveTime: number;
  lungeCooldown: number;
  lungePrepTimer: number;
  lungeTimer: number;
  lungeDirX: number;
  lungeDirY: number;
  barkTimer: number;
  barkBubbleTimer: number;
  entryEdge: EdgeSide;
  gateX: number;
  gateY: number;
  stepPhase: number;
  baseSpeed: number;
  detourDir: number;
  detourTimer: number;
  prevCheckX: number;
  prevCheckY: number;
  stuckCheckTimer: number;
  leavingTimer: number;
}

export type ObstacleKind = 'crate' | 'stone' | 'bush';

export interface Obstacle {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: ObstacleKind;
  solid: boolean;
}

export type PickupKind = 'milk' | 'catnip';

export interface PickupItem {
  id: number;
  x: number;
  y: number;
  kind: PickupKind;
  radius: number;
  lifeTimer: number;
  bobPhase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  ring?: boolean;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface PawPrint {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  isDog?: boolean;
}

export interface HudSnapshot {
  score: number;
  highScore: number;
  lives: number;
  maxLives: number;
  combo: number;
  comboTimer: number;
  dashReadyRatio: number;
  wave: number;
  miceCaught: number;
  rewardMiceCaught: number;
  coinsEarnedRun: number;
  dogsEscaped: number;
  maxCombo: number;
  dogWarningActive: boolean;
  dogChasingActive: boolean;
  speedBoostTimer: number;
  doubleScoreTimer: number;
  inBush: boolean;
  isNewRecord: boolean;
}
