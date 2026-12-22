import type { Transaction } from './types';
import { CATEGORIES } from './types';

const TX_KEY = 'vivi.transactions';
const KEY_KEY = 'vivi.geminiApiKey';

export function loadTransactions(): Transaction[] {
  try {
    const raw = localStorage.getItem(TX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((t): t is Transaction => isTransaction(t));
  } catch {
    return [];
  }
}

function isTransaction(t: unknown): t is Transaction {
  const obj = t as Record<string, unknown>;
  return (
    obj &&
    typeof obj === 'object' &&
    typeof obj.id === 'string' &&
    (obj.type === 'income' || obj.type === 'expense') &&
    typeof obj.amount === 'number' &&
    typeof obj.date === 'string' &&
    typeof obj.category === 'string' &&
    typeof obj.note === 'string'
  );
}

export function saveTransactions(txns: Transaction[]): void {
  localStorage.setItem(TX_KEY, JSON.stringify(txns));
}

export function loadApiKey(): string {
  try {
    return localStorage.getItem(KEY_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveApiKey(key: string): void {
  localStorage.setItem(KEY_KEY, key.trim());
}
