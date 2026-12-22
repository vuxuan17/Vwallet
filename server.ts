import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface IncomingCategory {
  name: string;
  type: 'income' | 'expense';
  description?: string;
}

const DEFAULT_EXPENSE: IncomingCategory[] = [
  { name: 'Ăn uống', type: 'expense', description: 'cơm, phở, cà phê, trà sữa, đi chợ' },
  { name: 'Di chuyển / Xe cộ', type: 'expense', description: 'đổ xăng, sửa xe, bảo dưỡng, gửi xe, pcx, sh, grab, taxi' },
  { name: 'Mua sắm', type: 'expense', description: 'quần áo, đồ điện tử, mỹ phẩm, Shopee/Lazada' },
  { name: 'Sinh hoạt / Gia đình', type: 'expense', description: 'xà phòng, đồ gia dụng, tiền cho con/gia đình' },
  { name: 'Hóa đơn & Tiện ích', type: 'expense', description: 'điện, nước, internet, điện thoại, tiền nhà' },
  { name: 'Hiếu hỉ / Quà tặng', type: 'expense', description: 'thăm hỏi, mừng cưới, đám giỗ, sinh nhật, biếu tặng' },
  { name: 'Con cái / Giáo dục', type: 'expense', description: 'học phí, sách vở, sữa bỉm, khóa học' },
  { name: 'Thú cưng', type: 'expense', description: 'thức ăn, cát vệ sinh, tắm tỉa, khám thú y, tiêm phòng, đồ chơi cho chó mèo' },
  { name: 'Sức khỏe', type: 'expense', description: 'thuốc, khám bệnh, bảo hiểm, tập gym' },
  { name: 'Giải trí / Du lịch', type: 'expense', description: 'xem phim, du lịch, game, thể thao' },
  { name: 'Đầu tư / Tiết kiệm', type: 'expense', description: 'gửi tiết kiệm, mua vàng, chứng khoán' },
  { name: 'Khác', type: 'expense', description: 'khoản chi khác' },
];

const DEFAULT_INCOME: IncomingCategory[] = [
  { name: 'Lương', type: 'income', description: 'lương tháng' },
  { name: 'Thưởng / Hoa hồng', type: 'income', description: 'thưởng, hoa hồng, phụ cấp' },
  { name: 'Kinh doanh / Làm thêm', type: 'income', description: 'bán hàng, làm thêm, freelance' },
  { name: 'Đầu tư / Lãi suất', type: 'income', description: 'lãi ngân hàng, cổ tức, chốt lời' },
  { name: 'Được biếu / Tặng', type: 'income', description: 'được biếu, được tặng, lì xì, hoàn tiền' },
  { name: 'Thu nhập khác', type: 'income', description: 'khoản thu khác' },
];

function buildClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function buildAudioClient(apiKey: string): GoogleGenAI {
  // Audio transcription requires v1beta
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function formatCategoryLines(list: IncomingCategory[]): string {
  return list
    .map((c) => (c.description ? `- "${c.name}" (${c.description})` : `- "${c.name}"`))
    .join('\n');
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.post('/api/gemini/parse', async (req, res) => {
    const body = req.body as {
      text?: unknown;
      today?: unknown;
      categories?: unknown;
      apiKey?: unknown;
    };

    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({ code: 'EMPTY_INPUT', detail: 'Vui lòng nhập nội dung giao dịch.' });
      return;
    }

    const userKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const resolvedKey = userKey || process.env.GEMINI_API_KEY?.trim() || '';
    if (!resolvedKey) {
      res.status(503).json({
        code: 'NO_API_KEY',
        detail: 'Chưa cấu hình Gemini API Key.',
      });
      return;
    }

    const today =
      typeof body.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.today)
        ? body.today
        : new Date().toISOString().slice(0, 10);

    const rawCategories = Array.isArray(body.categories) ? body.categories : [];
    const validCategories: IncomingCategory[] = rawCategories
      .filter(
        (c): c is IncomingCategory =>
          Boolean(c) &&
          typeof c === 'object' &&
          typeof (c as IncomingCategory).name === 'string' &&
          (c as IncomingCategory).name.trim().length > 0 &&
          ((c as IncomingCategory).type === 'expense' || (c as IncomingCategory).type === 'income')
      )
      .map((c) => ({
        name: c.name.trim(),
        type: c.type,
        description: typeof c.description === 'string' ? c.description.trim() : '',
      }));

    const expenseCats = validCategories.filter((c) => c.type === 'expense');
    const incomeCats = validCategories.filter((c) => c.type === 'income');
    const finalExpense = expenseCats.length > 0 ? expenseCats : DEFAULT_EXPENSE;
    const finalIncome = incomeCats.length > 0 ? incomeCats : DEFAULT_INCOME;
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
   Nếu không khớp danh mục nào, chọn "${finalExpense.find((c) => c.name === 'Khác')?.name ?? finalExpense[finalExpense.length - 1].name}" cho expense hoặc "${finalIncome.find((c) => c.name === 'Thu nhập khác')?.name ?? finalIncome[finalIncome.length - 1].name}" cho income.
5. "note": mô tả ngắn gọn, rõ ràng giao dịch bằng tiếng Việt (giữ lại chi tiết chính như tên món đồ, loại xe, mục đích).`;

    try {
      const ai = buildClient(resolvedKey);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: text,
        system_instruction: systemInstruction,
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['income', 'expense'] },
              amount: { type: 'integer' },
              date: { type: 'string' },
              category: { type: 'string', enum: allNames },
              note: { type: 'string' },
            },
            required: ['type', 'amount', 'date', 'category', 'note'],
          },
        },
      });

      const rawOutput = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawOutput) as {
        type?: string;
        amount?: number;
        date?: string;
        category?: string;
        note?: string;
      };

      const type = parsed.type === 'income' ? 'income' : 'expense';
      const targetList = type === 'income' ? finalIncome : finalExpense;
      const fallbackName =
        type === 'income'
          ? targetList.find((c) => c.name === 'Thu nhập khác')?.name ?? targetList[targetList.length - 1].name
          : targetList.find((c) => c.name === 'Khác')?.name ?? targetList[targetList.length - 1].name;
      const category =
        parsed.category && targetList.some((c) => c.name === parsed.category)
          ? parsed.category
          : fallbackName;

      res.json({
        type,
        amount: Math.max(0, Math.round(Number(parsed.amount) || 0)),
        date:
          typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
            ? parsed.date
            : today,
        category,
        note: typeof parsed.note === 'string' && parsed.note.trim() ? parsed.note.trim() : text,
      });
    } catch (err: unknown) {
      const e = err as { status?: number; code?: number | string; message?: string };
      const status = typeof e.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 500;
      res.status(status).json({
        code: e.status ?? e.code ?? 'GEMINI_ERROR',
        detail: e.message || 'Không thể phân tích giao dịch bằng Gemini API.',
      });
    }
  });

  app.post('/api/gemini/transcribe', async (req, res) => {
    const body = req.body as {
      audioBase64?: unknown;
      mimeType?: unknown;
      apiKey?: unknown;
    };

    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType = typeof body.mimeType === 'string' && body.mimeType.trim()
      ? body.mimeType.trim().split(';')[0]
      : 'audio/webm';

    if (!audioBase64) {
      res.status(400).json({ code: 'EMPTY_AUDIO', detail: 'Không nhận được dữ liệu âm thanh.' });
      return;
    }

    const userKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
    const resolvedKey = userKey || process.env.GEMINI_API_KEY?.trim() || '';
    if (!resolvedKey) {
      res.status(503).json({
        code: 'NO_API_KEY',
        detail: 'Trình duyệt không hỗ trợ nhận diện giọng nói trực tiếp và chưa cấu hình Gemini API Key để chép lời.',
      });
      return;
    }

    try {
      const audioAi = buildAudioClient(resolvedKey);
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: 'Chép lại chính xác lời nói tiếng Việt về giao dịch thu chi (ví dụ: ăn phở 50k, đổ xăng 80 nghìn, nhận lương 15 triệu). Chỉ trả về đúng nội dung nghe được, không thêm giải thích hay dấu ngoặc.',
          },
        ],
        store: false,
      });

      const transcript = interaction.output_text?.trim() || '';
      res.json({ text: transcript });
    } catch (err: unknown) {
      const e = err as { status?: number; code?: number | string; message?: string };
      const status = typeof e.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 500;
      res.status(status).json({
        code: e.status ?? e.code ?? 'TRANSCRIBE_ERROR',
        detail: e.message || 'Không chuyển được giọng nói thành văn bản.',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Vi Ví server running at http://localhost:${port}`);
  });
}

createApp().catch((err) => {
  console.error(err);
  process.exit(1);
});
