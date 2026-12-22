export type TransactionType = 'income' | 'expense';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  date: string; // YYYY-MM-DD
  category: string;
  note: string;
  source: 'gemini' | 'parser' | 'csv' | 'json';
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  transaction?: Transaction;
  status: 'pending' | 'done' | 'error';
  errorInfo?: string;
}

export const CATEGORIES = [
  'Ăn uống',
  'Di chuyển/Xe cộ',
  'Mua sắm/Sinh hoạt',
  'Hóa đơn',
  'Giải trí',
  'Sức khỏe',
  'Thu nhập',
  'Khác',
] as const;

export const INCOME_CATEGORY = 'Thu nhập';

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function formatVND(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}${Math.abs(rounded).toLocaleString('vi-VN')}đ`;
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isValidISODate(s: unknown): boolean {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}
