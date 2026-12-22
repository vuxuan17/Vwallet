import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  Mic,
  Pencil,
  RotateCcw,
  SendHorizonal,
  Sparkles,
  Square,
  Wallet,
  X,
} from 'lucide-react';
import EditSheet from '../components/EditSheet';
import ChatBubble from '../components/ChatBubble';
import ConfirmModal from '../components/ConfirmModal';
import TransactionCard, { SOURCE_LABEL } from '../components/TransactionCard';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { smartParse } from '../lib/parser';
import { analyzeTransactionMessage } from '../lib/quickAdd';
import {
  formatShortDate,
  formatVND,
  uid,
  type BudgetConfig,
  type CategoryItem,
  type ChatMessage,
  type Transaction,
} from '../lib/types';

interface HomeScreenProps {
  balance: number;
  monthIncome: number;
  monthExpense: number;
  budgetSpent: number;
  budgetConfig: BudgetConfig;
  categories: CategoryItem[];
  transactions: Transaction[];
  onAdd: (txn: Transaction) => void;
  onUpdate: (txn: Transaction) => void;
  onDelete: (id: string) => void;
  onUpdateBudget: (amount: number) => void;
  onResetBudget: () => void;
  onGoSettings: () => void;
  autoFocusChat?: boolean;
  onChatAutoFocused?: () => void;
  autoStartVoice?: boolean;
  onVoiceAutoStarted?: () => void;
}

const BUDGET_PRESETS = [2_000_000, 3_000_000, 5_000_000, 8_000_000, 10_000_000, 15_000_000];

export default function HomeScreen({
  balance,
  monthIncome,
  monthExpense,
  budgetSpent,
  budgetConfig,
  categories,
  transactions,
  onAdd,
  onUpdate,
  onDelete,
  onUpdateBudget,
  onResetBudget,
  autoFocusChat,
  onChatAutoFocused,
  autoStartVoice,
  onVoiceAutoStarted,
}: HomeScreenProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState('');
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendText = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || busyRef.current) return;
      busyRef.current = true;
      setInput('');

      const pendingId = uid();
      setMessages((prev) => [
        ...prev,
        { id: uid(), role: 'user', text, status: 'done' },
        { id: pendingId, role: 'assistant', status: 'pending' },
      ]);

      const finalMsg = await analyzeTransactionMessage(pendingId, text, categories);
      if (finalMsg.transaction) onAdd(finalMsg.transaction);
      setMessages((prev) => prev.map((m) => (m.id === pendingId ? finalMsg : m)));
      busyRef.current = false;
    },
    [categories, onAdd]
  );

  const send = () => {
    void sendText(input);
  };

  const voice = useVoiceInput({
    onInterim: (text) => setInput(text),
    onFinal: (text) => {
      setInput(text);
      const parsed = smartParse(text, categories);
      if (parsed.amount > 0) {
        void sendText(text);
      } else {
        inputRef.current?.focus();
      }
    },
  });

  useEffect(() => {
    if (autoFocusChat) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
        onChatAutoFocused?.();
      }, 120);
      return () => window.clearTimeout(timer);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocusChat]);

  useEffect(() => {
    if (autoStartVoice) {
      voice.start();
      onVoiceAutoStarted?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartVoice]);

  const openBudgetEditor = () => {
    setBudgetDraft(budgetConfig.monthlyBudget > 0 ? String(budgetConfig.monthlyBudget) : '');
    setShowBudgetModal(true);
  };

  const saveBudget = () => {
    const parsed = Math.max(0, Math.round(Number(budgetDraft) || 0));
    onUpdateBudget(parsed);
    setShowBudgetModal(false);
  };

  const monthlyBudget = budgetConfig.monthlyBudget;
  const hasBudget = monthlyBudget > 0;
  const rawPct = hasBudget ? (budgetSpent / monthlyBudget) * 100 : 0;
  const displayPct = Math.round(rawPct);
  const clampedPct = Math.min(100, Math.max(0, rawPct));
  const remaining = monthlyBudget - budgetSpent;
  const isOver = hasBudget && rawPct >= 100;
  const isWarning = hasBudget && rawPct >= 75 && rawPct < 100;

  const barColorClass = isOver
    ? 'bg-rose-500'
    : isWarning
      ? 'bg-amber-500'
      : 'bg-emerald-500';
  const pctTextClass = isOver
    ? 'text-rose-400'
    : isWarning
      ? 'text-amber-400'
      : 'text-emerald-400';
  const cardBorderClass = isOver
    ? 'border-rose-500/40 bg-rose-500/5'
    : isWarning
      ? 'border-amber-500/35 bg-amber-500/5'
      : 'border-slate-700/70 bg-slate-800/60';

  const editingTxn = transactions.find((t) => t.id === editingId) ?? null;
  const editingMsg = messages.find((m) => m.transaction?.id === editingId);

  return (
    <div className="flex h-full flex-col">
      <header className="shrink-0 px-4 pt-5">
        <p className="text-xs font-medium text-slate-400">Số dư tháng này</p>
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

        {/* Thẻ Ngân sách tháng */}
        <div className={`mt-2.5 rounded-xl border px-3.5 py-2.5 transition-colors ${cardBorderClass}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Wallet size={14} className={hasBudget ? pctTextClass : 'text-slate-400'} />
              <p className="truncate text-xs font-semibold text-slate-200">Ngân sách tháng</p>
              {budgetConfig.budgetStartDate && (
                <span className="shrink-0 rounded bg-slate-700/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                  từ {formatShortDate(budgetConfig.budgetStartDate)}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                onClick={openBudgetEditor}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-700/70 px-2 py-1 text-[10px] font-medium text-slate-200 transition hover:bg-slate-600"
                title="Sửa nhanh ngân sách tháng"
              >
                <Pencil size={10} /> {hasBudget ? 'Sửa' : 'Đặt hạn mức'}
              </button>
              <button
                onClick={() => setShowResetConfirm(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-700/70 px-2 py-1 text-[10px] font-medium text-amber-300 transition hover:bg-amber-500/20"
                title="Reset tháng mới"
              >
                <RotateCcw size={10} /> Reset
              </button>
            </div>
          </div>

          {hasBudget ? (
            <>
              <div className="mt-2 flex items-baseline justify-between gap-2 text-[11px]">
                <span className="text-slate-300">
                  <span className="font-semibold text-slate-100">{formatVND(budgetSpent)}</span>
                  {' / '}
                  {formatVND(monthlyBudget)}
                </span>
                <span className={`font-bold ${pctTextClass}`}>{displayPct}%</span>
              </div>

              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-700/80">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
                  style={{ width: `${clampedPct}%` }}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                {isOver ? (
                  <p className="flex items-center gap-1 font-semibold text-rose-400">
                    <AlertTriangle size={12} />
                    Đã vượt ngân sách! ({formatVND(Math.abs(remaining))})
                  </p>
                ) : (
                  <p className="text-slate-400">
                    Còn lại được tiêu:{' '}
                    <span className={`font-semibold ${isWarning ? 'text-amber-300' : 'text-emerald-300'}`}>
                      {formatVND(remaining)}
                    </span>
                  </p>
                )}
              </div>
            </>
          ) : (
            <p className="mt-1.5 text-[11px] text-slate-400">
              Đã chi chu kỳ này: <span className="font-semibold text-slate-200">{formatVND(budgetSpent)}</span>
              {' · '}Chưa đặt hạn mức ngân sách.
            </p>
          )}
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-700 p-5 text-center">
            <Sparkles size={22} className="mx-auto mb-2 text-emerald-400" />
            <p className="text-sm font-semibold text-slate-200">Nhập hoặc nói giao dịch bằng một câu</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Ví dụ: <span className="text-slate-300">"sửa pcx 3100k thứ 6 tuần trước"</span>,{' '}
              <span className="text-slate-300">"mua cát mèo 120k hôm qua"</span>,{' '}
              <span className="text-slate-300">"nhận lương 15tr"</span>
            </p>
            <button
              onClick={voice.toggle}
              disabled={voice.isTranscribing}
              className="mt-3.5 inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-4 py-2 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40 transition active:scale-95 hover:bg-emerald-500/30 disabled:opacity-50"
            >
              <Mic size={14} /> Bấm để nói ngay
            </button>
          </div>
        )}
        {messages.map((msg) => {
          const isSaved = msg.status === 'done' && msg.transaction;
          return (
            <div key={msg.id} className="space-y-2">
              <ChatBubble msg={msg} categories={categories} />
              {isSaved && msg.transaction && (
                <TransactionCard
                  txn={msg.transaction}
                  statusLabel={`Đã lưu · ${SOURCE_LABEL[msg.transaction.source]}`}
                  categories={categories}
                  onEdit={() => setEditingId(msg.transaction!.id)}
                  onDelete={() => {
                    onDelete(msg.transaction!.id);
                    setMessages((prev) =>
                      prev.filter((m) => m.id !== msg.id && m.transaction?.id !== msg.transaction!.id)
                    );
                  }}
                />
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="shrink-0 border-t border-slate-800 bg-slate-900/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
        {(voice.isListening || voice.isTranscribing || voice.error) && (
          <div className="mx-auto mb-2 max-w-lg">
            {voice.isListening && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
                <span className="flex items-center gap-2 font-medium">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
                  {voice.mode === 'recorder'
                    ? 'Đang ghi âm... bấm Dừng để gửi'
                    : 'Đang nghe... hãy nói giao dịch (VD: ăn phở 50k)'}
                </span>
                <button
                  onClick={voice.stop}
                  className="shrink-0 rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white"
                >
                  Dừng & gửi
                </button>
              </div>
            )}
            {voice.isTranscribing && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-300">
                <Loader2 size={13} className="animate-spin" />
                Đang chuyển giọng nói thành văn bản...
              </div>
            )}
            {voice.error && !voice.isListening && !voice.isTranscribing && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
                <span className="leading-snug">{voice.error}</span>
                <button
                  onClick={voice.clearError}
                  className="shrink-0 rounded-full p-0.5 text-amber-300 hover:bg-amber-500/20"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>
        )}
        <div className="mx-auto flex max-w-lg items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && send()}
            placeholder={voice.isListening ? 'Đang nghe...' : 'Nhập hoặc bấm mic nói...'}
            className="min-w-0 flex-1 rounded-full border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-emerald-500"
          />
          <button
            onClick={voice.toggle}
            disabled={voice.isTranscribing}
            aria-label={voice.isListening ? 'Dừng ghi âm' : 'Nhập bằng giọng nói'}
            title={voice.isListening ? 'Dừng ghi âm' : 'Nhập bằng giọng nói'}
            className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition active:scale-95 disabled:opacity-50 ${
              voice.isListening
                ? 'bg-rose-500 shadow-lg shadow-rose-500/30'
                : 'bg-slate-700 hover:bg-slate-600'
            }`}
          >
            {voice.isListening && (
              <span className="absolute inset-0 animate-ping rounded-full bg-rose-400/40" />
            )}
            {voice.isTranscribing ? (
              <Loader2 size={18} className="animate-spin" />
            ) : voice.isListening ? (
              <Square size={15} fill="currentColor" />
            ) : (
              <Mic size={19} />
            )}
          </button>
          <button
            onClick={send}
            disabled={!input.trim() || voice.isTranscribing}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white transition active:scale-95 disabled:opacity-40 enabled:hover:bg-emerald-400"
          >
            <SendHorizonal size={18} />
          </button>
        </div>
      </div>

      {editingTxn && editingMsg && (
        <EditSheet
          txn={editingTxn}
          categories={categories}
          onSave={(updated) => {
            onUpdate(updated);
            setMessages((prev) =>
              prev.map((m) => (m.transaction?.id === updated.id ? { ...m, transaction: updated } : m))
            );
          }}
          onClose={() => setEditingId(null)}
        />
      )}

      {/* Modal sửa nhanh Ngân sách tháng */}
      {showBudgetModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setShowBudgetModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl border-t border-slate-700 bg-slate-900 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-100">Đặt ngân sách chi tiêu tháng</h3>
              <button
                onClick={() => setShowBudgetModal(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-400">Hạn mức (VNĐ)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={budgetDraft}
                  onChange={(e) => setBudgetDraft(e.target.value)}
                  placeholder="Ví dụ: 3000000"
                  autoFocus
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-lg font-semibold text-slate-100 outline-none focus:border-emerald-500"
                />
                <p className="mt-1 text-xs text-slate-500">
                  {Number(budgetDraft) > 0 ? formatVND(Number(budgetDraft)) : 'Nhập 0 để tắt giới hạn ngân sách'}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {BUDGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    onClick={() => setBudgetDraft(String(preset))}
                    className={`rounded-xl py-2 text-xs font-semibold transition ${
                      Number(budgetDraft) === preset
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {preset / 1_000_000}tr
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => setShowBudgetModal(false)}
                  className="flex-1 rounded-xl bg-slate-800 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-700"
                >
                  Hủy
                </button>
                <button
                  onClick={saveBudget}
                  className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-white transition active:scale-[0.98] hover:bg-emerald-400"
                >
                  Lưu hạn mức
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hộp thoại xác nhận Reset tháng mới */}
      {showResetConfirm && (
        <ConfirmModal
          title="Reset tháng mới?"
          description="Bộ đếm 'Đã chi trong chu kỳ ngân sách' sẽ được đặt lại về 0đ kể từ hôm nay. Toàn bộ giao dịch cũ trong tab Lịch sử và Thống kê vẫn được giữ nguyên, không bị xóa."
          confirmLabel="Reset ngay"
          cancelLabel="Hủy"
          tone="warning"
          onCancel={() => setShowResetConfirm(false)}
          onConfirm={() => {
            onResetBudget();
            setShowResetConfirm(false);
          }}
        />
      )}
    </div>
  );
}
