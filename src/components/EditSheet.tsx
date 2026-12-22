import { X } from 'lucide-react';
import { useEffect } from 'react';
import { CATEGORIES, formatVND, type Transaction } from '../lib/types';

interface EditSheetProps {
  txn: Transaction;
  onClose: () => void;
  onSave: (updated: Transaction) => void;
}

export default function EditSheet({ txn, onClose, onSave }: EditSheetProps) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const handleType = (type: Transaction['type']) => {
    onSave({ ...txn, type, category: type === 'income' ? 'Thu nhập' : txn.category === 'Thu nhập' ? 'Khác' : txn.category });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-t-3xl border-t border-slate-700 bg-slate-900 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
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
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Danh mục</label>
            <div className="grid grid-cols-4 gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => onSave({ ...txn, category: cat })}
                  className={`rounded-lg px-1 py-2 text-[11px] font-medium transition ${
                    txn.category === cat
                      ? 'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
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
