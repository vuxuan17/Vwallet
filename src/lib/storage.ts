import {
  DEFAULT_CATEGORIES,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  FALLBACK_EXPENSE_CATEGORY,
  FALLBACK_INCOME_CATEGORY,
  type BudgetConfig,
  type CategoryItem,
  type Transaction,
} from './types';

const TRANSACTIONS_KEY = 'vivi_transactions';
const API_KEY_STORAGE = 'vivi_gemini_api_key';
const CATEGORIES_KEY = 'vivi_categories';
const BUDGET_KEY = 'vivi_budget_config';
const BUDGET_AMOUNT_LEGACY_KEY = 'vivi_monthly_budget';
const BUDGET_START_LEGACY_KEY = 'vivi_budget_start_date';

// Đường link Google Apps Script đồng bộ dữ liệu Vwallet
const SHEETS_SYNC_URL =
  'https://script.google.com/macros/s/AKfycbz-vRmFKYeBSmRSXmZdFZXHR9-Dhjxg8F4eGI1BVy8rY1OltwllS7Rt-x8CNJIXqPDdWg/exec';

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const CSV_CLEANUP_FLAG = 'vivi_csv_cleanup_v1';

// Hàm tải dữ liệu mới nhất từ Google Sheets về máy (dùng khi mở app)
export async function pullTransactionsFromSheets(): Promise<Transaction[] | null> {
  if (!SHEETS_SYNC_URL) return null;
  try {
    const res = await fetch(SHEETS_SYNC_URL, { method: 'GET' });
    if (!res.ok) return null;
    const json = (await res.json()) as { status?: string; data?: unknown[] };
    if (json.status === 'ok' && Array.isArray(json.data)) {
      const valid = json.data.filter(
        (t): t is Transaction =>
          Boolean(t) &&
          typeof t === 'object' &&
          typeof (t as Transaction).id === 'string' &&
          typeof (t as Transaction).amount === 'number' &&
          typeof (t as Transaction).date === 'string'
      );
      localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(valid));
      return valid;
    }
    return null;
  } catch {
    return null;
  }
}

// Hàm đẩy toàn bộ danh sách giao dịch lên Google Sheets (chạy ngầm)
function pushAllTransactionsToSheets(transactions: Transaction[]): void {
  if (!SHEETS_SYNC_URL) return;
  fetch(SHEETS_SYNC_URL, {
    method: 'POST',
    // Dùng text/plain để tránh lỗi CORS preflight với Google Apps Script
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'sync_all',
      transactions,
    }),
  }).catch(() => {
    // Bỏ qua nếu mất mạng, dữ liệu vẫn an toàn trong localStorage
  });
}

export function loadTransactions(): Transaction[] {
  const candidates = [TRANSACTIONS_KEY, 'vi_vi_transactions', 'transactions'];
  let loaded: Transaction[] = [];
  for (const key of candidates) {
    const parsed = safeParse<unknown>(localStorage.getItem(key));
    if (Array.isArray(parsed)) {
      loaded = parsed.filter(
        (t): t is Transaction =>
          Boolean(t) &&
          typeof t === 'object' &&
          typeof (t as Transaction).id === 'string' &&
          typeof (t as Transaction).amount === 'number' &&
          typeof (t as Transaction).date === 'string'
      );
      break;
    }
  }

  try {
    if (!localStorage.getItem(CSV_CLEANUP_FLAG)) {
      const cleaned = loaded.filter((t) => t.source !== 'csv');
      if (cleaned.length !== loaded.length) {
        saveTransactions(cleaned);
      }
      localStorage.setItem(CSV_CLEANUP_FLAG, String(Date.now()));
      return cleaned;
    }
  } catch {
    // ignore storage errors
  }

  return loaded;
}

export function saveTransactions(transactions: Transaction[]): void {
  try {
    localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(transactions));
    // Tự động đồng bộ lên Google Sheets mỗi khi dữ liệu thay đổi
    pushAllTransactionsToSheets(transactions);
  } catch {
    // ignore storage quota errors
  }
}

export function loadApiKey(): string {
  try {
    return (
      localStorage.getItem(API_KEY_STORAGE) ||
      localStorage.getItem('gemini_api_key') ||
      ''
    );
  } catch {
    return '';
  }
}

export function saveApiKey(key: string): void {
  try {
    if (key.trim()) {
      localStorage.setItem(API_KEY_STORAGE, key.trim());
    } else {
      localStorage.removeItem(API_KEY_STORAGE);
    }
  } catch {
    // ignore
  }
}

export function ensureFallbackCategories(categories: CategoryItem[]): CategoryItem[] {
  const result = [...categories];
  const hasExpenseFallback = result.some(
    (c) => c.type === 'expense' && (c.isFallback || c.name === FALLBACK_EXPENSE_CATEGORY)
  );
  if (!hasExpenseFallback) {
    const def = DEFAULT_EXPENSE_CATEGORIES.find((c) => c.isFallback)!;
    result.push({ ...def });
  }
  const hasIncomeFallback = result.some(
    (c) => c.type === 'income' && (c.isFallback || c.name === FALLBACK_INCOME_CATEGORY)
  );
  if (!hasIncomeFallback) {
    const def = DEFAULT_INCOME_CATEGORIES.find((c) => c.isFallback)!;
    result.push({ ...def });
  }
  return result;
}

export function loadCategories(): CategoryItem[] {
  const parsed = safeParse<unknown>(localStorage.getItem(CATEGORIES_KEY));
  if (Array.isArray(parsed) && parsed.length > 0) {
    const valid = parsed
      .filter(
        (c): c is CategoryItem =>
          Boolean(c) &&
          typeof c === 'object' &&
          typeof (c as CategoryItem).id === 'string' &&
          typeof (c as CategoryItem).name === 'string' &&
          ((c as CategoryItem).type === 'expense' || (c as CategoryItem).type === 'income')
      )
      .map((c) => ({
        ...c,
        name: c.name.trim(),
        icon: c.icon || (c.type === 'income' ? '💵' : '📦'),
        color: c.color || (c.type === 'income' ? '#10b981' : '#94a3b8'),
        isFallback:
          c.isFallback ||
          (c.type === 'expense' && c.name.trim() === FALLBACK_EXPENSE_CATEGORY) ||
          (c.type === 'income' && c.name.trim() === FALLBACK_INCOME_CATEGORY),
      }));
    if (valid.length > 0) {
      return ensureFallbackCategories(valid);
    }
  }
  return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
}

export function saveCategories(categories: CategoryItem[]): void {
  try {
    localStorage.setItem(CATEGORIES_KEY, JSON.stringify(ensureFallbackCategories(categories)));
  } catch {
    // ignore
  }
}

export function loadBudgetConfig(): BudgetConfig {
  const parsed = safeParse<Partial<BudgetConfig>>(localStorage.getItem(BUDGET_KEY));
  if (parsed && typeof parsed === 'object') {
    return {
      monthlyBudget: Math.max(0, Math.round(Number(parsed.monthlyBudget) || 0)),
      budgetStartDate:
        typeof parsed.budgetStartDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.budgetStartDate)
          ? parsed.budgetStartDate
          : null,
      budgetResetAt:
        typeof parsed.budgetResetAt === 'number' && Number.isFinite(parsed.budgetResetAt)
          ? parsed.budgetResetAt
          : null,
    };
  }

  const legacyAmount = Number(localStorage.getItem(BUDGET_AMOUNT_LEGACY_KEY) || 0);
  const legacyStart = localStorage.getItem(BUDGET_START_LEGACY_KEY);
  return {
    monthlyBudget: Math.max(0, Math.round(legacyAmount || 0)),
    budgetStartDate: legacyStart && /^\d{4}-\d{2}-\d{2}$/.test(legacyStart) ? legacyStart : null,
    budgetResetAt: null,
  };
}

export function saveBudgetConfig(config: BudgetConfig): void {
  try {
    localStorage.setItem(BUDGET_KEY, JSON.stringify(config));
    localStorage.setItem(BUDGET_AMOUNT_LEGACY_KEY, String(config.monthlyBudget));
    if (config.budgetStartDate) {
      localStorage.setItem(BUDGET_START_LEGACY_KEY, config.budgetStartDate);
    } else {
      localStorage.removeItem(BUDGET_START_LEGACY_KEY);
    }
  } catch {
    // ignore
  }
}
