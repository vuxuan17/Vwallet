import Papa from 'papaparse';
import type { Transaction } from './types';
import { CATEGORIES, INCOME_CATEGORY, isValidISODate, todayISO, uid } from './types';

export interface CSVRow {
  date: string;
  amount: number;
  category: string;
  note: string;
  type: 'income' | 'expense';
}

export interface CSVParseResult {
  rows: CSVRow[];
  detectedColumns: {
    date?: string;
    amount?: string;
    category?: string;
    note?: string;
    type?: string;
  };
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase();
}

function detectColumn(headers: string[], candidates: string[]): string | undefined {
  for (const h of headers) {
    const norm = normalizeHeader(h);
    for (const c of candidates) {
      if (norm === c || norm.includes(c)) return h;
    }
  }
  return undefined;
}

function parseRollyDate(raw: string): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (isValidISODate(s)) return s;

  // dd/mm/yyyy hoặc dd/mm/yyyy hh:mm hoặc dd-mm-yyyy
  const m1 = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m1) {
    const [, d, mo, y] = m1;
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // yyyy/mm/dd
  const m2 = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (m2) {
    const [, y, mo, d] = m2;
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // dd/mm (không năm) → năm hiện tại
  const m3 = s.match(/^(\d{1,2})[\/\-](\d{1,2})$/);
  if (m3) {
    const y = new Date().getFullYear();
    return `${y}-${m3[2].padStart(2, '0')}-${m3[1].padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const mo = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }
  return null;
}

function parseRollyAmount(raw: string | number): number | null {
  if (typeof raw === 'number') return Math.round(raw);
  if (!raw) return null;
  const s = String(raw).trim();
  const lower = s.toLowerCase();

  let m = lower.match(/([\d.,]+)\s*(tr|triệu)/);
  if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 1_000_000);

  m = lower.match(/([\d.,]+)\s*(k|nghìn|ngan)/);
  if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 1_000);

  const cleaned = s.replace(/[^\d.,\-]/g, '');
  // 3100.000 hoặc 3,100,000 — dấu . hoặc , ngăn cách ngàn
  m = cleaned.match(/^(-?[\d.,]+)$/);
  if (m) {
    const numStr = m[1].replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.');
    const n = parseFloat(numStr);
    if (Number.isFinite(n)) return Math.round(n);
  }
  return null;
}

function parseRollyType(raw: string, amount: number): 'income' | 'expense' {
  const lower = (raw ?? '').toString().toLowerCase().trim();
  if (/(thu nhập|thu nhap|income|thu|doanh thu|credit|nhận|nhan)/.test(lower) && !/(chi)/.test(lower)) {
    return 'income';
  }
  if (/(chi tiêu|chi tieu|expense|chi|debit|spend)/.test(lower)) return 'expense';
  return amount < 0 ? 'income' : 'expense';
}

function mapCategory(raw: string, type: 'income' | 'expense'): string {
  const s = (raw ?? '').toString().trim();
  if (!s) return type === 'income' ? INCOME_CATEGORY : 'Khác';
  const exact = (CATEGORIES as readonly string[]).find((c) => c.toLowerCase() === s.toLowerCase());
  if (exact) return exact;
  const lower = s.toLowerCase();
  const partial = (CATEGORIES as readonly string[]).find(
    (c) => lower.includes(c.toLowerCase()) || c.toLowerCase().includes(lower)
  );
  if (partial) return partial;
  return type === 'income' ? INCOME_CATEGORY : 'Khác';
}

export function parseRollyCSV(csvText: string): CSVParseResult {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  const headers = (parsed.meta.fields ?? []).filter(Boolean);
  const col = {
    date: detectColumn(headers, ['ngày', 'date', 'thời gian', 'thoi gian', 'time']),
    amount: detectColumn(headers, ['số tiền', 'so tien', 'amount', 'giá', 'gia', 'tiền', 'tien', 'value']),
    category: detectColumn(headers, ['danh mục', 'danh muc', 'category', 'nhóm', 'nhom']),
    note: detectColumn(headers, ['ghi chú', 'ghi chu', 'description', 'note', 'mô tả', 'mo ta', 'nội dung', 'noi dung', 'detail']),
    type: detectColumn(headers, ['loại', 'loai', 'type', 'kiểu', 'kieu']),
  };

  const rows: CSVRow[] = [];
  for (const raw of parsed.data) {
    const dateStr = col.date ? raw[col.date] : '';
    const date = parseRollyDate(dateStr ?? '');
    const amount = parseRollyAmount(col.amount ? raw[col.amount] : '');
    if (!date || amount === null || amount === 0) continue;

    const type = parseRollyType(col.type ? raw[col.type] ?? '' : '', amount);
    const category = mapCategory(col.category ? raw[col.category] ?? '' : '', type);
    const note = (col.note ? raw[col.note] ?? '' : '').toString().trim() || 'Giao dịch nhập từ CSV';

    rows.push({
      date,
      amount: Math.abs(amount),
      category,
      note: note.slice(0, 120),
      type,
    });
  }

  return { rows, detectedColumns: col };
}

export function rowsToTransactions(rows: CSVRow[], existing: Transaction[]): Transaction[] {
  const dedupeKey = (t: { date: string; amount: number; note: string }) =>
    `${t.date}|${t.amount}|${t.note.trim().toLowerCase()}`;
  const existingKeys = new Set(existing.map(dedupeKey));

  const result: Transaction[] = [];
  for (const row of rows) {
    const key = dedupeKey(row);
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    result.push({
      id: uid(),
      type: row.type,
      amount: row.amount,
      date: row.date,
      category: row.category,
      note: row.note,
      source: 'csv',
      createdAt: Date.now(),
    });
  }
  return result;
}

export function transactionsToCSV(txns: Transaction[]): string {
  const header = ['Ngày', 'Số tiền', 'Danh mục', 'Ghi chú', 'Loại'];
  const lines = txns.map((t) => [
    t.date,
    String(t.amount),
    t.category,
    t.note.replace(/"/g, '""'),
    t.type === 'income' ? 'Thu nhập' : 'Chi tiêu',
  ]);
  return Papa.unparse([header, ...lines]);
}

export function exportBackupJSON(txns: Transaction[]): string {
  return JSON.stringify({ app: 'vi-vi', version: 1, exportedAt: new Date().toISOString(), transactions: txns }, null, 2);
}

export function importBackupJSON(jsonText: string): Transaction[] {
  const data = JSON.parse(jsonText);
  const list = Array.isArray(data) ? data : Array.isArray(data?.transactions) ? data.transactions : null;
  if (!list) throw new Error('File JSON không đúng định dạng sao lưu của Vi Ví.');

  return list
    .filter((t: unknown) => {
      const obj = t as Record<string, unknown>;
      return (
        obj &&
        typeof obj === 'object' &&
        (obj.type === 'income' || obj.type === 'expense') &&
        typeof obj.amount === 'number' &&
        isValidISODate(obj.date)
      );
    })
    .map((t: Record<string, unknown>, i: number) => ({
      id: typeof t.id === 'string' ? t.id : uid(),
      type: t.type as 'income' | 'expense',
      amount: Math.round(t.amount as number),
      date: t.date as string,
      category:
        typeof t.category === 'string' && (CATEGORIES as readonly string[]).includes(t.category)
          ? t.category
          : 'Khác',
      note: typeof t.note === 'string' ? t.note : 'Giao dịch',
      source: 'json' as const,
      createdAt: typeof t.createdAt === 'number' ? t.createdAt : Date.now() + i,
    }));
}

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([`\uFEFF${content}`], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
