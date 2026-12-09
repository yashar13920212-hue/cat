import { useState } from 'react';
import {
  Award,
  Crown,
  Flame,
  Footprints,
  Lock,
  Medal,
  Shield,
  Star,
  X,
  Zap,
} from 'lucide-react';
import {
  AchievementDefinition,
  AchievementId,
  AchievementProgressState,
  MedalTier,
  RunProgressInput,
} from '../types/achievements';
import { ACHIEVEMENTS, getAchievementCurrentProgress } from '../utils/achievements';
import { formatPersianScore, toPersianDigits } from '../utils/persian';

interface MedalsModalProps {
  open: boolean;
  progressState: AchievementProgressState;
  currentRun?: RunProgressInput;
  onClose: () => void;
  onResetAchievements: () => void;
}

export function getMedalIcon(id: AchievementId, className: string) {
  switch (id) {
    case 'first_catch':
      return <Award className={className} aria-hidden="true" />;
    case 'combo_master':
      return <Flame className={className} aria-hidden="true" />;
    case 'speed_collector':
      return <Zap className={className} aria-hidden="true" />;
    case 'pro_hunter':
      return <Medal className={className} aria-hidden="true" />;
    case 'great_escape':
      return <Footprints className={className} aria-hidden="true" />;
    case 'golden_paw':
      return <Star className={className} aria-hidden="true" />;
    case 'veteran_hunter':
      return <Crown className={className} aria-hidden="true" />;
    case 'iron_cat':
      return <Shield className={className} aria-hidden="true" />;
  }
}

function getTierStyles(tier: MedalTier, unlocked: boolean) {
  if (!unlocked) {
    return {
      iconBox: 'bg-[#1B241C] text-[#697B6B] border-[#2E3C30]',
      tierText: 'text-[#849686]',
      barFill: 'bg-[#4E6350]',
    };
  }
  switch (tier) {
    case 'gold':
      return {
        iconBox: 'bg-amber-500/15 text-amber-300 border-amber-400/50',
        tierText: 'text-amber-300',
        barFill: 'bg-amber-400',
      };
    case 'silver':
      return {
        iconBox: 'bg-slate-300/15 text-slate-200 border-slate-300/45',
        tierText: 'text-slate-200',
        barFill: 'bg-slate-300',
      };
    case 'bronze':
      return {
        iconBox: 'bg-orange-500/15 text-orange-300 border-orange-400/45',
        tierText: 'text-orange-300',
        barFill: 'bg-orange-400',
      };
  }
}

export function MedalsModal({
  open,
  progressState,
  currentRun,
  onClose,
  onResetAchievements,
}: MedalsModalProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  if (!open) return null;

  const unlockedCount = ACHIEVEMENTS.filter((a) => Boolean(progressState.unlocked[a.id])).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="medals-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#0F1610]/80 backdrop-blur-sm"
    >
      <div className="w-full max-w-[780px] max-h-[90vh] flex flex-col bg-[#222D24] border border-[#3A4C3D] rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#334335]">
          <div>
            <h2 id="medals-modal-title" className="font-display text-2xl sm:text-3xl text-[#F7F4EC]">
              مدال‌های افتخار و دستاوردها
            </h2>
            <p className="text-xs sm:text-sm text-[#A8B7A9] mt-0.5 tabular-nums">
              {toPersianDigits(unlockedCount)} از {toPersianDigits(ACHIEVEMENTS.length)} مدال کسب شده
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmingReset(false);
              onClose();
            }}
            aria-label="بستن پنجره مدال‌ها"
            className="p-2 rounded-lg bg-[#2B3A2E] hover:bg-[#384B3B] text-[#E5ECE5] transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Lifetime Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 py-3.5 bg-[#1B251D] border-b border-[#304032] tabular-nums">
          <div>
            <div className="text-xs text-[#91A393]">کل موش‌های شکارشده</div>
            <div className="text-base font-bold text-[#F7F4EC] mt-0.5">
              {formatPersianScore(progressState.lifetime.totalMiceCaught)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#91A393]">کل فرار از هاپو</div>
            <div className="text-base font-bold text-emerald-300 mt-0.5">
              {formatPersianScore(progressState.lifetime.totalDogsEscaped)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#91A393]">موش‌های جایزه‌دار</div>
            <div className="text-base font-bold text-amber-300 mt-0.5">
              {formatPersianScore(progressState.lifetime.totalRewardMice)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#91A393]">بالاترین امتیاز</div>
            <div className="text-base font-bold text-[#F7F4EC] mt-0.5">
              {formatPersianScore(progressState.lifetime.bestScore)}
            </div>
          </div>
        </div>

        {/* Medals Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {ACHIEVEMENTS.map((def: AchievementDefinition) => {
              const unlockedAt = progressState.unlocked[def.id];
              const isUnlocked = Boolean(unlockedAt);
              const current = getAchievementCurrentProgress(def, progressState, currentRun);
              const pct = Math.min(100, Math.round((current / def.target) * 100));
              const styles = getTierStyles(def.tier, isUnlocked);

              return (
                <div
                  key={def.id}
                  className={`flex items-start gap-3.5 p-4 rounded-xl border transition-colors ${
                    isUnlocked
                      ? 'bg-[#28352A] border-[#445947]'
                      : 'bg-[#1D271F] border-[#2E3C30]'
                  }`}
                >
                  <div
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${styles.iconBox}`}
                  >
                    {isUnlocked ? (
                      getMedalIcon(def.id, 'w-5 h-5')
                    ) : (
                      <Lock className="w-4 h-4 opacity-70" aria-hidden="true" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3
                        className={`text-sm font-bold truncate ${
                          isUnlocked ? 'text-[#F7F4EC]' : 'text-[#A6B5A7]'
                        }`}
                      >
                        {def.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs mt-0.5 tabular-nums">
                      <span className={`font-medium ${styles.tierText}`}>
                        مدال {def.tierLabel}
                      </span>
                      <span className="text-[#566958]" aria-hidden="true">·</span>
                      <span className={isUnlocked ? 'text-emerald-300' : 'text-[#879989]'}>
                        {isUnlocked
                          ? 'کسب شده'
                          : `${toPersianDigits(current)} از ${toPersianDigits(def.target)} ${def.unitLabel}`}
                      </span>
                    </div>

                    <p className="text-xs text-[#9BB09D] mt-1.5 leading-relaxed">
                      {def.description}
                    </p>

                    <div className="mt-2.5 h-1.5 w-full bg-[#151D17] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${styles.barFill}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-[#334335] bg-[#1E2820]">
          {!confirmingReset ? (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="text-xs text-[#8FA191] hover:text-rose-300 transition-colors cursor-pointer py-1.5"
            >
              بازنشانی مدال‌ها و آمار
            </button>
          ) : (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-rose-300">همه مدال‌ها پاک شوند؟</span>
              <button
                type="button"
                onClick={() => {
                  onResetAchievements();
                  setConfirmingReset(false);
                }}
                className="px-2.5 py-1 rounded-md bg-rose-700 hover:bg-rose-600 text-white font-semibold cursor-pointer"
              >
                بله، پاک کن
              </button>
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="px-2.5 py-1 rounded-md bg-[#2D3B2F] hover:bg-[#3A4C3D] text-[#DCE4DC] cursor-pointer"
              >
                انصراف
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setConfirmingReset(false);
              onClose();
            }}
            className="px-5 py-2 rounded-lg bg-[#EA580C] hover:bg-[#DC4E07] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer min-h-[38px]"
          >
            بستن
          </button>
        </div>
      </div>
    </div>
  );
}
