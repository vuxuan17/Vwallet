export type TransactionType = 'income' | 'expense';

export type TransactionSource = 'gemini' | 'parser' | 'csv' | 'json';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  date: string; // YYYY-MM-DD
  category: string;
  note: string;
  source: TransactionSource;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  status: 'pending' | 'done' | 'error';
  transaction?: Transaction;
  errorInfo?: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  description?: string; // Hints for Gemini prompt & Smart Parser
  isDefault?: boolean;
  isFallback?: boolean; // Cannot delete ("Khác" / "Thu nhập khác")
}

export interface BudgetConfig {
  monthlyBudget: number;
  budgetStartDate: string | null; // YYYY-MM-DD
  budgetResetAt: number | null; // timestamp ms when user clicked Reset
}

export const FALLBACK_EXPENSE_CATEGORY = 'Khác';
export const FALLBACK_INCOME_CATEGORY = 'Thu nhập khác';

export const DEFAULT_EXPENSE_CATEGORIES: CategoryItem[] = [
  {
    id: 'exp-food',
    name: 'Ăn uống',
    type: 'expense',
    icon: '🍜',
    color: '#f59e0b',
    description: 'cơm, phở, bún, cà phê, trà sữa, ăn sáng/trưa/tối, đi chợ, siêu thị, đồ ăn vặt, nhậu',
    isDefault: true,
  },
  {
    id: 'exp-transport',
    name: 'Di chuyển / Xe cộ',
    type: 'expense',
    icon: '🛵',
    color: '#38bdf8',
    description: 'đổ xăng, sửa xe, bảo dưỡng, thay nhớt, rửa xe, gửi xe, pcx, sh, grab, taxi, be, xe buýt, vé xe',
    isDefault: true,
  },
  {
    id: 'exp-shopping',
    name: 'Mua sắm',
    type: 'expense',
    icon: '🛍️',
    color: '#ec4899',
    description: 'quần áo, giày dép, đồ điện tử, phụ kiện, mỹ phẩm, Shopee, Lazada, TikTok Shop, mua đồ cá nhân',
    isDefault: true,
  },
  {
    id: 'exp-living',
    name: 'Sinh hoạt / Gia đình',
    type: 'expense',
    icon: '🏠',
    color: '#2dd4bf',
    description: 'xà phòng, nước rửa chén, giấy vệ sinh, đồ gia dụng, tiền cho con/gia đình, biếu bố mẹ',
    isDefault: true,
  },
  {
    id: 'exp-bills',
    name: 'Hóa đơn & Tiện ích',
    type: 'expense',
    icon: '🧾',
    color: '#60a5fa',
    description: 'tiền điện, tiền nước, internet, wifi, 4g, điện thoại, nạp thẻ, tiền nhà, tiền trọ, phí chung cư',
    isDefault: true,
  },
  {
    id: 'exp-gifts',
    name: 'Hiếu hỉ / Quà tặng',
    type: 'expense',
    icon: '🎁',
    color: '#f472b6',
    description: 'thăm hỏi, mừng cưới, phong bì, đám cưới, đám giỗ, đám ma, sinh nhật, biếu tặng, lì xì',
    isDefault: true,
  },
  {
    id: 'exp-education',
    name: 'Con cái / Giáo dục',
    type: 'expense',
    icon: '🎓',
    color: '#a78bfa',
    description: 'học phí, sách vở, dụng cụ học tập, sữa bỉm, tã, đồ chơi cho bé, khóa học, học thêm',
    isDefault: true,
  },
  {
    id: 'exp-pets',
    name: 'Thú cưng',
    type: 'expense',
    icon: '🐾',
    color: '#fb923c',
    description: 'thức ăn chó mèo, hạt, pate, cát vệ sinh, tắm tỉa, spa thú cưng, khám thú y, tiêm phòng, đồ chơi cho chó mèo',
    isDefault: true,
  },
  {
    id: 'exp-health',
    name: 'Sức khỏe',
    type: 'expense',
    icon: '💊',
    color: '#34d399',
    description: 'thuốc, nhà thuốc, khám bệnh, bệnh viện, nha khoa, bảo hiểm, tập gym, yoga, thể dục',
    isDefault: true,
  },
  {
    id: 'exp-entertainment',
    name: 'Giải trí / Du lịch',
    type: 'expense',
    icon: '✈️',
    color: '#818cf8',
    description: 'xem phim, rạp phim, du lịch, khách sạn, vé máy bay, game, nạp game, thể thao, ca nhạc, karaoke',
    isDefault: true,
  },
  {
    id: 'exp-saving',
    name: 'Đầu tư / Tiết kiệm',
    type: 'expense',
    icon: '🏦',
    color: '#facc15',
    description: 'gửi tiết kiệm, mua vàng, chứng khoán, cổ phiếu, quỹ mở, crypto, tích lũy',
    isDefault: true,
  },
  {
    id: 'exp-other',
    name: FALLBACK_EXPENSE_CATEGORY,
    type: 'expense',
    icon: '📦',
    color: '#94a3b8',
    description: 'các khoản chi tiêu khác không thuộc danh mục trên',
    isDefault: true,
    isFallback: true,
  },
];

export const DEFAULT_INCOME_CATEGORIES: CategoryItem[] = [
  {
    id: 'inc-salary',
    name: 'Lương',
    type: 'income',
    icon: '💰',
    color: '#10b981',
    description: 'lương tháng, ứng lương, thanh toán lương công ty',
    isDefault: true,
  },
  {
    id: 'inc-bonus',
    name: 'Thưởng / Hoa hồng',
    type: 'income',
    icon: '🏆',
    color: '#22c55e',
    description: 'tiền thưởng, thưởng tết, KPI, hoa hồng, commission, phụ cấp',
    isDefault: true,
  },
  {
    id: 'inc-business',
    name: 'Kinh doanh / Làm thêm',
    type: 'income',
    icon: '💼',
    color: '#06b6d4',
    description: 'bán hàng, chốt đơn, doanh thu, làm thêm, freelance, chạy job, dịch vụ',
    isDefault: true,
  },
  {
    id: 'inc-investment',
    name: 'Đầu tư / Lãi suất',
    type: 'income',
    icon: '📈',
    color: '#eab308',
    description: 'lãi ngân hàng, lãi tiết kiệm, cổ tức, chốt lời chứng khoán, bán vàng có lãi, tiền thuê nhà',
    isDefault: true,
  },
  {
    id: 'inc-gift',
    name: 'Được biếu / Tặng',
    type: 'income',
    icon: '🧧',
    color: '#fb7185',
    description: 'được biếu, được tặng, được cho tiền, lì xì, tiền mừng, hoàn tiền',
    isDefault: true,
  },
  {
    id: 'inc-other',
    name: FALLBACK_INCOME_CATEGORY,
    type: 'income',
    icon: '➕',
    color: '#64748b',
    description: 'các khoản thu nhập khác không thuộc danh mục trên',
    isDefault: true,
    isFallback: true,
  },
];

export const DEFAULT_CATEGORIES: CategoryItem[] = [
  ...DEFAULT_EXPENSE_CATEGORIES,
  ...DEFAULT_INCOME_CATEGORIES,
];

// Export danh sách tên mặc định cho các nơi tham khảo cũ
export const CATEGORIES: string[] = DEFAULT_CATEGORIES.map((c) => c.name);

export const CATEGORY_EMOJI_OPTIONS = [
  '🍜', '☕', '🧋', '🍺', '🛒', '🛵', '🚗', '⛽', '🔧', '🛍️',
  '👕', '📱', '🏠', '🧼', '🧾', '💡', '📶', '🎁', '💐', '🎓',
  '📚', '🍼', '🐾', '🐶', '🐱', '💊', '🏥', '🏋️', '✈️', '🎬',
  '🎮', '⚽', '🏦', '💎', '📦', '💰', '🏆', '💼', '📈', '🧧',
  '💵', '➕', '🎵', '💄', '💇', '🧹', '🪴', '🧾',
];

export const CATEGORY_COLOR_OPTIONS = [
  '#f59e0b', '#fb923c', '#f87171', '#fb7185', '#ec4899',
  '#f472b6', '#a78bfa', '#818cf8', '#60a5fa', '#38bdf8',
  '#06b6d4', '#2dd4bf', '#34d399', '#10b981', '#22c55e',
  '#facc15', '#eab308', '#94a3b8', '#64748b',
];

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  if (!m || !d) return iso;
  return `${parseInt(d, 10)}/${parseInt(m, 10)}`;
}

export function formatVND(amount: number): string {
  const safe = Math.round(Number(amount) || 0);
  return `${safe.toLocaleString('vi-VN')}đ`;
}

export function stripDiacritics(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function getFallbackCategory(type: TransactionType): string {
  return type === 'income' ? FALLBACK_INCOME_CATEGORY : FALLBACK_EXPENSE_CATEGORY;
}

export function findCategoryMeta(
  categories: CategoryItem[],
  name: string,
  type?: TransactionType
): CategoryItem {
  const foundExact = categories.find(
    (c) => c.name === name && (!type || c.type === type)
  );
  if (foundExact) return foundExact;

  const foundAnyType = categories.find((c) => c.name === name);
  if (foundAnyType) return foundAnyType;

  const normalized = stripDiacritics(name);
  const foundNorm = categories.find(
    (c) => stripDiacritics(c.name) === normalized && (!type || c.type === type)
  );
  if (foundNorm) return foundNorm;

  const fallbackType: TransactionType = type ?? 'expense';
  return (
    categories.find((c) => c.isFallback && c.type === fallbackType) ?? {
      id: `fallback-${fallbackType}`,
      name,
      type: fallbackType,
      icon: fallbackType === 'income' ? '💵' : '📦',
      color: fallbackType === 'income' ? '#10b981' : '#94a3b8',
    }
  );
}
