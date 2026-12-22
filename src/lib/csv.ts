import {
  DEFAULT_CATEGORIES,
  getFallbackCategory,
  stripDiacritics,
  todayISO,
  uid,
  type CategoryItem,
  type Transaction,
  type TransactionType,
} from './types';

export interface CSVRow {
  date: string;
  amount: number;
  type: TransactionType;
  category: string;
  note: string;
}

export interface CSVParseResult {
  rows: CSVRow[];
  detectedColumns: {
    date: boolean;
    amount: boolean;
    category: boolean;
    note: boolean;
    type: boolean;
  };
}

function splitCSVLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function normalizeDate(raw: string): string | null {
  const s = raw.trim().replace(/^["']|["']$/g, '');
  if (!s) return null;

  // YYYY-MM-DD (or ISO timestamp)
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmy) {
    let year = parseInt(dmy[3], 10);
    if (year < 100) year += 2000;
    const day = parseInt(dmy[1], 10);
    const month = parseInt(dmy[2], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return null;
}

function parseAmountRaw(raw: string): { value: number; isNegative: boolean } {
  const s = raw.trim().replace(/^["']|["']$/g, '');
  const isNegative = s.startsWith('-') || /^\(.*\)$/.test(s);
  const cleaned = s.replace(/[^\d.,]/g, '');
  if (!cleaned) return { value: 0, isNegative };

  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');

  let normalized: string;

  if (hasDot && hasComma) {
    // Whichever separator appears last is the decimal separator
    // e.g. "1,500,000.0" / "1,500,000.00" vs "1.500.000,0" / "1.500.000,00"
    if (cleaned.lastIndexOf('.') > cleaned.lastIndexOf(',')) {
      normalized = cleaned.replace(/,/g, '');
    } else {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    }
  } else if (hasDot || hasComma) {
    const sep = hasDot ? '.' : ',';
    const parts = cleaned.split(sep);
    if (parts.length > 2) {
      // Multiple identical separators => thousand separators (e.g. "1.500.000" or "1,500,000")
      normalized = parts.join('');
    } else {
      const [intPart, fracPart] = parts;
      // Single separator: treat as thousand separator only for standard grouping (e.g. "50.000", "120,000")
      // Treat as decimal for ".0", ".00", ".5", "50000.0", "50000.000", "50000,0", etc.
      const isThousandGroup =
        intPart.length >= 1 && intPart.length <= 3 && fracPart.length === 3 && intPart !== '0';
      normalized = isThousandGroup ? `${intPart}${fracPart}` : `${intPart}.${fracPart}`;
    }
  } else {
    normalized = cleaned;
  }

  const num = Number(normalized);
  return {
    value: Number.isFinite(num) ? Math.round(num) : 0,
    isNegative,
  };
}

function mapCategory(
  rawCat: string,
  type: TransactionType,
  categories: CategoryItem[] = DEFAULT_CATEGORIES
): string {
  const trimmed = rawCat.trim();
  if (!trimmed) return getFallbackCategory(type);

  const norm = stripDiacritics(trimmed);
  const exact = categories.find(
    (c) => stripDiacritics(c.name) === norm && c.type === type
  );
  if (exact) return exact.name;

  // Map common old names / Rolly English/Vietnamese names
  const legacyMap: Record<string, string> = {
    'an': 'Ăn uống',
    'food': 'Ăn uống',
    'dining': 'Ăn uống',
    'di chuyen': 'Di chuyển / Xe cộ',
    'xe co': 'Di chuyển / Xe cộ',
    'xe': 'Di chuyển / Xe cộ',
    'transport': 'Di chuyển / Xe cộ',
    'mua sam': 'Mua sắm',
    'shopping': 'Mua sắm',
    'sinh hoat': 'Sinh hoạt / Gia đình',
    'gia dinh': 'Sinh hoạt / Gia đình',
    'hoa don': 'Hóa đơn & Tiện ích',
    'bills': 'Hóa đơn & Tiện ích',
    'utilities': 'Hóa đơn & Tiện ích',
    'qua tang': 'Hiếu hỉ / Quà tặng',
    'hieu hi': 'Hiếu hỉ / Quà tặng',
    'gifts': 'Hiếu hỉ / Quà tặng',
    'giao duc': 'Con cái / Giáo dục',
    'con cai': 'Con cái / Giáo dục',
    'education': 'Con cái / Giáo dục',
    'thu cung': 'Thú cưng',
    'pet': 'Thú cưng',
    'pets': 'Thú cưng',
    'suc khoe': 'Sức khỏe',
    'health': 'Sức khỏe',
    'giai tri': 'Giải trí / Du lịch',
    'du lich': 'Giải trí / Du lịch',
    'entertainment': 'Giải trí / Du lịch',
    'travel': 'Giải trí / Du lịch',
    'dau tu': type === 'income' ? 'Đầu tư / Lãi suất' : 'Đầu tư / Tiết kiệm',
    'tiet kiem': 'Đầu tư / Tiết kiệm',
    'thu nhap': 'Thu nhập khác',
    'luong': 'Lương',
    'salary': 'Lương',
    'income': 'Thu nhập khác',
  };
  const mapped = legacyMap[norm];
  if (mapped && categories.some((c) => c.name === mapped && c.type === type)) {
    return mapped;
  }

  return trimmed;
}

export function parseRollyCSV(
  text: string,
  categories: CategoryItem[] = DEFAULT_CATEGORIES
): CSVParseResult {
  const cleanText = text.replace(/^\uFEFF/, '').trim();
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      rows: [],
      detectedColumns: { date: false, amount: false, category: false, note: false, type: false },
    };
  }

  const firstLine = lines[0];
  const delimiter =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const headers = splitCSVLine(firstLine, delimiter).map((h) => stripDiacritics(h));

  const findIdx = (patterns: string[]) =>
    headers.findIndex((h) => patterns.some((p) => h === p || h.includes(p)));

  const dateIdx = findIdx(['ngay', 'date', 'time', 'thoi gian', 'created']);
  const amountIdx = findIdx(['so tien', 'amount', 'tien', 'gia tri', 'money', 'price']);
  const catIdx = findIdx(['danh muc', 'category', 'nhom', 'loai chi']);
  const noteIdx = findIdx(['ghi chu', 'note', 'mo ta', 'description', 'noi dung', 'detail', 'title']);
  const typeIdx = findIdx(['loai giao dich', 'loai', 'type', 'thu/chi', 'kind']);

  const detectedColumns = {
    date: dateIdx >= 0,
    amount: amountIdx >= 0,
    category: catIdx >= 0,
    note: noteIdx >= 0,
    type: typeIdx >= 0,
  };

  if (dateIdx < 0 || amountIdx < 0) {
    return { rows: [], detectedColumns };
  }

  const rows: CSVRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCSVLine(lines[i], delimiter);
    const date = normalizeDate(cols[dateIdx] ?? '');
    const { value: amount, isNegative } = parseAmountRaw(cols[amountIdx] ?? '');
    if (!date || amount <= 0) continue;

    let type: TransactionType = 'expense';
    if (typeIdx >= 0) {
      const tNorm = stripDiacritics(cols[typeIdx] ?? '');
      if (tNorm.includes('thu') || tNorm.includes('income') || tNorm.includes('+')) {
        type = 'income';
      } else if (tNorm.includes('chi') || tNorm.includes('expense') || tNorm.includes('-')) {
        type = 'expense';
      } else if (!isNegative && catIdx >= 0 && stripDiacritics(cols[catIdx] ?? '').includes('luong')) {
        type = 'income';
      }
    } else if (isNegative) {
      type = 'expense';
    } else if (catIdx >= 0) {
      const cNorm = stripDiacritics(cols[catIdx] ?? '');
      if (cNorm.includes('thu nhap') || cNorm.includes('luong') || cNorm.includes('income')) {
        type = 'income';
      }
    }

    const rawCat = catIdx >= 0 ? cols[catIdx] ?? '' : '';
    const category = mapCategory(rawCat, type, categories);
    const note = (noteIdx >= 0 ? cols[noteIdx] ?? '' : '').trim() || category;

    rows.push({ date, amount, type, category, note });
  }

  return { rows, detectedColumns };
}

export function rowsToTransactions(rows: CSVRow[], existing: Transaction[]): Transaction[] {
  const seen = new Set(
    existing.map((t) => `${t.date}|${t.amount}|${t.type}|${stripDiacritics(t.note)}`)
  );
  const created: Transaction[] = [];
  const now = Date.now();
  for (const row of rows) {
    const key = `${row.date}|${row.amount}|${row.type}|${stripDiacritics(row.note)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    created.push({
      id: uid(),
      date: row.date,
      amount: row.amount,
      type: row.type,
      category: row.category,
      note: row.note,
      source: 'csv',
      createdAt: now,
    });
  }
  return created;
}

function escapeCSVCell(val: string | number): string {
  const s = String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function transactionsToCSV(transactions: Transaction[]): string {
  const header = ['Ngày', 'Loại', 'Số tiền', 'Danh mục', 'Ghi chú', 'Nguồn'].join(',');
  const lines = transactions.map((t) =>
    [
      escapeCSVCell(t.date),
      escapeCSVCell(t.type === 'income' ? 'Thu nhập' : 'Chi tiêu'),
      escapeCSVCell(t.amount),
      escapeCSVCell(t.category),
      escapeCSVCell(t.note),
      escapeCSVCell(t.source),
    ].join(',')
  );
  return `\uFEFF${header}\n${lines.join('\n')}`;
}

export function exportBackupJSON(transactions: Transaction[]): string {
  return JSON.stringify(
    {
      version: 2,
      exportedAt: todayISO(),
      transactions,
    },
    null,
    2
  );
}

export function importBackupJSON(rawText: string): Transaction[] {
  const parsed = JSON.parse(rawText) as unknown;
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { transactions?: unknown }).transactions)
      ? (parsed as { transactions: unknown[] }).transactions
      : null;

  if (!list) {
    throw new Error('File sao lưu không đúng định dạng JSON của Vi Ví.');
  }

  return list
    .filter((item): item is Partial<Transaction> => Boolean(item) && typeof item === 'object')
    .map((item) => {
      const type: TransactionType = item.type === 'income' ? 'income' : 'expense';
      const amount = Math.max(0, Math.round(Number(item.amount) || 0));
      const date =
        typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
          ? item.date
          : todayISO();
      const category =
        typeof item.category === 'string' && item.category.trim()
          ? item.category.trim()
          : getFallbackCategory(type);
      const note =
        typeof item.note === 'string' && item.note.trim() ? item.note.trim() : category;
      return {
        id: typeof item.id === 'string' && item.id ? item.id : uid(),
        type,
        amount,
        date,
        category,
        note,
        source: item.source ?? 'json',
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
      };
    })
    .filter((t) => t.amount > 0);
}

export function downloadFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
