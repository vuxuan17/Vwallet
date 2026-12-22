import { CATEGORIES, INCOME_CATEGORY, isValidISODate, todayISO, type TransactionType } from './types';

export interface AIResult {
  type: TransactionType;
  amount: number;
  date: string;
  category: string;
  note: string;
}

export class GeminiApiError extends Error {
  code: string;
  detail?: string;
  constructor(code: string, detail?: string) {
    super(`Lỗi Gemini API ${code}`);
    this.code = code;
    this.detail = detail;
  }
}

export function isValidGeminiKey(key: unknown): key is string {
  return typeof key === 'string' && key.trim().length > 10;
}

export async function callGemini(text: string, apiKey: string): Promise<AIResult> {
  const today = todayISO();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const body = {
    contents: [
      {
        parts: [
          {
            text: `Hôm nay là ${today}. Danh mục hợp lệ: ${CATEGORIES.join(', ')}.
Phân tích câu giao dịch tài chính sau đây và trả về JSON object gồm 5 trường:
- "type": "income" hoặc "expense"
- "amount": số tiền VNĐ (hiểu các viết tắt: 40k = 40000, 1.5tr = 1500000, 50 nghìn = 50000)
- "date": ngày chuẩn YYYY-MM-DD tính từ hôm nay ${today} (hiểu "hôm nay", "hôm qua", "hôm kia", "thứ X tuần trước", "ngày X/Y")
- "category": chọn đúng 1 trong các danh mục trên. Nếu không chắc, chọn "Khác"
- "note": mô tả ngắn gọn giao dịch bằng tiếng Việt

Câu giao dịch: "${text}"`,
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
    },
  };

  let resp: Response;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new GeminiApiError('network', 'Không thể kết nối tới máy chủ Google. Kiểm tra kết nối mạng.');
  }

  if (!resp.ok) {
    const code = String(resp.status);
    let rawMessage: string | undefined;
    try {
      const err = await resp.json();
      if (typeof err?.error?.message === 'string' && err.error.message) rawMessage = err.error.message;
    } catch {
      /* phản hồi không phải JSON — bỏ qua */
    }
    const friendly = FRIENDLY_ERRORS[code] ?? 'Lỗi không xác định từ Google.';
    throw new GeminiApiError(
      code,
      rawMessage ? `${friendly} — Google trả về: "${rawMessage}"` : friendly
    );
  }

  const data = await resp.json();
  const rawText: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new GeminiApiError('empty', 'Google trả về kết quả rỗng. Vui lòng thử lại.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new GeminiApiError('parse', 'Kết quả từ AI không đúng định dạng JSON.');
  }

  return validateAIResult(parsed);
}

function validateAIResult(parsed: unknown): AIResult {
  const obj = parsed as Record<string, unknown>;
  if (!obj || typeof obj !== 'object') {
    throw new GeminiApiError('parse', 'Kết quả từ AI không đúng cấu trúc.');
  }

  const type: TransactionType = obj.type === 'income' ? 'income' : 'expense';
  const amountNum = Number(obj.amount);
  const amount = Number.isFinite(amountNum) && amountNum > 0 ? Math.round(amountNum) : 0;
  if (amount <= 0) throw new GeminiApiError('parse', 'AI không tìm thấy số tiền hợp lệ trong câu.');

  let date: unknown = obj.date;
  if (!isValidISODate(date)) date = todayISO();
  const dateStr = date as string;

  const category =
    typeof obj.category === 'string' && (CATEGORIES as readonly string[]).includes(obj.category)
      ? obj.category
      : 'Khác';

  const note = typeof obj.note === 'string' && obj.note.trim() ? obj.note.trim().slice(0, 120) : 'Giao dịch';

  return { type, amount, date: dateStr, category, note };
}

const FRIENDLY_ERRORS: Record<string, string> = {
  '400': 'Yêu cầu không hợp lệ (sai định dạng hoặc câu quá dài).',
  '401': 'Không xác thực được API Key.',
  '403': 'API Key bị từ chối truy cập (sai key hoặc chưa bật Gemini API).',
  '404': 'Không tìm thấy model Gemini (có thể model đã bị đổi tên).',
  '429': 'Đã vượt quá giới hạn lượt gọi (rate limit). Thử lại sau ít phút.',
  '500': 'Lỗi máy chủ Google. Thử lại sau.',
  '503': 'Dịch vụ Google tạm thời quá tải. Thử lại sau.',
  network: 'Lỗi kết nối mạng.',
  parse: 'Dữ liệu trả về không đúng định dạng.',
  empty: 'Kết quả rỗng.',
};
