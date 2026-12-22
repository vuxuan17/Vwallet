import {
  DEFAULT_CATEGORIES,
  formatISODate,
  getFallbackCategory,
  stripDiacritics,
  todayISO,
  type CategoryItem,
  type TransactionType,
} from './types';

export interface ParsedTransaction {
  type: TransactionType;
  amount: number;
  date: string;
  category: string;
  note: string;
}

const INCOME_KEYWORDS = [
  'nhan luong',
  'luong',
  'thuong',
  'hoa hong',
  'commission',
  'kpi',
  'phu cap',
  'duoc cho',
  'duoc bieu',
  'duoc tang',
  'li xi',
  'nhan tien',
  'nhan duoc',
  'ban duoc',
  'chot don',
  'doanh thu',
  'lam them',
  'freelance',
  'kinh doanh',
  'lai suat',
  'lai tiet kiem',
  'lai ngan hang',
  'co tuc',
  'hoan tien',
  'cashback',
  'thu nhap',
  'rut lai',
  'cho thue',
];

// Expense keywords mapped to default category names
const EXPENSE_RULES: Array<{ category: string; keywords: string[] }> = [
  {
    category: 'Thú cưng',
    keywords: [
      'thu cung', 'cho meo', 'cho', 'meo', 'cun', 'boss', 'pet',
      'cat ve sinh', 'tam tia', 'thu y', 'tiem phong', 'pate', 'hat meo',
      'hat cho', 'thuc an cho', 'thuc an meo', 'do choi cho', 'do choi meo',
      'vong co', 'chuong cho', 'chuong meo', 'spa thu cung', 'tri ve', 'tay giun',
    ],
  },
  {
    category: 'Di chuyển / Xe cộ',
    keywords: [
      'do xang', 'xang', 'sua xe', 'bao duong', 'thay nhot', 'rua xe',
      'gui xe', 've xe', 'pcx', 'sh', 'airblade', 'lead', 'vision', 'wave',
      'exciter', 'winner', 'vespa', 'oto', 'o to', 'xe may', 'xe hoi', 'xe',
      'lop xe', 'ruot xe', 'ac quy', 'grab', 'taxi', 'be', 'xanh sm', 'gojek',
      'mai linh', 'vinasun', 'xe buyt', 'bus', 'metro', 'cau duong', 'etc',
      'dang kiem', 'phat nguoi',
    ],
  },
  {
    category: 'Ăn uống',
    keywords: [
      'an', 'com', 'pho', 'bun', 'hu tieu', 'mi', 'banh mi', 'xoi', 'chao',
      'lau', 'nuong', 'buffet', 'sushi', 'pizza', 'ga ran', 'tra sua',
      'ca phe', 'cafe', 'coffee', 'highland', 'starbucks', 'phuc long',
      'nuoc ep', 'sinh to', 'bia', 'nhau', 'di cho', 'sieu thi', 'bach hoa',
      'winmart', 'coop', 'bigc', 'go', 'lotte', 'aeon', 'thit', 'ca', 'rau',
      'trai cay', 'an sang', 'an trua', 'an toi', 'an vat', 'che', 'kem',
      'nuoc ngot', 'do uong', 'uong',
    ],
  },
  {
    category: 'Hóa đơn & Tiện ích',
    keywords: [
      'tien dien', 'dien luc', 'evn', 'tien nuoc', 'internet', 'wifi', 'cap quang',
      'fpt', 'vnpt', 'viettel', 'mobifone', 'vinaphone', 'dien thoai', 'nap the',
      'data', '4g', '5g', 'tien nha', 'tien tro', 'thue nha', 'phi quan ly',
      'phi chung cu', 'hoa don', 'gas', 'binh gas', 'tien rac', 'netflix',
      'spotify', 'icloud', 'youtube', 'chatgpt',
    ],
  },
  {
    category: 'Hiếu hỉ / Quà tặng',
    keywords: [
      'tham hoi', 'mung cuoi', 'dam cuoi', 'tien mung', 'phong bi', 'dam gio',
      'dam ma', 'vieng', 'sinh nhat', 'qua tang', 'tang qua', 'bieu tang',
      'bieu', 'li xi', 'mung tho', 'day thang', 'thoi noi', 'tan gia',
      'valentine', '8/3', '20/10', 'noel', 'giang sinh', 'hoa tuoi',
    ],
  },
  {
    category: 'Con cái / Giáo dục',
    keywords: [
      'hoc phi', 'sach vo', 'sach', 'vo', 'but', 'dung cu hoc tap', 'sua bim',
      'bim', 'ta', 'sua bot', 'sua cho be', 'con cai', 'tien hoc', 'hoc them',
      'gia su', 'khoa hoc', 'ielts', 'tieng anh', 'udemy', 'coursera',
      'dong phuc', 'xe dua don', 'tieu hoc', 'mau giao', 'mam non', 'hoc',
    ],
  },
  {
    category: 'Sức khỏe',
    keywords: [
      'thuoc', 'nha thuoc', 'tiem thuoc', 'kham benh', 'kham', 'benh vien',
      'phong kham', 'bac si', 'nha khoa', 'rang', 'mat kinh', 'xet nghiem',
      'bao hiem', 'bhyt', 'tap gym', 'gym', 'yoga', 'pilates', 'boi loi',
      'vitamin', 'thuc pham chuc nang', 'vac xin', 'vaccine', 'suc khoe',
    ],
  },
  {
    category: 'Mua sắm',
    keywords: [
      'shopee', 'lazada', 'tiki', 'tiktok', 'tiktok shop', 'quan ao', 'ao',
      'quan', 'vay', 'giay', 'dep', 'tui xach', 'balo', 'dong ho', 'my pham',
      'skincare', 'son', 'nuoc hoa', 'do dien tu', 'dien thoai', 'laptop',
      'tai nghe', 'chuot', 'ban phim', 'cap sac', 'mua sam', 'shopping',
      'uniqlo', 'zara', 'h&m', 'phu kien',
    ],
  },
  {
    category: 'Sinh hoạt / Gia đình',
    keywords: [
      'xa phong', 'dau goi', 'sua tam', 'nuoc giat', 'nuoc xa', 'nuoc rua chen',
      'kem danh rang', 'giay ve sinh', 'khan giay', 'gia dung', 'noi com',
      'chao', 'bat dia', 'choi', 'cay lau nha', 'bong den', 'sua nha',
      'tien cho con', 'tien cho vo', 'tien cho me', 'gia dinh', 'sinh hoat',
      'cat toc', 'goi dau', 'giat ui',
    ],
  },
  {
    category: 'Giải trí / Du lịch',
    keywords: [
      'xem phim', 'cgv', 'lotte cinema', 'galaxy', 'rap phim', 'du lich',
      'khach san', 'hotel', 'homestay', 'resort', 've may bay', 'may bay',
      'booking', 'agoda', 'traveloka', 'game', 'nap game', 'steam', 'ps5',
      'the thao', 'bong da', 'cau long', 'pickleball', 'tennis', 'karaoke',
      'concert', 've show', 'bar', 'pub', 'chill', 'phuot', 'camping',
    ],
  },
  {
    category: 'Đầu tư / Tiết kiệm',
    keywords: [
      'gui tiet kiem', 'tiet kiem', 'mua vang', 'vang', 'sjc', 'pnj',
      'chung khoan', 'co phieu', 'chung chi quy', 'etf', 'crypto', 'bitcoin',
      'dau tu', 'tich luy', 'trai phieu',
    ],
  },
];

const INCOME_RULES: Array<{ category: string; keywords: string[] }> = [
  {
    category: 'Lương',
    keywords: ['luong', 'nhan luong', 'ung luong', 'salary', 'payroll'],
  },
  {
    category: 'Thưởng / Hoa hồng',
    keywords: ['thuong', 'hoa hong', 'kpi', 'commission', 'phu cap', 'bonus', 'thuong tet'],
  },
  {
    category: 'Kinh doanh / Làm thêm',
    keywords: [
      'kinh doanh', 'lam them', 'freelance', 'ban hang', 'chot don', 'doanh thu',
      'chay job', 'dich vu', 'tu van', 'part time', 'shipper',
    ],
  },
  {
    category: 'Đầu tư / Lãi suất',
    keywords: [
      'lai suat', 'lai tiet kiem', 'lai ngan hang', 'co tuc', 'chot loi',
      'ban vang', 'ban co phieu', 'cho thue nha', 'dau tu', 'tien lai',
    ],
  },
  {
    category: 'Được biếu / Tặng',
    keywords: [
      'duoc bieu', 'duoc tang', 'duoc cho', 'li xi', 'tien mung', 'hoan tien',
      'cashback', 'qua tang', 'me cho', 'bo cho',
    ],
  },
];

function containsKeyword(normText: string, keyword: string): boolean {
  const normKey = stripDiacritics(keyword);
  if (!normKey) return false;
  if (normKey.includes(' ')) {
    return normText.includes(normKey);
  }
  const escaped = normKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`);
  return regex.test(normText);
}

function parseAmount(text: string): number {
  const clean = text.toLowerCase();

  // Tránh nhầm ngày tháng (vd 15/12, 15-12-2026) và "thứ 6", "t6"
  const stripped = clean
    .replace(/\b\d{1,2}\s*[/-]\s*\d{1,2}(?:\s*[/-]\s*\d{2,4})?\b/g, ' ')
    .replace(/\b(?:thu|thứ)\s*[2-7]\b/g, ' ')
    .replace(/\bt[2-7]\b/g, ' ')
    .replace(/\bngày\s+\d{1,2}\b/g, ' ')
    .replace(/\bngay\s+\d{1,2}\b/g, ' ')
    .replace(/\btháng\s+\d{1,2}\b/g, ' ')
    .replace(/\bthang\s+\d{1,2}\b/g, ' ')
    .replace(/\b\d+\s*(?:h|giờ|gio|phút|phut)\b/g, ' ');

  // 1) Dạng triệu/tr/củ: "15tr", "1.5tr", "1,5 triệu", "2tr5", "1 củ 2"
  const trHalfMatch = stripped.match(/(\d+)\s*(?:tr|triệu|trieu|củ|cu)\s*(\d{1,3})\b/);
  if (trHalfMatch) {
    const major = parseInt(trHalfMatch[1], 10);
    const minorRaw = trHalfMatch[2];
    const minorFactor = Math.pow(10, minorRaw.length);
    return Math.round((major + parseInt(minorRaw, 10) / minorFactor) * 1_000_000);
  }
  const trMatch = stripped.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|triệu|trieu|m|củ|cu)\b/);
  if (trMatch) {
    const num = parseFloat(trMatch[1].replace(',', '.'));
    if (Number.isFinite(num) && num > 0) return Math.round(num * 1_000_000);
  }

  // 2) Dạng nghìn/ngàn/k: "3100k", "40k", "1.5k", "50 nghìn", "120 ngàn"
  const kMatch = stripped.match(/(\d+(?:[.,]\d+)?)\s*(?:k|nghìn|nghin|ngàn|ngan)\b/);
  if (kMatch) {
    const num = parseFloat(kMatch[1].replace(',', '.'));
    if (Number.isFinite(num) && num > 0) return Math.round(num * 1_000);
  }

  // 3) Dạng "lít" (100k) / "xị" (100k)
  const litMatch = stripped.match(/(\d+(?:[.,]\d+)?)\s*(?:lít|lit|xị|xi)\b/);
  if (litMatch) {
    const num = parseFloat(litMatch[1].replace(',', '.'));
    if (Number.isFinite(num) && num > 0) return Math.round(num * 100_000);
  }

  // 4) Dạng có dấu chấm/phẩy phân cách hàng nghìn: "1.500.000", "250,000"
  const groupedMatch = stripped.match(/(\d{1,3}(?:[.,]\d{3})+)(?:\s*(?:đ|d|vnd|vnđ|đồng|dong))?/);
  if (groupedMatch) {
    const digits = groupedMatch[1].replace(/[.,]/g, '');
    const num = parseInt(digits, 10);
    if (Number.isFinite(num) && num > 0) return num;
  }

  // 5) Số nguyên kèm đơn vị đ/vnd/đồng
  const unitMatch = stripped.match(/(\d+)\s*(?:đ|d|vnd|vnđ|đồng|dong)\b/);
  if (unitMatch) {
    const num = parseInt(unitMatch[1], 10);
    if (Number.isFinite(num) && num > 0) return num;
  }

  // 6) Số nguyên thuần >= 1000
  const plainMatch = stripped.match(/\b(\d{4,})\b/);
  if (plainMatch) {
    const num = parseInt(plainMatch[1], 10);
    if (Number.isFinite(num) && num > 0) return num;
  }

  return 0;
}

function parseDate(text: string): string {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const norm = stripDiacritics(text);

  if (norm.includes('hom kia')) {
    const d = new Date(today);
    d.setDate(d.getDate() - 2);
    return formatISODate(d);
  }
  if (norm.includes('hom qua')) {
    const d = new Date(today);
    d.setDate(d.getDate() - 1);
    return formatISODate(d);
  }
  if (norm.includes('hom nay')) {
    return formatISODate(today);
  }

  // Ngày dạng dd/mm/yyyy hoặc dd/mm hoặc dd-mm
  const fullDateMatch = text.match(/\b(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{2,4})\b/);
  if (fullDateMatch) {
    const day = parseInt(fullDateMatch[1], 10);
    const month = parseInt(fullDateMatch[2], 10);
    let year = parseInt(fullDateMatch[3], 10);
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const shortDateMatch = text.match(/\b(\d{1,2})\s*[/-]\s*(\d{1,2})\b/);
  if (shortDateMatch) {
    const day = parseInt(shortDateMatch[1], 10);
    const month = parseInt(shortDateMatch[2], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      const candidate = new Date(today.getFullYear(), month - 1, day, 12, 0, 0);
      return formatISODate(candidate);
    }
  }

  // "thứ X tuần trước" / "chủ nhật tuần trước" / "thứ X"
  let targetDay: number | null = null;
  if (norm.includes('chu nhat') || /\bcn\b/.test(norm)) {
    targetDay = 0;
  } else {
    const wdMatch = norm.match(/(?:thu|t)\s*([2-7])\b/);
    if (wdMatch) {
      const vnDay = parseInt(wdMatch[1], 10);
      targetDay = vnDay - 1; // 2 -> 1 (Mon), ..., 7 -> 6 (Sat)
    }
  }

  if (targetDay !== null) {
    const currentDay = today.getDay();
    const isLastWeek = norm.includes('tuan truoc');
    // Chuyển Chủ nhật (0) thành 7 để tính theo tuần thứ 2 -> chủ nhật
    const curIso = currentDay === 0 ? 7 : currentDay;
    const tgtIso = targetDay === 0 ? 7 : targetDay;
    const mondayOffset = curIso - 1;
    const targetDate = new Date(today);
    if (isLastWeek) {
      targetDate.setDate(today.getDate() - mondayOffset - 7 + (tgtIso - 1));
    } else {
      let diff = curIso - tgtIso;
      if (diff < 0) diff += 7;
      targetDate.setDate(today.getDate() - diff);
    }
    return formatISODate(targetDate);
  }

  if (norm.includes('tuan truoc')) {
    const d = new Date(today);
    d.setDate(d.getDate() - 7);
    return formatISODate(d);
  }

  const dayOfMonthMatch = norm.match(/\bngay\s+(\d{1,2})\b/);
  if (dayOfMonthMatch) {
    const day = parseInt(dayOfMonthMatch[1], 10);
    if (day >= 1 && day <= 31) {
      const d = new Date(today.getFullYear(), today.getMonth(), day, 12, 0, 0);
      return formatISODate(d);
    }
  }

  return todayISO();
}

function detectType(normText: string): TransactionType {
  // Kiểm tra nhanh các cụm chi rõ ràng tránh nhầm "tiền mừng cưới" hay "mua vàng"
  const strongExpense = [
    'mua ', 'tra tien', 'dong tien', 'sua ', 'do xang', 'an ', 'uong ',
    'mung cuoi', 'dam gio', 'bieu ', 'tang qua', 'tien cho', 'cho con',
    'cho me', 'cho bo', 'dat xe', 'nap ', 'gui tiet kiem', 'thanh toan',
  ];
  const strongIncome = [
    'nhan luong', 'nhan duoc', 'duoc cho', 'duoc bieu', 'duoc tang',
    'duoc thuong', 'chot don', 'ban duoc', 'co tuc', 'lai tiet kiem',
    'lai ngan hang', 'hoan tien', 'cashback', 'thu nhap', 'luong thang',
    'luong ', 'hoa hong', 'freelance',
  ];

  for (const kw of strongIncome) {
    if (normText.includes(kw)) return 'income';
  }
  for (const kw of strongExpense) {
    if (normText.includes(kw)) return 'expense';
  }

  for (const kw of INCOME_KEYWORDS) {
    if (containsKeyword(normText, kw)) return 'income';
  }
  return 'expense';
}

function detectCategory(
  normText: string,
  type: TransactionType,
  categories: CategoryItem[]
): string {
  const sameTypeCats = categories.filter((c) => c.type === type);
  const availableNames = new Set(sameTypeCats.map((c) => c.name));

  // 1) Ưu tiên khớp trực tiếp tên danh mục tùy chỉnh (hoặc phần tách bằng "/") của người dùng
  const customCats = sameTypeCats.filter((c) => !c.isDefault && !c.isFallback);
  for (const cat of customCats) {
    const tokens = cat.name
      .split(/[/,&]/)
      .map((s) => stripDiacritics(s))
      .filter((s) => s.length >= 2);
    if (tokens.some((tok) => containsKeyword(normText, tok))) {
      return cat.name;
    }
    if (cat.description) {
      const descTokens = cat.description
        .split(/[,;]+/)
        .map((s) => stripDiacritics(s))
        .filter((s) => s.length >= 2);
      if (descTokens.some((tok) => containsKeyword(normText, tok))) {
        return cat.name;
      }
    }
  }

  // 2) Khớp theo bộ từ khóa tiếng Việt chuẩn cho danh mục mặc định
  const rules = type === 'income' ? INCOME_RULES : EXPENSE_RULES;
  let bestCategory: string | null = null;
  let bestScore = 0;

  for (const rule of rules) {
    if (!availableNames.has(rule.category)) continue;
    let score = 0;
    for (const kw of rule.keywords) {
      if (containsKeyword(normText, kw)) {
        // Cụm từ dài hơn được ưu tiên cao hơn từ đơn
        score += kw.includes(' ') ? 3 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = rule.category;
    }
  }

  if (bestCategory) return bestCategory;

  // 3) Khớp tên bất kỳ danh mục nào cùng loại (kể cả đã đổi tên)
  for (const cat of sameTypeCats) {
    if (cat.isFallback) continue;
    const tokens = cat.name
      .split(/[/,&]/)
      .map((s) => stripDiacritics(s))
      .filter((s) => s.length >= 2);
    if (tokens.some((tok) => containsKeyword(normText, tok))) {
      return cat.name;
    }
  }

  return getFallbackCategory(type);
}

export function smartParse(
  text: string,
  categories: CategoryItem[] = DEFAULT_CATEGORIES
): ParsedTransaction {
  const trimmed = text.trim();
  const norm = stripDiacritics(trimmed);
  const amount = parseAmount(trimmed);
  const date = parseDate(trimmed);
  const type = detectType(norm);
  const category = detectCategory(norm, type, categories);

  // Làm sạch ghi chú ngắn gọn nhưng vẫn giữ ý nghĩa câu gốc
  const note = trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : category;

  return {
    type,
    amount,
    date,
    category,
    note,
  };
}
