import {
  DEFAULT_CATEGORIES,
  getFallbackCategory,
  todayISO,
  type CategoryItem,
  type TransactionType,
} from './types';

export class GeminiApiError extends Error {
  code: number | string;
  detail?: string;

  constructor(code: number | string, detail?: string) {
    super(detail || String(code));
    this.name = 'GeminiApiError';
    this.code = code;
    this.detail = detail;
  }
}

export interface GeminiParseResult {
  type: TransactionType;
  amount: number;
  date: string;
  category: string;
  note: string;
}

export function isValidGeminiKey(key: string): boolean {
  const trimmed = key.trim();
  return trimmed.length >= 20 && !/\s/.test(trimmed);
}

function formatCategoryLines(list: CategoryItem[]): string {
  return list
    .map((c) => (c.description ? `- "${c.name}" (${c.description})` : `- "${c.name}"`))
    .join('\n');
}

export async function callGemini(
  text: string,
  apiKey: string,
  categories: CategoryItem[] = DEFAULT_CATEGORIES
): Promise<GeminiParseResult> {
  const cleanText = text.trim();
  if (!cleanText) {
    throw new GeminiApiError('EMPTY_INPUT', 'Vui lòng nhập nội dung giao dịch.');
  }

  const resolvedKey = apiKey.trim();
  if (!isValidGeminiKey(resolvedKey)) {
    throw new GeminiApiError('NO_API_KEY', 'Chưa cấu hình hoặc sai định dạng Gemini API Key trong mục Cài đặt.');
  }

  const today = todayISO();
  const expenseCats = categories.filter((c) => c.type === 'expense');
  const incomeCats = categories.filter((c) => c.type === 'income');
  const finalExpense = expenseCats.length > 0 ? expenseCats : DEFAULT_CATEGORIES.filter((c) => c.type === 'expense');
  const finalIncome = incomeCats.length > 0 ? incomeCats : DEFAULT_CATEGORIES.filter((c) => c.type === 'income');
  const allNames = Array.from(new Set([...finalExpense, ...finalIncome].map((c) => c.name)));

  const systemInstruction = `Bạn là trợ lý phân tích giao dịch tài chính cá nhân tiếng Việt cho ứng dụng "Vi Ví".
Hôm nay là ngày ${today}.
Nhiệm vụ: đọc câu người dùng nhập và trích xuất đúng 1 giao dịch thành JSON theo schema.

Quy tắc:
1. "type": "income" nếu là tiền nhận vào (lương, thưởng, hoa hồng, bán hàng, làm thêm, lãi suất, được biếu/tặng, lì xì, hoàn tiền...), ngược lại là "expense".
2. "amount": số tiền nguyên (đơn vị VNĐ). Ví dụ: "40k" -> 40000, "3100k" -> 3100000, "1.5tr" hoặc "1tr5" -> 1500000, "15tr" -> 15000000, "5 lít" -> 500000, "1 củ" -> 1000000. Nếu không có số tiền thì trả về 0.
3. "date": định dạng YYYY-MM-DD tính theo hôm nay (${today}). Hỗ trợ diễn đạt tương đối như "hôm nay", "hôm qua", "hôm kia", "thứ 6 tuần trước", "thứ 2", "15/12"...
4. "category": BẮT BUỘC chọn chính xác 1 tên từ đúng nhóm danh mục dưới đây:
  - Nếu type = "expense", CHỈ chọn trong danh mục CHI TIÊU:
${formatCategoryLines(finalExpense)}
  - Nếu type = "income", CHỈ chọn trong danh mục THU NHẬP:
${formatCategoryLines(finalIncome)}
   Nếu không khớp danh mục nào, chọn "${getFallbackCategory('expense')}" cho expense hoặc "${getFallbackCategory('income')}" cho income.
5. "note": mô tả ngắn gọn, rõ ràng giao dịch bằng tiếng Việt (giữ lại chi tiết chính như tên món đồ, loại xe, mục đích).`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(resolvedKey)}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: cleanText }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              type: { type: 'STRING', enum: ['income', 'expense'] },
              amount: { type: 'INTEGER' },
              date: { type: 'STRING' },
              category: { type: 'STRING', enum: allNames },
              note: { type: 'STRING' },
            },
            required: ['type', 'amount', 'date', 'category', 'note'],
          },
        },
      }),
    });
  } catch {
    throw new GeminiApiError('NETWORK', 'Không kết nối được tới Gemini API.');
  }

  let data: Record<string, any> = {};
  try {
    data = (await response.json()) as Record<string, any>;
  } catch {
    data = {};
  }

  if (!response.ok) {
    const detail = data?.error?.message || `Gemini API trả về lỗi (${response.status}).`;
    throw new GeminiApiError(response.status, detail);
  }

  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    throw new GeminiApiError('PARSE_ERROR', 'AI trả về dữ liệu không đúng định dạng.');
  }

  const type: TransactionType = payload.type === 'income' ? 'income' : 'expense';
  const amount = Math.max(0, Math.round(Number(payload.amount) || 0));
  const rawDate = typeof payload.date === 'string' ? payload.date : '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : today;
  const validCatNames = categories.filter((c) => c.type === type).map((c) => c.name);
  const rawCategory = typeof payload.category === 'string' ? payload.category.trim() : '';
  const category = validCatNames.includes(rawCategory)
    ? rawCategory
    : getFallbackCategory(type);
  const note =
    typeof payload.note === 'string' && payload.note.trim() ? payload.note.trim() : cleanText;

  if (amount <= 0) {
    throw new GeminiApiError(
      'INVALID_AMOUNT',
      'Không tìm thấy số tiền trong câu. Hãy ghi rõ, ví dụ: "mua xà phòng 40k".'
    );
  }

  return { type, amount, date, category, note };
}

export async function transcribeAudio(
  audioBase64: string,
  mimeType: string,
  apiKey: string
): Promise<string> {
  const resolvedKey = apiKey.trim();
  if (!isValidGeminiKey(resolvedKey)) {
    throw new GeminiApiError('NO_API_KEY', 'Chưa cấu hình Gemini API Key để chép lời.');
  }

  const cleanMime = mimeType.trim().split(';')[0] || 'audio/webm';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(resolvedKey)}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: audioBase64.trim(),
                },
              },
              {
                text: 'Chép lại chính xác lời nói tiếng Việt về giao dịch thu chi (ví dụ: ăn phở 50k, đổ xăng 80 nghìn, nhận lương 15 triệu). Chỉ trả về đúng nội dung nghe được, không thêm giải thích hay dấu ngoặc.',
              },
            ],
          },
        ],
      }),
    });
  } catch {
    throw new GeminiApiError('NETWORK', 'Không kết nối được tới máy chủ nhận diện giọng nói.');
  }

 let data: Record<string, any> = {};
  try {
    data = (await response.json()) as Record<string, any>;
  } catch {
    data = {};
  }

  if (!response.ok) {
    const detail = data?.error?.message || 'Không chuyển được giọng nói thành văn bản.';
    throw new GeminiApiError(response.status, detail);
  }

  return (data?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
}
