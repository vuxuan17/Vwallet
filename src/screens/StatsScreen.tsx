import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import EditSheet from '../components/EditSheet';
import TransactionCard, { SOURCE_LABEL } from '../components/TransactionCard';
import {
  findCategoryMeta,
  formatVND,
  todayISO,
  type CategoryItem,
  type Transaction,
  type TransactionType,
} from '../lib/types';

interface StatsScreenProps {
  transactions: Transaction[];
  categories: CategoryItem[];
  onUpdate: (txn: Transaction) => void;
  onDelete: (id: string) => void;
}

const CHART_COLORS = [
  '#34d399', '#f59e0b', '#38bdf8', '#f87171', '#a78bfa',
  '#fbbf24', '#2dd4bf', '#fb7185', '#94a3b8',
];

export default function StatsScreen({
  transactions,
  categories,
  onUpdate,
  onDelete,
}: StatsScreenProps) {
  const [month, setMonth] = useState<string>(todayISO().slice(0, 7));
  const [statType, setStatType] = useState<TransactionType>('expense');
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const months = useMemo(() => {
    const keys = Array.from(new Set(transactions.map((t) => t.date.slice(0, 7))));
    keys.sort().reverse();
    if (!keys.includes(month)) keys.unshift(month);
    return keys;
  }, [transactions, month]);

  const monthTxns = useMemo(
    () => transactions.filter((t) => t.date.slice(0, 7) === month),
    [transactions, month]
  );

  const totalIncome = useMemo(
    () => monthTxns.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
    [monthTxns]
  );

  const totalExpense = useMemo(
    () => monthTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
    [monthTxns]
  );

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, { total: number; items: Transaction[] }>();
    for (const t of monthTxns) {
      if (t.type !== statType) continue;
      const entry = map.get(t.category) ?? { total: 0, items: [] };
      entry.total += t.amount;
      entry.items.push(t);
      map.set(t.category, entry);
    }
    return Array.from(map.entries())
      .map(([category, data]) => ({
        category,
        total: data.total,
        items: data.items.sort((a, b) =>
          a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1
        ),
      }))
      .sort((a, b) => b.total - a.total);
  }, [monthTxns, statType]);

  const activeTotal = statType === 'expense' ? totalExpense : totalIncome;
  const hasData = activeTotal > 0;

  const segments = useMemo(() => {
    let acc = 0;
    return groupedByCategory.map((e, i) => {
      const frac = activeTotal > 0 ? e.total / activeTotal : 0;
      const meta = findCategoryMeta(categories, e.category, statType);
      const seg = {
        ...e,
        pct: frac * 100,
        color: meta.color || CHART_COLORS[i % CHART_COLORS.length],
        icon: meta.icon,
        dashFrom: acc,
        dashTo: acc + frac,
      };
      acc += frac;
      return seg;
    });
  }, [groupedByCategory, activeTotal, categories, statType]);

  const selectedSeg = segments.find((s) => s.category === expandedCategory) ?? null;
  const editingTxn = transactions.find((t) => t.id === editingId) ?? null;

  const toggleCategory = (category: string) => {
    setExpandedCategory((prev) => (prev === category ? null : category));
  };

  const handleMonthChange = (nextMonth: string) => {
    setMonth(nextMonth);
    setExpandedCategory(null);
  };

  const handleTypeChange = (nextType: TransactionType) => {
    setStatType(nextType);
    setExpandedCategory(null);
  };

  const R = 70;
  const C = 2 * Math.PI * R;

  return (
    <div className="h-full overflow-y-auto px-4 py-5 pb-24">
      <h1 className="text-xl font-bold text-slate-50">Thống kê</h1>

      <div className="relative mt-3 max-w-52">
        <select
          value={month}
          onChange={(e) => handleMonthChange(e.target.value)}
          className="w-full appearance-none rounded-xl border border-slate-700 bg-slate-800 py-2.5 pl-3 pr-8 text-xs font-medium text-slate-200 outline-none focus:border-emerald-500"
        >
          {months.map((m) => (
            <option key={m} value={m}>
              Tháng {parseInt(m.slice(5), 10)}/{m.slice(0, 4)}
            </option>
          ))}
        </select>
        <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleTypeChange('income')}
          className={`rounded-xl border px-3 py-2.5 text-left transition ${
            statType === 'income'
              ? 'border-emerald-400 bg-emerald-500/15 ring-1 ring-emerald-400/50'
              : 'border-emerald-500/20 bg-emerald-500/10 hover:bg-emerald-500/15'
          }`}
        >
          <p className="text-[11px] font-medium text-emerald-400/80">Tổng thu</p>
          <p className="text-base font-bold text-emerald-400">{formatVND(totalIncome)}</p>
        </button>
        <button
          type="button"
          onClick={() => handleTypeChange('expense')}
          className={`rounded-xl border px-3 py-2.5 text-left transition ${
            statType === 'expense'
              ? 'border-rose-400 bg-rose-500/15 ring-1 ring-rose-400/50'
              : 'border-rose-500/20 bg-rose-500/10 hover:bg-rose-500/15'
          }`}
        >
          <p className="text-[11px] font-medium text-rose-400/80">Tổng chi</p>
          <p className="text-base font-bold text-rose-400">{formatVND(totalExpense)}</p>
        </button>
      </div>

      {hasData ? (
        <>
          <div className="mt-6 flex justify-center">
            <svg viewBox="0 0 180 180" className="h-48 w-48">
              <circle cx="90" cy="90" r={R} fill="none" stroke="#1e293b" strokeWidth="26" />
              {segments.map((seg) => {
                const isSelected = expandedCategory === seg.category;
                const dimmed = expandedCategory !== null && !isSelected;
                return (
                  <circle
                    key={seg.category}
                    cx="90"
                    cy="90"
                    r={R}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isSelected ? '30' : '26'}
                    strokeDasharray={`${(seg.dashTo - seg.dashFrom) * C} ${C}`}
                    strokeDashoffset={-seg.dashFrom * C}
                    transform="rotate(-90 90 90)"
                    opacity={dimmed ? 0.35 : 1}
                    onClick={() => toggleCategory(seg.category)}
                    className="cursor-pointer transition-all duration-300"
                  />
                );
              })}
              <text x="90" y="83" textAnchor="middle" className="fill-slate-400 text-[9px]">
                {selectedSeg
                  ? selectedSeg.category.length > 16
                    ? `${selectedSeg.category.slice(0, 15)}…`
                    : selectedSeg.category
                  : statType === 'expense'
                    ? 'Tổng chi'
                    : 'Tổng thu'}
              </text>
              <text x="90" y="100" textAnchor="middle" className="fill-slate-100 text-[11px] font-bold">
                {formatVND(selectedSeg ? selectedSeg.total : activeTotal)}
              </text>
            </svg>
          </div>

          <p className="mt-2 text-center text-[11px] text-slate-500">
            Bấm vào danh mục để xem chi tiết các giao dịch
          </p>

          <div className="mt-3 space-y-2">
            {segments.map((seg) => {
              const isOpen = expandedCategory === seg.category;
              return (
                <div
                  key={seg.category}
                  className={`overflow-hidden rounded-xl border transition-colors ${
                    isOpen ? 'bg-slate-800/90' : 'border-transparent bg-slate-800/60'
                  }`}
                  style={isOpen ? { borderColor: `${seg.color}80` } : undefined}
                >
                  <button
                    type="button"
                    onClick={() => toggleCategory(seg.category)}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-slate-700/40"
                  >
                    <span
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm"
                      style={{ backgroundColor: `${seg.color}28` }}
                    >
                      {seg.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                        <p className="truncate text-sm font-medium text-slate-200">{seg.category}</p>
                      </div>
                      <p className="text-[10px] text-slate-500">{seg.items.length} giao dịch</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold text-slate-100">{formatVND(seg.total)}</p>
                      <p className="text-[11px] font-medium text-slate-400">{seg.pct.toFixed(0)}%</p>
                    </div>
                    {isOpen ? (
                      <ChevronUp size={16} className="shrink-0 text-slate-400" />
                    ) : (
                      <ChevronDown size={16} className="shrink-0 text-slate-500" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="space-y-2 border-t border-slate-700/60 bg-slate-900/50 p-2.5">
                      {seg.items.map((txn) => (
                        <TransactionCard
                          key={txn.id}
                          txn={txn}
                          statusLabel={SOURCE_LABEL[txn.source]}
                          categories={categories}
                          onEdit={() => setEditingId(txn.id)}
                          onDelete={() => onDelete(txn.id)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <p className="mt-10 text-center text-sm text-slate-500">
          {statType === 'expense'
            ? 'Chưa có khoản chi nào trong tháng này.'
            : 'Chưa có khoản thu nào trong tháng này.'}
        </p>
      )}

      {editingTxn && (
        <EditSheet
          txn={editingTxn}
          categories={categories}
          onSave={onUpdate}
          onClose={() => setEditingId(null)}
        />
      )}
    </div>
  );
}
