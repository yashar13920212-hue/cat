import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Cat,
  Coins,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { GameCanvas, GameCanvasHandle } from './components/GameCanvas';
import { MedalsModal, getMedalIcon } from './components/MedalsModal';
import { WalletModal } from './components/WalletModal';
import { loadHighScore } from './engine/simulation';
import { AchievementDefinition, AchievementProgressState } from './types/achievements';
import {
  DIFFICULTY_CONFIGS,
  Difficulty,
  GameState,
  HudSnapshot,
} from './types/game';
import {
  ACHIEVEMENTS,
  evaluateAchievements,
  loadAchievementsState,
  resetAchievementsState,
  saveAchievementsState,
} from './utils/achievements';
import { formatPersianScore, toPersianDigits } from './utils/persian';
import { soundEngine } from './utils/sound';
import {
  DAILY_MAX_LIVES,
  GAME_ENTRY_COST,
  WalletState,
  buyOneLife,
  ensureDailyReset,
  loadWalletState,
  redeemCoinCode,
  saveWalletState,
  spendCoinsForStart,
} from './utils/wallet';

const EMBLEM_IMAGE_PATH = '/src/assets/images/cat_mouse_emblem_1796799437128.jpg';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  highScore: loadHighScore(),
  lives: 3,
  maxLives: 3,
  combo: 0,
  comboTimer: 0,
  dashReadyRatio: 1,
  wave: 1,
  miceCaught: 0,
  rewardMiceCaught: 0,
  coinsEarnedRun: 0,
  dogsEscaped: 0,
  maxCombo: 0,
  dogWarningActive: false,
  dogChasingActive: false,
  speedBoostTimer: 0,
  doubleScoreTimer: 0,
  inBush: false,
  isNewRecord: false,
};

export default function App() {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [emblemError, setEmblemError] = useState(false);

  const [wallet, setWallet] = useState<WalletState>(() => loadWalletState());
  const [walletOpen, setWalletOpen] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const [achievementsState, setAchievementsState] = useState<AchievementProgressState>(() =>
    loadAchievementsState()
  );
  const [medalsOpen, setMedalsOpen] = useState(false);
  const [toastMedal, setToastMedal] = useState<AchievementDefinition | null>(null);
  const [runUnlockedMedals, setRunUnlockedMedals] = useState<AchievementDefinition[]>([]);

  const canvasHandleRef = useRef<GameCanvasHandle | null>(null);
  const walletRef = useRef<WalletState>(wallet);
  walletRef.current = wallet;

  const achievementsStateRef = useRef<AchievementProgressState>(achievementsState);
  achievementsStateRef.current = achievementsState;

  const runDeltasRef = useRef({
    miceCaught: 0,
    rewardMiceCaught: 0,
    coinsEarnedRun: 0,
    dogsEscaped: 0,
  });
  const pausedByModalRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showMedalToast = useCallback((medal: AchievementDefinition) => {
    setToastMedal(medal);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMedal(null);
    }, 3600);
  }, []);

  const syncRunWithBrowserStores = useCallback(
    (snapshot: HudSnapshot, diff: Difficulty) => {
      const prev = runDeltasRef.current;
      const dMice = Math.max(0, snapshot.miceCaught - prev.miceCaught);
      const dReward = Math.max(0, snapshot.rewardMiceCaught - prev.rewardMiceCaught);
      const dCoins = Math.max(0, snapshot.coinsEarnedRun - prev.coinsEarnedRun);
      const dDogs = Math.max(0, snapshot.dogsEscaped - prev.dogsEscaped);

      runDeltasRef.current = {
        miceCaught: snapshot.miceCaught,
        rewardMiceCaught: snapshot.rewardMiceCaught,
        coinsEarnedRun: snapshot.coinsEarnedRun,
        dogsEscaped: snapshot.dogsEscaped,
      };

      // Sync persistent wallet coins & daily lives
      const currentWallet = ensureDailyReset(walletRef.current);
      if (dCoins > 0 || snapshot.lives !== currentWallet.lives) {
        const nextWallet: WalletState = {
          ...currentWallet,
          coins: currentWallet.coins + dCoins,
          lives: Math.max(0, Math.min(DAILY_MAX_LIVES, snapshot.lives)),
          totalCoinsEarned: currentWallet.totalCoinsEarned + dCoins,
        };
        saveWalletState(nextWallet);
        walletRef.current = nextWallet;
        setWallet(nextWallet);
      }

      const currentStore = achievementsStateRef.current;
      const updatedLifetimeState: AchievementProgressState = {
        unlocked: currentStore.unlocked,
        lifetime: {
          ...currentStore.lifetime,
          totalMiceCaught: currentStore.lifetime.totalMiceCaught + dMice,
          totalRewardMice: currentStore.lifetime.totalRewardMice + dReward,
          totalDogsEscaped: currentStore.lifetime.totalDogsEscaped + dDogs,
          bestScore: Math.max(currentStore.lifetime.bestScore, snapshot.score),
        },
      };

      if (dMice > 0 || dReward > 0 || dDogs > 0) {
        saveAchievementsState(updatedLifetimeState);
      }

      const { nextState, newlyUnlocked } = evaluateAchievements(updatedLifetimeState, {
        score: snapshot.score,
        miceCaught: snapshot.miceCaught,
        dogsEscaped: snapshot.dogsEscaped,
        maxCombo: snapshot.maxCombo,
        wave: snapshot.wave,
        difficulty: diff,
        rewardMiceRun: snapshot.rewardMiceCaught,
      });

      if (
        dMice > 0 ||
        dReward > 0 ||
        dDogs > 0 ||
        newlyUnlocked.length > 0 ||
        nextState.lifetime.bestScore !== currentStore.lifetime.bestScore
      ) {
        achievementsStateRef.current = nextState;
        setAchievementsState(nextState);
      }

      if (newlyUnlocked.length > 0) {
        soundEngine.playMedalUnlock();
        showMedalToast(newlyUnlocked[0]);
        setRunUnlockedMedals((existing) => {
          const seen = new Set(existing.map((m) => m.id));
          const additions = newlyUnlocked.filter((m) => !seen.has(m.id));
          return [...existing, ...additions];
        });
      }
    },
    [showMedalToast]
  );

  const handleHudUpdate = useCallback(
    (snapshot: HudSnapshot) => {
      setHud(snapshot);
      syncRunWithBrowserStores(snapshot, difficulty);
    },
    [difficulty, syncRunWithBrowserStores]
  );

  const startGame = useCallback(
    (chosenDifficulty: Difficulty = difficulty) => {
      soundEngine.unlock();
      const spendResult = spendCoinsForStart(walletRef.current);
      walletRef.current = spendResult.nextState;
      setWallet(spendResult.nextState);

      if (!spendResult.ok) {
        setStartError(spendResult.error ?? 'امکان شروع بازی وجود ندارد.');
        return;
      }

      setStartError(null);
      setDifficulty(chosenDifficulty);
      runDeltasRef.current = {
        miceCaught: 0,
        rewardMiceCaught: 0,
        coinsEarnedRun: 0,
        dogsEscaped: 0,
      };
      setRunUnlockedMedals([]);
      setToastMedal(null);

      const currentStore = achievementsStateRef.current;
      const incremented: AchievementProgressState = {
        ...currentStore,
        lifetime: {
          ...currentStore.lifetime,
          totalGamesPlayed: currentStore.lifetime.totalGamesPlayed + 1,
        },
      };
      saveAchievementsState(incremented);
      achievementsStateRef.current = incremented;
      setAchievementsState(incremented);

      canvasHandleRef.current?.resetGame(chosenDifficulty, spendResult.nextState.lives);
      setGameState('PLAYING');
    },
    [difficulty]
  );

  const handleTogglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev === 'PLAYING') return 'PAUSED';
      if (prev === 'PAUSED') return 'PLAYING';
      return prev;
    });
  }, []);

  const handleGameOver = useCallback(
    (finalHud: HudSnapshot) => {
      setHud(finalHud);
      syncRunWithBrowserStores(finalHud, difficulty);
      setGameState('GAME_OVER');
    },
    [difficulty, syncRunWithBrowserStores]
  );

  const handleToggleMute = () => {
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
  };

  const handleOpenMedals = () => {
    if (gameState === 'PLAYING') {
      pausedByModalRef.current = true;
      setGameState('PAUSED');
    } else {
      pausedByModalRef.current = false;
    }
    setMedalsOpen(true);
  };

  const handleCloseMedals = () => {
    setMedalsOpen(false);
    if (pausedByModalRef.current) {
      pausedByModalRef.current = false;
      setGameState('PLAYING');
    }
  };

  const handleOpenWallet = () => {
    const refreshed = ensureDailyReset(walletRef.current);
    walletRef.current = refreshed;
    setWallet(refreshed);
    if (gameState === 'PLAYING') {
      pausedByModalRef.current = true;
      setGameState('PAUSED');
    } else {
      pausedByModalRef.current = false;
    }
    setWalletOpen(true);
  };

  const handleCloseWallet = () => {
    setWalletOpen(false);
    if (pausedByModalRef.current) {
      pausedByModalRef.current = false;
      setGameState('PLAYING');
    }
  };

  const handleBuyLife = () => {
    soundEngine.unlock();
    const res = buyOneLife(walletRef.current);
    walletRef.current = res.nextState;
    setWallet(res.nextState);
    if (res.ok) {
      soundEngine.playPickup();
      setStartError(null);
      if (gameState === 'PAUSED' || gameState === 'PLAYING') {
        canvasHandleRef.current?.setLives(res.nextState.lives);
      }
    }
    return { ok: res.ok, message: res.message };
  };

  const handleRedeemCode = (amount: string, code: string) => {
    soundEngine.unlock();
    const res = redeemCoinCode(walletRef.current, amount, code);
    walletRef.current = res.nextState;
    setWallet(res.nextState);
    if (res.ok) {
      soundEngine.playGoldenCatch();
      setStartError(null);
    }
    return { ok: res.ok, message: res.message };
  };

  const handleResetAchievements = () => {
    const fresh = resetAchievementsState();
    achievementsStateRef.current = fresh;
    setAchievementsState(fresh);
    setRunUnlockedMedals([]);
  };

  const unlockedCount = ACHIEVEMENTS.filter((a) =>
    Boolean(achievementsState.unlocked[a.id])
  ).length;

  const displayedLives = gameState === 'PLAYING' ? hud.lives : wallet.lives;
  const canAffordStart = wallet.coins >= GAME_ENTRY_COST && wallet.lives > 0;

  return (
    <div className="min-h-screen bg-[#18211A] text-[#F7F4EC] flex flex-col items-center justify-between px-3 py-3 sm:px-6 sm:py-4 select-none">
      {/* Unobtrusive Top HUD Bar (always sits cleanly above the courtyard) */}
      <header className="w-full max-w-[1040px] flex flex-wrap items-center justify-between gap-3 bg-[#222E24] border border-[#364739] rounded-xl px-4 py-2.5 shadow-lg">
        {/* Brand + Score cluster */}
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2 shrink-0">
            <Cat className="w-5 h-5 text-amber-400" aria-hidden="true" />
            <h1 className="font-display text-xl sm:text-2xl tracking-wide text-[#F7F4EC] whitespace-nowrap">
              گربه زبل
            </h1>
          </div>

          <div className="h-5 w-px bg-[#394B3C] hidden sm:block" aria-hidden="true" />

          {/* Clean unboxed numeric stats */}
          <div className="flex items-center gap-3.5 text-sm tabular-nums">
            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <Coins className="w-3.5 h-3.5 text-amber-400 self-center" aria-hidden="true" />
              <span className="text-[#A8B7A9] text-xs">سکه</span>
              <span className="font-bold text-base text-amber-300">
                {formatPersianScore(wallet.coins)}
              </span>
            </div>

            <span className="text-[#4B5F4E]" aria-hidden="true">·</span>

            <div className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[#A8B7A9] text-xs">امتیاز</span>
              <span className="font-bold text-base text-[#F7F4EC]">
                {formatPersianScore(hud.score)}
              </span>
            </div>

            <span className="text-[#4B5F4E] hidden sm:inline" aria-hidden="true">·</span>

            <div className="hidden sm:flex items-baseline gap-1.5 whitespace-nowrap">
              <Trophy className="w-3.5 h-3.5 text-amber-400 self-center" aria-hidden="true" />
              <span className="text-[#A8B7A9] text-xs">رکورد</span>
              <span className="font-semibold text-sm text-[#E2E8E0]">
                {formatPersianScore(hud.highScore)}
              </span>
            </div>

            <span className="text-[#4B5F4E] hidden lg:inline" aria-hidden="true">·</span>

            <div className="hidden lg:flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="text-[#A8B7A9] text-xs">مرحله</span>
              <span className="font-semibold text-sm text-[#E2E8E0]">
                {toPersianDigits(hud.wave)}
              </span>
            </div>
          </div>
        </div>

        {/* Status & Controls cluster */}
        <div className="flex items-center gap-3 sm:gap-4">
          {/* Dog Alert Status (icon + explicit text, non-hue-only) */}
          {(hud.dogWarningActive || hud.dogChasingActive) && gameState === 'PLAYING' && (
            <div
              role="status"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap border ${
                hud.dogChasingActive
                  ? 'bg-red-950/90 border-red-500/70 text-red-200'
                  : 'bg-amber-950/90 border-amber-500/70 text-amber-200'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {hud.dogChasingActive ? 'هاپوی هار دنبالته!' : 'هشدار! هاپو داره میاد'}
              </span>
            </div>
          )}

          {/* Temporary Abilities Status (icon + explicit Persian label + countdown) */}
          {hud.speedBoostTimer > 0 && gameState === 'PLAYING' && (
            <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-950/85 border border-emerald-500/60 text-emerald-200 text-xs font-bold tabular-nums whitespace-nowrap">
              <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>سرعت {toPersianDigits(hud.speedBoostTimer.toFixed(1))}ث</span>
            </div>
          )}

          {hud.doubleScoreTimer > 0 && gameState === 'PLAYING' && (
            <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-950/85 border border-amber-500/60 text-amber-200 text-xs font-bold tabular-nums whitespace-nowrap">
              <Star className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>امتیاز ×۲ ({toPersianDigits(hud.doubleScoreTimer.toFixed(1))}ث)</span>
            </div>
          )}

          {/* Combo text */}
          {hud.combo > 1 && gameState === 'PLAYING' && (
            <div className="text-xs sm:text-sm font-bold text-amber-300 tabular-nums whitespace-nowrap">
              کمبو ×{toPersianDigits(Math.min(hud.combo, 5))}
            </div>
          )}

          {/* Daily Lives with heart icons + explicit numeric count */}
          <div
            className="flex items-center gap-1.5 whitespace-nowrap"
            aria-label={`جان باقی‌مانده امروز: ${toPersianDigits(displayedLives)} از ${toPersianDigits(DAILY_MAX_LIVES)}`}
          >
            <div className="flex items-center gap-0.5">
              {Array.from({ length: DAILY_MAX_LIVES }).map((_, i) => (
                <Heart
                  key={i}
                  className={`w-4 h-4 transition-transform duration-150 ${
                    i < displayedLives
                      ? 'text-rose-500 fill-rose-500 scale-100'
                      : 'text-[#445547] scale-90'
                  }`}
                  aria-hidden="true"
                />
              ))}
            </div>
            <span className="text-xs font-semibold text-[#CBD5CB] tabular-nums">
              {toPersianDigits(displayedLives)}/{toPersianDigits(DAILY_MAX_LIVES)}
            </span>
          </div>

          {/* Dash readiness button (clickable for mouse/touch + reflects Spacebar cooldown) */}
          {gameState === 'PLAYING' && (
            <button
              type="button"
              onClick={() => canvasHandleRef.current?.triggerDash()}
              disabled={hud.dashReadyRatio < 1}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                hud.dashReadyRatio >= 1
                  ? 'bg-amber-600 hover:bg-amber-500 text-white cursor-pointer'
                  : 'bg-[#2C3B2F] text-[#8EA090] cursor-not-allowed'
              }`}
              title="پرش سریع (Space)"
            >
              <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {hud.dashReadyRatio >= 1
                  ? 'پرش آماده'
                  : `${toPersianDigits(Math.round(hud.dashReadyRatio * 100))}%`}
              </span>
            </button>
          )}

          {/* Wallet & Shop Button */}
          <button
            type="button"
            onClick={handleOpenWallet}
            aria-label="کیف سکه و خرید جان"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2B3A2E] hover:bg-[#374A3B] text-[#F7F4EC] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer"
          >
            <Coins className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>کیف سکه</span>
          </button>

          {/* Medals & Achievements Button */}
          <button
            type="button"
            onClick={handleOpenMedals}
            aria-label="مدال‌های افتخار"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2B3A2E] hover:bg-[#374A3B] text-[#F7F4EC] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[38px] tabular-nums cursor-pointer"
          >
            <Award className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>مدال‌ها</span>
            <span className="text-[#A8B7A9]">
              {toPersianDigits(unlockedCount)}/{toPersianDigits(ACHIEVEMENTS.length)}
            </span>
          </button>

          {/* Audio Mute */}
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'روشن کردن صدا' : 'قطع صدا'}
            className="p-2 rounded-lg bg-[#2B3A2E] hover:bg-[#374A3B] text-[#DCE4DC] transition-colors min-w-[38px] min-h-[38px] flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {/* Pause / Resume */}
          {(gameState === 'PLAYING' || gameState === 'PAUSED') && (
            <button
              type="button"
              onClick={handleTogglePause}
              aria-label={gameState === 'PAUSED' ? 'ادامه بازی' : 'توقف بازی'}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2B3A2E] hover:bg-[#374A3B] text-[#F7F4EC] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer"
            >
              {gameState === 'PAUSED' ? (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ادامه</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>توقف</span>
                </>
              )}
            </button>
          )}
        </div>
      </header>

      {/* Main Courtyard Playfield */}
      <main className="relative w-full max-w-[1040px] flex-1 flex items-center justify-center my-2.5 min-h-0">
        <GameCanvas
          gameState={gameState}
          difficulty={difficulty}
          onHudUpdate={handleHudUpdate}
          onGameOver={handleGameOver}
          onTogglePause={handleTogglePause}
          canvasRefHandle={canvasHandleRef}
        />

        {/* Non-blocking Achievement Unlock Toast */}
        {toastMedal && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#1C261E]/95 border border-amber-400/70 shadow-2xl"
          >
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 flex items-center justify-center shrink-0">
              {getMedalIcon(toastMedal.id, 'w-5 h-5')}
            </div>
            <div className="text-right">
              <div className="text-[11px] font-semibold text-amber-300">
                مدال افتخار جدید · {toastMedal.tierLabel}
              </div>
              <div className="text-sm font-bold text-[#F7F4EC] whitespace-nowrap">
                {toastMedal.title}
              </div>
            </div>
          </div>
        )}

        {/* TITLE MENU OVERLAY */}
        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 flex items-center justify-center p-3 sm:p-6 bg-[#111913]/75 backdrop-blur-sm rounded-xl">
            <div className="w-full max-w-[780px] bg-[#222D24] border border-[#3A4C3D] rounded-2xl shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
              {/* Illustration Column */}
              <div className="md:col-span-5 relative bg-[#2A392C] min-h-[190px] md:min-h-full">
                {!emblemError ? (
                  <img
                    src={EMBLEM_IMAGE_PATH}
                    alt="گربه زبل در حال شکار موش در حیاط و هاپوی هار پشت نرده"
                    referrerPolicy="no-referrer"
                    onError={() => setEmblemError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-gradient-to-br from-[#354F38] to-[#213023] text-center">
                    <Cat className="w-16 h-16 text-amber-400 mb-3" />
                    <span className="font-display text-2xl text-[#F7F4EC]">گربه زبل</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#19221A]/80 via-transparent to-transparent md:bg-gradient-to-l md:from-[#222D24]/70 md:via-transparent md:to-transparent pointer-events-none" />
              </div>

              {/* Menu Content Column */}
              <div className="md:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-5">
                <div>
                  <h2 className="font-display text-3xl sm:text-4xl text-[#F7F4EC] leading-tight">
                    شکار موش و فرار از هاپوی هار
                  </h2>
                  <p className="mt-2 text-sm text-[#B8C6B9] leading-relaxed">
                    تو حیاط آفتابی دنبال موش‌ها بدو، با شکار پی‌درپی کمبو بساز و حواست به هاپوی هاری که هر از گاهی از در باغچه می‌پره تو باشه!
                  </p>
                </div>

                {/* Rules Breakdown */}
                <div className="space-y-2 text-xs sm:text-sm text-[#DCE5DC] border-y border-[#344537] py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#9DB09F]">ورود به بازی و سکه موش‌ها</span>
                    <span className="font-medium text-amber-300 tabular-nums">
                      شروع ۲۵ سکه · هر موش ۱ تا ۴ سکه
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#9DB09F]">موش‌های جایزه‌دار</span>
                    <span className="font-medium text-emerald-300">سبز: ۳ سکه + سرعت · طلایی: ۴ سکه + امتیاز ×۲</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#9DB09F]">جان روزانه و هاپوی هار</span>
                    <span className="font-medium text-rose-300 tabular-nums">
                      روزی ۳ جان · فرار ۰ سکه · خرید جان ۲۵ سکه
                    </span>
                  </div>
                </div>

                {/* Difficulty Selector */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#A8B7A9]">
                    <span>درجه سختی</span>
                    <span>{DIFFICULTY_CONFIGS[difficulty].description}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 p-1 bg-[#19221A] rounded-xl border border-[#314134]">
                    {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => {
                      const active = difficulty === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDifficulty(d)}
                          className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[#EA580C] text-white shadow-sm'
                              : 'text-[#B2C2B3] hover:text-white'
                          }`}
                        >
                          {DIFFICULTY_CONFIGS[d].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Start Error / Gate Notice */}
                {(startError || !canAffordStart) && (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-rose-950/80 border border-rose-500/60 text-xs text-rose-200">
                    <span>
                      {startError ??
                        (wallet.lives <= 0
                          ? 'جان امروز شما تمام شده است. برای بازی یک جان بخرید.'
                          : 'برای شروع بازی به ۲۵ سکه نیاز دارید.')}
                    </span>
                    <button
                      type="button"
                      onClick={handleOpenWallet}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      کیف سکه
                    </button>
                  </div>
                )}

                {/* Primary CTA Row */}
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => startGame(difficulty)}
                    className={`flex-1 py-3 px-6 rounded-xl font-bold text-base transition-all shadow-lg flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer min-h-[46px] tabular-nums ${
                      canAffordStart
                        ? 'bg-[#EA580C] hover:bg-[#DC4E07] active:scale-[0.99] text-white'
                        : 'bg-[#344336] hover:bg-[#3E5040] text-[#D8E2D8]'
                    }`}
                  >
                    <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                    <span>شروع بازی ({toPersianDigits(GAME_ENTRY_COST)} سکه)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenWallet}
                    className="py-3 px-4 rounded-xl bg-[#2B3A2E] hover:bg-[#374A3B] text-amber-300 font-semibold text-sm transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[46px]"
                  >
                    <Coins className="w-4 h-4" aria-hidden="true" />
                    <span>کد سکه / خرید جان</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PAUSED OVERLAY */}
        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 flex items-center justify-center p-4 bg-[#111913]/75 backdrop-blur-sm rounded-xl">
            <div className="w-full max-w-[380px] bg-[#222D24] border border-[#3A4C3D] rounded-2xl p-6 shadow-2xl text-center space-y-5">
              <div>
                <h2 className="font-display text-3xl text-[#F7F4EC]">بازی متوقف شد</h2>
                <p className="mt-1 text-sm text-[#A8B7A9]">
                  گربه کمی استراحت می‌کنه؛ هر وقت آماده بودی ادامه بده.
                </p>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="w-full py-2.5 px-5 rounded-xl bg-[#EA580C] hover:bg-[#DC4E07] text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>ادامه بازی</span>
                </button>

                <button
                  type="button"
                  onClick={() => startGame(difficulty)}
                  className="w-full py-2.5 px-5 rounded-xl bg-[#2E3C30] hover:bg-[#3A4C3D] text-[#F7F4EC] font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer min-h-[44px] tabular-nums"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>شروع دوباره ({toPersianDigits(GAME_ENTRY_COST)} سکه)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setGameState('TITLE_MENU')}
                  className="w-full py-2 px-5 rounded-xl text-[#A8B7A9] hover:text-white text-xs font-medium transition-colors cursor-pointer min-h-[40px]"
                >
                  بازگشت به منوی اصلی
                </button>
              </div>
            </div>
          </div>
        )}

        {/* GAME OVER MODAL */}
        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 flex items-center justify-center p-4 bg-[#111913]/80 backdrop-blur-sm rounded-xl">
            <div className="w-full max-w-[440px] bg-[#222D24] border border-[#3A4C3D] rounded-2xl p-6 sm:p-7 shadow-2xl text-center space-y-5">
              <div>
                {hud.isNewRecord && (
                  <p className="text-xs font-bold text-amber-400 mb-1">
                    رکورد جدید ثبت شد!
                  </p>
                )}
                <h2 className="font-display text-3xl sm:text-4xl text-[#F7F4EC]">
                  هاپو گربه رو گرفت!
                </h2>
                <p className="mt-1.5 text-sm text-[#A8B7A9]">
                  امتیاز نهایی شما در این دست
                </p>
                <div className="mt-2 font-display text-5xl text-amber-400 tabular-nums">
                  {formatPersianScore(hud.score)}
                </div>
              </div>

              {/* Clean tabular match breakdown */}
              <div className="grid grid-cols-4 gap-2 border-y border-[#344537] py-4 tabular-nums">
                <div>
                  <div className="text-xs text-[#9DB09F]">موش‌ها</div>
                  <div className="mt-1 text-lg font-bold text-[#F7F4EC]">
                    {toPersianDigits(hud.miceCaught)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#9DB09F]">سکه کسب‌شده</div>
                  <div className="mt-1 text-lg font-bold text-amber-300">
                    +{toPersianDigits(hud.coinsEarnedRun)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#9DB09F]">فرار از هاپو</div>
                  <div className="mt-1 text-lg font-bold text-emerald-400">
                    {toPersianDigits(hud.dogsEscaped)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#9DB09F]">بهترین کمبو</div>
                  <div className="mt-1 text-lg font-bold text-[#F7F4EC]">
                    ×{toPersianDigits(Math.max(1, Math.min(hud.maxCombo, 5)))}
                  </div>
                </div>
              </div>

              {/* Newly Earned Medals in this Run */}
              {runUnlockedMedals.length > 0 && (
                <div className="text-right space-y-2 border-b border-[#344537] pb-4">
                  <div className="text-xs font-semibold text-amber-300">
                    مدال‌های جدید این دست
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {runUnlockedMedals.map((medal) => (
                      <div
                        key={medal.id}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#28362B] border border-amber-400/40 text-xs font-semibold text-[#F7F4EC]"
                      >
                        <span className="text-amber-300">
                          {getMedalIcon(medal.id, 'w-3.5 h-3.5')}
                        </span>
                        <span>{medal.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(startError || !canAffordStart) && (
                <div className="text-xs text-rose-200 bg-rose-950/75 border border-rose-500/50 rounded-xl px-3.5 py-2.5">
                  {startError ??
                    (wallet.lives <= 0
                      ? 'جان امروز شما تمام شده است. برای بازی دوباره، از کیف سکه جان بخرید.'
                      : 'موجودی سکه شما کمتر از ۲۵ است. با کیف سکه می‌توانید سکه دریافت کنید.')}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => startGame(difficulty)}
                  className={`flex-1 py-3 px-4 rounded-xl font-bold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer min-h-[44px] tabular-nums ${
                    canAffordStart
                      ? 'bg-[#EA580C] hover:bg-[#DC4E07] text-white'
                      : 'bg-[#344336] hover:bg-[#3E5040] text-[#D8E2D8]'
                  }`}
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>بازی دوباره ({toPersianDigits(GAME_ENTRY_COST)} سکه)</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenWallet}
                  className="py-3 px-4 rounded-xl bg-[#2E3C30] hover:bg-[#3A4C3D] text-amber-300 font-semibold text-sm transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[44px]"
                >
                  <Coins className="w-4 h-4" aria-hidden="true" />
                  <span>کیف سکه</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGameState('TITLE_MENU')}
                  className="py-3 px-4 rounded-xl bg-[#2E3C30] hover:bg-[#3A4C3D] text-[#F7F4EC] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer min-h-[44px]"
                >
                  منوی اصلی
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <MedalsModal
        open={medalsOpen}
        progressState={achievementsState}
        currentRun={
          gameState !== 'TITLE_MENU'
            ? {
                score: hud.score,
                miceCaught: hud.miceCaught,
                dogsEscaped: hud.dogsEscaped,
                maxCombo: hud.maxCombo,
                wave: hud.wave,
                difficulty,
                rewardMiceRun: hud.rewardMiceCaught,
              }
            : undefined
        }
        onClose={handleCloseMedals}
        onResetAchievements={handleResetAchievements}
      />

      <WalletModal
        open={walletOpen}
        wallet={wallet}
        onClose={handleCloseWallet}
        onBuyLife={handleBuyLife}
        onRedeemCode={handleRedeemCode}
      />

      {/* Quiet Controls Hint Footer */}
      <footer className="w-full max-w-[1040px] flex flex-wrap items-center justify-between gap-2 text-xs text-[#8CA08E] px-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span>موش عادی: ۱ سکه</span>
          <span aria-hidden="true">·</span>
          <span>موش تندرو: ۲ سکه</span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-300/95">موش سرعتی جایزه‌دار: ۳ سکه</span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-300/95">موش طلایی: ۴ سکه</span>
          <span aria-hidden="true">·</span>
          <span>فرار از هاپو: ۰ سکه</span>
        </div>
        <div className="hidden sm:flex items-center gap-2">
          <span>حرکت: WASD یا جهت‌دار</span>
          <span aria-hidden="true">·</span>
          <span>پرش: Space</span>
          <span aria-hidden="true">·</span>
          <span>توقف: P</span>
        </div>
      </footer>
    </div>
  );
}
