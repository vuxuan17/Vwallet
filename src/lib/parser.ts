import { CATEGORIES, INCOME_CATEGORY, todayISO, type Transaction, type TransactionType, uid } from './types';

interface DateInfo {
  date: string;
  matched: boolean;
}

function parseDayWord(text: string, now: Date): DateInfo | null {
  let m = text.match(/hôm\s*nay/i);
  if (m) return { date: isoShift(now, 0), matched: true };

  m = text.match(/hôm\s*kia/i);
  if (m) return { date: isoShift(now, -2), matched: true };

  m = text.match(/hôm\s*qua/i);
  if (m) return { date: isoShift(now, -1), matched: true };

  return null;
}

function isoShift(d: Date, deltaDays: number): string {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + deltaDays);
  return toISO(copy);
}

function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const DAY_INDEX: Record<string, number> = {
  'chủ nhật': 0,
  'chunhat': 0,
  'chủ-nhật': 0,
  'thứ hai': 1,
  'thứ 2': 1,
  'thứhai': 1,
  'thứ ba': 2,
  'thứ 3': 2,
  'thứba': 2,
  'thứ tư': 3,
  'thứ 4': 3,
  'thứtư': 3,
  'thứ năm': 4,
  'thứ 5': 4,
  'thứnăm': 4,
  'thứ sáu': 5,
  'thứ 6': 5,
  'thứsáu': 5,
  'thứ bảy': 6,
  'thứ 7': 6,
  'thứbảy': 6,
};

function parseWeekday(text: string, now: Date): DateInfo | null {
  const lower = text.toLowerCase();

  const weekdayMatch = lower.match(/(chủ\s*nhật|chunhat|thứ\s*(hai|ba|tư|năm|sáu|bảy|[2-7]))/);
  if (!weekdayMatch) return null;

  const target = findDayIndex(lower, weekdayMatch[1].replace(/\s+/g, ' ').trim());
  if (target === null) return null;

  const lastWeek = /tuần\s*(trước|vừa\s*rồi|qua)/.test(lower);
  const thisWeek = /tuần\s*này/.test(lower);
  const today = now.getDay();

  let diff = target - today;
  if (lastWeek) {
    if (diff >= 0) diff -= 7;
    if (diff === 0) diff = -7;
  } else if (thisWeek) {
    if (diff > 0) diff -= 7;
  } else {
    if (diff > 0) diff -= 7;
  }
  return { date: isoShift(now, diff), matched: true };
}

function findDayIndex(lower: string, word: string): number | null {
  for (const [key, val] of Object.entries(DAY_INDEX)) {
    const re = new RegExp(key.replace(/\s/g, '\\s*'), 'i');
    if (re.test(word) || word.includes(key)) return val;
  }
  return null;
}

function parseDayMonth(text: string, now: Date): DateInfo | null {
  const m = text.match(/ngày\s*(\d{1,2})[\/\-\.](\d{1,2})(?:[\/\-\.](\d{2,4}))?/);
  if (!m) return null;

  let day = parseInt(m[1], 10);
  let month = parseInt(m[2], 10);
  let year = m[3] ? parseInt(m[3], 10) : now.getFullYear();
  if (year < 100) year += 2000;

  if (day > 12 && month <= 12) {
    // dd/mm
  } else if (month > 12 && day <= 12) {
    // mm/dd — hoán đổi
    [day, month] = [month, day];
  }

  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  const candidate = new Date(year, month - 1, day);
  if (candidate.getFullYear() !== year || candidate.getMonth() !== month - 1 || candidate.getDate() !== day) return null;

  return { date: toISO(candidate), matched: true };
}

function parseRelativeNumber(text: string, now: Date): DateInfo | null {
  const m = text.match(/(\d+)\s*ngày\s*(trước|sau)/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  const delta = m[2].toLowerCase() === 'trước' ? -n : n;
  return { date: isoShift(now, delta), matched: true };
}

export function parseDateFromText(text: string, now = new Date()): DateInfo {
  const lower = text.toLowerCase();
  if (/\btháng\s*(trước|vừa\s*rồi)\b/.test(lower) || /tháng\s*(1[0-2]|[1-9])\b/.test(lower)) {
    // vẫn thử các pattern cụ thể dưới, không chặn
  }

  const parsers = [
    (t: string) => parseDayWord(t, now),
    (t: string) => parseWeekday(t, now),
    (t: string) => parseDayMonth(t, now),
    (t: string) => parseRelativeNumber(t, now),
  ];

  for (const parser of parsers) {
    const result = parser(text);
    if (result?.matched) return result;
  }

  return { date: todayISO(), matched: false };
}

const SHORT_MULTIPLIERS: Array<{ re: RegExp; factor: number }> = [
  { re: /\d\s*(tr|triệu|tr\/)\b/i, factor: 1_000_000 },
  { re: /\d\s*(k|nghìn|ngan)\b/i, factor: 1_000 },
  { re: /\d\s*(chục)\b/i, factor: 10_000 },
];

export function parseAmountFromText(text: string): number | null {
  const cleaned = text.toLowerCase().replace(/,/g, '.');

  // 1.5tr, 15tr, 2.5 triệu
  let m = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(tr|triệu|tr)/);
  if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 1_000_000);

  // 3100k, 40k, 40 nghìn
  m = cleaned.match(/(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngan)\b/);
  if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 1_000);

  // 40.000đ, 40,000 đ
  m = cleaned.match(/(\d{1,3}(?:[.,]\d{3})+)\s*(?:đ|vnd|đồng)?/);
  if (m) return parseInt(m[1].replace(/[.,]/g, ''), 10);

  // 150000
  m = cleaned.match(/\b(\d{4,12})\b/);
  if (m) return parseInt(m[1], 10);

  // 40 (số nhỏ, không đuôi — coi là nghìn nếu <= 999)
  m = cleaned.match(/\b(\d{1,3})\b/);
  if (m) return parseInt(m[1], 10) * 1_000;

  return null;
}

interface CategoryRule {
  category: string;
  keywords: string[];
}

const CATEGORY_RULES: CategoryRule[] = [
  {
    category: 'Ăn uống',
    keywords: [
      'ăn', 'uống', 'cơm', 'phở', 'bún', 'mì', 'hủ tiếu', 'bánh mì', 'bánh', 'trà sữa',
      'cà phê', 'cafe', 'coffee', 'trà', 'nước', 'trà chanh', 'nước ép', 'sữa',
      'lẩu', 'nướng', 'bbq', 'sushi', 'gà rán', 'kfc', 'mcdonald', 'lotteria',
      'cheese', 'ngon', 'quán', 'bữa', 'sáng', 'trưa', 'tối', 'đồ ăn', 'giao đồ',
      'grabfood', 'shopeefood', 'baemin', 'food', 'snack', 'kem', 'chè', 'xôi',
      'bánh bao', 'bánh tráng', 'rau', 'thịt', 'cá', 'trứng', 'siêu thị đồ ăn',
    ],
  },
  {
    category: 'Di chuyển/Xe cộ',
    keywords: [
      'sửa xe', 'bảo dưỡng', 'bảo dưỡng xe', 'thay nhớt', 'đổ xăng', 'xăng', 'rửa xe',
      'gửi xe', 'gửi bánh', 'lốp', 'pcx', 'sh', 'wave', 'air blade', 'airblade', 'vision',
      'grab', 'be', 'xanh sm', 'xanhsm', 'taxi', 'g7', 'mai linh', 'vinasun',
      'xe buýt', 'bus', 'vé xe', 'tàu', 'máy bay', 'vé máy bay', 'thuê xe', 'ô tô',
      'gara', 'vỏ xe', 'phanh', 'ykiho', 'gmbh', 'xăng xe', 'máy bay', 'parking',
    ],
  },
  {
    category: 'Mua sắm/Sinh hoạt',
    keywords: [
      'mua', 'sắm', 'siêu thị', 'supermarket', 'shopee', 'lazada', 'tiki', 'tiktok shop',
      'xà phòng', 'xà bông', 'sữa tắm', 'dầu gội', 'kem đánh răng', 'đánh răng',
      'giấy vệ sinh', 'giấy', 'nước rửa', 'bình nước', 'quần', 'áo', 'giày', 'dép',
      'túi', 'mũ', 'kính', 'đồng hồ', 'trang phục', 'my pham', 'mỹ phẩm', 'nước hoa',
      'đồ gia dụng', 'nồi', 'chảo', 'chén', 'bát', 'đũa', 'ly', 'cốc', 'gối', 'chăn',
      'quạt', 'bàn', 'ghế', 'kệ', 'tủ', 'decor', 'hàng nhà', 'bách hóa', 'tạp hóa',
      'chợ', 'chợ đầu mối', 'hàng xanh', 'grocery', 'market',
    ],
  },
  {
    category: 'Hóa đơn',
    keywords: [
      'hóa đơn', 'hoá đơn', 'hoá don', 'hoadon', 'điện', 'tiền điện', 'nước', 'tiền nước',
      'internet', 'wifi', 'network', 'trả góp', 'trả tiền nhà', 'tiền nhà', 'thuê nhà',
      'phí', 'phí dịch vụ', 'phí quản lý', 'truyền hình', 'cáp', 'fpt', 'vnpt', 'viettel',
      'wifi', 'phone', 'điện thoại', 'nạp tiền điện thoại', 'thẻ', 'lãi', 'vay', 'nợ',
      'bảo hiểm', 'bảo hiểm y tế', 'bảo hiểm xe', 'đăng kiểm', 'thuế', 'phạt',
    ],
  },
  {
    category: 'Giải trí',
    keywords: [
      'xem phim', 'phim', 'cinema', 'lotte cinema', 'cgv', 'bhd', 'galaxy cinema',
      'game', 'chơi game', 'gaming', 'steam', 'liên quân', 'lmht', 'valorant', 'pubg',
      'genshin', 'hoyoverse', 'nạp game', 'thẻ game', 'karaoke', 'hát', 'bar', 'club',
      'quầy bar', 'rượu', 'bia', 'nhậu', 'gym', 'yoga', 'pilates', 'bơi', 'cầu lông',
      'bóng đá', 'bóng rổ', 'tennis', 'pickleball', 'thể thao', 'du lịch', 'travel',
      'khách sạn', 'hotel', 'homestay', 'resort', 'vé vào cổng', 'công viên', 'khu vui chơi',
      'bookstore', 'netflix', 'spotify', 'youtube premium', 'disney', 'subscription',
      'đăng ký', 'membership', 'sự kiện', 'concert', 'show', 'vui chơi',
    ],
  },
  {
    category: 'Sức khỏe',
    keywords: [
      'bệnh viện', 'viện', 'phòng khám', 'khám', 'khám bệnh', 'bác sĩ', 'thuốc',
      'mua thuốc', 'nhà thuốc', 'long chau', 'pharmacity', 'an khang', 'medicare',
      'tẩy răng', 'cạo vôi', 'niềng răng', 'nha khoa', 'răng', 'mắt', 'kính mắt',
      'tiêm', 'vắc xin', 'vaccine', 'xét nghiệm', 'siêu âm', 'chụp X-quang', 'mri',
      'vật lý trị liệu', 'massage', 'spa', 'chiropractor', 'dinh dưỡng', 'vitamin',
      'thực phẩm chức năng', 'tpcn', 'sức khỏe', 'y tế', 'gym membership', 'yoga',
      'bảo hiểm sức khỏe', 'tái khám', 'cấp cứu', 'sốt', 'cảm', 'đau', 'chữa',
    ],
  },
];

export function guessCategoryFromText(text: string, type: TransactionType): string {
  if (type === 'income') return INCOME_CATEGORY;

  const lower = text.toLowerCase();
  for (const rule of CATEGORY_RULES) {
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) return rule.category;
    }
  }
  return 'Khác';
}

export function guessTypeFromText(text: string): TransactionType {
  const lower = text.toLowerCase();
  const incomeKeywords = [
    'nhận lương', 'lương', 'thu nhập', 'thu được', 'bán', 'thu về', 'nhận', 'thưởng',
    'bonus', 'hoàn tiền', 'refund', 'lãi', 'đầu tư', 'cổ tức', 'trúng', 'thưởng tết',
    'tháng 13', 'quà', 'được tặng', 'trả lại', 'từواره', 'kiếm được', 'thu ',
  ];
  if (incomeKeywords.some((kw) => lower.includes(kw))) return 'income';
  return 'expense';
}

export function smartParse(text: string, now = new Date()): Omit<Transaction, 'id' | 'source' | 'createdAt'> {
  const type = guessTypeFromText(text);
  const amount = parseAmountFromText(text) ?? 0;
  const { date } = parseDateFromText(text, now);
  const category = guessCategoryFromText(text, type);
  const note = buildNote(text);
  return { type, amount, date, category, note };
}

function buildNote(text: string): string {
  let note = text.trim();
  // Loại bỏ phần ngày tháng khỏi ghi chú
  note = note.replace(/(hôm\s*nay|hôm\s*kia|hôm\s*qua|tuần\s*(trước|này|vừa\s*rồi)|ngày\s*\d{1,2}[\/\-\.]\d{1,2}(?:[\/\-\.]\d{2,4})?|\d+\s*ngày\s*(trước|sau))/gi, '');
  note = note.replace(/(chủ\s*nhật|chunhat|thứ\s*(hai|ba|tư|năm|sáu|bảy|[2-7]))/gi, '');
  note = note.replace(/\s+/g, ' ').trim();
  if (!note) note = text.trim();
  return note.slice(0, 120);
}
