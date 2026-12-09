import React, { useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Heart,
  KeyRound,
  ShoppingBag,
  X,
  AlertCircle,
} from 'lucide-react';
import { formatPersianScore, toPersianDigits } from '../utils/persian';
import {
  DAILY_MAX_LIVES,
  GAME_ENTRY_COST,
  LIFE_PURCHASE_COST,
  WalletState,
} from '../utils/wallet';

interface WalletModalProps {
  open: boolean;
  wallet: WalletState;
  onClose: () => void;
  onBuyLife: () => { ok: boolean; message: string };
  onRedeemCode: (amount: string, code: string) => { ok: boolean; message: string };
}

export const WalletModal: React.FC<WalletModalProps> = ({
  open,
  wallet,
  onClose,
  onBuyLife,
  onRedeemCode,
}) => {
  const [amountInput, setAmountInput] = useState('50');
  const [codeInput, setCodeInput] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  if (!open) return null;

  const handleBuy = () => {
    const res = onBuyLife();
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleRedeem = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onRedeemCode(amountInput, codeInput);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setCodeInput('');
    }
  };

  const canBuyLife = wallet.lives < DAILY_MAX_LIVES && wallet.coins >= LIFE_PURCHASE_COST;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#0F1610]/80 backdrop-blur-sm"
    >
      <div className="w-full max-w-[620px] max-h-[90vh] flex flex-col bg-[#222D24] border border-[#3A4C3D] rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#334335]">
          <div>
            <h2 id="wallet-modal-title" className="font-display text-2xl sm:text-3xl text-[#F7F4EC]">
              کیف سکه و خرید جان
            </h2>
            <p className="text-xs sm:text-sm text-[#A8B7A9] mt-0.5">
              تمامی سکه‌ها، جان‌های روزانه و آمار روی مرورگر شما ذخیره می‌شوند
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              onClose();
            }}
            aria-label="بستن کیف سکه"
            className="p-2 rounded-lg bg-[#2B3A2E] hover:bg-[#384B3B] text-[#E5ECE5] transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Browser Wallet & Daily Lives Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-[#1A241C] border border-[#304032] tabular-nums">
            <div>
              <div className="text-xs text-[#91A393]">موجودی فعلی</div>
              <div className="mt-1 flex items-center gap-1.5 text-lg font-bold text-amber-300">
                <Coins className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{formatPersianScore(wallet.coins)}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#91A393]">جان باقی‌مانده امروز</div>
              <div className="mt-1 flex items-center gap-1.5 text-lg font-bold text-rose-400">
                <Heart className="w-4 h-4 fill-rose-500 shrink-0" aria-hidden="true" />
                <span>
                  {toPersianDigits(wallet.lives)}/{toPersianDigits(DAILY_MAX_LIVES)}
                </span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[#91A393]">کل سکه دریافتی</div>
              <div className="mt-1 text-base font-bold text-[#F7F4EC]">
                {formatPersianScore(wallet.totalCoinsEarned)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#91A393]">جان‌های خریده‌شده</div>
              <div className="mt-1 text-base font-bold text-emerald-300">
                {toPersianDigits(wallet.totalLivesPurchased)}
              </div>
            </div>
          </div>

          {/* Feedback banner */}
          {feedback && (
            <div
              role="status"
              className={`flex items-center gap-2 px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium ${
                feedback.ok
                  ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'
                  : 'bg-rose-950/80 border-rose-500/60 text-rose-200'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Section 1: Buy Daily Life */}
          <div className="p-4 rounded-xl bg-[#263328] border border-[#364739] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#F7F4EC] flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-rose-400" aria-hidden="true" />
                  <span>خرید جان اضافی</span>
                </h3>
                <p className="text-xs text-[#A8B7A9] mt-1 leading-relaxed">
                  هر روز کلاً {toPersianDigits(DAILY_MAX_LIVES)} جان دارید و با شروع بازی جدید تمدید نمی‌شوند. هر دست بازی {toPersianDigits(GAME_ENTRY_COST)} سکه و هر جان اضافه {toPersianDigits(LIFE_PURCHASE_COST)} سکه است.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-1.5">
                {Array.from({ length: DAILY_MAX_LIVES }).map((_, idx) => (
                  <Heart
                    key={idx}
                    className={`w-5 h-5 ${
                      idx < wallet.lives
                        ? 'text-rose-500 fill-rose-500'
                        : 'text-[#445547]'
                    }`}
                    aria-hidden="true"
                  />
                ))}
                <span className="text-xs text-[#CBD5CB] mr-1 tabular-nums">
                  {toPersianDigits(wallet.lives)} از {toPersianDigits(DAILY_MAX_LIVES)} جان
                </span>
              </div>

              <button
                type="button"
                onClick={handleBuy}
                disabled={!canBuyLife}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap min-h-[40px] flex items-center gap-2 ${
                  canBuyLife
                    ? 'bg-[#EA580C] hover:bg-[#DC4E07] text-white cursor-pointer'
                    : 'bg-[#1D271F] text-[#7A8C7C] cursor-not-allowed'
                }`}
              >
                <Heart className="w-4 h-4" aria-hidden="true" />
                <span>
                  {wallet.lives >= DAILY_MAX_LIVES
                    ? 'جان کامل است'
                    : `خرید ۱ جان (${toPersianDigits(LIFE_PURCHASE_COST)} سکه)`}
                </span>
              </button>
            </div>
          </div>

          {/* Section 2: Redeem Coins by Code */}
          <form
            onSubmit={handleRedeem}
            className="p-4 rounded-xl bg-[#263328] border border-[#364739] space-y-3.5"
          >
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#F7F4EC] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span>دریافت سکه با کد</span>
              </h3>
              <p className="text-xs text-[#A8B7A9] mt-1">
                مقدار سکه مورد نیاز و کد معتبر را وارد کنید تا سکه بلافاصله به حساب مرورگر شما اضافه شود.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="redeem-amount"
                  className="block text-xs font-medium text-[#CBD5CB] mb-1.5"
                >
                  مقدار سکه مورد نیاز
                </label>
                <input
                  id="redeem-amount"
                  type="text"
                  inputMode="numeric"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="مثلاً ۵۰"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#172018] border border-[#364739] focus:border-amber-400 focus:outline-none text-sm text-[#F7F4EC] tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="redeem-code"
                  className="block text-xs font-medium text-[#CBD5CB] mb-1.5"
                >
                  کد دریافت سکه
                </label>
                <input
                  id="redeem-code"
                  type="text"
                  dir="ltr"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="کد سکه را وارد کنید"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#172018] border border-[#364739] focus:border-amber-400 focus:outline-none text-sm text-[#F7F4EC] text-left font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer min-h-[42px] flex items-center gap-2"
              >
                <Coins className="w-4 h-4" aria-hidden="true" />
                <span>دریافت سکه</span>
              </button>
            </div>
          </form>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-5 py-3.5 border-t border-[#334335] bg-[#1E2820]">
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              onClose();
            }}
            className="px-5 py-2 rounded-lg bg-[#2E3C30] hover:bg-[#3A4C3D] text-[#F7F4EC] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[38px]"
          >
            بستن
          </button>
        </div>
      </div>
    </div>
  );
};
