import {
  AchievementDefinition,
  AchievementId,
  AchievementProgressState,
  RunProgressInput,
} from '../types/achievements';

const STORAGE_KEY = 'cat_mouse_achievements_v1';

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_catch',
    title: 'شکار اول',
    description: 'اولین موش خود را در حیاط شکار کنید.',
    tier: 'bronze',
    tierLabel: 'برنزی',
    target: 1,
    unitLabel: 'موش',
  },
  {
    id: 'combo_master',
    title: 'شکارچی پی‌درپی',
    description: 'با شکار سریع موش‌ها به کمبوی ×۴ برسید.',
    tier: 'bronze',
    tierLabel: 'برنزی',
    target: 4,
    unitLabel: 'کمبو',
  },
  {
    id: 'speed_collector',
    title: 'گربه تندپا',
    description: 'در مجموع ۵ موش جایزه‌دار (سرعتی یا طلایی) شکار کنید.',
    tier: 'bronze',
    tierLabel: 'برنزی',
    target: 5,
    unitLabel: 'موش جایزه‌دار',
  },
  {
    id: 'pro_hunter',
    title: 'شکارچی حرفه‌ای',
    description: 'در یک دست بازی ۱۵ موش شکار کنید.',
    tier: 'silver',
    tierLabel: 'نقره‌ای',
    target: 15,
    unitLabel: 'موش',
  },
  {
    id: 'great_escape',
    title: 'فرار بزرگ',
    description: 'در یک دست از دست ۳ هاپوی هار جان سالم به در ببرید.',
    tier: 'silver',
    tierLabel: 'نقره‌ای',
    target: 3,
    unitLabel: 'فرار',
  },
  {
    id: 'golden_paw',
    title: 'پنجه طلایی',
    description: 'در یک دست به امتیاز ۵۰۰ برسید.',
    tier: 'silver',
    tierLabel: 'نقره‌ای',
    target: 500,
    unitLabel: 'امتیاز',
  },
  {
    id: 'veteran_hunter',
    title: 'اسطوره حیاط',
    description: 'در مجموع ۵۰ موش در تمام دست‌های بازی شکار کنید.',
    tier: 'gold',
    tierLabel: 'طلایی',
    target: 50,
    unitLabel: 'موش',
  },
  {
    id: 'iron_cat',
    title: 'گربه شکست‌ناپذیر',
    description: 'در درجه سختی چالشی به مرحله ۴ برسید.',
    tier: 'gold',
    tierLabel: 'طلایی',
    target: 4,
    unitLabel: 'مرحله',
  },
];

const DEFAULT_STATE: AchievementProgressState = {
  unlocked: {},
  lifetime: {
    totalMiceCaught: 0,
    totalDogsEscaped: 0,
    totalRewardMice: 0,
    totalGamesPlayed: 0,
    bestScore: 0,
  },
};

export function loadAchievementsState(): AchievementProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw) as Partial<AchievementProgressState>;
    return {
      unlocked: parsed.unlocked ?? {},
      lifetime: {
        totalMiceCaught: parsed.lifetime?.totalMiceCaught ?? 0,
        totalDogsEscaped: parsed.lifetime?.totalDogsEscaped ?? 0,
        totalRewardMice: parsed.lifetime?.totalRewardMice ?? 0,
        totalGamesPlayed: parsed.lifetime?.totalGamesPlayed ?? 0,
        bestScore: parsed.lifetime?.bestScore ?? 0,
      },
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveAchievementsState(state: AchievementProgressState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function resetAchievementsState(): AchievementProgressState {
  const fresh = structuredClone(DEFAULT_STATE);
  saveAchievementsState(fresh);
  return fresh;
}

export function evaluateAchievements(
  state: AchievementProgressState,
  run: RunProgressInput
): { nextState: AchievementProgressState; newlyUnlocked: AchievementDefinition[] } {
  const nextUnlocked = { ...state.unlocked };
  const newlyUnlocked: AchievementDefinition[] = [];
  const now = Date.now();

  const checkAndUnlock = (id: AchievementId, condition: boolean) => {
    if (condition && !nextUnlocked[id]) {
      nextUnlocked[id] = now;
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) newlyUnlocked.push(def);
    }
  };

  checkAndUnlock('first_catch', run.miceCaught >= 1 || state.lifetime.totalMiceCaught >= 1);
  checkAndUnlock('combo_master', run.maxCombo >= 4);
  checkAndUnlock('speed_collector', state.lifetime.totalRewardMice >= 5);
  checkAndUnlock('pro_hunter', run.miceCaught >= 15);
  checkAndUnlock('great_escape', run.dogsEscaped >= 3);
  checkAndUnlock('golden_paw', run.score >= 500 || state.lifetime.bestScore >= 500);
  checkAndUnlock('veteran_hunter', state.lifetime.totalMiceCaught >= 50);
  checkAndUnlock('iron_cat', run.difficulty === 'hard' && run.wave >= 4);

  const nextState: AchievementProgressState = {
    unlocked: nextUnlocked,
    lifetime: {
      ...state.lifetime,
      bestScore: Math.max(state.lifetime.bestScore, run.score),
    },
  };

  if (newlyUnlocked.length > 0 || run.score > state.lifetime.bestScore) {
    saveAchievementsState(nextState);
  }

  return { nextState, newlyUnlocked };
}

export function getAchievementCurrentProgress(
  def: AchievementDefinition,
  state: AchievementProgressState,
  run?: RunProgressInput
): number {
  if (state.unlocked[def.id]) return def.target;

  switch (def.id) {
    case 'first_catch':
      return Math.min(def.target, Math.max(state.lifetime.totalMiceCaught, run?.miceCaught ?? 0));
    case 'combo_master':
      return Math.min(def.target, run?.maxCombo ?? 0);
    case 'speed_collector':
      return Math.min(def.target, state.lifetime.totalRewardMice);
    case 'pro_hunter':
      return Math.min(def.target, run?.miceCaught ?? 0);
    case 'great_escape':
      return Math.min(def.target, run?.dogsEscaped ?? 0);
    case 'golden_paw':
      return Math.min(def.target, Math.max(state.lifetime.bestScore, run?.score ?? 0));
    case 'veteran_hunter':
      return Math.min(def.target, state.lifetime.totalMiceCaught);
    case 'iron_cat':
      return run?.difficulty === 'hard' ? Math.min(def.target, run.wave) : 0;
  }
}
