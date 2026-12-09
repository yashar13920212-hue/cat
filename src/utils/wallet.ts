import { toEnglishDigits } from './persian';

export const GAME_ENTRY_COST = 25;
export const LIFE_PURCHASE_COST = 25;
export const DAILY_MAX_LIVES = 3;
export const REDEEM_SECRET_CODE = '38671121@Yb';

const WALLET_STORAGE_KEY = 'cat_mouse_wallet_v1';

export interface WalletState {
  coins: number;
  lives: number;
  lastResetDate: string;
  totalCoinsEarned: number;
  totalCoinsSpent: number;
  totalLivesPurchased: number;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadWalletState(): WalletState {
  const today = getTodayDateKey();
  const fallback: WalletState = {
    coins: 25,
    lives: DAILY_MAX_LIVES,
    lastResetDate: today,
    totalCoinsEarned: 0,
    totalCoinsSpent: 0,
    totalLivesPurchased: 0,
  };

  try {
    const raw = localStorage.getItem(WALLET_STORAGE_KEY);
    if (!raw) {
      saveWalletState(fallback);
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<WalletState>;
    let lives =
      typeof parsed.lives === 'number' && Number.isFinite(parsed.lives)
        ? Math.max(0, Math.min(DAILY_MAX_LIVES, Math.floor(parsed.lives)))
        : DAILY_MAX_LIVES;

    const lastResetDate = typeof parsed.lastResetDate === 'string' ? parsed.lastResetDate : today;

    // Daily reset: once per calendar day, replenish lives back to 3
    if (lastResetDate !== today) {
      lives = DAILY_MAX_LIVES;
    }

    const state: WalletState = {
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
          ? Math.max(0, Math.floor(parsed.coins))
          : 25,
      lives,
      lastResetDate: today,
      totalCoinsEarned:
        typeof parsed.totalCoinsEarned === 'number' && Number.isFinite(parsed.totalCoinsEarned)
          ? Math.max(0, Math.floor(parsed.totalCoinsEarned))
          : 0,
      totalCoinsSpent:
        typeof parsed.totalCoinsSpent === 'number' && Number.isFinite(parsed.totalCoinsSpent)
          ? Math.max(0, Math.floor(parsed.totalCoinsSpent))
          : 0,
      totalLivesPurchased:
        typeof parsed.totalLivesPurchased === 'number' &&
        Number.isFinite(parsed.totalLivesPurchased)
          ? Math.max(0, Math.floor(parsed.totalLivesPurchased))
          : 0,
    };

    if (lastResetDate !== today) {
      saveWalletState(state);
    }

    return state;
  } catch {
    return fallback;
  }
}

export function saveWalletState(state: WalletState): void {
  try {
    localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function spendCoinsForStart(state: WalletState): {
  ok: boolean;
  nextState: WalletState;
  error?: string;
} {
  const refreshed = ensureDailyReset(state);
  if (refreshed.lives <= 0) {
    return {
      ok: false,
      nextState: refreshed,
      error: 'جان امروز شما تمام شده است! برای بازی جدید یک جان بخرید.',
    };
  }
  if (refreshed.coins < GAME_ENTRY_COST) {
    return {
      ok: false,
      nextState: refreshed,
      error: 'برای شروع بازی به ۲۵ سکه نیاز دارید.',
    };
  }

  const nextState: WalletState = {
    ...refreshed,
    coins: refreshed.coins - GAME_ENTRY_COST,
    totalCoinsSpent: refreshed.totalCoinsSpent + GAME_ENTRY_COST,
  };
  saveWalletState(nextState);
  return { ok: true, nextState };
}

export function ensureDailyReset(state: WalletState): WalletState {
  const today = getTodayDateKey();
  if (state.lastResetDate === today) return state;
  const nextState: WalletState = {
    ...state,
    lives: DAILY_MAX_LIVES,
    lastResetDate: today,
  };
  saveWalletState(nextState);
  return nextState;
}

export function buyOneLife(state: WalletState): {
  ok: boolean;
  nextState: WalletState;
  message: string;
} {
  const refreshed = ensureDailyReset(state);
  if (refreshed.lives >= DAILY_MAX_LIVES) {
    return {
      ok: false,
      nextState: refreshed,
      message: 'جان شما در حال حاضر کامل است (۳ از ۳).',
    };
  }
  if (refreshed.coins < LIFE_PURCHASE_COST) {
    return {
      ok: false,
      nextState: refreshed,
      message: 'سکه کافی ندارید! برای خرید هر جان ۲۵ سکه لازم است.',
    };
  }

  const nextState: WalletState = {
    ...refreshed,
    coins: refreshed.coins - LIFE_PURCHASE_COST,
    lives: Math.min(DAILY_MAX_LIVES, refreshed.lives + 1),
    totalCoinsSpent: refreshed.totalCoinsSpent + LIFE_PURCHASE_COST,
    totalLivesPurchased: refreshed.totalLivesPurchased + 1,
  };
  saveWalletState(nextState);
  return {
    ok: true,
    nextState,
    message: 'یک جان به جان‌های امروز شما اضافه شد!',
  };
}

export function redeemCoinCode(
  state: WalletState,
  amountInput: string,
  codeInput: string
): {
  ok: boolean;
  nextState: WalletState;
  message: string;
} {
  const refreshed = ensureDailyReset(state);
  const normalizedRaw = toEnglishDigits(amountInput).replace(/[,،\s]/g, '');
  const normalizedAmount = Number(normalizedRaw);

  if (!Number.isFinite(normalizedAmount) || !Number.isInteger(normalizedAmount) || normalizedAmount <= 0) {
    return {
      ok: false,
      nextState: refreshed,
      message: 'لطفاً مقدار سکه را به‌صورت یک عدد صحیح بزرگ‌تر از صفر وارد کنید.',
    };
  }

  if (normalizedAmount > 100000) {
    return {
      ok: false,
      nextState: refreshed,
      message: 'حداکثر مقدار هر بار دریافت ۱۰۰٬۰۰۰ سکه است.',
    };
  }

  if (codeInput.trim() !== REDEEM_SECRET_CODE) {
    return {
      ok: false,
      nextState: refreshed,
      message: 'کد وارد شده اشتباه است.',
    };
  }

  const nextState: WalletState = {
    ...refreshed,
    coins: refreshed.coins + normalizedAmount,
    totalCoinsEarned: refreshed.totalCoinsEarned + normalizedAmount,
  };
  saveWalletState(nextState);

  return {
    ok: true,
    nextState,
    message: `${normalizedAmount.toLocaleString('fa-IR')} سکه با موفقیت به کیف پول شما اضافه شد!`,
  };
}
