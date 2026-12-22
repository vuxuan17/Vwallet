import { X } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import {
  DEFAULT_CATEGORIES,
  formatVND,
  getFallbackCategory,
  type CategoryItem,
  type Transaction,
} from '../lib/types';

interface EditSheetProps {
  txn: Transaction;
  categories?: CategoryItem[];
  onClose: () => void;
  onSave: (updated: Transaction) => void;
}

export default function EditSheet({
  txn,
  categories = DEFAULT_CATEGORIES,
  onClose,
  onSave,
}: EditSheetProps) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === txn.type),
    [categories, txn.type]
  );

  const handleType = (type: Transaction['type']) => {
    if (type === txn.type) return;
    const targetCats = categories.filter((c) => c.type === type);
    const keepCurrent = targetCats.some((c) => c.name === txn.category);
    const fallback = getFallbackCategory(type);
    const nextCategory = keepCurrent
      ? txn.category
      : targetCats.find((c) => c.isFallback || c.name === fallback)?.name ??
        targetCats[0]?.name ??
        fallback;
    onSave({ ...txn, type, category: nextCategory });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border-t border-slate-700 bg-slate-900 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-100">Sửa nhanh giao dịch</h3>
          <button onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Loại</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => handleType('expense')}
                className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                  txn.type === 'expense' ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                Chi tiêu
              </button>
              <button
                onClick={() => handleType('income')}
                className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                  txn.type === 'income' ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                Thu nhập
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Số tiền (VNĐ)</label>
            <input
              type="number"
              inputMode="numeric"
              value={txn.amount || ''}
              onChange={(e) => onSave({ ...txn, amount: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
              className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-lg font-semibold text-slate-100 outline-none focus:border-emerald-500"
              placeholder="0"
            />
            <p className="mt-1 text-xs text-slate-500">{formatVND(txn.amount)}</p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Ngày</label>
            <input
              type="date"
              value={txn.date}
              onChange={(e) => onSave({ ...txn, date: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-slate-100 outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-400">
              <span>Danh mục ({txn.type === 'income' ? 'Thu nhập' : 'Chi tiêu'})</span>
              <span className="text-[11px] text-slate-500">{filteredCategories.length} mục</span>
            </label>
            <div className="grid max-h-56 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
              {filteredCategories.map((cat) => {
                const isSelected = txn.category === cat.name;
                return (
                  <button
                    key={cat.id}
                    onClick={() => onSave({ ...txn, category: cat.name })}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2.5 text-center text-[11px] font-medium transition ${
                      isSelected
                        ? 'text-slate-50'
                        : 'border-transparent bg-slate-800 text-slate-300 hover:bg-slate-700/80'
                    }`}
                    style={
                      isSelected
                        ? {
                            backgroundColor: `${cat.color}24`,
                            borderColor: cat.color,
                            color: cat.color,
                          }
                        : undefined
                    }
                  >
                    <span className="text-base leading-none">{cat.icon}</span>
                    <span className="line-clamp-2 leading-tight">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Ghi chú</label>
            <input
              type="text"
              value={txn.note}
              onChange={(e) => onSave({ ...txn, note: e.target.value })}
              className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-slate-100 outline-none focus:border-emerald-500"
              placeholder="Mô tả giao dịch"
            />
          </div>

          <button
            onClick={onClose}
            className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-white transition active:scale-[0.98] hover:bg-emerald-400"
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
}
