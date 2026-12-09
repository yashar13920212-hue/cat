export type MedalTier = 'bronze' | 'silver' | 'gold';

export type AchievementId =
  | 'first_catch'
  | 'combo_master'
  | 'pro_hunter'
  | 'great_escape'
  | 'speed_collector'
  | 'golden_paw'
  | 'veteran_hunter'
  | 'iron_cat';

export interface AchievementDefinition {
  id: AchievementId;
  title: string;
  description: string;
  tier: MedalTier;
  tierLabel: string;
  target: number;
  unitLabel: string;
}

export interface LifetimeStats {
  totalMiceCaught: number;
  totalDogsEscaped: number;
  totalRewardMice: number;
  totalGamesPlayed: number;
  bestScore: number;
}

export interface AchievementProgressState {
  unlocked: Partial<Record<AchievementId, number>>;
  lifetime: LifetimeStats;
}

export interface RunProgressInput {
  score: number;
  miceCaught: number;
  dogsEscaped: number;
  maxCombo: number;
  wave: number;
  difficulty: 'easy' | 'normal' | 'hard';
  rewardMiceRun: number;
}
