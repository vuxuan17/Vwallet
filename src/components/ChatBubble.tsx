import { ArrowDownLeft, ArrowUpRight, Loader2, Sparkles, TriangleAlert } from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
  findCategoryMeta,
  formatVND,
  type CategoryItem,
  type ChatMessage,
} from '../lib/types';

interface ChatBubbleProps {
  msg: ChatMessage;
  categories?: CategoryItem[];
}

export default function ChatBubble({ msg, categories = DEFAULT_CATEGORIES }: ChatBubbleProps) {
  if (msg.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-emerald-500 px-4 py-2.5 text-sm font-medium text-white shadow">
          {msg.text}
        </div>
      </div>
    );
  }

  if (msg.status === 'pending') {
    return (
      <div className="flex justify-start">
        <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md bg-slate-800 px-4 py-2.5 text-sm text-slate-300 shadow">
          <Loader2 size={15} className="animate-spin text-emerald-400" />
          Đang phân tích...
        </div>
      </div>
    );
  }

  if (msg.status === 'error') {
    return (
      <div className="flex justify-start">
        <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300 shadow">
          <p className="mb-1 flex items-center gap-1.5 font-semibold">
            <TriangleAlert size={14} /> Không lưu được giao dịch
          </p>
          <p className="text-xs leading-relaxed text-rose-200/90">{msg.errorInfo}</p>
        </div>
      </div>
    );
  }

  const txn = msg.transaction!;
  const isIncome = txn.type === 'income';
  const catMeta = findCategoryMeta(categories, txn.category, txn.type);

  return (
    <div className="flex justify-start">
      <div className="max-w-[90%] rounded-2xl rounded-bl-md bg-slate-800 px-4 py-3 shadow">
        <div className="mb-1.5 flex items-center gap-2">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-full ${
              isIncome ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
            }`}
          >
            {isIncome ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
          </div>
          <p className={`text-lg font-bold ${isIncome ? 'text-emerald-400' : 'text-rose-400'}`}>
            {isIncome ? '+' : '−'}{formatVND(txn.amount)}
          </p>
        </div>
        <p className="text-sm font-medium text-slate-200">{txn.note}</p>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
          <span
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px]"
            style={{ backgroundColor: `${catMeta.color}28` }}
          >
            {catMeta.icon}
          </span>
          <span style={{ color: catMeta.color }} className="font-medium">
            {txn.category}
          </span>
          <span>· {txn.date}</span>
        </p>
        <p className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-emerald-400/80">
          <Sparkles size={10} />
          {msg.text}
        </p>
      </div>
    </div>
  );
}
