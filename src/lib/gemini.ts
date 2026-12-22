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

export async function callGemini(
  text: string,
  apiKey: string,
  categories: CategoryItem[] = DEFAULT_CATEGORIES
): Promise<GeminiParseResult> {
  let response: Response;
  try {
    response = await fetch('/api/gemini/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        today: todayISO(),
        categories: categories.map((c) => ({
          name: c.name,
          type: c.type,
          description: c.description || '',
        })),
        apiKey: isValidGeminiKey(apiKey) ? apiKey.trim() : undefined,
      }),
    });
  } catch {
    throw new GeminiApiError('NETWORK', 'Không kết nối được tới máy chủ phân tích AI.');
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const code = (payload.code as number | string | undefined) ?? response.status;
    const detail = (payload.detail as string | undefined) ?? 'Gemini API trả về lỗi.';
    throw new GeminiApiError(code, detail);
  }

  const type: TransactionType = payload.type === 'income' ? 'income' : 'expense';
  const amount = Math.max(0, Math.round(Number(payload.amount) || 0));
  const rawDate = typeof payload.date === 'string' ? payload.date : '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayISO();
  const validCatNames = categories.filter((c) => c.type === type).map((c) => c.name);
  const rawCategory = typeof payload.category === 'string' ? payload.category.trim() : '';
  const category = validCatNames.includes(rawCategory)
    ? rawCategory
    : getFallbackCategory(type);
  const note =
    typeof payload.note === 'string' && payload.note.trim() ? payload.note.trim() : text.trim();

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
  let response: Response;
  try {
    response = await fetch('/api/gemini/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audioBase64,
        mimeType,
        apiKey: isValidGeminiKey(apiKey) ? apiKey.trim() : undefined,
      }),
    });
  } catch {
    throw new GeminiApiError('NETWORK', 'Không kết nối được tới máy chủ nhận diện giọng nói.');
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const code = (payload.code as number | string | undefined) ?? response.status;
    const detail = (payload.detail as string | undefined) ?? 'Không nhận diện được giọng nói.';
    throw new GeminiApiError(code, detail);
  }

  return typeof payload.text === 'string' ? payload.text.trim() : '';
}
