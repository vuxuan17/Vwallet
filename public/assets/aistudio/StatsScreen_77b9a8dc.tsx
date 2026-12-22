import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatVND, todayISO, type Transaction } from '../lib/types';

interface StatsScreenProps {
  transactions: Transaction[];
}

const CHART_COLORS = [
  '#34d399', '#f59e0b', '#38bdf8', '#f87171', '#a78bfa',
  '#fbbf24', '#2dd4bf', '#fb7185', '#94a3b8',
];

export default function StatsScreen({ transactions }: StatsScreenProps) {
  const [month, setMonth] = useState<string>(todayISO().slice(0, 7));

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

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of monthTxns) {
      if (t.type !== 'expense') continue;
      map.set(t.category, (map.get(t.category) ?? 0) + t.amount);
    }
    return Array.from(map.entries())
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total);
  }, [monthTxns]);

  const totalExpense = expenseByCategory.reduce((s, e) => s + e.total, 0);
  const totalIncome = monthTxns
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + t.amount, 0);

  const hasData = totalExpense > 0;

  const segments = useMemo(() => {
    let acc = 0;
    return expenseByCategory.map((e, i) => {
      const frac = totalExpense > 0 ? e.total / totalExpense : 0;
      const seg = {
        ...e,
        pct: frac * 100,
        color: CHART_COLORS[i % CHART_COLORS.length],
        dashFrom: acc,
        dashTo: acc + frac,
      };
      acc += frac;
      return seg;
    });
  }, [expenseByCategory, totalExpense]);

  const R = 70;
  const C = 2 * Math.PI * R;

  return (
    <div className="h-full overflow-y-auto px-4 py-5 pb-24">
      <h1 className="text-xl font-bold text-slate-50">Thống kê</h1>

      <div className="relative mt-3 max-w-52">
        <select
          value={month}
          onChange={(e) => setMonth(e.target.value)}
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
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2.5">
          <p className="text-[11px] font-medium text-emerald-400/80">Tổng thu</p>
          <p className="text-base font-bold text-emerald-400">{formatVND(totalIncome)}</p>
        </div>
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2.5">
          <p className="text-[11px] font-medium text-rose-400/80">Tổng chi</p>
          <p className="text-base font-bold text-rose-400">{formatVND(totalExpense)}</p>
        </div>
      </div>

      {hasData ? (
        <>
          <div className="mt-6 flex justify-center">
            <svg viewBox="0 0 180 180" className="h-48 w-48">
              <circle cx="90" cy="90" r={R} fill="none" stroke="#1e293b" strokeWidth="26" />
              {segments.map((seg) => (
                <circle
                  key={seg.category}
                  cx="90"
                  cy="90"
                  r={R}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="26"
                  strokeDasharray={`${(seg.dashTo - seg.dashFrom) * C} ${C}`}
                  strokeDashoffset={-seg.dashFrom * C}
                  transform="rotate(-90 90 90)"
                  className="transition-all duration-500"
                />
              ))}
              <text x="90" y="84" textAnchor="middle" className="fill-slate-400 text-[9px]">
                Tổng chi
              </text>
              <text x="90" y="100" textAnchor="middle" className="fill-slate-100 text-[11px] font-bold">
                {formatVND(totalExpense)}
              </text>
            </svg>
          </div>

          <div className="mt-6 space-y-2">
            {segments.map((seg) => (
              <div key={seg.category} className="rounded-xl bg-slate-800/60 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: seg.color }} />
                  <p className="min-w-0 flex-1 truncate text-sm font-medium text-slate-200">{seg.category}</p>
                  <p className="shrink-0 text-sm font-semibold text-slate-100">{formatVND(seg.total)}</p>
                  <p className="w-12 shrink-0 text-right text-xs font-medium text-slate-400">
                    {seg.pct.toFixed(0)}%
                  </p>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-10 text-center text-sm text-slate-500">
          Chưa có khoản chi nào trong tháng này.
        </p>
      )}
    </div>
  );
}
