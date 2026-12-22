import { Wallet, History, PieChart, Settings } from 'lucide-react';

export type Tab = 'home' | 'history' | 'stats' | 'settings';

const TABS: Array<{ id: Tab; label: string; icon: typeof Wallet }> = [
  { id: 'home', label: 'Trang chủ', icon: Wallet },
  { id: 'history', label: 'Lịch sử', icon: History },
  { id: 'stats', label: 'Thống kê', icon: PieChart },
  { id: 'settings', label: 'Cài đặt', icon: Settings },
];

interface BottomNavProps {
  active: Tab;
  onChange: (tab: Tab) => void;
}

export default function BottomNav({ active, onChange }: BottomNavProps) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-800 bg-slate-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg">
      <div className="mx-auto grid max-w-lg grid-cols-4">
        {TABS.map(({ id, label, icon: Icon }) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              onClick={() => onChange(id)}
              className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                isActive ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <Icon size={22} strokeWidth={isActive ? 2.2 : 1.8} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
