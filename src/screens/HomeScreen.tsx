import { useEffect, useRef, useState } from 'react';
import { SendHorizonal, Sparkles } from 'lucide-react';
import EditSheet from '../components/EditSheet';
import ChatBubble from '../components/ChatBubble';
import TransactionCard, { SOURCE_LABEL } from '../components/TransactionCard';
import { callGemini, GeminiApiError, isValidGeminiKey } from '../lib/gemini';
import { smartParse } from '../lib/parser';
import { loadApiKey } from '../lib/storage';
import { formatVND, todayISO, uid, type ChatMessage, type Transaction } from '../lib/types';

interface HomeScreenProps {
  balance: number;
  monthIncome: number;
  monthExpense: number;
  transactions: Transaction[];
  onAdd: (txn: Transaction) => void;
  onUpdate: (txn: Transaction) => void;
  onDelete: (id: string) => void;
  onGoSettings: () => void;
}

export default function HomeScreen({
  balance,
  monthIncome,
  monthExpense,
  transactions,
  onAdd,
  onUpdate,
  onDelete,
  onGoSettings,
}: HomeScreenProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text || busyRef.current) return;
    busyRef.current = true;
    setInput('');

    const pendingId = uid();
    setMessages((prev) => [
      ...prev,
      { id: uid(), role: 'user', text, status: 'done' },
      { id: pendingId, role: 'assistant', status: 'pending' },
    ]);

    let finalMsg: ChatMessage;
    const apiKey = loadApiKey();

    if (isValidGeminiKey(apiKey)) {
      try {
        const result = await callGemini(text, apiKey);
        finalMsg = buildSavedMsg(pendingId, result, 'gemini');
      } catch (e) {
        const info =
          e instanceof GeminiApiError
            ? `Mã lỗi ${e.code}: ${e.detail ?? 'Không rõ nguyên nhân.'}`
            : 'Lỗi không xác định khi gọi Gemini API.';
        finalMsg = { id: pendingId, role: 'assistant', status: 'error', errorInfo: info };
      }
    } else {
      // Đợi một nhịp ngắn để thẻ "Đang phân tích..." kịp hiển thị
      await new Promise((r) => setTimeout(r, 350));
      try {
        const result = smartParse(text);
        if (result.amount <= 0) {
          finalMsg = {
            id: pendingId,
            role: 'assistant',
            status: 'error',
            errorInfo: 'Không tìm thấy số tiền trong câu. Hãy ghi rõ, ví dụ: "mua xà phòng 40k".',
          };
        } else {
          finalMsg = buildSavedMsg(pendingId, result, 'parser');
        }
      } catch {
        finalMsg = { id: pendingId, role: 'assistant', status: 'error', errorInfo: 'Không phân tích được câu này.' };
      }
    }

    if (finalMsg.transaction) onAdd(finalMsg.transaction);
    setMessages((prev) => prev.map((m) => (m.id === pendingId ? finalMsg : m)));
    busyRef.current = false;
  };

  const editingTxn = transactions.find((t) => t.id === editingId) ?? null;
  const editingMsg = messages.find((m) => m.transaction?.id === editingId);

  return (
    <div className="flex h-full flex-col">
      <header className="shrink-0 px-4 pt-5">
        <p className="text-xs font-medium text-slate-400">Số dư</p>
        <p className={`text-3xl font-bold tracking-tight ${balance < 0 ? 'text-rose-400' : 'text-slate-50'}`}>
          {formatVND(balance)}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2">
            <p className="text-[11px] font-medium text-emerald-400/80">Thu tháng này</p>
            <p className="text-sm font-bold text-emerald-400">{formatVND(monthIncome)}</p>
          </div>
          <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2">
            <p className="text-[11px] font-medium text-rose-400/80">Chi tháng này</p>
            <p className="text-sm font-bold text-rose-400">{formatVND(monthExpense)}</p>
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-700 p-5 text-center">
            <Sparkles size={22} className="mx-auto mb-2 text-emerald-400" />
            <p className="text-sm font-semibold text-slate-200">Nhập giao dịch bằng một câu</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Ví dụ: <span className="text-slate-300">"sửa pcx 3100k thứ 6 tuần trước"</span>,{' '}
              <span className="text-slate-300">"mua xà phòng 40k hôm kia"</span>,{' '}
              <span className="text-slate-300">"nhận lương 15tr"</span>
            </p>
          </div>
        )}
        {messages.map((msg) => {
          const isSaved = msg.status === 'done' && msg.transaction;
          return (
            <div key={msg.id} className="space-y-2">
              <ChatBubble msg={msg} />
              {isSaved && msg.transaction && (
                <TransactionCard
                  txn={msg.transaction}
                  statusLabel={`Đã lưu · ${SOURCE_LABEL[msg.transaction.source]}`}
                  onEdit={() => setEditingId(msg.transaction!.id)}
                  onDelete={() => {
                    onDelete(msg.transaction!.id);
                    setMessages((prev) => prev.filter((m) => m.id !== msg.id && m.transaction?.id !== msg.transaction!.id));
                  }}
                />
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="shrink-0 border-t border-slate-800 bg-slate-900/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && send()}
            placeholder="Nhập giao dịch... (VD: ăn phở 50k)"
            className="min-w-0 flex-1 rounded-full border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-emerald-500"
          />
          <button
            onClick={send}
            disabled={!input.trim()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white transition active:scale-95 disabled:opacity-40 enabled:hover:bg-emerald-400"
          >
            <SendHorizonal size={18} />
          </button>
        </div>
      </div>

      {editingTxn && editingMsg && (
        <EditSheet
          txn={editingTxn}
          onSave={(updated) => {
            onUpdate(updated);
            setMessages((prev) =>
              prev.map((m) => (m.transaction?.id === updated.id ? { ...m, transaction: updated } : m))
            );
            setEditingId(null);
          }}
          onClose={() => setEditingId(null)}
        />
      )}
    </div>
  );
}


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
  const label = SOURCE_LABEL[source];
  return {
    id: pendingId,
    role: 'assistant',
    status: 'done',
    transaction: txn,
    text: `Đã lưu · ${label}`,
  };
}


