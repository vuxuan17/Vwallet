import { callGemini, GeminiApiError, isValidGeminiKey } from './gemini';
import { smartParse } from './parser';
import { loadApiKey } from './storage';
import { uid, type CategoryItem, type ChatMessage, type Transaction } from './types';

const SOURCE_LABEL: Record<Transaction['source'], string> = {
  gemini: 'AI Gemini',
  parser: 'Smart Parser',
  csv: 'File CSV',
  json: 'Sao lưu JSON',
};

function buildSavedMsg(
  pendingId: string,
  result: { type: 'income' | 'expense'; amount: number; date: string; category: string; note: string },
  source: Transaction['source']
): ChatMessage {
  const txn: Transaction = {
    id: uid(),
    ...result,
    source,
    createdAt: Date.now(),
  };
  return {
    id: pendingId,
    role: 'assistant',
    status: 'done',
    transaction: txn,
    text: `Đã lưu · ${SOURCE_LABEL[source]}`,
  };
}

export async function analyzeTransactionMessage(
  pendingId: string,
  text: string,
  categories: CategoryItem[]
): Promise<ChatMessage> {
  const apiKey = loadApiKey();
  const hasLocalKey = isValidGeminiKey(apiKey);

  const runSmartParser = (): ChatMessage => {
    try {
      const result = smartParse(text, categories);
      if (result.amount <= 0) {
        return {
          id: pendingId,
          role: 'assistant',
          status: 'error',
          errorInfo: 'Không tìm thấy số tiền trong câu. Hãy ghi rõ, ví dụ: "mua xà phòng 40k".',
        };
      }
      return buildSavedMsg(pendingId, result, 'parser');
    } catch {
      return {
        id: pendingId,
        role: 'assistant',
        status: 'error',
        errorInfo: 'Không phân tích được câu này.',
      };
    }
  };

  try {
    const result = await callGemini(text, apiKey, categories);
    return buildSavedMsg(pendingId, result, 'gemini');
  } catch (e) {
    if (e instanceof GeminiApiError && e.code === 'NO_API_KEY' && !hasLocalKey) {
      await new Promise((r) => setTimeout(r, 250));
      return runSmartParser();
    }
    const info =
      e instanceof GeminiApiError
        ? `Mã lỗi ${e.code}: ${e.detail ?? 'Không rõ nguyên nhân.'}`
        : 'Lỗi không xác định khi gọi Gemini API.';
    return { id: pendingId, role: 'assistant', status: 'error', errorInfo: info };
  }
}
