import { Pencil, Trash2 } from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
  findCategoryMeta,
  formatVND,
  type CategoryItem,
  type Transaction,
} from '../lib/types';

interface TransactionCardProps {
  txn: Transaction;
  statusLabel: string;
  categories?: CategoryItem[];
  onEdit: () => void;
  onDelete: () => void;
}

const SOURCE_LABEL: Record<Transaction['source'], string> = {
  gemini: 'AI Gemini',
  parser: 'Smart Parser',
  csv: 'File CSV',
  json: 'Sao lưu JSON',
};

export default function TransactionCard({
  txn,
  statusLabel,
  categories = DEFAULT_CATEGORIES,
  onEdit,
  onDelete,
}: TransactionCardProps) {
  const isIncome = txn.type === 'income';
  const catMeta = findCategoryMeta(categories, txn.category, txn.type);

  return (
    <div className="rounded-2xl border border-slate-700/60 bg-slate-800/80 p-3.5 shadow-sm">
      <div className="mb-2 flex items-center gap-2 text-[11px] font-medium text-slate-400">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isIncome ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
          }`}
        >
          {isIncome ? 'Thu nhập' : 'Chi tiêu'}
        </span>
        <span>{statusLabel}</span>
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-slate-100" title={txn.note}>
          {txn.note}
        </p>
        <p className={`whitespace-nowrap text-base font-bold ${isIncome ? 'text-emerald-400' : 'text-rose-400'}`}>
          {isIncome ? '+' : '−'}{formatVND(txn.amount)}
        </p>
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5 text-xs text-slate-400">
          <span
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px]"
            style={{ backgroundColor: `${catMeta.color}26` }}
          >
            {catMeta.icon}
          </span>
          <span className="truncate font-medium" style={{ color: catMeta.color }}>
            {txn.category}
          </span>
          <span className="shrink-0">· {txn.date}</span>
        </p>
        <div className="flex shrink-0 gap-1.5">
          <button
            onClick={onEdit}
            className="inline-flex items-center gap-1 rounded-full bg-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition active:scale-95 hover:bg-slate-600"
          >
            <Pencil size={11} /> Sửa nhanh
          </button>
          <button
            onClick={onDelete}
            className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-1 text-[11px] font-medium text-rose-400 transition active:scale-95 hover:bg-rose-500/25"
          >
            <Trash2 size={11} /> Xóa
          </button>
        </div>
      </div>
    </div>
  );
}

export { SOURCE_LABEL };
