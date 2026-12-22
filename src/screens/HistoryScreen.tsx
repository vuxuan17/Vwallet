import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import EditSheet from '../components/EditSheet';
import TransactionCard, { SOURCE_LABEL } from '../components/TransactionCard';
import {
  formatVND,
  parseISODate,
  type CategoryItem,
  type Transaction,
} from '../lib/types';

interface HistoryScreenProps {
  transactions: Transaction[];
  categories: CategoryItem[];
  onUpdate: (txn: Transaction) => void;
  onDelete: (id: string) => void;
}

const MONTHS = [
  'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6',
  'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12',
];

function monthKey(date: string): string {
  return date.slice(0, 7);
}

function monthLabel(key: string): string {
  const [y, m] = key.split('-');
  return `${MONTHS[parseInt(m, 10) - 1]} ${y}`;
}

function dayLabel(iso: string): string {
  const d = parseISODate(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const same = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (same(d, today)) return 'Hôm nay';
  if (same(d, yesterday)) return 'Hôm qua';
  const weekdays = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
  return `${weekdays[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`;
}

export default function HistoryScreen({
  transactions,
  categories,
  onUpdate,
  onDelete,
}: HistoryScreenProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [editingId, setEditingId] = useState<string | null>(null);

  const months = useMemo(() => {
    const keys = Array.from(new Set(transactions.map((t) => monthKey(t.date))));
    return keys.sort().reverse();
  }, [transactions]);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );
  const incomeCategories = useMemo(
    () => categories.filter((c) => c.type === 'income'),
    [categories]
  );
  const extraLegacyCategories = useMemo(() => {
    const known = new Set(categories.map((c) => c.name));
    return Array.from(new Set(transactions.map((t) => t.category))).filter((name) => !known.has(name));
  }, [categories, transactions]);

  const filtered = useMemo(() => {
    return transactions
      .filter((t) => (monthFilter === 'all' ? true : monthKey(t.date) === monthFilter))
      .filter((t) => (categoryFilter === 'all' ? true : t.category === categoryFilter))
      .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
  }, [transactions, monthFilter, categoryFilter]);

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of filtered) {
      const list = map.get(t.date) ?? [];
      list.push(t);
      map.set(t.date, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const editing = transactions.find((t) => t.id === editingId) ?? null;

  return (
    <div className="h-full overflow-y-auto px-4 py-5 pb-24">
      <h1 className="text-xl font-bold text-slate-50">Lịch sử</h1>

      <div className="mt-3 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="w-full appearance-none rounded-xl border border-slate-700 bg-slate-800 py-2.5 pl-3 pr-8 text-xs font-medium text-slate-200 outline-none focus:border-emerald-500"
          >
            <option value="all">Tất cả tháng</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
        </div>

        <div className="relative min-w-0 flex-1">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full appearance-none rounded-xl border border-slate-700 bg-slate-800 py-2.5 pl-3 pr-8 text-xs font-medium text-slate-200 outline-none focus:border-emerald-500"
          >
            <option value="all">Tất cả danh mục</option>
            <optgroup label="Chi tiêu">
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.icon} {c.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Thu nhập">
              {incomeCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.icon} {c.name}
                </option>
              ))}
            </optgroup>
            {extraLegacyCategories.length > 0 && (
              <optgroup label="Danh mục cũ">
                {extraLegacyCategories.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
        </div>
      </div>

      {groups.length === 0 && (
        <p className="mt-10 text-center text-sm text-slate-500">Chưa có giao dịch nào khớp bộ lọc.</p>
      )}

      <div className="mt-5 space-y-6">
        {groups.map(([date, list]) => {
          const dayNet = list.reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0);
          return (
            <section key={date}>
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="text-sm font-semibold text-slate-200">{dayLabel(date)}</h2>
                <span className={`text-xs font-medium ${dayNet >= 0 ? 'text-emerald-400/80' : 'text-rose-400/80'}`}>
                  {dayNet >= 0 ? '+' : '−'}{formatVND(Math.abs(dayNet))}
                </span>
              </div>
              <div className="space-y-2">
                {list.map((t) => (
                  <TransactionCard
                    key={t.id}
                    txn={t}
                    statusLabel={SOURCE_LABEL[t.source]}
                    categories={categories}
                    onEdit={() => setEditingId(t.id)}
                    onDelete={() => onDelete(t.id)}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {editing && (
        <EditSheet
          txn={editing}
          categories={categories}
          onSave={onUpdate}
          onClose={() => setEditingId(null)}
        />
      )}
    </div>
  );
}
