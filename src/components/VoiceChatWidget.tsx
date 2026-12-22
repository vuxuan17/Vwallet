import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  SendHorizonal,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import ChatBubble from './ChatBubble';
import EditSheet from './EditSheet';
import TransactionCard, { SOURCE_LABEL } from './TransactionCard';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { smartParse } from '../lib/parser';
import { analyzeTransactionMessage } from '../lib/quickAdd';
import { uid, type CategoryItem, type ChatMessage, type Transaction } from '../lib/types';

interface VoiceChatWidgetProps {
  categories: CategoryItem[];
  transactions: Transaction[];
  onAdd: (txn: Transaction) => void;
  onUpdate: (txn: Transaction) => void;
  onDelete: (id: string) => void;
}

export default function VoiceChatWidget({
  categories,
  transactions,
  onAdd,
  onUpdate,
  onDelete,
}: VoiceChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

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

  const voice = useVoiceInput({
    onInterim: (text) => setInput(text),
    onFinal: (text) => {
      setInput(text);
      const parsed = smartParse(text, categories);
      if (parsed.amount > 0) {
        void sendText(text);
      }
    },
  });

  const handleClose = () => {
    voice.cancel();
    voice.clearError();
    setOpen(false);
  };

  const handleOpen = () => {
    setOpen(true);
  };

  const editingTxn = transactions.find((t) => t.id === editingId) ?? null;

  return (
    <>
      {/* Nút widget nổi gọn gàng trên thanh điều hướng */}
      {!open && (
        <button
          onClick={handleOpen}
          aria-label="Mở widget chat & nói"
          className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 ring-2 ring-emerald-300/40 transition active:scale-95 hover:bg-emerald-400"
        >
          <Mic size={24} />
        </button>
      )}

      {/* Khung widget chat & giọng nói nhanh */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
          onClick={handleClose}
        >
          <div
            className="flex h-[75dvh] max-h-[600px] w-full max-w-lg flex-col rounded-t-3xl border-t border-slate-700 bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                  <Mic size={16} />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">Ghi nhanh bằng giọng nói / chat</h3>
                  <p className="text-[10px] text-slate-400">Bấm micro nói tiếng Việt hoặc gõ câu giao dịch</p>
                </div>
              </div>
              <button
                onClick={handleClose}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <X size={20} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {messages.length === 0 && (
                <div className="mt-4 flex flex-col items-center text-center">
                  <button
                    onClick={voice.toggle}
                    disabled={voice.isTranscribing}
                    className={`relative flex h-20 w-20 items-center justify-center rounded-full text-white shadow-xl transition active:scale-95 ${
                      voice.isListening
                        ? 'bg-rose-500 shadow-rose-500/40'
                        : 'bg-emerald-500 shadow-emerald-500/35 hover:bg-emerald-400'
                    }`}
                  >
                    {voice.isListening && (
                      <span className="absolute inset-0 animate-ping rounded-full bg-rose-400/40" />
                    )}
                    {voice.isTranscribing ? (
                      <Loader2 size={28} className="animate-spin" />
                    ) : voice.isListening ? (
                      <Square size={26} fill="currentColor" />
                    ) : (
                      <Mic size={32} />
                    )}
                  </button>
                  <p className="mt-4 text-sm font-semibold text-slate-100">
                    {voice.isTranscribing
                      ? 'Đang chuyển giọng nói thành chữ...'
                      : voice.isListening
                        ? 'Đang nghe... bấm lại để gửi'
                        : 'Chạm để nói giao dịch'}
                  </p>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-400">
                    <Sparkles size={12} className="mr-1 inline text-emerald-400" />
                    Ví dụ: <span className="text-slate-200">"ăn phở 50k"</span>,{' '}
                    <span className="text-slate-200">"đổ xăng 80 nghìn hôm qua"</span>,{' '}
                    <span className="text-slate-200">"nhận lương 15 triệu"</span>
                  </p>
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

            {/* Trạng thái đang nghe / lỗi */}
            {(voice.isListening || voice.isTranscribing || voice.error) && (
              <div className="shrink-0 border-t border-slate-800/80 px-3 pt-2">
                {voice.isListening && (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
                    <span className="flex items-center gap-2 font-medium">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
                      {voice.mode === 'recorder'
                        ? 'Đang ghi âm... bấm Dừng để gửi'
                        : 'Đang nghe giọng nói tiếng Việt...'}
                    </span>
                    <button
                      onClick={voice.stop}
                      className="rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white"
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

            <div className="shrink-0 border-t border-slate-800 bg-slate-900 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <div className="flex items-center gap-2">
                <button
                  onClick={voice.toggle}
                  disabled={voice.isTranscribing}
                  aria-label={voice.isListening ? 'Dừng ghi âm' : 'Nhập bằng giọng nói'}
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
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void sendText(input)}
                  placeholder="Nói hoặc nhập giao dịch..."
                  className="min-w-0 flex-1 rounded-full border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-emerald-500"
                />
                <button
                  onClick={() => void sendText(input)}
                  disabled={!input.trim() || voice.isTranscribing}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white transition active:scale-95 disabled:opacity-40 enabled:hover:bg-emerald-400"
                >
                  <SendHorizonal size={18} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {editingTxn && (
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
    </>
  );
}
